import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createECDH,createPublicKey,verify} from 'node:crypto'
import {pushConfiguration,pushEndpoint,pushAuthorization,sendPortalPush,dispatchPortalPush} from './push.mjs'
const key=createECDH('prime256v1');key.generateKeys()
const config=pushConfiguration({MED_PORTAL_PUSH_ENABLED:'true',MED_PORTAL_PUSH_PRIVATE_KEY:Buffer.from(key.getPrivateKey('hex').padStart(64,'0'),'hex').toString('base64url'),MED_PORTAL_PUSH_SUBJECT:'mailto:push@example.invalid'})
const endpoint='https://fcm.googleapis.com/fcm/send/synthetic-device'
test('disabled or invalid VAPID settings fail closed',()=>{
 assert.equal(pushConfiguration({}),null)
 assert.equal(pushConfiguration({MED_PORTAL_PUSH_ENABLED:'true',MED_PORTAL_PUSH_PRIVATE_KEY:'invalid'}),null)
 assert.ok(config?.publicKey)
})
test('endpoint validates HTTPS allowlist and rejects SSRF or credential injection',()=>{
 for(const invalid of ['https://127.0.0.1/endpoint-secret','https://localhost/endpoint-secret','https://fcm.googleapis.com.evil.invalid/path','https://fcm.googleapis.com@evil.invalid/path','https://user@fcm.googleapis.com/path','https://fcm.googleapis.com:8443/path','http://fcm.googleapis.com/endpoint-secret','https://fcm.googleapis.com/endpoint-secret#private','https://169.254.169.254/endpoint-secret'])assert.equal(pushEndpoint(invalid),null)
 for(const valid of [endpoint,'https://web.push.apple.com/QBfB1xNhG6f1a6Lv','https://updates.push.services.mozilla.com/wpush/v2/synthetic','https://test.notify.windows.com/synthetic-device'])assert.equal(pushEndpoint(valid),valid)
})
test('VAPID signature verifies and uses push service origin and bounded expiration',()=>{
 const now=Date.now(),header=pushAuthorization(config,endpoint,now),jwt=header.split(' t=')[1].split(',')[0]
 const [a,b,c]=jwt.split('.'),claims=JSON.parse(Buffer.from(b,'base64url').toString())
 assert.equal(claims.aud,'https://fcm.googleapis.com');assert.equal(claims.exp,Math.floor(now/1000)+3600)
 assert.equal(verify('sha256',Buffer.from(a+'.'+b),{key:createPublicKey(config.privateKey),dsaEncoding:'ieee-p1363'},Buffer.from(c,'base64url')),true)
})
test('push uses zero payload, no redirects and reports expired subscription',async()=>{
 const request=async(url,options)=>{assert.equal(url,endpoint);assert.equal(options.body,undefined);assert.equal(options.redirect,'error');assert.equal(options.headers['Content-Length'],'0');return {status:410}}
 assert.equal(await sendPortalPush(config,endpoint,{request}),'expired')
 assert.equal(await sendPortalPush(config,'https://localhost/private',{request}), 'failed')
})
test('bounded dispatch deduplicates endpoints and distinguishes acceptance from failure',async()=>{
 const other='https://fcm.googleapis.com/fcm/send/synthetic-other',third='https://fcm.googleapis.com/fcm/send/synthetic-third'
 const result=await dispatchPortalPush(config,[endpoint,endpoint,other,third],{max:2,request:async url=>({status:url===endpoint?201:410})})
 assert.deepEqual(result,{attempted:2,accepted:1,failed:1,skipped:1,expired:[other]})
})
