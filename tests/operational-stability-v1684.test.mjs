import {test} from 'node:test'
import assert from 'node:assert/strict'
import {applyQuickTaskAction} from '../src/lib/taskExecution.js'
import {nextTaskDue,reconcileRecurringTaskCalendar} from '../src/lib/taskRecurrence.js'
import {linkProductivity} from '../src/lib/obligationProductivity.js'
import {completeObligationLink} from '../src/lib/obligationExecution.js'
test('rapid actions use latest state and preserve other tasks',()=>{
 const draft={tasks:[{id:'a',status:'Pendente',quantitativo:true,quantidadeTotal:20,quantidadeConcluida:0,subtarefas:[{id:'s1',concluida:false}]},{id:'b',status:'Pendente'}]}
 assert.equal(applyQuickTaskAction(draft,'a',{type:'progress',amount:10}).changed,true)
 assert.equal(applyQuickTaskAction(draft,'b',{type:'complete'}).changed,true)
 assert.equal(applyQuickTaskAction(draft,'a',{type:'progress',amount:10}).changed,true)
 assert.equal(draft.tasks[0].quantidadeConcluida,20)
 assert.equal(draft.tasks[1].status,'Concluída')
 assert.equal(applyQuickTaskAction(draft,'a',{type:'complete'}).changed,false)
 assert.equal(applyQuickTaskAction(draft,'a',{type:'subtask',subtaskId:'s1',index:0}).changed,true)
 assert.equal(applyQuickTaskAction(draft,'a',{type:'complete'}).changed,true)
 assert.equal(applyQuickTaskAction(draft,'a',{type:'complete'}).changed,false)
})
test('quick subtask action resolves stable id after reordering',()=>{
 const draft={tasks:[{id:'a',status:'Pendente',subtarefas:[{id:'s2',concluida:false},{id:'s1',concluida:false}]}]}
 assert.equal(applyQuickTaskAction(draft,'a',{type:'subtask',subtaskId:'s1',index:0}).changed,true)
 assert.equal(draft.tasks[0].subtarefas[0].concluida,false)
 assert.equal(draft.tasks[0].subtarefas[1].concluida,true)
 assert.equal(applyQuickTaskAction(draft,'a',{type:'subtask',subtaskId:'missing',index:0}).changed,false)
})
test('recurrence validates real civil dates and preserves month end in different timezones',()=>{
 const old=process.env.TZ
 try {
  for(const tz of ['America/Belem','UTC','Pacific/Auckland']){
   process.env.TZ=tz
   assert.equal(nextTaskDue('2027-02-30','monthly'),'')
   assert.equal(nextTaskDue('2026-12-31','monthly',31),'2027-01-31')
   assert.equal(nextTaskDue('2027-01-31','monthly',31),'2027-02-28')
   assert.equal(nextTaskDue('2027-02-28','monthly',31),'2027-03-31')
   assert.equal(nextTaskDue('2028-01-31','monthly',31),'2028-02-29')
   const seed={id:'r',titulo:'Rotina',status:'Pendente',prazo:'2026-12-31',recorrencia:'monthly',usaCompetencia:true,competencia:'2026-12'}
   const first=reconcileRecurringTaskCalendar([seed],[],'2027-01-01')
   assert.equal(first.generatedCount,1)
   assert.equal(first.tasks[1].prazo,'2027-01-31')
   assert.equal(first.tasks[1].competencia,'2027-01')
   assert.equal(reconcileRecurringTaskCalendar(first.tasks,[],'2027-01-01').changed,false)
  }
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old}
})
test('custom obligation target remains separate from required pace; unfinished link cannot be completed',()=>{
 const link={clienteId:'c',status:'Em andamento',quantidadePessoas:3023,quantidadeConcluida:175,metaDiariaPersonalizada:70}
 const result=linkProductivity(link,'2026-11-30','2026-10-21')
 assert.equal(result.pending,2848)
 assert.equal(result.daysRemaining,41)
 assert.equal(result.requiredPerDay,70)
 assert.equal(result.dailyGoal,70)
 const obligations=[{id:'o',quantitativo:true,clientes:[link]}]
 const completion=completeObligationLink(obligations,'o','c','2026-10-21')
 assert.equal(completion.changed,false)
 assert.deepEqual(completion.obligations,obligations)
})

import {mergeObligationDetails} from '../src/lib/obligationExecution.js'
import {updateObligationLinkQuantity} from '../src/lib/obligationQuantity.js'
import {collectCalendarEvents} from '../src/lib/calendarEvents.js'
import {collectOperationalWork} from '../src/lib/operationalIntelligence.js'
test('quantitative completion never invents production from missing or invalid counts',()=>{
 for(const quantidadeConcluida of [undefined,null,'',NaN,'invalid',-1,9.5,9]){
  const obligations=[{id:'o',quantitativo:true,clientes:[{clienteId:'c',status:'Pendente',quantidadePessoas:10,quantidadeConcluida}]}]
  const result=completeObligationLink(obligations,'o','c','2026-12-13')
  assert.equal(result.changed,false)
  assert.equal(result.obligations,obligations)
 }
 const duplicate=[{id:'o',clientes:[{clienteId:'c',status:'Pendente'}]},{id:'o',clientes:[{clienteId:'d',status:'Pendente'}]}]
 assert.equal(completeObligationLink(duplicate,'o','c').changed,false)
})
test('details save merges independent company changes but rejects conflict on same company',()=>{
 const a={clienteId:'a',entityType:'client',status:'Pendente',quantidadeConcluida:0}
 const b={clienteId:'b',entityType:'client',status:'Pendente',quantidadeConcluida:0}
 const base=[a,b]
 const edited=[{...a,quantidadeConcluida:10},b]
 const latest=[a,{...b,quantidadeConcluida:20}]
 assert.deepEqual(mergeObligationDetails(base,edited,latest),{ok:true,rows:[edited[0],latest[1]]})
 const conflict=[{...a,quantidadeConcluida:5},b]
 assert.deepEqual(mergeObligationDetails(base,edited,conflict),{ok:false,rows:conflict})
 assert.equal(mergeObligationDetails(base,edited,[b]).ok,false)
 assert.deepEqual(mergeObligationDetails(base,edited,[...latest,{clienteId:'new'}]).rows,[edited[0],latest[1],{clienteId:'new'}])
})
test('completed company disappears from active radar, other companies remain, and reduction reopens only target',()=>{
 const day='2026-12-13'
 const direct={clienteId:'c',entityType:'client',status:'Pendente',quantidadePessoas:10,quantidadeConcluida:0}
 const linked={...direct,entityType:'linkedCompany'}
 const office={clients:[{id:'c',razao:'Direto'}],linkedCompanies:[{id:'c',razao:'Terceirizado'}],obligations:[{id:'o',nome:'REINF',vencimento:day,quantitativo:true,clientes:[direct,linked]}]}
 const events=collectCalendarEvents(office)
 assert.equal(new Set(events.map(e=>e.key)).size,2)
 const work=collectOperationalWork(office,{day})
 assert.equal(new Set(work.map(e=>e.key)).size,2)
 assert.equal(completeObligationLink(office.obligations,'o','c',day).changed,false)
 const done=updateObligationLinkQuantity(office.obligations,'o','c',10,day,'client')
 assert.equal(done.changed,true)
 const after={...office,obligations:done.obligations}
 const active=collectOperationalWork(after,{day})
 assert.equal(active.length,1)
 assert.equal(active[0].client,'Terceirizado')
 assert.equal(collectCalendarEvents(after).filter(e=>e.done).length,1)
 const reopened=updateObligationLinkQuantity(after.obligations,'o','c',8,day,'client')
 assert.equal(reopened.link.status,'Em andamento')
 assert.equal(reopened.link.concluidoEm,'')
 assert.equal(reopened.link.historicoProducao[0].quantidade,8)
 assert.equal(collectOperationalWork({...office,obligations:reopened.obligations},{day}).length,2)
})
