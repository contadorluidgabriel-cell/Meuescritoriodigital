// Release asset budget, measured on production artifacts (not dev server).
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
const portal=process.argv[2]
if(!portal)throw Error('Informe o diretório public do Portal candidato.')
const files=(root)=>readdirSync(root,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(root,e.name)):[join(root,e.name)])
function measure(label,paths,limit){
 const bytes=paths.map(path=>({path,raw:readFileSync(path)})).map(({path,raw})=>({path,bytes:raw.length,gzip:gzipSync(raw).length}))
 const total=bytes.reduce((n,f)=>n+f.gzip,0)
 console.log('ASSET_BUDGET',JSON.stringify({label,gzipBytes:total,limit,files:bytes}))
 assert.ok(paths.length>0,label+' sem arquivos')
 assert.ok(total<=limit,label+' excedeu orçamento gzip: '+total+' > '+limit)
}
// Vite lists the entry and its static dependencies as module scripts / preloads.
const entryHtml=readFileSync('dist/index.html','utf8')
const initialJs=[...new Set([...entryHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map(m=>'dist'+m[1]))]
measure('MED JavaScript inicial',initialJs,250000)
const med=files('dist/assets')
measure('MED JavaScript total',med.filter(p=>p.endsWith('.js')),400000)
measure('MED CSS total',med.filter(p=>p.endsWith('.css')),75000)
measure('Portal JavaScript público',files(portal).filter(p=>/\.(js|mjs)$/.test(p)),40000)
measure('Portal CSS público',files(portal).filter(p=>p.endsWith('.css')),40000)
