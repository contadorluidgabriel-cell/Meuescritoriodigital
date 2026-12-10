import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('published legacy HTML uses authenticated bridge and equals patched build source',()=>{
 const actual=readFileSync('dist/legacy-v10-7.html','utf8')
 const patched=readFileSync('legacy-v10-7.html','utf8')
 assert.equal(actual,patched)
 assert.match(actual,/MED_TRUSTED_EMBED_AUTH_V1/)
 assert.match(actual,/Do not hydrate or synchronize the obsolete office_snapshots database/)
})
test('platform administration is placed inside settings',()=>{
 const app=readFileSync('src/App.jsx','utf8')
 const main=app.indexOf('<main className="react-workspace"')
 const admin=app.indexOf("{view === 'configuracoes' ? <PlatformAdmin")
 assert.ok(main>=0&&admin>main)
})
