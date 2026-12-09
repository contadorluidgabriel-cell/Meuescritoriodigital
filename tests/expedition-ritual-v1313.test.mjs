import test from 'node:test'
import assert from 'node:assert/strict'
import { openingRitual, closingRitual } from '../src/lib/expeditionRitual.js'
import { expeditionDay, startExpedition, closeExpedition, expeditionForDay, recordExpeditionMutation } from '../src/lib/expedition.js'
const stamp='2026-12-09T18:00:00Z', day=expeditionDay(stamp),owner='owner'
const office=()=>({ui:{},tasks:[{id:'t',titulo:'Folha',status:'Pendente',prazo:day}],processes:[],obligations:[],clients:[]})
test('V13.1.3: opening counts reflect Meu Dia without changing office',()=>{const o=office(),before=structuredClone(o);const v=openingRitual(o,null,day);assert.equal(v.number,1);assert.equal(v.items.find(x=>x.key==='task').value,1);assert.deepEqual(o,before)})
test('V13.1.3: reopening shows next cycle and contextual message',()=>{const o=office();startExpedition(o,owner,day,stamp);closeExpedition(o,owner,day,stamp);const v=openingRitual(o,expeditionForDay(o,owner,day),day);assert.equal(v.number,2);assert.ok(v.message.title)})
test('V13.1.3: closing uses real positive daily production, no client details',()=>{const o=office();startExpedition(o,owner,day,stamp);const n=structuredClone(o);n.tasks[0].status='Concluída';recordExpeditionMutation(o,n,owner,stamp);closeExpedition(n,owner,day,stamp);const v=closingRitual(n,expeditionForDay(n,owner,day));assert.deepEqual(v.items,[{key:'task',value:1,label:'Tarefa concluída'}]);assert.equal(v.priority,null);assert.equal(JSON.stringify(v.items).includes('Folha'),false)})
test('V13.1.3: closing reports saved priority result, not current state',()=>{const o=office();startExpedition(o,owner,day,stamp,0,[],[{key:'t',id:'t',type:'task',label:'Folha'}]);closeExpedition(o,owner,day,stamp);o.tasks[0].status='Concluída';assert.deepEqual(closingRitual(o,expeditionForDay(o,owner,day)).priority,{done:0,total:1})})
test('V13.1.3: no fabricated progress or priority result on empty or legacy day',()=>{const v=closingRitual({}, {day,status:'closed',cycles:[{status:'closed',priorities:[{id:'t'}]}],activity:[]});assert.deepEqual(v.items,[]);assert.equal(v.priority,null);assert.ok(v.message.title)})
