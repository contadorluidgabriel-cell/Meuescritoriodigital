-- Apply only after the existing V15.6.1 tables. No accounts are activated by DDL.
create table med_security.portal_v16_accounts (
  workspace_id uuid not null,
  client_id text not null,
  alias text not null unique,
  user_id uuid unique references auth.users(id) on delete restrict,
  document_key text not null,
  permissions jsonb not null,
  state text not null check (state in ('pending','active','revoked')),
  claim_hash text,
  claim_until timestamptz,
  primary key (workspace_id, client_id),
  foreign key (workspace_id, client_id) references med_security.portal_password_accounts(workspace_id,client_id)
);
create unique index portal_v16_unique_live_doc on med_security.portal_v16_accounts(workspace_id,document_key)
  where state <> 'revoked';

create table med_security.portal_v16_sessions (
  token_hash text primary key,
  workspace_id uuid not null,
  client_id text not null,
  until_at timestamptz not null,
  foreign key (workspace_id,client_id) references med_security.portal_v16_accounts(workspace_id,client_id)
);
create index portal_v16_sessions_account on med_security.portal_v16_sessions(workspace_id,client_id);

create table med_security.portal_v16_attempts (
  attempt_key text primary key,
  window_start timestamptz not null,
  attempts integer not null
);

create table med_security.portal_v16_publications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  client_id text not null,
  kind text not null check (kind in ('services','agenda','notices','documents')),
  source_id text not null,
  title text not null,
  body text not null default '',
  unique (workspace_id,client_id,kind,source_id),
  foreign key (workspace_id,client_id) references med_security.portal_v16_accounts(workspace_id,client_id)
);

create table med_security.portal_v16_requests (
  id uuid primary key,
  workspace_id uuid not null,
  client_id text not null,
  category text not null,
  title text not null,
  body text not null,
  status text not null default 'Pendente' check (status in ('Pendente','Em andamento','Concluída','Cancelada')),
  created_at timestamptz not null default now(),
  foreign key (workspace_id,client_id) references med_security.portal_v16_accounts(workspace_id,client_id)
);

create table med_security.portal_v16_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  client_id text not null,
  actor_user_id uuid,
  event text not null check (event in ('issue','recover','activate','permissions','revoke','publish','unpublish','request-status')),
  created_at timestamptz not null default now()
);

alter table med_security.portal_v16_accounts enable row level security;
alter table med_security.portal_v16_sessions enable row level security;
alter table med_security.portal_v16_attempts enable row level security;
alter table med_security.portal_v16_publications enable row level security;
alter table med_security.portal_v16_requests enable row level security;
alter table med_security.portal_v16_events enable row level security;

revoke all on med_security.portal_v16_accounts, med_security.portal_v16_sessions, med_security.portal_v16_attempts,
  med_security.portal_v16_publications, med_security.portal_v16_requests, med_security.portal_v16_events
from public, anon, authenticated, service_role;

-- The preparation RPC remains available for pre-existing MED sessions. A legacy
-- revocation or document change must also terminate a V16 account permanently.
create function med_security.portal_v16_legacy_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='revoked' or new.document_key is distinct from old.document_key then
    update med_security.portal_v16_accounts set state='revoked',claim_hash=null,claim_until=null
      where workspace_id=new.workspace_id and client_id=new.client_id;
    delete from med_security.portal_v16_sessions where workspace_id=new.workspace_id and client_id=new.client_id;
  end if;
  return new;
end
$$;
revoke all on function med_security.portal_v16_legacy_change() from public,anon,authenticated,service_role;
create trigger portal_v16_legacy_change after update of status,document_key on med_security.portal_password_accounts
for each row execute function med_security.portal_v16_legacy_change();
