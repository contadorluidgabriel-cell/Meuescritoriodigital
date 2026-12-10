-- Restrição V15.6: apenas o escritório Contador Luid Gabriel. Mantém todas as verificações existentes.
CREATE OR REPLACE FUNCTION med_security.portal_draft_action(p_action text, p_workspace uuid, p_client text, p_email text, p_permissions jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); authorized boolean; grant_row public.client_portal_grants%rowtype; normalized_email text; flags jsonb;
begin
 if p_workspace is distinct from '119182a3-b58f-4088-ae9e-27e4fa1b1022'::uuid then raise exception 'Portal indisponível para este escritório' using errcode='42501'; end if;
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
end $function$;
