import {test} from 'node:test'
import assert from 'node:assert/strict'
import {financeTiming,financeByDueMonth,portalToday,portalHomeSummary,visibleFinance} from '../homologacao/portal/presentation.mjs'
const day='2026-12-11'
const charges=[
 {id:'old',due:'2026-11-30',competence:'2026-12',balance:100,status:'Pendente'},
 {id:'late',due:'2026-12-01',balance:30,status:'Parcial'},
 {id:'today',due:day,balance:20,status:'Pendente'},
 {id:'current',due:'2026-12-20',competence:'2026-11',balance:150,status:'Parcial'},
 {id:'future',due:'2027-01-15',competence:'2026-12',balance:250,status:'Pendente'},
 {id:'far',due:'2027-02-15',balance:300,status:'Pendente'},
 {id:'paid',due:'2026-12-15',balance:0,status:'Quitado'},
 {id:'cancel',due:'2027-01-20',balance:1000,status:'Cancelado'},
 {id:'unknown',due:'2026-02-30',balance:7,status:'Pendente'}
]
test('due month separates overdue, current, future and undated without double counting',()=>assert.deepEqual(financeByDueMonth(charges,day),{current:170,overdue:130,future:550,undated:7,nextDue:day}))
test('next month is not payable now, including a future charge with current competence',()=>{assert.equal(financeTiming(charges[4],day),'future');assert.equal(financeTiming(charges[3],day),'current');assert.deepEqual(visibleFinance(charges,'payable','all',day).map(c=>c.id),['old','late','today','current']);assert.deepEqual(visibleFinance(charges,'future','all',day).map(c=>c.id),['future','far']);assert.deepEqual(visibleFinance(charges,'future','2026-12',day).map(c=>c.id),['future'])})
test('December to January reclassifies automatically; only outstanding balance is used',()=>{assert.deepEqual(financeByDueMonth(charges,'2027-01-01'),{current:250,overdue:300,future:300,undated:7,nextDue:'2027-01-15'});assert.equal(financeTiming(charges[4],'2027-01-16'),'overdue')})
test('paid current month and unpaid future month show zero now',()=>{const r=financeByDueMonth([charges[4],charges[6]],day);assert.equal(r.current,0);assert.equal(r.overdue,0);assert.equal(r.future,250);assert.equal(r.nextDue,'2027-01-15')})
test('Minha Empresa uses same buckets and preserves permissions',()=>{const summary=portalHomeSummary({permissions:{finance:true},finance:charges},day);assert.equal(summary.length,1);assert.equal(summary[0].current,170);assert.equal(summary[0].overdue,130);assert.equal(summary[0].nextDue,day);assert.equal(summary[0].undated,7);assert.deepEqual(portalHomeSummary({permissions:{finance:false},finance:charges},day),[]);const future=portalHomeSummary({permissions:{finance:true},finance:[charges[4]]},day);assert.equal(future[0].current,0);assert.equal(future[0].nextFuture,true)})
test('Belém midnight changes month at 03:00 UTC; date and amount validation',()=>{assert.equal(portalToday(new Date('2027-01-01T02:59:59Z')),'2026-12-31');assert.equal(portalToday(new Date('2027-01-01T03:00:00Z')),'2027-01-01');assert.equal(financeTiming({balance:10,due:'2026-02-30'},day),'undated');assert.equal(financeTiming({balance:100,status:'Quitado',due:day},day),'settled');assert.equal(financeByDueMonth([{balance:.1,due:day},{balance:.2,due:day}],day).current,.3)})
