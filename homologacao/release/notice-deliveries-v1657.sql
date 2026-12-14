-- Additive, private table. Older releases cannot expose draft or scheduled notices.
create table med_security.portal_v16_notice_deliveries (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null,
 client_id text not null,
 document_key text not null check (document_key ~ '^[0-9]{11}$|^[0-9]{14}$'),
 source_id text not null check (source_id ~ '^notice-v1:[a-f0-9-]{36}$'),
 title text not null check (length(title) between 1 and 120),
 body text not null check (length(body) <= 10000),
 created_at timestamptz not null default now(),
 unique(workspace_id,client_id,source_id),
 foreign key(workspace_id,client_id) references med_security.portal_v16_accounts(workspace_id,client_id)
);
create index portal_v16_notice_group_idx on med_security.portal_v16_notice_deliveries(workspace_id,source_id);
alter table med_security.portal_v16_notice_deliveries enable row level security;
revoke all on med_security.portal_v16_notice_deliveries from public,anon,authenticated,service_role;
grant select,insert,update on med_security.portal_v16_notice_deliveries to med_portal_runtime;
create policy med_portal_notice_scope on med_security.portal_v16_notice_deliveries to med_portal_runtime
 using (workspace_id='119182a3-b58f-4088-ae9e-27e4fa1b1022'::uuid)
 with check (workspace_id='119182a3-b58f-4088-ae9e-27e4fa1b1022'::uuid);
