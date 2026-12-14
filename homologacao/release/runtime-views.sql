-- Apply after schema.sql and before runtime-role.sql.
-- The views are owned by the migration role. The application role receives
-- access to these projections only; no grants or policies are changed in auth.
create view med_security.portal_v16_auth_users with (security_barrier=true) as
select u.id,u.email,u.email_confirmed_at,u.is_anonymous,u.banned_until,
  jsonb_build_object(
    'portal_only',u.raw_app_meta_data->'portal_only',
    'portal_binding',u.raw_app_meta_data->'portal_binding'
  ) as raw_app_meta_data
from auth.users u
where u.raw_app_meta_data->'portal_only'='true'::jsonb
  and exists (
    select 1 from med_security.portal_v16_accounts a
    where a.workspace_id='119182a3-b58f-4088-ae9e-27e4fa1b1022' and a.alias=u.email
  );

create view med_security.portal_v16_owner_sessions with (security_barrier=true) as
select s.id,s.user_id,s.not_after
from auth.sessions s
where exists (
  select 1 from public.office_workspaces w
  join public.office_members m on m.workspace_id=w.id and m.user_id=w.owner_user_id
  where w.id='119182a3-b58f-4088-ae9e-27e4fa1b1022' and w.owner_user_id=s.user_id
    and m.role='admin' and m.status='active'
    and not exists(select 1 from med_security.platform_pauses p where p.workspace_id=w.id)
);

revoke all on med_security.portal_v16_auth_users,med_security.portal_v16_owner_sessions from public,anon,authenticated,service_role;
