import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('published legacy HTML equals patched source',()=>{
 const actual=readFileSync('dist/legacy-v10-7.html','utf8')
 assert.equal(actual,readFileSync('legacy-v10-7.html','utf8'))
 assert.match(actual,/MED_TRUSTED_EMBED_AUTH_V1/)
})
test('settings use native route and inline platform panel',()=>{
 const app=readFileSync('src/App.jsx','utf8')
 const native=readFileSync('src/components/NativeSettings.jsx','utf8')
 const admin=readFileSync('src/components/PlatformAdmin.jsx','utf8')
 assert.ok(app.includes("view === 'configuracoes' ? <NativeSettings"))
 assert.ok(app.includes("view !== 'configuracoes' && view !=="))
 assert.ok(native.includes('<PlatformAdmin'))
 assert.doesNotMatch(native,/<iframe|ed_cloud_session|localStorage/)
 assert.ok(admin.includes('med-platform-inline'))
 assert.doesNotMatch(admin,/med-platform-overlay/)
})
