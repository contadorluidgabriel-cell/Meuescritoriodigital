import {createClient} from 'npm:@supabase/supabase-js@2.112.4'
import {emailKey,isPortalUser,matchesGrant} from '../office-client-portal/access.mjs'
const origin='https://portal-cliente-luid-gabriel.vercel.app'
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers})
const generic=()=>reply({ok:true})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({error:'Método não permitido'},405)
 if(Deno.env.get('CLIENT_PORTAL_AUTH_ENABLED')!=='true')return reply({error:'Acesso ainda não liberado.'},503)
 try{
  const raw=await req.text();if(raw.length>2048)return generic()
  const email=emailKey(JSON.parse(raw).email)
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return generic()
  const url=Deno.env.get('SUPABASE_URL')!,secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,anon=JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}').default||Deno.env.get('SUPABASE_ANON_KEY')!
  const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}}),mail=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:grants,error:ge}=await db.from('client_portal_grants').select('workspace_id,client_id,user_id,email,status,permissions').eq('email',email).eq('status','active')
  if(ge||!grants?.length)return generic()
  for(const g of grants){
   const {data:target,error:te}=await db.auth.admin.getUserById(g.user_id)
   if(te||!isPortalUser(target?.user)||emailKey(target.user.email)!==email)continue
   const {data:s,error:se}=await db.from('office_workspace_snapshots').select('payload').eq('workspace_id',g.workspace_id).maybeSingle()
   if(se)continue
   const rows=Array.isArray(s?.payload?.med_clientes)?s.payload.med_clientes:[]
   const client=rows.find((c:any)=>String(c.id)===g.client_id)
   // Unconfirmed identity can request the initial confirmation link; only auth endpoint admits confirmed users.
   if(!matchesGrant(g,{...target.user,email_confirmed_at:'pending-confirmation'},client))continue
   await mail.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:origin+'/'}})
   break
  }
  return generic()
 }catch{return generic()}
})
