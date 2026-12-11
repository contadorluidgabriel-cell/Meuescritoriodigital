import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
const here=fileURLToPath(new URL('.',import.meta.url))
const read=(root,path)=>readFileSync(join(root,path),'utf8')
const enumerate=(root,dir='')=>readdirSync(join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?enumerate(root,join(dir,e.name)):[join(dir,e.name)])
test('release package contains required static assets and no fixture files',()=>{
 const temp=mkdtempSync(join(tmpdir(),'med-portal-package-'))
 const out=join(temp,'release')
 try{
  execFileSync(process.execPath,[resolve(here,'build.mjs'),out],{stdio:'pipe',env:{PATH:process.env.PATH}})
  const expected=['public/index.html','public/release.json','public/homologacao.css','public/homologacao.js','public/presentation.mjs','public/sw.js','public/manifest.webmanifest','public/portal/auth-preview.css','public/portal/icon-192.png','public/portal/icon-512.png','public/portal/sw.js','api/portal/[route].mjs','package.json','vercel.json'].sort()
  assert.deepEqual(enumerate(out).sort(),expected)
  const release=JSON.parse(read(out,'public/release.json'))
  const sourcePackage=JSON.parse(read(resolve(here,'../..'),'package.json'))
  assert.equal(release.application,'portal-cliente')
  assert.equal(release.version,sourcePackage.version)
  assert.equal(JSON.parse(read(out,'package.json')).version,sourcePackage.version)
  const expectedCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:resolve(here,'../..'),encoding:'utf8'}).trim()
  assert.equal(release.sourceCommit,expectedCommit)
  assert.deepEqual(Object.keys(release).sort(),['application','sourceCommit','version'])
  const html=read(out,'public/index.html')
  for(const path of ['./homologacao.js','./homologacao.css','./manifest.webmanifest','/portal/auth-preview.css','/portal/icon-192.png'])assert.ok(html.includes(path))
  assert.ok(!html.includes('Homologação com dados sintéticos'))
  assert.ok(read(out,'public/homologacao.js').includes("from './presentation.mjs'"))
  const manifest=JSON.parse(read(out,'public/manifest.webmanifest'))
  for(const icon of manifest.icons)assert.ok(expected.includes('public'+icon.src))
  const config=JSON.parse(read(out,'vercel.json'))
  assert.equal(config.git.deploymentEnabled,false)
  assert.equal(config.outputDirectory,'public')
  const headers=config.headers.flatMap(x=>x.headers)
  assert.ok(headers.some(x=>x.key==='Cache-Control'&&x.value==='no-store'))
  assert.ok(headers.some(x=>x.key==='X-Robots-Tag'&&x.value.includes('noindex')))
  assert.ok(read(out,'public/sw.js').includes('/portal/sw.js'))
  assert.ok(read(out,'api/portal/[route].mjs').length>0)
 }finally{rmSync(temp,{recursive:true,force:true})}
})
