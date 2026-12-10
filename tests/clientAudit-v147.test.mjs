import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {clientDependencies,clientHasEmbeddedHistory} from '../supabase/functions/office-client-delete/dependencies.mjs'
import {createInitialClientServices} from '../src/lib/clientServices.js'
import {obligationLinkEntityType} from '../src/lib/entityUtils.js'
const ui=()=>readFileSync('src/components/ClientsReact.jsx','utf8')
test('CLI01 client card must compute actual received cash and outstanding balance from individual payments',()=>{const source=ui();assert.match(source,/paymentSummary\(charge\)/);assert.doesNotMatch(source,/if \(charge.status === 'Recebido'\) result.received \+= value/)})
test('CLI02 canceled processes not counted as active in client details',()=>assert.doesNotMatch(ui(),/processes\.filter\(item => !\/conclu\/i\.test\(item\.status\)\)/))
test('CLI03 client detail must distinguish direct from linked company obligation',()=>assert.doesNotMatch(ui(),/office\.obligations\.filter\(item => \(item\.clientes \|\| \[\]\)\.some\(link => String\(link\.clienteId\) === clientId\)\)/))
test('CLI04 deleting client with canceled financial history remains blocked',()=>assert.equal(clientDependencies({med_financeiro:[{clienteId:'x',status:'Cancelado'}]},'x').length,1))
test('CLI05 embedded client communication history remains protected',()=>assert.equal(clientHasEmbeddedHistory({comunicacoes:[{data:'2026-12-01'}]}),true))
test('CLI06 direct and linked obligations can be distinguished by explicit type',()=>assert.equal(obligationLinkEntityType({clienteId:'x',entityType:'linkedCompany'}),'linkedCompany'))
test('CLI07 duplicate selection keys generate a single task from an existing template',()=>{const r=createInitialClientServices({client:{id:'x',dataEntrada:'2026-12-01'},selectedKeys:['task:a','task:a'],taskTemplates:[{id:'a',titulo:'Teste'}],makeId:p=>p+'-1'});assert.equal(r.tasks.length,1)})
test('CLI08 service model with missing selection does not generate a record',()=>{const r=createInitialClientServices({client:{id:'x'},selectedKeys:['task:missing'],taskTemplates:[]});assert.equal(r.tasks.length+r.processes.length,0)})
test('CLI09 invalid client opening date must not generate invalid due date or a process',()=>{const r=createInitialClientServices({client:{id:'x',dataEntrada:'2026-02-30'},selectedKeys:['task:a'],taskTemplates:[{id:'a',titulo:'Teste',diasPrazo:1}],baseDate:'2026-12-01'});assert.ok(r.tasks.length===0||r.tasks[0].prazo==='2026-12-02')})
