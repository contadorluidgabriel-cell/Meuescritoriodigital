import {createECDH,createPrivateKey,sign} from 'node:crypto'

// VAPID (RFC 8292); empty Web Push message, intentionally no customer payload.
export function pushConfiguration(env){
 if(env.MED_PORTAL_PUSH_ENABLED!=='true')return null
 try{
  const raw=String(env.MED_PORTAL_PUSH_PRIVATE_KEY||'')
  if(!/^[A-Za-z0-9_-]{43}$/.test(raw))return null
  const key=Buffer.from(raw,'base64url'),ec=createECDH('prime256v1')
  if(key.length!==32)return null
  ec.setPrivateKey(key)
  const point=ec.getPublicKey(null,'uncompressed'),publicKey=point.toString('base64url')
  const subject=String(env.MED_PORTAL_PUSH_SUBJECT||'')
  if(!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject))return null
  const privateKey=createPrivateKey({key:{kty:'EC',crv:'P-256',x:point.subarray(1,33).toString('base64url'),y:point.subarray(33).toString('base64url'),d:raw},format:'jwk'})
  return {publicKey,privateKey,subject}
 }catch{return null}
}
const providers=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','wns.windows.com'])
export function pushEndpoint(value){
 if(typeof value!=='string'||value.length>2048||value.length<30)return null
 try{
  const u=new URL(value)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.pathname==='/'||u.href!==value)return null
  const h=u.hostname
  if(!providers.has(h)&&!h.endsWith('.web.push.apple.com')&&!h.endsWith('.notify.windows.com'))return null
  return u.href
 }catch{return null}
}
export function pushAuthorization(config,endpoint,now=Date.now()){
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
 const content=encode({typ:'JWT',alg:'ES256'})+'.'+encode({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+3600,sub:config.subject})
 const signature=sign('sha256',Buffer.from(content),{key:config.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
 return 'vapid t='+content+'.'+signature+', k='+config.publicKey
}
export async function sendPortalPush(config,endpoint,{request=fetch,signal}={}){
 if(!config||!pushEndpoint(endpoint))return 'failed'
 try{
  const result=await request(endpoint,{method:'POST',headers:{Authorization:pushAuthorization(config,endpoint),TTL:'300',Urgency:'normal','Content-Length':'0'},redirect:'error',signal:signal||AbortSignal.timeout(3500)})
  await result.body?.cancel().catch(()=>{})
  if([404,410].includes(result.status))return 'expired'
  return result.status>=200&&result.status<300?'accepted':'failed'
 }catch{return 'failed'}
}
export async function dispatchPortalPush(config,devices,{request=fetch,max=60,timeoutMs=4500}={}){
 const unique=[...new Set(devices)],pending=unique.slice(0,max),expired=[]
 const stats={attempted:0,accepted:0,failed:0,skipped:unique.length-pending.length}
 const signal=AbortSignal.timeout(timeoutMs)
 let index=0
 async function worker(){
  while(!signal.aborted&&index<pending.length){
   const endpoint=pending[index++];stats.attempted++
   const result=await sendPortalPush(config,endpoint,{request,signal})
   if(result==='accepted')stats.accepted++
   else{stats.failed++;if(result==='expired')expired.push(endpoint)}
  }
 }
 await Promise.all(Array.from({length:Math.min(10,pending.length)},worker))
 stats.skipped+=pending.length-index
 return {...stats,expired}
}
