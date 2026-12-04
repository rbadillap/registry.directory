// What may reach Auth0. The library puts every login URL parameter except
// returnTo in its request to Auth0, where it replaces our settings (`scope`
// would replace `openid`), and it falls back to the request's host when
// APP_BASE_URL isn't a single URL. So each request is checked here first, and
// anything that isn't exactly what our flow uses gets a plain 404.
//
// Names and values are read from the raw URL, so an encoded or differently
// cased name never matches.

export const AUTH_ROUTES = {
  login: "/api/auth/login",
  logout: "/api/auth/logout",
  callback: "/api/auth/callback",
} as const

// The base URLs approved for each environment. Local is the callback
// registered in Auth0. Dev's is added when the Release Engineer has checked it.
// Anything else, including a list, is refused. Tests with a fake Auth0 pass
// their own base to checkAuthRequest; the app never does.
const APPROVED_BASE_URLS = ["http://localhost:3000"]

// The callback's parameters in our flow (authorization code with PKCE, query
// response). From @auth0/nextjs-auth0 4.33.0, oauth4webapi 3.8.9, RFC 6749
// 4.1.2, RFC 9207 and OpenID Connect Core 3.1.2.5 and 3.1.2.6. Approved by the
// coordinator on 2026-12-01. The first real sign-in confirms the success
// path: if it's refused, report only the parameters' names and ask, and don't
// change this list to make it pass. The values are never logged or shown.
const CALLBACK_SUCCESS = { required: ["code", "state"], optional: ["iss"] }
const CALLBACK_ERROR = { required: ["error", "state"], optional: ["error_description", "error_uri", "iss"] }

/** A Dashboard path, with nothing that could leave it. */
const DASHBOARD_PATH = /^\/dashboard(?:\/[A-Za-z0-9_-]+)*$/

export type Gate = { allow: true } | { allow: false; status: 404 | 503 }

const NOT_FOUND = { allow: false, status: 404 } as const

/** The approved base URL, or null. It never uses the request's host. */
export function appBaseUrl(value = process.env.APP_BASE_URL): string | null {
  return value !== undefined && APPROVED_BASE_URLS.includes(value) ? value : null
}

/** A returnTo we can send someone to, after decoding it once, or null. */
export function safeReturnTo(value: string | undefined, base: string): string | null {
  if (value === undefined || value.length > 512) return null
  if (!DASHBOARD_PATH.test(value)) return null
  try {
    const resolved = new URL(value, base)
    return resolved.origin === new URL(base).origin && resolved.pathname === value ? value : null
  } catch {
    return null
  }
}

/** The raw name=value pairs of a query, without decoding the names. */
function pairs(search: string): [name: string, value: string][] | null {
  if (search === "") return []
  if (!search.startsWith("?")) return null
  const list: [string, string][] = []
  for (const part of search.slice(1).split("&")) {
    const at = part.indexOf("=")
    if (part === "" || at <= 0) return null
    list.push([part.slice(0, at), part.slice(at + 1)])
  }
  return list
}

function decode(value: string): string | null {
  try {
    const decoded = decodeURIComponent(value)
    // Once only: anything still encoded, or a control character, is refused.
    return /[%\\\u0000-\u001f\u007f]/.test(decoded) ? null : decoded
  } catch {
    return null
  }
}

/**
 * Whether a request to Auth0's routes may continue. `pathname` and `search`
 * are the raw ones from the request's URL. `_rsc` isn't allowed.
 */
export function checkAuthRequest(method: string, pathname: string, search: string, base: string | null): Gate {
  const route = Object.values(AUTH_ROUTES).find((path) => path === pathname)
  if (!route || method !== "GET") return NOT_FOUND
  if (base === null) return { allow: false, status: 503 }

  const list = pairs(search)
  if (list === null) return NOT_FOUND
  const names = list.map(([name]) => name)
  if (new Set(names).size !== names.length) return NOT_FOUND
  // Nothing is added or removed: the library gets the request as it came.
  const allow = { allow: true } as const

  if (route === AUTH_ROUTES.login) {
    if (list.length === 0) return allow
    if (list.length !== 1 || list[0]![0] !== "returnTo") return NOT_FOUND
    const target = decode(list[0]![1])
    return target !== null && safeReturnTo(target, base) !== null ? allow : NOT_FOUND
  }

  if (route === AUTH_ROUTES.logout) return list.length === 0 ? allow : NOT_FOUND

  const shape = names.includes("error") ? CALLBACK_ERROR : CALLBACK_SUCCESS
  const allowed = [...shape.required, ...shape.optional]
  if (!shape.required.every((name) => names.includes(name))) return NOT_FOUND
  return names.every((name) => allowed.includes(name)) ? allow : NOT_FOUND
}
