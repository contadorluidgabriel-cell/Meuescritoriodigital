-- Additive, optional Portal push feature. Apply only after explicit release approval.
begin;
create table med_security.portal_v16_push_devices (
 endpoint text primary key check (length(endpoint) between 30 and 2048),
 workspace_id uuid not null,
 client_id text not null,
 document_key text not null,
 user_id uuid not null,
 expires_at timestamptz not null,
 foreign key (workspace_id,client_id) references med_security.portal_v16_accounts(workspace_id,client_id) on delete cascade
);
create index portal_v16_push_devices_account on med_security.portal_v16_push_devices(workspace_id,client_id,expires_at);
alter table med_security.portal_v16_push_devices enable row level security;
revoke all on med_security.portal_v16_push_devices from public,anon,authenticated,service_role;
grant select,insert,update,delete on med_security.portal_v16_push_devices to med_portal_runtime;
create policy portal_v16_push_runtime on med_security.portal_v16_push_devices for all to med_portal_runtime using (true) with check (true);
commit;
