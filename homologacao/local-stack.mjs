import {createHmac,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createServer,request} from 'node:http'
import {fileURLToPath} from 'node:url'
import pg from 'pg'
const cwd=fileURLToPath(new URL('.',import.meta.url))
const file=new URL('.env.stack',import.meta.url)
const status=new URL('.env.stack-status',import.meta.url)
if(!existsSync(file)) {
  const secret=randomBytes(48).toString('hex')
  const db=randomBytes(32).toString('hex')
  const jwt=role=>{
    const data=[{typ:'JWT',alg:'HS256'},{role,iss:'supabase',exp:Math.floor(Date.now()/1000)+86400*30}]
      .map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')
    return data+'.'+createHmac('sha256',secret).update(data).digest('base64url')
  }
  const config={DB_PASSWORD:db,JWT_SECRET:secret,ANON_KEY:jwt('anon'),SERVICE_ROLE_KEY:jwt('service_role')}
  writeFileSync(file,Object.entries(config).map(([key,value])=>key+'='+value).join('\n')+'\n',{mode:0o600,flag:'wx'})
}
const env=Object.fromEntries(readFileSync(file,'utf8').trim().split('\n').map(row=>row.split('=')))
const args=['compose','-p','med-v16-homologacao','--env-file','.env.stack','-f','compose.yml']
if(process.argv.includes('--stop')) {
  const stop=spawnSync('docker',[...args,'stop'],{cwd,stdio:'inherit'})
  process.exit(stop.status ?? 1)
}
const dbStatus=spawnSync('docker',[...args,'up','-d','--wait','db'],{cwd,stdio:'inherit'})
if(dbStatus.status!==0) process.exit(dbStatus.status ?? 1)
const dbUrl='postgres://postgres:'+env.DB_PASSWORD+'@127.0.0.1:54322/postgres'
const db=new pg.Client({connectionString:dbUrl})
await db.connect()
try {
  const init=await db.query("select to_regprocedure('auth.jwt()') is null as empty")
  if(init.rows[0].empty) await db.query(readFileSync(new URL('supabase-bootstrap.sql',import.meta.url),'utf8'))
} finally {await db.end()}
const startup=spawnSync('docker',[...args,'up','-d'],{cwd,stdio:'inherit'})
if(startup.status!==0) process.exit(startup.status ?? 1)
writeFileSync(status,JSON.stringify({API_URL:'http://127.0.0.1:54321',DB_URL:dbUrl,ANON_KEY:env.ANON_KEY,SERVICE_ROLE_KEY:env.SERVICE_ROLE_KEY}),{mode:0o600})
const routes={'/auth/v1':54991,'/rest/v1':54992,'/storage/v1':54993}
const server=createServer((req,res)=>{
  const prefix=Object.keys(routes).find(path=>req.url===path || req.url?.startsWith(path+'/') || req.url?.startsWith(path+'?'))
  if(!prefix){res.writeHead(404).end();return}
  const upstream=request({host:'127.0.0.1',port:routes[prefix],method:req.method,
    path:req.url.slice(prefix.length)||'/',headers:req.headers},backend=>{
    res.writeHead(backend.statusCode,backend.headers)
    backend.pipe(res)
  })
  upstream.on('error',()=>res.writeHead(503).end())
  req.pipe(upstream)
})
server.listen(54321,'127.0.0.1',()=>console.log('Gateway da homologação em 127.0.0.1:54321'))
