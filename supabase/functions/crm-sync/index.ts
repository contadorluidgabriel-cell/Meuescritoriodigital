import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-api-version'}
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_BODY=2100000
async function body(req:Request){
 if(!req.body)throw new Error('body')
 const reader=req.body.getReader();let bytes=0;const decoder=new TextDecoder('utf-8',{fatal:true});let text=''
 try{while(true){const result=await reader.read();if(result.done)break;bytes+=result.value.byteLength;if(bytes>MAX_BODY){await reader.cancel();throw new Error('size')}text+=decoder.decode(result.value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}finally{reader.releaseLock()}
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply(405,{status:'error',code:'METHOD'})
 const token=(req.headers.get('authorization')||'').match(/^Bearer\s+([^\s]+)$/i)?.[1]
 if(!token)return reply(401,{status:'error',code:'UNAUTHENTICATED'})
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!key)return reply(503,{status:'error',code:'UNAVAILABLE'})
 try{
  const service=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const {data,error}=await service.auth.getUser(token)
  if(error)return reply(error.status===401||error.status===403?401:503,{status:'error',code:error.status===401||error.status===403?'UNAUTHENTICATED':'UNAVAILABLE'})
  if(!data.user||data.user.is_anonymous||data.user.app_metadata?.portal_only===true)return reply(401,{status:'error',code:'UNAUTHENTICATED'})
  let input:any
  try{input=await body(req)}catch{return reply(400,{status:'error',code:'INVALID_BODY'})}
  if(!input||typeof input.workspaceId!=='string'||!uuid.test(input.workspaceId)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.state?.schemaVersion!==5)return reply(422,{status:'error',code:'INVALID_STATE'})
  // Actor comes exclusively from the verified token, never from request JSON.
  const {data:result,error:saveError}=await service.rpc('crm_sync_save',{p_workspace:input.workspaceId,p_actor:data.user.id,p_expected_revision:input.expectedRevision,p_state:input.state})
  if(saveError){
   if(saveError.code==='42501')return reply(403,{status:'error',code:'FORBIDDEN'})
   if(saveError.code==='55000')return reply(409,{status:'disabled'})
   if(/^(22|23)/.test(saveError.code||''))return reply(422,{status:'error',code:'INVALID_STATE'})
   return reply(503,{status:'error',code:'UNAVAILABLE'})
  }
  if(result?.status!=='saved'&&result?.status!=='conflict')return reply(503,{status:'error',code:'UNAVAILABLE'})
  return reply(200,result)
 }catch{return reply(503,{status:'error',code:'UNAVAILABLE'})}
})
