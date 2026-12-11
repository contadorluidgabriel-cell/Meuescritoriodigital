import {isIP} from 'node:net'
import {cookie,PortalError,ttl} from '../backend.mjs'

const prefix='/api/portal/'
const clientRoutes=new Set(['login','activate','logout','request','finance-document','notice-read','push-config','push-enable','push-disable'])
const adminRoutes=new Set(['owner','admin'])
const actions=new Set(['status','issue','recover','revoke','permissions','publish','unpublish','request-status'])
const fail=(status,error)=>({status,value:{error}})
const send=(res,status,value)=>{
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(value))
}
function setCookie(res,value,maxAge) {
  res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+maxAge)
}
function getSession(req) {
  return req.headers.cookie?.split(';').map(p=>p.trim()).find(p=>p.startsWith(cookie+'='))?.slice(cookie.length+1)
}
async function readJson(req) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new PortalError(415,'Formato inválido.')
  if(Number(req.headers['content-length'])>16384)throw new PortalError(413,'Conteúdo acima do limite.')
  const chunks=[]
  let size=0
  for await(const buffer of req.iterator({destroyOnReturn:false})){
    size+=buffer.length
    if(size>16384)throw new PortalError(413,'Conteúdo acima do limite.')
    const chunk=Buffer.isBuffer(buffer)?buffer:Buffer.from(buffer)
    chunks.push(chunk)
  }
  const text=Buffer.concat(chunks,size).toString()
  let value
  try {value=JSON.parse(text)} catch {throw new PortalError(400,'Formato inválido.')}
  if(!value || Array.isArray(value) || typeof value!=='object')throw new PortalError(400,'Formato inválido.')
  return value
}
export function createPortalHandler({portalOrigin,medOrigin,backend,clientIp}) {
  return async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Vary','Origin')
    const path=req.url?.split('?')[0]
    const route=path?.startsWith(prefix)?path.slice(prefix.length):null
    const from=req.headers.origin
    const internal=adminRoutes.has(route)
    const session=getSession(req)
    if(backend && internal && medOrigin && from===medOrigin){
      res.setHeader('Access-Control-Allow-Origin',medOrigin)
      if(req.method==='OPTIONS'){
        res.writeHead(204,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Authorization, Content-Type'})
        res.end()
        return
      }
    }
    if(!backend){send(res,503,{error:'O acesso ao portal ainda não foi liberado.'});return}
    try {
      if(route==='overview' && req.method==='GET' && (!from || from===portalOrigin)){
        const data=await backend.client(session,'overview')
        send(res,200,{...data,documents:[]})
        return
      }
      if(req.method!=='POST' || (!internal && from!==portalOrigin) || (internal && from!==medOrigin)){
        throw new PortalError(403,'Origem ou método não autorizado.')
      }
      if(!internal && !clientRoutes.has(route))throw new PortalError(404,'Operação indisponível.')
      const body=await readJson(req)
      if(internal){
        const bearer=req.headers.authorization?.match(/^Bearer ([\w.-]+)$/)?.[1]
        if(route==='owner'){send(res,200,await backend.owner(bearer));return}
        if(['notice-list','notice-create','notice-publish','notice-archive'].includes(body.operation)){send(res,200,await backend.noticeAdmin(bearer,body));return}
        if(!actions.has(body.operation) || body.operation==='publish' && !['services','agenda','notices'].includes(body.kind)){
          throw new PortalError(400,'Operação indisponível.')
        }
        const data=await backend.admin(bearer,typeof body.clientId==='string'?body.clientId:'',body)
        if(body.operation==='status'){
          data.sources.documents=[]
          data.publications=data.publications.filter(p=>p.kind!=='documents')
        }
        send(res,200,data)
      } else if(route==='login' || route==='activate'){
        const address=clientIp(req)
        if(typeof address!=='string' || !isIP(address))throw new PortalError(503,'Serviço indisponível.')
        setCookie(res,await backend.authenticate(route,body,address),ttl)
        send(res,200,{})
      } else if(route==='finance-document'){
        const pdf=await backend.client(session,route,body)
        if(!Buffer.isBuffer(pdf))throw new PortalError(403,'Documento indisponível.')
        res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+(body.type==='receipt'?'recibo':'fatura')+'.pdf"'})
        res.end(pdf)
      } else if(['notice-read','push-config','push-enable','push-disable'].includes(route)){
        send(res,200,await backend.client(session,route,body))
      } else if(route==='logout'){
        await backend.logout(session,body)
        setCookie(res,'',0)
        send(res,200,{})
      } else {
        send(res,201,await backend.client(session,'request',body))
      }
    } catch(error) {
      const response=error instanceof PortalError?fail(error.status,error.message):fail(503,'Serviço indisponível.')
      if(!(error instanceof PortalError))console.error('Falha interna do Portal do Cliente.',error?.code || error?.name)
      send(res,response.status,response.value)
    }
  }
}
