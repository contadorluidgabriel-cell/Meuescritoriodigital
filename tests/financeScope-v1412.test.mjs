import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { saveBucket, planningBuckets } from '../src/lib/financePlanningCustom.js'
import { savePlanningPolicy, planningMonth, simulatePlanning } from '../src/lib/financePlanning.js'
const source=p=>readFileSync(new URL('../src/components/'+p,import.meta.url),'utf8')
test('V14.1.2: strategic goals removed from financial planning and overview, simulator retained',()=>{
 const custom=source('FinancePlanningCustom.jsx'),page=source('FinancePlanning.jsx'),overview=source('FinanceOverviewCustom.jsx')
 assert.doesNotMatch(custom,/Objetivos do escritório|Metas financeiras|Nova meta|savePlanningGoal|removePlanningGoal/)
 assert.doesNotMatch(overview,/Metas cadastradas|planningGoals/)
 assert.match(page,/<PlanningSimulation office=/)
 assert.match(custom,/export function PlanningSimulation/)
 assert.match(custom,/simulatePlanning\(office,selected.month,day,scenario\)/)
 assert.match(overview,/saved\.filter\(id=>id!=='goals'\)/)
})
test('V14.1.2: legacy strategic records are preserved and bucket goals still cap contributions',()=>{
 const office={financeConfig:{planningGoals:[{id:'old',name:'Fechar contrato',type:'clients',target:1}]},finance:[{id:'r',valor:1000,competencia:'2026-12',vencimento:'2026-12-05',status:'Recebido',recebidoEm:'2026-12-05'}],financePayables:[],clients:[]}
 const old=structuredClone(office.financeConfig.planningGoals)
 saveBucket(office,{id:'reserve',name:'Reserva PJ',icon:'shield',goal:200,cap:true})
 savePlanningPolicy(office,{start:'2026-12',withdrawalRules:[],allocationRules:[{bucketId:'reserve',mode:'percent',value:100}]})
 assert.equal(planningBuckets(office).find(b=>b.id==='reserve').goal,200)
 assert.equal(planningMonth(office,'2026-12','2026-12-09').actual.allocations.reserve,200)
 const before=structuredClone(office)
 simulatePlanning(office,'2026-12','2026-12-09',{clients:1,fee:350})
 assert.deepEqual(office,before)
 assert.deepEqual(office.financeConfig.planningGoals,old)
})
