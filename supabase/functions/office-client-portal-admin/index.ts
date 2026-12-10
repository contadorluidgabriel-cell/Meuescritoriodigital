import {createClient} from 'npm:@supabase/supabase-js@2.112.4'
import {emailKey,isOwner,isPortalUser,permissions} from '../office-client-portal/access.mjs'
const portal='https://portal-cliente-luid-gabriel.vercel.app/'
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'}
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers})
const grantFields='workspace_id,client_id,user_id,email,status,permissions,updated_at'
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({error:'Método não permitido'},405)
 if(Deno.env.get('CLIENT_PORTAL_AUTH_ENABLED')!=='true')return reply({error:'Gestão de acesso ainda não liberada.'},503)
 try{
  const url=Deno.env.get('SUPABASE_URL')!,secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,anon=JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}').default||Deno.env.get('SUPABASE_ANON_KEY')!
  const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}}),mail=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}})
  const token=(req.headers.get('Authorization')||'').match(/^Bearer (.+)$/i)?.[1]
  if(!token)return reply({error:'Sessão inválida.'},401)
  const {data:{user},error:ue}=await db.auth.getUser(token)
  if(ue||!user||isPortalUser(user))return reply({error:'Acesso não autorizado.'},403)
  const input=await req.json(),workspaceId=String(input.workspace_id||''),clientId=String(input.client_id||'')
  if(!workspaceId||!clientId||clientId.length>200)return reply({error:'Cliente não identificado.'},400)
  const [{data:w,error:we},{data:m,error:me}]=await Promise.all([db.from('office_workspaces').select('owner_user_id').eq('id',workspaceId).maybeSingle(),db.from('office_members').select('user_id,role,status').eq('workspace_id',workspaceId).eq('user_id',user.id).eq('status','active').maybeSingle()])
  if(we||me)throw Error('authorization unavailable')
  if(!isOwner(user,w,m))return reply({error:'Somente o proprietário pode administrar acessos.'},403)
  const query=()=>db.from('client_portal_grants').select(grantFields).eq('workspace_id',workspaceId).eq('client_id',clientId).maybeSingle()
  const {data:existing,error:ge}=await query();if(ge)throw ge
  if(input.action==='get')return reply({grant:existing||null})
  if(input.action==='revoke'){
   if(!existing)return reply({grant:null})
   const {error}=await db.from('client_portal_grants').update({status:'revoked',updated_at:new Date().toISOString()}).eq('workspace_id',workspaceId).eq('client_id',clientId);if(error)throw error
   return reply({grant:{...existing,status:'revoked'}})
  }
  const {data:s,error:se}=await db.from('office_workspace_snapshots').select('payload').eq('workspace_id',workspaceId).maybeSingle()
  if(se)throw se
  const clients=Array.isArray(s?.payload?.med_clientes)?s.payload.med_clientes:[]
  if(!clients.some((c:any)=>String(c.id)===clientId&&c.status==='Ativo'))return reply({error:'Cliente inexistente ou inativo.'},409)
  if(input.action==='permissions'){
   if(!existing||existing.status!=='active')return reply({error:'Nenhum acesso ativo.'},409)
   const p=permissions(input.permissions),{data,error}=await db.from('client_portal_grants').update({permissions:p,updated_at:new Date().toISOString()}).eq('workspace_id',workspaceId).eq('client_id',clientId).eq('status','active').select(grantFields).single();if(error)throw error
   return reply({grant:data})
  }
  if(!['invite','resend'].includes(input.action))return reply({error:'Ação inválida.'},400)
  const email=emailKey(input.action==='resend'?existing?.email:input.email)
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return reply({error:'E-mail inválido.'},400)
  if(existing?.status==='active'&&existing.email!==email)return reply({error:'Revogue o acesso atual antes de trocar o e-mail.'},409)
  if(input.action==='resend'&&existing?.status!=='active')return reply({error:'Nenhum acesso ativo.'},409)
  // Reject email reserved for an internal member, even when not yet accepted.
  const {data:internal,error:ie}=await db.from('office_members').select('id').ilike('email',email.replace(/[\\%_]/g,'\\let uid=existing?.email===email?existing.user_id:null')).limit(1);if(ie)throw ie
  if(internal?.length)return reply({error:'Este e-mail está reservado para acesso interno.'},409)
  let uid=existing?.email===email?existing.user_id:null
  if(!uid){
   // Reuse only a prior portal grant in this office, never convert an internal account.
   const {data:prior,error:pe}=await db.from('client_portal_grants').select('user_id').eq('workspace_id',workspaceId).eq('email',email).not('user_id','is',null).limit(1).maybeSingle();if(pe)throw pe
   uid=prior?.user_id||null
  }
  if(!uid){
   const {data,error}=await db.auth.admin.createUser({email,email_confirm:false,app_metadata:{portal_only:true}})
   if(error||!data.user)return reply({error:'Não foi possível criar a conta. Verifique se o e-mail já está em uso.'},409)
   uid=data.user.id
  }
  const {data:target,error:te}=await db.auth.admin.getUserById(uid)
  if(te||!isPortalUser(target.user)||emailKey(target.user?.email)!==email)return reply({error:'Identidade incompatível.'},409)
  const [{data:member,error:memberError},{data:owned,error:ownedError},{data:crm,error:crmError}]=await Promise.all([db.from('office_members').select('id').eq('user_id',uid).limit(1),db.from('office_workspaces').select('id').eq('owner_user_id',uid).limit(1),db.from('crm_members').select('user_id').eq('user_id',uid).limit(1)]);if(memberError||ownedError||crmError)throw Error('membership check unavailable')
  if(member?.length||owned?.length||crm?.length)return reply({error:'Conta vinculada a acesso interno.'},409)
  const record={workspace_id:workspaceId,client_id:clientId,user_id:uid,email,status:'active',permissions:input.action==='resend'?permissions(existing?.permissions):permissions(input.permissions),updated_at:new Date().toISOString()}
  if(input.action==='invite'){
   // Conditional update avoids replacing a grant modified concurrently; insert enforces unique client.
   const result=existing?await db.from('client_portal_grants').update(record).eq('workspace_id',workspaceId).eq('client_id',clientId).eq('updated_at',existing.updated_at).select(grantFields).single():await db.from('client_portal_grants').insert(record).select(grantFields).single()
   if(result.error)return reply({error:'Conflito ao registrar acesso. Atualize a ficha.'},409)
  }
  const {error:sendError}=await mail.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:portal}})
  return reply({grant:record,delivery:sendError?'failed':'requested'})
 }catch{return reply({error:'Não foi possível administrar o acesso.'},503)}
})
