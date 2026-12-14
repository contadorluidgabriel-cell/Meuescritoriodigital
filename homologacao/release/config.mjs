import {X509Certificate} from 'node:crypto'
import {pushConfiguration} from './push.mjs'

const officialRef='pbwnzkmbcuoyyoojgnay'
const officialPortal='https://portal-cliente-luid-gabriel.vercel.app'
const officialMed='https://meu-escritorio-digital.vercel.app'

export function configuration(env) {
  const production=env.VERCEL_ENV==='production'
  const preview=env.VERCEL_ENV==='preview'
  if(!(production && env.MED_PORTAL_ENABLED==='true' || preview && env.MED_PORTAL_STAGE_ENABLED==='true')) return null
  const api=new URL(env.MED_PORTAL_SUPABASE_URL)
  const db=new URL(env.MED_PORTAL_DATABASE_URL)
  const ca=env.MED_PORTAL_DATABASE_CA?.trim()
  const ref=api.hostname.match(/^([a-z]{20})\.supabase\.co$/)?.[1]
  const previewHost=/^[a-z0-9-]+\.vercel\.app$/
  if(!ref || (production?ref!==officialRef:ref===officialRef) || api.protocol!=='https:' ||
     api.href!==api.origin+'/' || !['postgres:','postgresql:'].includes(db.protocol) ||
     !(db.hostname==='db.'+ref+'.supabase.co' && db.username==='med_portal_runtime' ||
       /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(db.hostname) && db.username==='med_portal_runtime.'+ref) ||
     db.search!=='?sslmode=verify-full' || (production && !ca) ||
     !env.MED_PORTAL_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_') ||
     !env.MED_PORTAL_SUPABASE_SERVER_KEY || !/^([a-f0-9]{64,128})$/i.test(env.MED_PORTAL_RATE_LIMIT_KEY || '') ||
     (preview && (!previewHost.test(env.VERCEL_URL || '') || !previewHost.test(env.MED_PORTAL_STAGE_MED_HOST || '') ||
       [env.VERCEL_URL,env.MED_PORTAL_STAGE_MED_HOST].some(host=>[officialMed,officialPortal].includes('https://'+host))))) {
    throw Error('Configuração incompleta.')
  }
  if(ca && !new X509Certificate(ca).ca) throw Error('Certificado de banco inválido.')
  return {
    portalOrigin:production?officialPortal:'https://'+env.VERCEL_URL,
    medOrigin:production?officialMed:'https://'+env.MED_PORTAL_STAGE_MED_HOST,
    backend:{api:api.origin,backendDb:db.href,databaseCa:ca,anon:env.MED_PORTAL_SUPABASE_PUBLISHABLE_KEY,
      service:env.MED_PORTAL_SUPABASE_SERVER_KEY,limitKey:env.MED_PORTAL_RATE_LIMIT_KEY,push:pushConfiguration(env)},
  }
}
