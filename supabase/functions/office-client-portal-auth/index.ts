import {createClient} from 'npm:@supabase/supabase-js@2.112.4'
import {matchesGrant,publicGrant,isPortalUser} from '../office-client-portal/access.mjs'
const origin='https://portal-cliente-luid-gabriel.vercel.app'
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({error:'Método não permitido'},405)
 // Separate gate for account access; real portal projection remains independently disabled.
 if(Deno.env.get('CLIENT_PORTAL_AUTH_ENABLED')!=='true')return reply({error:'Acesso ainda não liberado.'},503)
 try{
  const token=(req.headers.get('Authorization')||'').match(/^Bearer ([^\\s]+)$/i)?.[1]
  if(!token)return reply({error:'Sessão inválida.'},401)
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:{user},error}=await db.auth.getUser(token)
  if(error||!isPortalUser(user)||!user?.email_confirmed_at)return reply({error:'Acesso não autorizado.'},403)
  const {data:grants,error:ge}=await db.from('client_portal_grants').select('workspace_id,client_id,user_id,email,status,permissions').eq('user_id',user.id).eq('status','active')
  if(ge)return reply({error:'Não foi possível validar a sessão.'},503)
  const allowed=[]
  for(const g of grants||[]){
   const {data:s,error:se}=await db.from('office_workspace_snapshots').select('payload').eq('workspace_id',g.workspace_id).maybeSingle()
   if(se)throw se
   const rows=Array.isArray(s?.payload?.med_clientes)?s.payload.med_clientes:[]
   const client=rows.find((c:any)=>String(c.id)===g.client_id)
   if(matchesGrant(g,user,client))allowed.push(publicGrant(g))
  }
  // Re-read active grants after snapshot queries; a concurrent revocation must fail closed.
  const {data:current,error:ce}=await db.from('client_portal_grants').select('workspace_id,client_id,user_id,email,status,permissions').eq('user_id',user.id).eq('status','active');if(ce)throw ce
  const valid=allowed.flatMap(a=>{const g=(current||[]).find(g=>g.workspace_id===a.workspaceId&&g.client_id===a.clientId&&g.email.trim().toLowerCase()===user.email?.trim().toLowerCase());return g?[publicGrant(g)]:[]})
  if(!valid.length)return reply({error:'Acesso não autorizado.'},403)
  return reply({ok:true,grants:valid,dataEnabled:false})
 }catch{return reply({error:'Não foi possível validar a sessão.'},503)}
})
