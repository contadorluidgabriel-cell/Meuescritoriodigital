-- V15.5 foundation. No external account, invitation or active access is created.
create table public.client_portal_grants (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.office_workspaces(id),
 client_id text not null,
 user_id uuid references auth.users(id),
 email text not null,
 status text not null default 'draft' check (status in ('draft','active','revoked')),
 permissions jsonb not null default '{"finance":false,"services":false,"documents":false,"notices":false}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(workspace_id,client_id),
 check(status <> 'active' or user_id is not null)
);
create unique index client_portal_one_active_user on public.client_portal_grants(user_id) where status='active';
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
-- Do not grant mutation privileges to browser roles; service endpoint activation is a later release.
revoke all on public.client_portal_grants,public.client_portal_publications from service_role;
grant select on public.client_portal_grants,public.client_portal_publications to service_role;

-- Portal identities may not be provisioned as MED or CRM members or owners.
create function med_security.reject_portal_internal_identity() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid; target_email text;
begin
 if tg_table_name='office_workspaces' then target:=new.owner_user_id;
 else target:=new.user_id; if tg_table_name='office_members' then target_email:=lower(btrim(new.email)); end if; end if;
 if exists(select 1 from auth.users u where (u.id=target or (target_email is not null and lower(btrim(u.email))=target_email)) and u.raw_app_meta_data->'portal_only'='true'::jsonb) then
  raise exception 'Conta externa não pode integrar escritório interno' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function med_security.reject_portal_internal_identity() from public,anon,authenticated;
create trigger med155_external_member before insert or update of user_id,email on public.office_members for each row execute function med_security.reject_portal_internal_identity();
create trigger med155_external_owner before insert or update of owner_user_id on public.office_workspaces for each row execute function med_security.reject_portal_internal_identity();
create trigger med155_external_crm before insert or update of user_id on public.crm_members for each row execute function med_security.reject_portal_internal_identity();

-- Every operation verifies current user/session and owner membership on the server.
-- Only draft configuration and revocation are exposed. No activation action exists.
create function med_security.portal_draft_action(p_action text,p_workspace uuid,p_client text,p_email text,p_permissions jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); authorized boolean; grant_row public.client_portal_grants%rowtype; normalized_email text; flags jsonb;
begin
 if actor is null or p_workspace is null or p_client is null or char_length(p_client) not between 1 and 200 then raise exception 'Acesso não autorizado' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_workspace::text,154));
 select exists(select 1 from public.office_workspaces w join public.office_members m on m.workspace_id=w.id and m.user_id=w.owner_user_id join auth.users u on u.id=w.owner_user_id join auth.sessions s on s.user_id=u.id where w.id=p_workspace and w.owner_user_id=actor and m.role='admin' and m.status='active' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.raw_app_meta_data->'portal_only') is distinct from 'true'::jsonb and (u.banned_until is null or u.banned_until<now()) and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()) and not exists(select 1 from med_security.platform_pauses p where p.workspace_id=w.id)) into authorized;
 if not authorized then raise exception 'Acesso não autorizado' using errcode='42501'; end if;
 select * into grant_row from public.client_portal_grants where workspace_id=p_workspace and client_id=p_client for update;
 if p_action='get' then null;
 elsif p_action='save' then
  if grant_row.status='active' then raise exception 'Revogue o acesso antes de alterar este vínculo'; end if;
  if not exists(select 1 from public.office_workspace_snapshots s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.payload->'med_clientes')='array' then s.payload->'med_clientes' else '[]'::jsonb end) c where s.workspace_id=p_workspace and c->>'id'=p_client and c->>'status'='Ativo') then raise exception 'Cliente inexistente ou inativo'; end if;
  normalized_email:=lower(btrim(p_email));
  if normalized_email is null or char_length(normalized_email)>254 or normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'E-mail inválido'; end if;
  flags:=jsonb_build_object('finance',coalesce(p_permissions->'finance'='true'::jsonb,false),'services',coalesce(p_permissions->'services'='true'::jsonb,false),'documents',coalesce(p_permissions->'documents'='true'::jsonb,false),'notices',coalesce(p_permissions->'notices'='true'::jsonb,false));
  insert into public.client_portal_grants(workspace_id,client_id,email,status,permissions) values(p_workspace,p_client,normalized_email,'draft',flags)
  on conflict(workspace_id,client_id) do update set email=excluded.email,user_id=null,status='draft',permissions=excluded.permissions,updated_at=now()
  where public.client_portal_grants.status<>'active' returning * into grant_row;
  if not found then raise exception 'Vínculo alterado. Atualize a ficha'; end if;
 elsif p_action='revoke' then
  update public.client_portal_grants set status='revoked',permissions='{"finance":false,"services":false,"documents":false,"notices":false}'::jsonb,updated_at=now() where workspace_id=p_workspace and client_id=p_client returning * into grant_row;
 else raise exception 'Operação não permitida nesta versão' using errcode='42501'; end if;
 return jsonb_build_object('grant',case when grant_row.id is null then null else jsonb_build_object('email',grant_row.email,'status',grant_row.status,'permissions',grant_row.permissions,'updatedAt',grant_row.updated_at) end,'dataEnabled',false);
end $$;
revoke all on function med_security.portal_draft_action(text,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function med_security.portal_draft_action(text,uuid,text,text,jsonb) to authenticated;
create function public.med_portal_draft(p_action text,p_workspace uuid,p_client text,p_email text default null,p_permissions jsonb default null) returns jsonb language sql security invoker set search_path='' as $$select med_security.portal_draft_action(p_action,p_workspace,p_client,p_email,p_permissions)$$;
revoke all on function public.med_portal_draft(text,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.med_portal_draft(text,uuid,text,text,jsonb) to authenticated;
