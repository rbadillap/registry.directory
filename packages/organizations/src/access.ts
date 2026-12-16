import {
  isPlatformPermission,
  isTeamPermission,
  TEAM_PERMISSIONS,
  type Permission,
  type TeamPermission,
} from "./permissions.ts"
import { checkHandle, generateHandle, type HandleCheck } from "./handles.ts"
import { logFailure, report, safeCode, type Log } from "./report.ts"

/**
 * The smallest thing this package needs from Postgres. A `pg` Pool or Client
 * and PGlite both fit, so the core never depends on a driver.
 */
export interface Database {
  query<Row = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: Row[] }>
}

/**
 * Who is asking. It comes from the app's auth adapter (Auth0 today) or from
 * a verified team token; this package never signs anyone in.
 */
export type Identity =
  | { kind: "user"; userId: string }
  | {
      kind: "token"
      tokenId: string
      teamId: string
      createdBy: string
      scopes: readonly TeamPermission[]
    }

/** The team being acted on. Checks run on the id; the handle only names it in messages. */
export interface TeamRef {
  teamId: string
  handle?: string
}

// What each team permission lets you do, in the words of a 403 message:
// "You can't {action} {handle}. Ask an Owner of {handle} for access."
const ACTIONS: Record<TeamPermission, string> = {
  "items:read": "install private components from",
  "items:save": "save components to",
  "items:mark": "mark components in",
  "rules:read": "read the agent rules of",
  "rules:write": "change the agent rules of",
  "activity:read": "see the activity of",
  "presets:write": "change the brand of",
  "members:manage": "manage the members of",
  "tokens:create": "create tokens for",
  "tokens:manage": "manage the tokens of",
  "settings:write": "change the settings of",
  "feedback:configure": "change how often questions are asked in",
}

/**
 * Thrown by requireCan. `status` is 404 when the identity isn't a member (a
 * response never reveals that a team exists) and 403 when it is a member
 * without the permission. `message` is safe to show a person; `permission` is
 * for debugging and goes in its own field.
 */
export class AccessDenied extends Error {
  readonly status: 403 | 404
  readonly permission: Permission

  constructor(status: 403 | 404, permission: Permission, message: string) {
    super(message)
    this.name = "AccessDenied"
    this.status = status
    this.permission = permission
  }

  toJSON() {
    return this.status === 404
      ? { message: "Not found." }
      : { message: this.message, permission: this.permission }
  }
}

export interface SignInResult {
  userId: string
  teamId: string
  handle: string
  teamCreated: boolean
}

/**
 * What sign-in takes from the identity provider's verified ID token, never
 * from the request. The values are claims, so anything that isn't a usable
 * string is dropped. The email is kept only when it's verified.
 */
export interface SignInProfile {
  name?: unknown
  email?: unknown
  emailVerified?: unknown
}

const NAME_MAX = 200
const EMAIL_MAX = 320

function claim(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null
  const text = value.trim()
  return text.length > 0 && text.length <= max ? text : null
}

export interface Organizations {
  can(identity: Identity | null | undefined, permission: string, team?: TeamRef): Promise<boolean>
  /**
   * Every team permission the identity holds in the team, in one query,
   * resolved from the database the same way as can(). Empty on any doubt. It
   * only decides what to show: every action still goes through requireCan.
   */
  permissionsIn(identity: Identity | null | undefined, team: TeamRef): Promise<ReadonlySet<TeamPermission>>
  requireCan(identity: Identity | null | undefined, permission: string, team?: TeamRef): Promise<void>
  /** Records a sign-in, and refreshes the person's name and email every time. */
  signIn(subject: string, check?: HandleCheck, profile?: SignInProfile): Promise<SignInResult>
}

export interface OrganizationsOptions {
  db: Database
  /**
   * Where failures are reported. Defaults to console.error. It gets a fixed
   * message and, at most, a database error code, never the original error. If
   * it fails, access doesn't change.
   */
  log?: Log
}

const HANDLE_ATTEMPTS = 8

export function createOrganizations({ db, log = logFailure }: OrganizationsOptions): Organizations {
  async function bool(text: string, params: unknown[]): Promise<boolean> {
    const { rows } = await db.query<{ ok: boolean }>(text, params)
    return rows[0]?.ok === true
  }

  // Deny by default: an unknown permission, no identity, no team for a team
  // permission or a database error all mean no.
  async function can(identity: Identity | null | undefined, permission: string, team?: TeamRef) {
    if (!identity) return false
    try {
      if (isPlatformPermission(permission)) {
        if (identity.kind !== "user") return false
        return await bool("select organizations.is_platform_admin($1) as ok", [identity.userId])
      }
      if (!isTeamPermission(permission) || !team?.teamId) return false

      if (identity.kind === "user") {
        return await bool("select organizations.has_permission($1, $2, $3) as ok", [
          team.teamId,
          permission,
          identity.userId,
        ])
      }

      // A token opens only its own team, only for its scopes, and never for
      // more than its creator can still do today.
      if (identity.teamId !== team.teamId || !identity.scopes.includes(permission)) return false
      return await bool("select organizations.has_permission($1, $2, $3) as ok", [
        team.teamId,
        permission,
        identity.createdBy,
      ])
    } catch (error) {
      // Without the permission's name: it's whatever text the caller passed.
      report(log, "organizations: a permission check failed, denying", error)
      return false
    }
  }

  // The same question as can(), asked once for the whole list. A token gets
  // only its own team, only its scopes, and never more than its creator can
  // still do today.
  async function permissionsIn(identity: Identity | null | undefined, team: TeamRef) {
    const none: ReadonlySet<TeamPermission> = new Set()
    if (!identity || !team?.teamId) return none
    const asked = identity.kind === "user" ? [...TEAM_PERMISSIONS] : identity.scopes.filter(isTeamPermission)
    if (identity.kind === "token" && identity.teamId !== team.teamId) return none
    if (asked.length === 0) return none
    try {
      const { rows } = await db.query<{ permission: string }>(
        `select p as permission from unnest($2::text[]) as p
         where organizations.has_permission($1, p, $3)`,
        [team.teamId, asked, identity.kind === "user" ? identity.userId : identity.createdBy]
      )
      // Only names we asked about, even if the database answered more.
      const held = new Set(rows.map((row) => row.permission))
      return new Set(asked.filter((permission) => held.has(permission)))
    } catch (error) {
      report(log, "organizations: a permission check failed, denying", error)
      return none
    }
  }

  async function isMember(identity: Identity, teamId: string): Promise<boolean> {
    if (identity.kind === "token") {
      if (identity.teamId !== teamId) return false
      return bool("select organizations.is_member($1, $2) as ok", [teamId, identity.createdBy])
    }
    return bool("select organizations.is_member($1, $2) as ok", [teamId, identity.userId])
  }

  async function recordDenial(identity: Identity | null | undefined, permission: string, team?: TeamRef) {
    try {
      await db.query("select organizations.record_denial($1, $2, $3, $4)", [
        team?.teamId ?? null,
        permission,
        identity ? (identity.kind === "user" ? identity.userId : identity.createdBy) : null,
        identity?.kind === "token" ? identity.tokenId : null,
      ])
    } catch (error) {
      report(log, "organizations: could not record a denial", error)
    }
  }

  async function requireCan(identity: Identity | null | undefined, permission: string, team?: TeamRef) {
    if (await can(identity, permission, team)) return
    await recordDenial(identity, permission, team)

    const known = isTeamPermission(permission) || isPlatformPermission(permission)
    const perm = (known ? permission : "items:read") as Permission
    if (!identity || !team?.teamId || !isTeamPermission(permission)) {
      throw new AccessDenied(404, perm, "Not found.")
    }
    let member = false
    try {
      member = await isMember(identity, team.teamId)
    } catch (error) {
      report(log, "organizations: a membership check failed, answering 404", error)
    }
    if (!member) throw new AccessDenied(404, perm, "Not found.")

    const name = team.handle ?? "this team"
    throw new AccessDenied(
      403,
      perm,
      `You can't ${ACTIONS[permission]} ${name}. Ask an Owner of ${name} for access.`
    )
  }

  // The person exists afterwards, and so does their team. A new team gets an
  // automatic handle that is neither reserved nor a directory key; if another
  // team took it in the meantime, try another. What it throws never includes
  // the database's error, not even as its cause.
  async function signIn(subject: string, check: HandleCheck = {}, profile: SignInProfile = {}): Promise<SignInResult> {
    if (!subject) throw new Error("signIn needs the Auth0 subject")
    const name = claim(profile.name, NAME_MAX)
    const email = profile.emailVerified === true ? claim(profile.email, EMAIL_MAX) : null
    for (let attempt = 0; attempt < HANDLE_ATTEMPTS; attempt++) {
      const handle = generateHandle()
      if (checkHandle(handle, check)) continue
      try {
        const { rows } = await db.query<{
          user_id: string
          team_id: string
          handle: string
          team_created: boolean
        }>("select * from organizations.sign_in($1, $2, $3, $4)", [subject, handle, name, email])
        const row = rows[0]
        if (!row) throw new Error("sign_in returned nothing")
        return {
          userId: row.user_id,
          teamId: row.team_id,
          handle: row.handle,
          teamCreated: row.team_created,
        }
      } catch (error) {
        if (isHandleTaken(error)) continue
        const code = safeCode(error)
        throw Object.assign(new Error("Could not record the sign-in"), code ? { code } : {})
      }
    }
    throw new Error("Could not find a free team handle")
  }

  return { can, permissionsIn, requireCan, signIn }
}

// The code and the exact constraint, only compared here and never passed on.
function isHandleTaken(error: unknown): boolean {
  if (safeCode(error) !== "23505") return false
  try {
    return (error as { constraint?: unknown }).constraint === "teams_handle_key"
  } catch {
    return false
  }
}
