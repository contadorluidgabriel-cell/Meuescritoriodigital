-- V15.4 platform administration: metadata only, no accounting payload access.
create table med_security.platform_admins(user_id uuid primary key references auth.users(id) on delete cascade);
create table med_security.platform_pauses(workspace_id uuid primary key references public.office_workspaces(id) on delete cascade, member_id uuid not null, paused_at timestamptz not null default now());
create table med_security.platform_events(id uuid primary key default gen_random_uuid(),actor_id uuid not null,workspace_id uuid not null,action text not null check(action in ('create','suspend','resume')),occurred_at timestamptz not null default now());
alter table med_security.platform_admins enable row level security;
alter table med_security.platform_pauses enable row level security;
alter table med_security.platform_events enable row level security;
revoke all on med_security.platform_admins,med_security.platform_pauses,med_security.platform_events from public,anon,authenticated;
-- Explicit bootstrap of the confirmed existing principal. No email-based authorization at runtime.
do $$ declare principal uuid; begin
 select u.id into strict principal from auth.users u join public.office_workspaces w on w.owner_user_id=u.id join public.office_members m on m.workspace_id=w.id and m.user_id=u.id and m.role='admin' and m.status='active' where lower(u.email)='contadorluidgabriel@gmail.com' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false);
 insert into med_security.platform_admins values(principal);
end $$;
create function med_security.guard_paused_workspace() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.workspace_id::text,154));
 if exists(select 1 from med_security.platform_pauses p where p.workspace_id=new.workspace_id) then
   if tg_table_name='office_members' then
     if new.status in ('active','invited') then raise exception 'Escritório suspenso' using errcode='42501'; end if;
   else raise exception 'Escritório suspenso' using errcode='42501';
   end if;
 end if;
 return new;
end $$;
revoke all on function med_security.guard_paused_workspace() from public,anon,authenticated;
create trigger med154_pause_members before insert or update on public.office_members for each row execute function med_security.guard_paused_workspace();
create trigger med154_pause_snapshot before insert or update on public.office_workspace_snapshots for each row execute function med_security.guard_paused_workspace();
create function med_security.platform_action(p_action text,p_email text,p_name text,p_workspace uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target_id uuid; target_email text; wid uuid; member_id uuid; target_workspace record; authorized boolean;
begin
 select exists(select 1 from med_security.platform_admins a join auth.users u on u.id=a.user_id join auth.sessions s on s.user_id=u.id where a.user_id=actor and s.id::text=(auth.jwt()->>'session_id') and (s.not_after is null or s.not_after>now()) and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.raw_app_meta_data->'portal_only') is distinct from 'true'::jsonb and (u.banned_until is null or u.banned_until<now()) and med_security.has_active_med_access(true)) into authorized;
 if p_action='status' then return jsonb_build_object('authorized',authorized); end if;
 if not authorized then raise exception 'Acesso administrativo negado' using errcode='42501'; end if;
 if p_action='list' then
  return jsonb_build_object('offices',coalesce((select jsonb_agg(x order by x->>'name') from (select jsonb_build_object('id',w.id,'name',w.name,'email',u.email,'status',case when p.workspace_id is not null then 'suspended' when exists(select 1 from public.office_members m where m.workspace_id=w.id and m.user_id=w.owner_user_id and m.status='active' and m.role='admin') then 'active' else 'inactive' end,'memberCount',(select count(*) from public.office_members m where m.workspace_id=w.id),'canSuspend',w.owner_user_id<>actor and not exists(select 1 from med_security.platform_admins a where a.user_id=w.owner_user_id) and (select count(*) from public.office_members m where m.workspace_id=w.id)=1 and not exists(select 1 from public.office_members m where m.user_id=w.owner_user_id and m.workspace_id<>w.id) and not exists(select 1 from public.crm_members c where c.user_id=w.owner_user_id and c.active)) x from public.office_workspaces w join auth.users u on u.id=w.owner_user_id left join med_security.platform_pauses p on p.workspace_id=w.id order by w.created_at desc limit 100) q),'[]'::jsonb),'events',coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('action',e.action,'office',w.name,'at',e.occurred_at) x from med_security.platform_events e join public.office_workspaces w on w.id=e.workspace_id order by e.occurred_at desc limit 30) q),'[]'::jsonb));
 elsif p_action='create' then
  if p_name is null or char_length(btrim(p_name)) not between 2 and 120 or p_email is null or char_length(p_email)>254 then raise exception 'Informe nome e e-mail válidos'; end if;
  select u.id,u.email into target_id,target_email from auth.users u where lower(u.email)=lower(btrim(p_email)) and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.raw_app_meta_data->'portal_only') is distinct from 'true'::jsonb and (u.banned_until is null or u.banned_until<now()) for update;
  if target_id is null then raise exception 'O responsável deve ter uma conta confirmada no MED'; end if;
  if exists(select 1 from public.office_workspaces where owner_user_id=target_id) or exists(select 1 from public.office_members where user_id=target_id or lower(email)=lower(target_email)) or exists(select 1 from public.office_snapshots where user_id=target_id) or exists(select 1 from public.crm_members where user_id=target_id) then raise exception 'Conta já vinculada ou com dados anteriores'; end if;
  insert into public.office_workspaces(name,owner_user_id) values(btrim(p_name),target_id) returning id into wid;
  insert into public.office_members(workspace_id,user_id,email,display_name,role,status,permissions,joined_at) values(wid,target_id,lower(target_email),btrim(p_name),'admin','active','{}'::jsonb,now());
  insert into public.office_workspace_snapshots(workspace_id,payload,version,app_version,updated_by) values(wid,'{}'::jsonb,1,'15.4',target_id);
 elsif p_action in ('suspend','resume') then
  if p_workspace is null then raise exception 'Escritório obrigatório'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_workspace::text,154));
  select * into target_workspace from public.office_workspaces where id=p_workspace for update;
  if not found or target_workspace.owner_user_id=actor or exists(select 1 from med_security.platform_admins a where a.user_id=target_workspace.owner_user_id) then raise exception 'Escritório protegido' using errcode='42501'; end if;
  wid:=p_workspace;
  if (select count(*) from public.office_members m where m.workspace_id=wid)<>1 or exists(select 1 from public.office_members m where m.user_id=target_workspace.owner_user_id and m.workspace_id<>wid) or exists(select 1 from public.crm_members c where c.user_id=target_workspace.owner_user_id and c.active) then raise exception 'Suspensão automática disponível apenas para escritório independente sem equipe ou CRM vinculado'; end if;
  if p_action='suspend' then
    select m.id into member_id from public.office_members m where m.workspace_id=wid and m.user_id=target_workspace.owner_user_id and m.role='admin' and m.status='active' for update;
    if member_id is null then raise exception 'Proprietário não está ativo'; end if;
    insert into med_security.platform_pauses(workspace_id,member_id) values(wid,member_id);
    update public.office_members set status='disabled',updated_at=now() where id=member_id;
  else
    select p.member_id into member_id from med_security.platform_pauses p where p.workspace_id=wid;
    if member_id is null then raise exception 'Escritório não foi suspenso por este painel'; end if;
    if not exists(select 1 from public.office_members m where m.id=member_id and m.workspace_id=wid and m.user_id=target_workspace.owner_user_id and m.status='disabled' and m.role='admin') then raise exception 'Vínculo mudou; revisão manual necessária'; end if;
    delete from med_security.platform_pauses where workspace_id=wid;
    update public.office_members set status='active',updated_at=now() where id=member_id;
  end if;
 else raise exception 'Operação inválida'; end if;
 insert into med_security.platform_events(actor_id,workspace_id,action) values(actor,wid,p_action);
 return jsonb_build_object('ok',true,'workspace_id',wid);
end $$;
alter function med_security.platform_action(text,text,text,uuid) owner to postgres;
revoke all on function med_security.platform_action(text,text,text,uuid) from public,anon,authenticated;
grant execute on function med_security.platform_action(text,text,text,uuid) to authenticated;
create function public.med_platform_admin(p_action text,p_email text default null,p_name text default null,p_workspace uuid default null) returns jsonb language sql security invoker set search_path='' as $$select med_security.platform_action(p_action,p_email,p_name,p_workspace)$$;
revoke all on function public.med_platform_admin(text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.med_platform_admin(text,text,text,uuid) to authenticated;
