// Run the browser audit with local fixtures only; do not forward production environment variables.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
const env=Object.fromEntries(['PATH','HOME','USER','TMPDIR','TEMP','TMP','LANG','LC_ALL','CI','SYSTEMROOT','PLAYWRIGHT_BROWSERS_PATH'].filter(k=>process.env[k]!=null).map(k=>[k,process.env[k]]))
env.TZ='America/Belem'
env.VITE_MED_PORTAL_V16_ENABLED='false'
function child(args){return spawn(process.execPath,args,{env,stdio:'inherit',cwd:process.cwd()})}
async function run(args){const p=child(args);const [code,signal]=await once(p,'exit');if(code!==0)throw Error('Audit command failed: '+args[0]+' ('+(code??signal)+')')}
// Sources have already been restored and patched by the production build.
// A config-free dev server avoids rerunning non-idempotent legacy patch scripts.
if(process.env.MED_AUDIT_INSTALL_BROWSER!=='false')await run(['homologacao/node_modules/playwright/cli.js','install','chromium'])
const viteServer="import {createServer} from 'vite'; import react from '@vitejs/plugin-react'; const server=await createServer({configFile:false,envFile:false,mode:'audit',plugins:[react()],server:{host:'127.0.0.1',port:4179,strictPort:true,hmr:false}}); await server.listen();"
const server=child(['--input-type=module','-e',viteServer])
try{
 let ready=false
 for(let i=0;i<100;i++){
  if(server.exitCode!==null)throw Error('Local audit server stopped')
  try{const response=await fetch('http://127.0.0.1:4179/audit.html');if(response.ok){ready=true;break}}catch{}
  await delay(250)
 }
 if(!ready)throw Error('Local audit server unavailable')
 await run(['audit/browser.mjs'])
}finally{server.kill()}
