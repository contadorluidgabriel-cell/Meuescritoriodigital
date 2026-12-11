import {createBackend} from '../backend.mjs'
import {configuration} from './config.mjs'
import {createPortalHandler} from './http.mjs'

let config,backend
try {
  config=configuration(process.env)
  if(config)backend=createBackend(config.backend,{syntheticDocuments:false})
} catch {
  console.error('Configuração do Portal do Cliente indisponível.')
}
const handle=createPortalHandler({portalOrigin:config?.portalOrigin,medOrigin:config?.medOrigin,backend,
  clientIp:req=>req.headers['x-vercel-forwarded-for']?.split(',')[0].trim()})
export default function portal(req,res) {
  return handle(req,res)
}
