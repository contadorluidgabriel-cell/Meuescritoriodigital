import {test} from 'node:test'
import assert from 'node:assert/strict'
import {financeDisplayTotals,visibleFinance,serviceProgress} from './presentation.mjs'
const records=[
 {competence:'2026-12',due:'2026-12-01',total:800,cash:130,balance:670,status:'Parcial',overdue:true},
 {competence:'2026-11',total:150,cash:150,balance:0,status:'Quitado',overdue:false},
 {competence:'2026-12',total:200,cash:20,balance:180,status:'Cancelado',overdue:true},
]
test('sum only authoritative amounts; cancelled cash remains, cancelled debt does not',()=>assert.deepEqual(financeDisplayTotals(records),{received:300,open:670,billed:950,overdue:670}))
test('cent-based aggregation avoids floating point drift',()=>assert.equal(financeDisplayTotals([{cash:0.1},{cash:0.2}]).received,0.3))
test('empty and absent lists produce zero',()=>assert.deepEqual(financeDisplayTotals(null),{received:0,open:0,billed:0,overdue:0}))
test('finance filters use recorded competence and exclude cancelled debt',()=>{assert.deepEqual(visibleFinance(records,'open','2026-12'),[records[0]]);assert.deepEqual(visibleFinance(records,'overdue','all','2026-12-11'),[records[0]]);assert.deepEqual(visibleFinance(records,'Quitado','2026-12'),[]);assert.deepEqual(visibleFinance(records,'Cancelado'),[records[2]])})
test('progress uses server-provided values without inventing estimates',()=>{for(const value of [null,undefined,'50',-1,101,NaN])assert.equal(serviceProgress(value),null);assert.equal(serviceProgress(0),0);assert.equal(serviceProgress(50.4),50);assert.equal(serviceProgress(100),100)})

import {portalInstallMode,portalInstallGuide} from './presentation.mjs'
test('V16.6.5: instalação considera dispositivo, prompt nativo e modo standalone',()=>{
 const cases=[
  [{standalone:true,canPrompt:true,userAgent:'Android'},'installed'],
  [{canPrompt:true,userAgent:'Android'},'native'],
  [{userAgent:'Mozilla iPhone Safari'},'ios'],
  [{userAgent:'Mozilla iPad Safari'},'ios'],
  [{platform:'MacIntel',maxTouchPoints:5},'ios'],
  [{platform:'MacIntel',maxTouchPoints:0},'desktop'],
  [{userAgent:'Mozilla Android Chrome'},'android'],
  [{userAgent:'Mozilla Windows Chrome'},'desktop'],
  [{},'desktop']
 ]
 for(const [input,expected] of cases)assert.equal(portalInstallMode(input),expected)
})
test('V16.6.5: instruções manuais não prometem instalação ou acesso offline',()=>{
 assert.equal(portalInstallGuide('native').native,true)
 assert.equal(portalInstallGuide('installed').steps.length,0)
 for(const mode of ['ios','android','desktop']){
  const guide=portalInstallGuide(mode);assert.ok(guide.title&&guide.description&&guide.steps.length)
  assert.equal(Boolean(guide.native),false)
 }
})
