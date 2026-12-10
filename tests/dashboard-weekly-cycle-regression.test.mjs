import test from 'node:test'
import assert from 'node:assert/strict'
import {activeExpeditionCycle,expeditionWeek} from '../src/lib/expedition.js'
import {compactProduction} from '../src/lib/expeditionPanel.js'
test('consolidado semanal tem quantidade de ciclos, não array, e renderiza produção',()=>{
 const day='2026-12-10',owner='audit-owner'
 const office={ui:{meuExpedienteV13:[{owner,day,cycles:[{id:'cycle-1',status:'closed',activity:[{key:'synthetic',kind:'task',label:'Tarefa fictícia',amount:1}],manual:[]}]}]}}
 const week=expeditionWeek(office,owner,day)
 assert.equal(week.cycles,1)
 assert.equal(activeExpeditionCycle(week),null)
 assert.ok(compactProduction(office,week).some(r=>r.key==='task'&&r.value===1))
 assert.deepEqual(compactProduction({},expeditionWeek({},owner,day)),[])
})
test('ciclo aberto continua identificado apenas em uma lista de ciclos',()=>{
 assert.equal(activeExpeditionCycle({cycles:0}),null)
 assert.equal(activeExpeditionCycle({cycles:2}),null)
 assert.equal(activeExpeditionCycle({cycles:[{status:'closed'}]}),null)
 assert.equal(activeExpeditionCycle({cycles:[{status:'open'}]}).status,'open')
})
