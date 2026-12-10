-- MED V15.4: fail closed on revocation for browser-accessible legacy and push tables.
create schema med_security;
revoke all on schema med_security from public, anon, authenticated;
grant usage on schema med_security to authenticated;
-- A narrowly scoped boolean check of the caller only, in a non-public schema.
create function med_security.has_active_med_access(owner_only boolean)
returns boolean language sql stable security definer set search_path = ''
as $function$
 select exists (
  select 1 from public.office_members m
  join public.office_workspaces w on w.id=m.workspace_id
  join auth.users u on u.id=m.user_id
  where m.user_id=(select auth.uid()) and m.status='active'
  and not coalesce(u.is_anonymous,false)
  and (u.raw_app_meta_data->'portal_only') is distinct from 'true'::jsonb
  and (not owner_only or (m.role='admin' and w.owner_user_id=m.user_id))
 );
$function$;
alter function med_security.has_active_med_access(boolean) owner to postgres;
revoke all on function med_security.has_active_med_access(boolean) from public, anon, authenticated;
grant execute on function med_security.has_active_med_access(boolean) to authenticated;
-- Existing permissive own-row policies remain required; these restrictions are ANDed.
create policy med_v154_active_owner on public.office_snapshots as restrictive for all to authenticated
using ((select med_security.has_active_med_access(true))) with check ((select med_security.has_active_med_access(true)));
create policy med_v154_active_membership on public.office_push_preferences as restrictive for all to authenticated using ((select med_security.has_active_med_access(false))) with check ((select med_security.has_active_med_access(false)));
create policy med_v154_active_membership on public.office_push_subscriptions as restrictive for all to authenticated using ((select med_security.has_active_med_access(false))) with check ((select med_security.has_active_med_access(false)));
create policy med_v154_active_membership on public.office_push_delivery_log as restrictive for all to authenticated using ((select med_security.has_active_med_access(false))) with check ((select med_security.has_active_med_access(false)));
