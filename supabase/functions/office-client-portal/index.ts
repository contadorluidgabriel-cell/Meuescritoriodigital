import {createClient} from 'npm:@supabase/supabase-js@2.112.4'
import {canReadPortal,portalProjection} from './projection.js'
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const respond=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers})
// Kill switch deliberately defaults to closed; do not enable until isolated auth audit is approved.
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return respond({error:'Método não permitido.'},405)
 if(Deno.env.get('CLIENT_PORTAL_ENABLED')!=='true')return respond({error:'Portal em preparação. Nenhum acesso externo habilitado.'},503)
 try{
  const service=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
  const token=(req.headers.get('Authorization')||'').match(/^Bearer (.+)$/i)?.[1];if(!token)return respond({error:'Acesso não autorizado.'},401)
  const {data:{user},error}=await service.auth.getUser(token)
  if(error||!user||user.app_metadata?.portal_only!==true||!user.email_confirmed_at)return respond({error:'Acesso não autorizado.'},403)
  // No workspace or client ID from the request is trusted. Exactly one active grant for this verified identity.
  const {data:grant,error:ge}=await service.from('client_portal_grants').select('workspace_id,client_id,user_id,email,status,permissions').eq('user_id',user.id).eq('status','active').maybeSingle()
  if(ge||!grant)return respond({error:'Acesso não autorizado.'},403)
  const {data:snapshot,error:se}=await service.from('office_workspace_snapshots').select('payload').eq('workspace_id',grant.workspace_id).single()
  const payload=snapshot?.payload||{}
  const client=(Array.isArray(payload.med_clientes)?payload.med_clientes:[]).find((c:any)=>String(c.id)===grant.client_id)
  if(se||!canReadPortal(grant,user,client,true))return respond({error:'Acesso não autorizado.'},403)
  const {data:publications,error:pe}=await service.from('client_portal_publications').select('id,client_id,kind,source_id,title,body,url,published').eq('workspace_id',grant.workspace_id).eq('client_id',grant.client_id).eq('published',true)
  if(pe)return respond({error:'Não foi possível consultar o portal.'},503)
  // Recheck grant just before responding, including permissions and revocation.
  const {data:current,error:ce}=await service.from('client_portal_grants').select('workspace_id,client_id,user_id,email,status,permissions').eq('user_id',user.id).eq('status','active').maybeSingle()
  if(ce||!current||current.workspace_id!==grant.workspace_id||!canReadPortal(current,user,client,true))return respond({error:'Acesso não autorizado.'},403)
  return respond(portalProjection({client,grant:current,charges:payload.med_financeiro,processes:payload.med_processos,publications}))
 }catch{return respond({error:'Não foi possível consultar o portal.'},503)}
})
