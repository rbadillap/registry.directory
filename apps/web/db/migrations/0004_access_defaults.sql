-- Hand-written (drizzle-kit generate --custom). What the tables before this
-- need for tokens:create, profiles and the new default roles: the list of team
-- permissions, the comments, sign_in with a name and email, who sees a
-- profile, who creates and revokes tokens, and the defaults for the roles
-- that already exist.

-- ===========================================================================
-- The list of team permissions, now with tokens:create. The CHECKs that come
-- from it changed in the migration before this one.
-- ===========================================================================

create or replace function organizations.team_permissions() returns text[]
language sql immutable parallel safe
return array[
  'items:read', 'items:save', 'items:mark',
  'rules:read', 'rules:write',
  'activity:read',
  'presets:write',
  'members:manage',
  'tokens:create',
  'tokens:manage',
  'settings:write',
  'feedback:configure'
];
--> statement-breakpoint

-- ===========================================================================
-- Comments
-- ===========================================================================

comment on table organizations.users is 'One row per person who has signed in. Only the Auth0 subject; their name and email are in organizations.profiles.';
--> statement-breakpoint
comment on table organizations.profiles is 'The name and email a person''s teammates see. Written only by sign_in, from the verified ID token, on every sign-in.';
--> statement-breakpoint
comment on column organizations.profiles.user_id is 'The person.';
--> statement-breakpoint
comment on column organizations.profiles.name is 'The name Auth0 gave at the last sign-in. Null if there was none.';
--> statement-breakpoint
comment on column organizations.profiles.email is 'The email Auth0 gave at the last sign-in, only if it was verified. Null otherwise.';
--> statement-breakpoint
comment on column organizations.profiles.updated_at is 'When the name or email last changed, at a sign-in.';
--> statement-breakpoint
comment on column organizations.tokens.scopes is 'The permissions the token carries, a subset of its creator''s. Never tokens:create or tokens:manage: a token doesn''t mint tokens.';
--> statement-breakpoint

create trigger profiles_touch before update on organizations.profiles
  for each row execute function organizations.touch_updated_at();
--> statement-breakpoint

-- ===========================================================================
-- Who sees a profile: the person, and anyone who shares a team with them.
-- ===========================================================================

create function organizations.shares_team(p_other uuid)
returns boolean
language sql stable security definer set search_path = ''
return exists (
  select 1
  from organizations.members mine
  join organizations.members theirs on theirs.team_id = mine.team_id
  where mine.user_id = organizations.current_user_id() and theirs.user_id = p_other
);
--> statement-breakpoint
comment on function organizations.shares_team(uuid) is 'True when the signed-in person and the given person belong to at least one team in common.';
--> statement-breakpoint

alter table organizations.profiles enable row level security;
--> statement-breakpoint
alter table organizations.profiles force row level security;
--> statement-breakpoint
create policy "people see themselves and their teammates" on organizations.profiles
  for select using (
    user_id = organizations.current_user_id()
    or organizations.shares_team(user_id)
  );
--> statement-breakpoint

-- ===========================================================================
-- sign_in takes the name and email, and Member's defaults change: it gets
-- tokens:create and no longer activity:read.
-- ===========================================================================

drop function organizations.sign_in(text, text);
--> statement-breakpoint
create function organizations.sign_in(p_subject text, p_handle text, p_name text default null, p_email text default null)
returns table (user_id uuid, team_id uuid, handle text, team_created boolean)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_team uuid;
  v_owner uuid;
  v_member uuid;
  v_viewer uuid;
  v_name text := nullif(btrim(p_name), '');
  v_email text := nullif(btrim(p_email), '');
begin
  insert into organizations.users (auth0_subject) values (p_subject)
  on conflict (auth0_subject) do nothing;
  -- Locking the person's row makes two first sign-ins at once create one team.
  select u.id into v_user from organizations.users u where u.auth0_subject = p_subject for update;

  -- Only the person's own row, refreshed on every sign-in. A value that's too
  -- long is dropped rather than failing the sign-in.
  if length(v_name) > 200 then v_name := null; end if;
  if length(v_email) > 320 then v_email := null; end if;
  insert into organizations.profiles (user_id, name, email) values (v_user, v_name, v_email)
  -- By constraint name: user_id is also an output column of this function.
  on conflict on constraint profiles_pkey do update
    set name = excluded.name, email = excluded.email
    where (organizations.profiles.name, organizations.profiles.email)
      is distinct from (excluded.name, excluded.email);

  select m.team_id into v_team
  from organizations.members m
  where m.user_id = v_user
  order by m.created_at, m.id
  limit 1;

  if v_team is not null then
    return query select v_user, t.id, t.handle, false from organizations.teams t where t.id = v_team;
    return;
  end if;

  insert into organizations.teams (handle, created_by) values (p_handle, v_user)
  returning id into v_team;

  insert into organizations.roles (team_id, name, system, created_by)
    values (v_team, 'Owner', true, v_user) returning id into v_owner;
  insert into organizations.roles (team_id, name, system, created_by)
    values (v_team, 'Member', true, v_user) returning id into v_member;
  insert into organizations.roles (team_id, name, system, created_by)
    values (v_team, 'Viewer', true, v_user) returning id into v_viewer;

  insert into organizations.role_permissions (team_id, role_id, permission, created_by)
  select v_team, v_owner, p, v_user from unnest(organizations.team_permissions()) as p;

  insert into organizations.role_permissions (team_id, role_id, permission, created_by)
  select v_team, v_member, p, v_user
  from unnest(array['items:read', 'items:save', 'items:mark', 'rules:read', 'rules:write', 'tokens:create']) as p;

  insert into organizations.role_permissions (team_id, role_id, permission, created_by)
  values (v_team, v_viewer, 'items:read', v_user);

  insert into organizations.members (team_id, user_id, role_id, created_by)
  values (v_team, v_user, v_owner, v_user);

  return query select v_user, v_team, p_handle, true;
end
$$;
--> statement-breakpoint
comment on function organizations.sign_in(text, text, text, text) is 'Records a sign-in and refreshes the person''s name and email. The first time, creates the person''s team with the proposed handle, its Owner, Member and Viewer roles, and makes the person its Owner.';
--> statement-breakpoint

-- The roles that already exist get the same defaults. Safe while no team can
-- edit its roles yet; once one can, a change to the defaults must never
-- rewrite a team's roles.
delete from organizations.role_permissions rp
using organizations.roles r
where r.id = rp.role_id and r.system and r.name = 'Member' and rp.permission = 'activity:read';
--> statement-breakpoint
insert into organizations.role_permissions (team_id, role_id, permission, created_by)
select r.team_id, r.id, 'tokens:create', r.created_by
from organizations.roles r
where r.system and r.name in ('Owner', 'Member')
on conflict (role_id, permission) do nothing;
--> statement-breakpoint

-- ===========================================================================
-- Tokens: whoever holds tokens:create makes their own; tokens:manage still
-- sees and revokes everyone's. No token outranks its creator, and revoking is
-- one-way.
-- ===========================================================================

drop policy "token managers create tokens no stronger than themselves" on organizations.tokens;
--> statement-breakpoint
create policy "people create tokens no stronger than themselves" on organizations.tokens
  for insert with check (
    created_by = organizations.current_user_id()
    and (
      organizations.has_permission(team_id, 'tokens:create')
      or organizations.has_permission(team_id, 'tokens:manage')
    )
    and organizations.holds_all(team_id, scopes)
  );
--> statement-breakpoint
drop policy "token managers revoke their team's tokens" on organizations.tokens;
--> statement-breakpoint
create policy "creators revoke their own tokens, token managers any" on organizations.tokens
  for update using (
    created_by = organizations.current_user_id()
    or organizations.has_permission(team_id, 'tokens:manage')
  )
  with check (
    created_by = organizations.current_user_id()
    or organizations.has_permission(team_id, 'tokens:manage')
  );
--> statement-breakpoint

create function organizations.guard_token_revocation() returns trigger
language plpgsql
as $$
begin
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'A revoked token stays revoked' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
--> statement-breakpoint
comment on function organizations.guard_token_revocation() is 'Lets revoked_at go from null to a time, never back or to another time.';
--> statement-breakpoint
create trigger tokens_revocation before update on organizations.tokens
  for each row execute function organizations.guard_token_revocation();
--> statement-breakpoint

-- ===========================================================================
-- Grants. app_user only reads profiles; sign_in writes them.
-- ===========================================================================

revoke all on function
  organizations.shares_team(uuid),
  organizations.sign_in(text, text, text, text),
  organizations.guard_token_revocation()
from public;
--> statement-breakpoint
grant select on organizations.profiles to app_user;
--> statement-breakpoint
grant execute on function
  organizations.shares_team(uuid),
  organizations.sign_in(text, text, text, text)
to app_user;
