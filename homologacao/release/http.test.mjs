import {createServer} from 'node:http'
import {rootCertificates} from 'node:tls'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createPortalHandler} from './http.mjs'

const portalOrigin='https://portal-cliente-luid-gabriel.vercel.app'
const medOrigin='https://meu-escritorio-digital.vercel.app'
async function serverTest(t,backend){
  const server=createServer(createPortalHandler({portalOrigin,medOrigin,backend,clientIp:()=> '192.0.2.1'}))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const origin='http://127.0.0.1:'+server.address().port
  return (route,body,{from=portalOrigin,method=body?'POST':'GET',cookie,token}={})=>fetch(origin+'/api/portal/'+route,{
    method,headers:{Origin:from,...(cookie?{Cookie:cookie}:{}),...(token?{Authorization:'Bearer '+token}:{}),
      ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,
  })
}

test('o endpoint fechado não emite sessão e informa indisponibilidade',async t=>{
  const call=await serverTest(t,undefined)
  const result=await call('login',{document:'00000000000',password:'ficticia'})
  assert.equal(result.status,503)
  assert.equal(result.headers.get('set-cookie'),null)
  assert.equal(result.headers.get('cache-control'),'no-store')
})

test('somente origens autorizadas acessam rotas de cliente ou da ficha',async t=>{
  const call=await serverTest(t,{
    authenticate:(route,body,ip)=>{
      assert.equal(route,'login')
      assert.equal(ip,'192.0.2.1')
      assert.deepEqual(body,{document:'documento-ficticio'})
      return 'sessao-ficticia'
    },
    client:(cookie,operation)=>{
      assert.equal(cookie,'sessao-ficticia')
      assert.equal(operation,'overview')
      return {documents:[{id:'apenas-local'}],driveFolderUrl:'https://drive.google.com/drive/folders/pasta-ficticia'}
    },
    admin:(bearer,id,body)=>{
      assert.equal(bearer,'token.interno.teste')
      assert.equal(id,'cliente-ficticio')
      assert.equal(body.operation,'status')
      return {sources:{documents:[{id:'apenas-local'}]},publications:[{kind:'documents'},{kind:'notices'}]}
    },
  })
  assert.equal((await call('login',{document:'documento-ficticio'},{from:'https://outro.invalid'})).status,403)
  const login=await call('login',{document:'documento-ficticio'})
  assert.equal(login.status,200)
  const cookie=login.headers.get('set-cookie')
  assert.match(cookie,/^__Host-med_portal=sessao-ficticia; Path=\/; HttpOnly; Secure; SameSite=Strict/)
  const profile=await call('overview',null,{cookie:cookie.split(';')[0]})
  assert.deepEqual(await profile.json(),{documents:[],driveFolderUrl:'https://drive.google.com/drive/folders/pasta-ficticia'})
  assert.equal((await call('admin',{operation:'status'})).status,403)
  const preflight=await call('admin',null,{method:'OPTIONS',from:medOrigin})
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('access-control-allow-origin'),medOrigin)
  const status=await call('admin',{operation:'status',clientId:'cliente-ficticio'},{from:medOrigin,token:'token.interno.teste'})
  assert.deepEqual(await status.json(),{sources:{documents:[]},publications:[{kind:'notices'}]})
  assert.equal((await call('admin',{operation:'publish',kind:'documents'},{from:medOrigin})).status,400)
  assert.equal((await call('document-upload',{clientId:'cliente-ficticio'})).status,404)
})

test('produção e Preview exigem habilitação distinta e projeto Supabase separado',async()=>{
  const {configuration}=await import('./config.mjs')
  const ref='abcdefghijklmnopqrst'
  const productionRef='pbwnzkmbcuoyyoojgnay'
  const forRef=r=>({
    MED_PORTAL_SUPABASE_URL:'https://'+r+'.supabase.co',
    MED_PORTAL_DATABASE_URL:'postgres://med_portal_runtime@db.'+r+'.supabase.co:5432/postgres?sslmode=verify-full',
    MED_PORTAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_teste',MED_PORTAL_SUPABASE_SERVER_KEY:'teste',
    MED_PORTAL_RATE_LIMIT_KEY:'ab'.repeat(32),
  })
  assert.equal(configuration({}),null)
  assert.equal(configuration({VERCEL_ENV:'preview',MED_PORTAL_ENABLED:'true'}),null)
  const stage={VERCEL_ENV:'preview',MED_PORTAL_STAGE_ENABLED:'true',VERCEL_URL:'portal-preview.vercel.app',MED_PORTAL_STAGE_MED_HOST:'med-preview.vercel.app'}
  assert.throws(()=>configuration({...stage,...forRef(productionRef)}))
  assert.throws(()=>configuration({...stage,...forRef(ref),MED_PORTAL_STAGE_MED_HOST:'meu-escritorio-digital.vercel.app'}))
  assert.equal(configuration({...stage,...forRef(ref)}).portalOrigin,'https://portal-preview.vercel.app')
  const production={VERCEL_ENV:'production',MED_PORTAL_ENABLED:'true'}
  assert.throws(()=>configuration({...production,...forRef(ref)}))
  const official={...production,...forRef(productionRef)}
  assert.throws(()=>configuration(official))
  assert.throws(()=>configuration({...official,MED_PORTAL_DATABASE_CA:'certificado-inválido'}))
  const verified={...official,MED_PORTAL_DATABASE_CA:rootCertificates[0]}
  assert.equal(configuration(verified).portalOrigin,portalOrigin)
  assert.equal(configuration(verified).backend.databaseCa,rootCertificates[0])
  assert.throws(()=>configuration({...verified,MED_PORTAL_DATABASE_URL:verified.MED_PORTAL_DATABASE_URL+'&sslmode=disable'}))
})

import {PortalError} from '../backend.mjs'
test('PDF financeiro exige POST, origem e sessão; resposta privada',async t=>{
 const call=await serverTest(t,{client:(session,route,body)=>{assert.equal(route,'finance-document');if(session!=='sessao-ficticia'||body.id!=='a1')throw new PortalError(403,'Indisponível');return Buffer.from('%PDF-1.4 teste')}})
 const body={id:'a1',type:'invoice'}
 assert.equal((await call('finance-document',body,{from:'https://outro.invalid'})).status,403)
 assert.equal((await call('finance-document',body)).status,403)
 const r=await call('finance-document',body,{cookie:'__Host-med_portal=sessao-ficticia'});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(r.headers.get('cache-control'),'no-store');assert.match(await r.text(),/^%PDF/)
})

test('notice center uses owner bearer, read confirmation uses client session, both require allowed origin',async t=>{
 const calls=[]
 const backend={noticeAdmin:async(b,body)=>{calls.push(['owner',b,body.operation]);if(b!=='owner.token.valid')throw new PortalError(403,'Negado');return {clients:[],notices:[]}},client:async(s,op,body)=>{calls.push(['client',s,op,body.id]);if(s!=='synthetic-session')throw new PortalError(401,'Credenciais');return {readAt:'2026-12-11T15:00:00.000Z'}}}
 const req=await serverTest(t,backend)
 assert.equal((await req('admin',{operation:'notice-list'},{from:medOrigin,token:'owner.token.valid'})).status,200)
 assert.equal((await req('admin',{operation:'notice-list'},{from:portalOrigin,token:'owner.token.valid'})).status,403)
 assert.equal((await req('admin',{operation:'notice-list'},{from:medOrigin})).status,403)
 assert.equal((await req('notice-read',{id:'test'},{from:medOrigin,cookie:'__Host-med_portal=synthetic-session'})).status,403)
 assert.equal((await req('notice-read',{id:'test'})).status,401)
 const r=await req('notice-read',{id:'test'},{cookie:'__Host-med_portal=synthetic-session'});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).readAt,'2026-12-11T15:00:00.000Z')
 assert.equal(calls.filter(x=>x[0]==='owner').length,2)
})

test('push routes require exact portal origin and client session, with no public caching',async t=>{
 const calls=[]
 const call=await serverTest(t,{client:async(session,route,body)=>{if(session!=='synthetic-session')throw new PortalError(401,'Credenciais');calls.push([route,body.endpoint]);return {available:true,enabled:route==='push-enable'}}})
 const body={endpoint:'https://fcm.googleapis.com/fcm/send/synthetic-test-device'}
 const cookie='__Host-med_portal=synthetic-session'
 for(const route of ['push-config','push-enable','push-disable']){
  assert.equal((await call(route,body,{from:medOrigin,cookie})).status,403)
  assert.equal((await call(route,body)).status,401)
  const response=await call(route,body,{cookie})
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store')
 }
 assert.deepEqual(calls.map(c=>c[0]),['push-config','push-enable','push-disable'])
})
