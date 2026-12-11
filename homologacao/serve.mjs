import {createServer as createHttpServer} from 'node:http'
import {createServer as createViteServer} from 'vite'
import react from '@vitejs/plugin-react'
import {readConfig} from './config.mjs'
import {cookie,createBackend,pdfMaxBytes,PortalError,ttl} from './backend.mjs'

const config=readConfig()
const backend=createBackend(config)
const vite=await createViteServer({configFile:false,plugins:[react()],server:{middlewareMode:true, hmr:false,fs:{deny:['.env','.env.*','**/.git/**','**/homologacao/seed.mjs','**/homologacao/config.mjs','**/homologacao/backend.mjs','**/homologacao/schema.sql','**/homologacao/portal.test.mjs']}}})
const prefix='/api/portal/'
const origin=new URL(config.origin)
const session=req=>req.headers.cookie?.split(';').map(p=>p.trim()).find(p=>p.startsWith(cookie+'='))?.slice(cookie.length+1)
const setCookie=(res,value,maxAge)=>res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+maxAge)
async function readBody(req,mime,max) {
  if (req.headers['content-type']?.split(';')[0]!==mime) throw new PortalError(415,'Formato inválido.')
  if (Number(req.headers['content-length'])>max) throw new PortalError(413,'Conteúdo acima do limite.')
  const chunks=[]
  let size=0
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size+=chunk.length
    if (size>max) throw new PortalError(413,'Conteúdo acima do limite.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
async function readJson(req) {
  const bytes=await readBody(req,'application/json',16384)
  let value
  try { value=JSON.parse(bytes.toString()) } catch { throw new PortalError(400,'Formato inválido.') }
  if (!value || Array.isArray(value) || typeof value!=='object') throw new PortalError(400,'Formato inválido.')
  return value
}
const send=(res,value,status=200)=>{
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(value))
}

const server=createHttpServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  const path=req.url?.split('?')[0]
  if (!path?.startsWith(prefix)) {
    // The fixture server binds to loopback. Never serve generated runtime credentials.
    if (path?.split('/').some(part=>part === '.git' || part === '.env' || part.startsWith('.env.'))) {
      send(res,{error:'Não encontrado.'},404)
      return
    }
    if(path?.startsWith('/homologacao/portal/')) res.setHeader('Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
    vite.middlewares(req,res)
    return
  }
  try {
    const route=path.slice(prefix.length)
    if (route==='fixture' && req.method==='GET') {
      send(res,{key:config.anon,clients:config.clients})
      return
    }
    if (req.method==='GET' && route==='overview') {
      send(res,await backend.client(session(req),'overview'))
      return
    }
    if(req.method!=='POST' || req.headers.origin!==origin.origin || req.headers['sec-fetch-site']==='cross-site'){
      throw new PortalError(403,'Origem ou método não autorizado.')
    }
    // Same-origin entry for the two Auth operations used by the MED fixture.
    if (route==='sdk/auth/v1/token' || route==='sdk/auth/v1/logout') {
      const endpoint=route.slice(4)
      const suffix=route.endsWith('/token')?'?grant_type=password':'?scope=local'
      const json=route.endsWith('/token')?await readJson(req):undefined
      const upstream=await fetch(config.api+'/'+endpoint+suffix,{method:'POST',headers:{
        apikey:config.anon,'Content-Type':'application/json',
        ...(req.headers.authorization?{Authorization:req.headers.authorization}:{}),
      },body:json?JSON.stringify({email:json.email,password:json.password}):undefined})
      res.writeHead(upstream.status,{'Content-Type':'application/json; charset=utf-8'})
      res.end(await upstream.text())
      return
    }
    const bearer=req.headers.authorization?.match(/^Bearer ([\w.-]+)$/)?.[1]
    if (route==='document-upload') {
      const args=new URL(req.url,origin).searchParams
      let filename
      try {filename=decodeURIComponent(req.headers['x-document-name'] || '')}
      catch {throw new PortalError(400,'Nome de arquivo inválido.')}
      send(res,await backend.uploadDocument(bearer,args.get('clientId') || '',filename,
        ()=>readBody(req,'application/pdf',pdfMaxBytes)))
      return
    }
    const body=await readJson(req)
    if (route==='owner') {
      send(res,await backend.owner(bearer))
    } else if (route==='admin'&&['notice-list','notice-create','notice-publish','notice-archive'].includes(body.operation)) {
      send(res,await backend.noticeAdmin(bearer,body))
    } else if (['notice-read','push-config','push-enable','push-disable'].includes(route)) {
      send(res,await backend.client(session(req),route,body))
    } else if (route==='admin') {
      send(res,await backend.admin(bearer,typeof body.clientId==='string'?body.clientId:'',body))
    } else if (route==='login' || route==='activate') {
      const value=await backend.authenticate(route,body,req.socket.remoteAddress || 'local')
      setCookie(res,value,ttl)
      send(res,{})
    } else if (route==='logout') {
      await backend.logout(session(req),body)
      setCookie(res,'',0)
      send(res,{})
    } else if (route==='request') {
      send(res,await backend.client(session(req),route,body),201)
    } else if (route==='document' || route==='finance-document') {
      const pdf=await backend.client(session(req),route,body)
      res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="documento.pdf"',
        'Content-Security-Policy':"default-src 'none'; sandbox"})
      res.end(pdf)
    } else throw new PortalError(404,'Operação indisponível.')
  } catch(error) {
    if (!(error instanceof PortalError)) console.error('Falha interna do portal.',error?.code || error?.name)
    send(res,{error:error instanceof PortalError?error.message:'Serviço indisponível.'},error instanceof PortalError?error.status:503)
  }
})
server.listen(Number(origin.port),'127.0.0.1',()=>console.log('Homologação disponível em '+config.origin))
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{
  server.closeAllConnections()
  server.close(async()=>{await vite.close();await backend.close();process.exit(0)})
})
