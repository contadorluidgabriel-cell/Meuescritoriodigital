-- V15.6.1 — preparation only. No password, auth account, external session or external read.
create table med_security.portal_office_links (
 workspace_id uuid primary key references public.office_workspaces(id),
 scope_id uuid not null unique default gen_random_uuid(),
 created_at timestamptz not null default now()
);
create table med_security.portal_password_accounts (
 workspace_id uuid not null references med_security.portal_office_links(workspace_id),
 client_id text not null check(char_length(client_id) between 1 and 200),
 document_key text not null check(document_key~'^([0-9]{11}|[A-Z0-9]{12}[0-9]{2})$'),
 status text not null default 'prepared' check(status in ('prepared','revoked')),
 permissions jsonb not null default '{"finance":false,"services":false,"documents":false,"notices":false}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(workspace_id,client_id)
);
create unique index med156_unique_login_per_office on med_security.portal_password_accounts(workspace_id,document_key) where status='prepared';
create table med_security.portal_access_events(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.office_workspaces(id),
 client_id text not null,
 actor_user_id uuid not null references auth.users(id),
 event text not null check(event in ('prepare','revoke','preview')),
 created_at timestamptz not null default now()
);
alter table med_security.portal_office_links enable row level security;
alter table med_security.portal_password_accounts enable row level security;
alter table med_security.portal_access_events enable row level security;
revoke all on med_security.portal_office_links,med_security.portal_password_accounts,med_security.portal_access_events from public,anon,authenticated,service_role;

create function med_security.portal_document_key(p_value text) returns text language sql immutable set search_path='' as $$
 select case when upper(regexp_replace(coalesce(p_value,''),'[. /-]','','g')) ~ '^([0-9]{11}|[A-Z0-9]{12}[0-9]{2})$'
 then upper(regexp_replace(p_value,'[. /-]','','g')) else null end
$$;
revoke all on function med_security.portal_document_key(text) from public,anon,authenticated;

create function med_security.portal_money_scalar(v jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v) in ('number','string') and (v#>>'{}')~'^[0-9]{1,12}(\.[0-9]{1,6})?$' then to_jsonb((v#>>'{}')::numeric) else '0'::jsonb end
$$;
revoke all on function med_security.portal_money_scalar(jsonb) from public,anon,authenticated;

create function med_security.portal_v156_owner(p_action text,p_workspace uuid,p_client text,p_permissions jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare 
 actor uuid:=auth.uid(); old_config jsonb; account med_security.portal_password_accounts%rowtype;
 scope uuid; client jsonb; payload jsonb; doc text; duplicate_count int; flags jsonb;
 result jsonb; financial jsonb:='[]'::jsonb; services jsonb:='[]'::jsonb; notices jsonb:='[]'::jsonb; summary jsonb;
begin
 if p_workspace is distinct from '119182a3-b58f-4088-ae9e-27e4fa1b1022'::uuid then raise exception 'Portal indisponível para este escritório' using errcode='42501'; end if;
 -- V15.5 already verifies current confirmed owner, active membership, session, pause and workspace.
 old_config:=med_security.portal_draft_action('get',p_workspace,case when p_action='list' then '@portal-list' else p_client end,null,null);
 select scope_id into scope from med_security.portal_office_links where workspace_id=p_workspace;
 if p_action='list' then
  select coalesce(jsonb_agg(jsonb_build_object('clientId',a.client_id,'document',a.document_key,'status',a.status,'updatedAt',a.updated_at) order by a.updated_at desc),'[]'::jsonb)
  into result from med_security.portal_password_accounts a where a.workspace_id=p_workspace;
  return jsonb_build_object('accounts',result,'scope',scope,'authEnabled',false,'dataEnabled',false);
 end if;
 select * into account from med_security.portal_password_accounts where workspace_id=p_workspace and client_id=p_client for update;
 if p_action='revoke' then
  update med_security.portal_password_accounts set status='revoked',permissions='{"finance":false,"services":false,"documents":false,"notices":false}',updated_at=now()
  where workspace_id=p_workspace and client_id=p_client returning * into account;
  if found then insert into med_security.portal_access_events(workspace_id,client_id,actor_user_id,event) values(p_workspace,p_client,actor,'revoke'); end if;
 elsif p_action in ('prepare','preview','get') then
  select s.payload into payload from public.office_workspace_snapshots s where s.workspace_id=p_workspace;
  select c into client from jsonb_array_elements(case when jsonb_typeof(payload->'med_clientes')='array' then payload->'med_clientes' else '[]'::jsonb end) c where c->>'id'=p_client and c->>'status'='Ativo' limit 1;
  doc:=med_security.portal_document_key(coalesce(client->>'documento',client->>'cnpj',client->>'cpf'));
  if doc is not null and ((client->>'tipo'='PF' and char_length(doc)<>11) or (client->>'tipo'='PJ' and char_length(doc)<>14)) then doc:=null; end if;
  select count(*) into duplicate_count from jsonb_array_elements(case when jsonb_typeof(payload->'med_clientes')='array' then payload->'med_clientes' else '[]'::jsonb end) c
  where doc is not null and med_security.portal_document_key(coalesce(c->>'documento',c->>'cnpj',c->>'cpf'))=doc;
  if p_action<>'get' and (client is null or doc is null or duplicate_count<>1) then raise exception 'Cliente inativo, documento ausente ou duplicado'; end if;
  if p_action='prepare' then
   flags:=jsonb_build_object('finance',coalesce(p_permissions->'finance'='true'::jsonb,false),'services',coalesce(p_permissions->'services'='true'::jsonb,false),'documents',coalesce(p_permissions->'documents'='true'::jsonb,false),'notices',coalesce(p_permissions->'notices'='true'::jsonb,false));
   insert into med_security.portal_office_links(workspace_id) values(p_workspace) on conflict(workspace_id) do nothing;
   select scope_id into scope from med_security.portal_office_links where workspace_id=p_workspace;
   insert into med_security.portal_password_accounts(workspace_id,client_id,document_key,status,permissions) values(p_workspace,p_client,doc,'prepared',flags)
   on conflict(workspace_id,client_id) do update set document_key=excluded.document_key,status='prepared',permissions=excluded.permissions,updated_at=now()
   returning * into account;
   insert into med_security.portal_access_events(workspace_id,client_id,actor_user_id,event) values(p_workspace,p_client,actor,'prepare');
  elsif p_action='preview' then
   if account.status is distinct from 'prepared' or account.document_key is distinct from doc then raise exception 'Prepare o vínculo antes de visualizar'; end if;
   flags:=account.permissions;
   -- Return only explicitly approved fields. No raw snapshot, internal task, notes, partner data, bank account, or document URL.
   if flags->'finance'='true'::jsonb then
    select coalesce(jsonb_agg(jsonb_build_object('id',left(c->>'id',200),'clienteId',p_client,'valor',med_security.portal_money_scalar(c->'valor'),'status',left(c->>'status',40),'competencia',left(c->>'competencia',7),'vencimento',left(c->>'vencimento',10),'recebidoEm',left(c->>'recebidoEm',10),
     'pagamentos',(select coalesce(jsonb_agg(jsonb_build_object('data',left(coalesce(p->>'data',p->>'recebidoEm'),10),'valorRecebido',med_security.portal_money_scalar(coalesce(p->'valorRecebido',p->'valor')),'desconto',med_security.portal_money_scalar(p->'desconto'),'acrescimo',med_security.portal_money_scalar(p->'acrescimo'))),'[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(c->'pagamentos')='array' then c->'pagamentos' else '[]'::jsonb end) p where jsonb_typeof(p)='object'))),'[]'::jsonb)
    into financial from jsonb_array_elements(case when jsonb_typeof(payload->'med_financeiro')='array' then payload->'med_financeiro' else '[]'::jsonb end) c
    where coalesce(c->>'clienteId',c->>'clientId')=p_client and jsonb_typeof(c)='object';
   end if;
   if flags->'services'='true'::jsonb then
    select coalesce(jsonb_agg(jsonb_build_object('id',left(p->>'id',200),'clientId',p_client,'status',left(p->>'status',40),'etapas',(select coalesce(jsonb_agg(jsonb_build_object('ativa',case when e->'ativa'='false'::jsonb then false else true end,'status',left(e->>'status',40))),'[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(p->'etapas')='array' then p->'etapas' else '[]'::jsonb end) e where jsonb_typeof(e)='object'))),'[]'::jsonb)
    into services from jsonb_array_elements(case when jsonb_typeof(payload->'med_processos')='array' then payload->'med_processos' else '[]'::jsonb end) p where p->>'clientId'=p_client and exists(select 1 from public.client_portal_publications pub where pub.workspace_id=p_workspace and pub.client_id=p_client and pub.published and pub.kind='service' and pub.source_id=p->>'id');
   end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'client_id',p_client,'kind',p.kind,'source_id',p.source_id,'title',left(p.title,250),'body',left(p.body,2000),'published',true)),'[]'::jsonb) into notices from public.client_portal_publications p where p.workspace_id=p_workspace and p.client_id=p_client and p.published and ((p.kind='service' and flags->'services'='true'::jsonb) or (p.kind='notice' and flags->'notices'='true'::jsonb));
   summary:=jsonb_build_object('client',jsonb_build_object('id',p_client,'razao',left(coalesce(nullif(client->>'razao',''),nullif(client->>'nome',''),nullif(client->>'fantasia',''),'Cliente'),250)),'grant',jsonb_build_object('permissions',flags),'charges',financial,'processes',services,'publications',notices);
   insert into med_security.portal_access_events(workspace_id,client_id,actor_user_id,event) values(p_workspace,p_client,actor,'preview');
  end if;
 else raise exception 'Operação indisponível nesta versão' using errcode='42501'; end if;
 return jsonb_build_object('account',case when account.client_id is null then null else jsonb_build_object('document',account.document_key,'status',account.status,'permissions',account.permissions,'updatedAt',account.updated_at) end,'scope',scope,'document',doc,'eligible',coalesce(client is not null and doc is not null and duplicate_count=1,false),'legacyDraft',case when account.client_id is null then old_config->'grant'->'permissions' else null end,'preview',summary,'authEnabled',false,'dataEnabled',false);
end $$;
revoke all on function med_security.portal_v156_owner(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function med_security.portal_v156_owner(text,uuid,text,jsonb) to authenticated;
create function public.med_portal_v156(p_action text,p_workspace uuid,p_client text default null,p_permissions jsonb default null) returns jsonb
language sql security invoker set search_path='' as $$select med_security.portal_v156_owner(p_action,p_workspace,p_client,p_permissions)$$;
revoke all on function public.med_portal_v156(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.med_portal_v156(text,uuid,text,jsonb) to authenticated;
