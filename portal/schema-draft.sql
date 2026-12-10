-- Review before applying. No grants or users created by this script.
begin;
create table public.client_portal_grants (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.office_workspaces(id),
 client_id text not null,
 user_id uuid references auth.users(id) on delete restrict,
 email text not null,
 status text not null default 'draft' check (status in ('draft','active','revoked')),
 permissions jsonb not null default '{"finance":false,"services":false,"documents":false,"notices":false}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(workspace_id,client_id),
 check(status <> 'active' or user_id is not null)
);
create index client_portal_active_user on public.client_portal_grants(user_id) where status='active';
create table public.client_portal_publications (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.office_workspaces(id),
 client_id text not null,
 kind text not null check(kind in ('service','document','notice')),
 source_id text,
 title text not null,
 body text not null default '',
 url text not null default '',
 published boolean not null default false,
 created_at timestamptz not null default now(),
 foreign key(workspace_id,client_id) references public.client_portal_grants(workspace_id,client_id)
);
alter table public.client_portal_grants enable row level security;
alter table public.client_portal_publications enable row level security;
revoke all on public.client_portal_grants,public.client_portal_publications from public,anon,authenticated;
grant select,insert,update,delete on public.client_portal_grants,public.client_portal_publications to service_role;
commit;
