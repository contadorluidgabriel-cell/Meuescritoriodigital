import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizePortalDocument,passwordIssue,generateTemporaryPassword,generatePortalAlias,matchesPortalIdentity,createPortalIdentity,updatePortalPassword,verifyPortalPassword} from '../supabase/functions/_shared/portal-credentials.mjs'
const id='00000000-0000-4000-8000-000000000001',alias='portal-'+'a'.repeat(32)+'@portal.invalid'
const binding={userId:id,alias,document:'00000000000000'}
const user={id,email:alias,app_metadata:{portal_only:true},email_confirmed_at:'2026-12-10'}
test('CPF/CNPJ format including alphanumeric, never remove letters',()=>{assert.equal(normalizePortalDocument('123.456.789-01'),'12345678901');assert.equal(normalizePortalDocument('ab.cde.fgh/ijkl-12'),'ABCDEFGHIJKL12');assert.equal(normalizePortalDocument('1234<script>'),null);assert.equal(normalizePortalDocument(null),null)})
test('temporary password and alias use Web Crypto',()=>{const passwords=new Set(Array.from({length:50},()=>generateTemporaryPassword()));assert.equal(passwords.size,50);for(const p of passwords){assert.match(p,/^[A-Za-z0-9_-]{24}$/);assert.equal(passwordIssue(p),'')}assert.match(generatePortalAlias(),/^portal-[0-9a-f]{32}@portal\.invalid$/)})
test('password policy accepts eight characters and rejects weak passwords and truncation',()=>{
 for(const p of ['T7m4F2x','12345678','qwertyui','aaaaaaaa','12345678901234567890','00000000000000foo','senha123456789012','á'.repeat(40)])assert.ok(passwordIssue(p,binding.document))
 assert.equal(passwordIssue('T7m4F2x'),'Use pelo menos 8 caracteres.')
 assert.equal(passwordIssue('T7m4F2x!'),'')
 assert.equal(passwordIssue('A phrase with several words'),'')
 assert.equal(passwordIssue('x'.repeat(63)+'A'),'')
})
test('only confirmed portal identity matches the server binding',()=>{assert.equal(matchesPortalIdentity(user,binding),true);for(const x of [{...user,app_metadata:{}},{...user,email:'admin@example.invalid'},{...user,id:'other'},{...user,is_anonymous:true},{...user,email_confirmed_at:null},{...user,banned_until:'2099-01-01'}])assert.equal(matchesPortalIdentity(x,binding),false)})
test('create user uses provider with external app metadata, returns no password',async()=>{let args;const result=await createPortalIdentity({createUser:async a=>{args=a;return {data:{user},error:null}}},{alias,password:'safe-test-credential-abc'});assert.deepEqual(args.app_metadata,{portal_only:true});assert.deepEqual(result,{userId:id,alias});assert.equal(Object.hasOwn(result,'password'),false)})
test('reset cannot target any internal user or another alias',async()=>{let updates=0;const admin={getUserById:async()=>({data:{user:{...user,app_metadata:{}}}}),updateUserById:async()=>{updates++;return {data:{user}}}};await assert.rejects(updatePortalPassword(admin,binding,'safe-new-passphrase'));assert.equal(updates,0)})
test('password reset returns only confirmation',async()=>{let updated;const admin={getUserById:async()=>({data:{user}}),updateUserById:async(uid,attrs)=>{updated={uid,attrs};return {data:{user}}}};assert.deepEqual(await updatePortalPassword(admin,binding,'safe-new-passphrase'),{updated:true});assert.equal(updated.uid,id);assert.equal(updated.attrs.password,'safe-new-passphrase')})
test('verification never returns provider credentials and closes provider session',async()=>{let closed=0;const auth={signInWithPassword:async()=>({data:{user,session:{access_token:'fake',refresh_token:'fake'}}}),signOut:async({scope})=>{assert.equal(scope,'local');closed++;return {error:null}}};assert.deepEqual(await verifyPortalPassword(auth,binding,'safe-test-credential'),{userId:id});assert.equal(closed,1);await assert.rejects(verifyPortalPassword({...auth,signInWithPassword:async()=>({data:{user:{...user,id:'other'},session:{}}})},binding,'safe-test-credential'));assert.equal(closed,2)})
test('verification fails closed if provider session cannot be closed',async()=>{await assert.rejects(verifyPortalPassword({signInWithPassword:async()=>({data:{user,session:{}}}),signOut:async()=>({error:new Error('provider unavailable')})},binding,'safe-test-credential'))})
