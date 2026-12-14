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
