import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {releaseMetadata} from '../../scripts/release-metadata.mjs'
import {applyFinancePdfPolishV2} from '../../scripts/patch-finance-pdf-polish-v2.mjs'
import {applyInvoicePrintV3} from '../../scripts/patch-invoice-print-v3.mjs'

const repository=fileURLToPath(new URL('../../',import.meta.url))
if(!process.argv[2])throw Error('Informe um diretório novo para o pacote.')
const out=resolve(process.argv[2])
mkdirSync(out,{recursive:false})
function write(path,value) {
  const target=resolve(out,path)
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,value)
}
function copy(source,target) {
  const file=resolve(out,target)
  mkdirSync(dirname(file),{recursive:true})
  copyFileSync(resolve(repository,source),file)
}
const read=path=>readFileSync(resolve(repository,path),'utf8')
const json=(path,value)=>write(path,JSON.stringify(value,null,2)+'\n')
write('public/index.html',read('homologacao/portal/index.html')
  .replace('Portal do Cliente · Homologação</title>','Portal do Cliente</title>')
  .replace('Portal do Cliente · Homologação com dados sintéticos</footer>','Portal do Cliente · Contador Luid Gabriel</footer>'))
for(const name of ['homologacao.css','homologacao.js','presentation.mjs','sw.js'])copy('homologacao/portal/'+name,'public/'+name)
for(const name of ['auth-preview.css','icon-192.png','icon-512.png','sw.js']) copy('portal/'+name,'public/portal/'+name)
const manifest=JSON.parse(read('homologacao/portal/manifest.webmanifest'))
json('public/manifest.webmanifest',{...manifest,name:'Portal do Cliente · Contador Luid Gabriel',short_name:'Portal do Cliente'})
const vercel=JSON.parse(read('portal/vercel.json'))
json('vercel.json',{...vercel,framework:null,outputDirectory:'public',git:{deploymentEnabled:false}})
const app=JSON.parse(read('package.json'))
const homolog=JSON.parse(read('homologacao/package.json'))
json('public/release.json',releaseMetadata('portal-cliente'))
json('package.json',{name:'med-portal-release',version:app.version,private:true,type:'module',engines:{node:'24.x'},
  dependencies:{pg:homolog.dependencies.pg,'@supabase/supabase-js':app.dependencies['@supabase/supabase-js']}})
// Match the MED invoice layout in a clean release checkout.
applyFinancePdfPolishV2(repository)
applyInvoicePrintV3(repository)
await build({entryPoints:[resolve(repository,'homologacao/release/vercel.mjs')],outfile:resolve(out,'api/portal/[route].mjs'),
  bundle:true,format:'esm',platform:'node',target:'node24',packages:'external',logLevel:'warning'})
console.log('Pacote do portal preparado com acesso fechado por padrão.')
