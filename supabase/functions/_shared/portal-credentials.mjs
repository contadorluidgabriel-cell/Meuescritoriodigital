// Server-only credential primitives. Do not expose as an HTTP handler.
// Supabase Auth is the sole password store. DB authorization, atomic binding,
// first-use status, throttling and session revocation MUST be implemented by the caller
// and tested before any real external identity is created.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const utf8=new TextEncoder()
const commonShortPasswords=new Set(['12345678','87654321','01234567','abcdefgh','abcd1234','abc12345','admin123','iloveyou','qwertyui','qwerty123'])
const fail=()=>new Error('Operação de autenticação indisponível.')
export function normalizePortalDocument(value){
 if(typeof value!=='string'||value.length>32)return null
 const doc=value.toUpperCase().replace(/[. /-]/g,'')
 return /^(?:[0-9]{11}|[A-Z0-9]{12}[0-9]{2})$/.test(doc)?doc:null
}
export function passwordIssue(value,doc=''){
 if(typeof value!=='string'||[...value].length<8)return 'Use pelo menos 8 caracteres.'
 if(utf8.encode(value).length>72)return 'A senha deve ter no máximo 72 bytes.'
 if(/[\u0000-\u001f\u007f]/.test(value))return 'A senha contém caracteres não permitidos.'
 const clean=value.toUpperCase().replace(/[. /-]/g,'')
 const document=normalizePortalDocument(doc)
 if((document&&clean.includes(document))||commonShortPasswords.has(value.toLowerCase())||/^(.)\1+$/.test(value)||/^(1234567890|123456789|0123456789)+$/.test(value)||/^password[0-9]*$/i.test(value)||/^senha[0-9]*$/i.test(value))return 'Escolha uma senha menos previsível.'
 return ''
}
function randomString(size,cryptoImpl=globalThis.crypto){
 if(!cryptoImpl?.getRandomValues)throw fail()
 return [...cryptoImpl.getRandomValues(new Uint8Array(size))].map(b=>alphabet[b&63]).join('')
}
export function generateTemporaryPassword(cryptoImpl=globalThis.crypto){return randomString(24,cryptoImpl)}
export function generatePortalAlias(cryptoImpl=globalThis.crypto){
 // Lowercase hexadecimal, 128 bits, non-deliverable reserved domain.
 const bytes=cryptoImpl.getRandomValues(new Uint8Array(16))
 return 'portal-'+[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('')+'@portal.invalid'
}
const isAlias=value=>typeof value==='string'&&/^portal-[0-9a-f]{32}@portal\.invalid$/.test(value)
const isId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
export function matchesPortalIdentity(user,binding){
 return Boolean(isId(binding?.userId)&&isAlias(binding?.alias)&&user?.id===binding.userId&&user.email===binding.alias&&user.app_metadata?.portal_only===true&&user.email_confirmed_at&&!user.is_anonymous&&(!user.banned_until||Date.parse(user.banned_until)<Date.now()))
}
export async function createPortalIdentity(admin,{alias,password}){
 // Caller must reserve the unique alias and account in the database before this call.
 if(!isAlias(alias)||passwordIssue(password))throw fail()
 const {data,error}=await admin.createUser({email:alias,password,email_confirm:true,app_metadata:{portal_only:true}})
 if(error||!matchesPortalIdentity(data?.user,{userId:data?.user?.id,alias}))throw fail()
 return {userId:data.user.id,alias}
}
export async function updatePortalPassword(admin,binding,password){
 if(!isId(binding?.userId)||!isAlias(binding?.alias)||passwordIssue(password,binding?.document))throw fail()
 const current=await admin.getUserById(binding.userId)
 if(current.error||!matchesPortalIdentity(current.data?.user,binding))throw fail()
 const changed=await admin.updateUserById(binding.userId,{password})
 if(changed.error||!matchesPortalIdentity(changed.data?.user,binding))throw fail()
 return {updated:true}
}
export async function verifyPortalPassword(client,binding,password){
 // A dedicated non-persistent Supabase client must be supplied per request.
 if(!isId(binding?.userId)||!isAlias(binding?.alias)||typeof password!=='string'||!password||utf8.encode(password).length>72)throw fail()
 let authenticated=false
 try{
  const {data,error}=await client.signInWithPassword({email:binding.alias,password})
  authenticated=Boolean(data?.session)
  if(error||!authenticated||!matchesPortalIdentity(data.user,binding))throw fail()
  return {userId:data.user.id}
 }finally{
  // The broker must never send a Supabase access or refresh token to the browser.
  if(authenticated){const {error}=await client.signOut({scope:'local'});if(error)throw fail()}
 }
}
