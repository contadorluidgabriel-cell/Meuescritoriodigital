-- Apply only to the dedicated local runtime role. The role can see the owner
-- session or a reserved portal alias for the single authorized workspace.
create policy med_portal_local_users on auth.users for select to med_portal_local
using (
  exists (
    select 1 from public.office_workspaces w
    where w.id='119182a3-b58f-4088-ae9e-27e4fa1b1022' and w.owner_user_id=users.id
  ) or exists (
    select 1 from med_security.portal_v16_accounts a
    where a.workspace_id='119182a3-b58f-4088-ae9e-27e4fa1b1022' and a.alias=users.email
  )
);

create policy med_portal_local_owner_sessions on auth.sessions for select to med_portal_local
using (exists (
  select 1 from public.office_workspaces w
  where w.id='119182a3-b58f-4088-ae9e-27e4fa1b1022' and w.owner_user_id=sessions.user_id
));
