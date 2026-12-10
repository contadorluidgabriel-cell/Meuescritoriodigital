-- REVIEW ONLY. Do not apply in production before isolated regression tests.
-- Server-side defense in depth for account classes. No grants, accounts or real data created.
begin;
create schema if not exists portal_security;
revoke all on schema portal_security from public,anon,authenticated;
create or replace function portal_security.reject_external_identity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare external_id uuid;
declare external_email text;
begin
 if tg_table_name='office_workspaces' then external_id:=new.owner_user_id;
 else external_id:=new.user_id;
  if tg_table_name='office_members' then external_email:=lower(trim(new.email)); end if;
 end if;
 if exists(select 1 from auth.users u where (u.id=external_id or (external_email is not null and lower(trim(u.email))=external_email)) and u.raw_app_meta_data->'portal_only'='true'::jsonb) then
  raise exception using errcode='42501',message='External identity cannot enter internal workspace';
 end if;
 return new;
end $$;
revoke all on function portal_security.reject_external_identity() from public,anon,authenticated;
-- service_role has no SELECT on auth.users (verified). The narrowly scoped trigger is owned by postgres, in an unexposed schema, with fixed search_path and no public EXECUTE; it only denies writes, returns no identity data, and does not broaden service_role privileges.
alter function portal_security.reject_external_identity() owner to postgres;
create trigger portal_guard_office_members before insert or update of user_id,email on public.office_members for each row execute function portal_security.reject_external_identity();
create trigger portal_guard_office_owners before insert or update of owner_user_id on public.office_workspaces for each row execute function portal_security.reject_external_identity();
create trigger portal_guard_crm_members before insert or update of user_id on public.crm_members for each row execute function portal_security.reject_external_identity();
-- Legacy direct access must also deny portal identity, even if it owns the row.
create policy portal_deny_legacy_snapshot on public.office_snapshots as restrictive for all to authenticated using ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb) with check ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb);
create policy portal_deny_push_preferences on public.office_push_preferences as restrictive for all to authenticated using ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb) with check ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb);
create policy portal_deny_push_subscriptions on public.office_push_subscriptions as restrictive for all to authenticated using ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb) with check ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb);
create policy portal_deny_push_delivery on public.office_push_delivery_log as restrictive for all to authenticated using ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb) with check ((auth.jwt()->'app_metadata'->'portal_only') is distinct from 'true'::jsonb);
commit;
