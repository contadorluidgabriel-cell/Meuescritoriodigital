-- Review and apply only after homologacao/schema.sql and runtime-views.sql, using an authorized
-- migration. The role is initially unable to log in. Provision login and the
-- password separately through the approved secret-management procedure.
create role med_portal_runtime nologin nosuperuser nocreatedb nocreaterole nobypassrls;
grant usage on schema public,med_security to med_portal_runtime;
grant select on med_security.portal_v16_auth_users,med_security.portal_v16_owner_sessions to med_portal_runtime;
grant select on public.office_workspaces,public.office_members,public.office_workspace_snapshots,med_security.platform_pauses to med_portal_runtime;
grant select,insert on med_security.portal_office_links to med_portal_runtime;
grant select,insert,update on med_security.portal_password_accounts to med_portal_runtime;
grant select,insert,update on med_security.portal_v16_accounts,med_security.portal_v16_requests to med_portal_runtime;
grant select,insert,update,delete on med_security.portal_v16_sessions,med_security.portal_v16_attempts,med_security.portal_v16_publications to med_portal_runtime;
grant insert on med_security.portal_v16_events to med_portal_runtime;

do $$
declare
  relation text;
  scope_column text;
  office uuid := '119182a3-b58f-4088-ae9e-27e4fa1b1022';
begin
  foreach relation in array array['public.office_workspaces','public.office_members','public.office_workspace_snapshots',
    'med_security.platform_pauses','med_security.portal_office_links','med_security.portal_password_accounts',
    'med_security.portal_v16_accounts','med_security.portal_v16_requests','med_security.portal_v16_sessions',
    'med_security.portal_v16_publications'] loop
    scope_column := case when relation='public.office_workspaces' then 'id' else 'workspace_id' end;
    execute format('create policy med_portal_runtime_scope on %s to med_portal_runtime using (%I=%L) with check (%I=%L)',
      relation,scope_column,office,scope_column,office);
  end loop;
end $$;
create policy med_portal_runtime_events on med_security.portal_v16_events for insert to med_portal_runtime
  with check (workspace_id='119182a3-b58f-4088-ae9e-27e4fa1b1022');
create policy med_portal_runtime_rate on med_security.portal_v16_attempts to med_portal_runtime using (true) with check (true);
