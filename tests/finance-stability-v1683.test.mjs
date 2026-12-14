import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildInstallmentCharges,addPaymentToCharge,paymentSummary,removePaymentFromCharge} from '../src/lib/financePro.js'
import {financePortalData} from '../homologacao/finance-portal.mjs'
const money=c=>c/100
const cents=v=>Math.round(v*100)
function split(total,parts,n){
 let id=0
 return buildInstallmentCharges({id:'fixture',clienteId:'a',valor:money(total),vencimento:'2026-12-31',competencia:'2026-12',compartilhado:true,compartilhadoMinhaParte:money(parts[0]),compartilhadoPartesParceiros:parts.slice(1).map((v,i)=>({parceiroId:'p'+i,valor:money(v)}))},n,p=>p+'-'+(++id))
}
function check(total,parts,n){
 const rows=split(total,parts,n)
 assert.equal(rows.length,n)
 const actual=parts.map(()=>0)
 let billed=0
 for(const row of rows){
  const values=[row.compartilhadoMinhaParte,...row.compartilhadoPartesParceiros.map(p=>p.valor)].map(cents)
  assert.ok(values.every(x=>Number.isSafeInteger(x)&&x>=0),'negative or invalid share')
  assert.equal(values.reduce((a,b)=>a+b,0),cents(row.valor),'installment must reconcile')
  assert.equal(cents(row.compartilhadoParceiroParte),values[1]??0)
  values.forEach((v,i)=>actual[i]+=v)
  billed+=cents(row.valor)
 }
 assert.equal(billed,total)
 assert.deepEqual(actual,parts)
 return rows
}
test('shared installments never overallocate a small partner or produce negative shares',()=>{
 check(3,[1,1,1],3)
 const rows=check(10000,[4903,5096,1],12)
 assert.equal(rows[1].vencimento,'2027-01-31')
 assert.equal(rows[2].vencimento,'2027-02-28')
 assert.equal(rows[2].competencia,'2027-02')
})
test('shared installments reconcile cent by cent across 600 deterministic cases',()=>{
 let seed=1683
 const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
 for(let i=0;i<600;i++){
  const total=1+rand(100000),a=rand(total+1),b=rand(total-a+1),c=total-a-b
  check(total,[a,b,c],2+rand(59))
 }
})
test('inconsistent allocation is rejected instead of producing an unbalanced installment',()=>{
 assert.throws(()=>split(10000,[4000,5000,0],3),/soma do rateio/)
})
test('partial payment and reversal reconcile MED and Portal',()=>{
 const base={id:'fixture',clienteId:'a',valor:300,vencimento:'2026-12-10',competencia:'2026-11',status:'Pendente'}
 const paid=addPaymentToCharge(base,{id:'payment',data:'2026-12-11',valorRecebido:105,desconto:10,acrescimo:5})
 const portal=charge=>financePortalData({client_id:'a',permissions:{finance:true}},{client:{razao:'Fixture'},payload:{med_financeiro:[charge]}},'2026-12-13').finance[0]
 assert.equal(paymentSummary(paid).balance,190)
 assert.equal(portal(paid).balance,190)
 assert.equal(portal(paid).cash,105)
 assert.equal(portal(paid).receiptAvailable,false)
 const reversed=removePaymentFromCharge(paid,'payment','2026-12-13')
 assert.equal(paymentSummary(reversed).balance,300)
 assert.equal(portal(reversed).balance,300)
 assert.equal(portal(reversed).cash,0)
})

import {buildMissingRecurringCharges} from '../src/lib/financeRecurring.js'
import {applyFeeAdjustment} from '../src/lib/financeEditing.js'
import {reconcileProcessCancellationFinance,processCancellationSummary} from '../src/lib/processCancellation.js'
import {settlementEntries} from '../src/lib/sharedWork.js'
test('canceled process retains actual cash until reversal and cannot create new debt',()=>{
 const base={id:'charge-a',clienteId:'a',origemTipo:'Processo',origemId:'proc',valor:300,vencimento:'2026-12-10',status:'Pendente'}
 const paid=addPaymentToCharge(base,{id:'p1',data:'2026-12-01',valorRecebido:100})
 const process={id:'proc',status:'Cancelado',financeiroValor:300,cancelamentoValorDevido:0,cancelamentoData:'2026-12-13'}
 const canceled=reconcileProcessCancellationFinance([paid],process).finance[0]
 assert.equal(canceled.status,'Cancelado')
 assert.equal(paymentSummary(canceled).receivedCash,100)
 assert.equal(processCancellationSummary(process,[canceled]).balance,0)
 assert.throws(()=>addPaymentToCharge(canceled,{data:'2026-12-13',valorRecebido:10}),/cancelada/)
 const reverted=removePaymentFromCharge(canceled,'p1','2026-12-13')
 assert.equal(reverted.status,'Cancelado')
 assert.equal(reverted.saldo,0)
 assert.equal(paymentSummary(reverted).receivedCash,0)
 const portal=financePortalData({client_id:'a',permissions:{finance:true}},{client:{razao:'Fixture'},payload:{med_financeiro:[reverted]}},'2026-12-13').finance[0]
 assert.equal(portal.balance,0)
 assert.equal(portal.pixAvailable,false)
 assert.equal(portal.invoiceAvailable,false)
 assert.equal(reconcileProcessCancellationFinance([reverted],process).changed,false)
})
test('invalid reversal id does not silently remove a legacy receipt; explicit legacy reversal works',()=>{
 const legacy={id:'l',valor:200,status:'Recebido',recebidoEm:'2026-12-01'}
 assert.equal(removePaymentFromCharge(legacy,'missing'),legacy)
 const reversed=removePaymentFromCharge(legacy,'legacy-l','2026-12-13')
 assert.equal(reversed.status,'Pendente')
 assert.equal(reversed.saldo,200)
 assert.equal(paymentSummary(reversed).receivedCash,0)
})
test('historical recurring shared fees conserve the amount and do not duplicate charges',()=>{
 const initial={id:'a',razao:'Fixture',status:'Ativo',relacionamento:'Recorrente',mensalidade:300,vencimento:31,perfilAtendimento:'Compartilhado',parceiroIds:['p'],parceiroId:'p',compartilhadoRecebedor:'Escritorio',compartilhadoMinhaParte:200,compartilhadoPartesParceiros:[{parceiroId:'p',valor:100}],compartilhadoParceiroParte:100}
 const client=applyFeeAdjustment(initial,{valor:450,competenciaInicio:'2027-01'})
 const old=buildMissingRecurringCharges({clients:[client],competence:'2026-12'})[0]
 const next=buildMissingRecurringCharges({clients:[client],competence:'2027-02'})[0]
 assert.equal(old.valor,300)
 assert.equal(old.compartilhadoMinhaParte,200)
 assert.equal(old.compartilhadoPartesParceiros[0].valor,100)
 assert.equal(next.valor,450)
 assert.equal(next.compartilhadoMinhaParte,300)
 assert.equal(next.compartilhadoPartesParceiros[0].valor,150)
 assert.equal(next.vencimento,'2027-02-28')
 assert.equal(buildMissingRecurringCharges({clients:[client],finance:[old],competence:'2026-12'}).length,0)
 const paid=addPaymentToCharge(old,{data:'2026-12-13',valorRecebido:150})
 assert.deepEqual(settlementEntries(paid,client).map(x=>[x.parceiroId,x.valor]),[['p',50]])
})
test('posted partner settlement prevents reversing customer payment before reconciliation',()=>{
 const charge={id:'c',valor:200,status:'Recebido',pagamentos:[{id:'p',data:'2026-12-01',valorRecebido:200}],compartilhado:true,compartilhadoAcertos:[{parceiroId:'p',tipo:'aPagar',valor:50}]}
 assert.throws(()=>removePaymentFromCharge(charge,'p'),/Corrija o acerto/)
 assert.equal(paymentSummary(charge).receivedCash,200)
})

import {addPaymentToPayable,removePaymentFromPayable,payableSummary,financeOverview} from '../src/lib/financeComplete.js'
import {financeMetrics} from '../src/lib/financePro.js'
test('canceled payable cannot accept a new payment or reopen after reversal',()=>{
 const original={id:'expense',valor:300,status:'Pendente',vencimento:'2026-12-05',competencia:'2026-12'}
 const paid=addPaymentToPayable(original,{id:'p1',data:'2026-12-03',valorPago:100})
 const canceled={...paid,status:'Cancelado',saldo:0}
 assert.equal(payableSummary(canceled).paidCash,100)
 assert.equal(financeOverview({financePayables:[canceled]},{day:'2026-12-13'}).payableOpen,0)
 assert.throws(()=>addPaymentToPayable(canceled,{data:'2026-12-13',valorPago:10}),/cancelada/)
 assert.equal(removePaymentFromPayable(canceled,'missing'),canceled)
 const reversed=removePaymentFromPayable(canceled,'p1','2026-12-13')
 assert.equal(reversed.status,'Cancelado')
 assert.equal(reversed.saldo,0)
 assert.equal(payableSummary(reversed).paidCash,0)
 assert.equal(financeOverview({financePayables:[reversed]},{day:'2026-12-13'}).payableOpen,0)
})
test('charge metrics retain documented receipts on canceled charges without billing or debt',()=>{
 const base={id:'c',clienteId:'a',valor:300,competencia:'2026-12',vencimento:'2026-12-05',status:'Cancelado',pagamentos:[{id:'p1',data:'2026-12-03',valorRecebido:100}]}
 const open={id:'o',clienteId:'a',valor:50.2,competencia:'2026-12',vencimento:'2026-12-05',status:'Pendente'}
 const small={...open,id:'s',valor:.1}
 const metrics=financeMetrics([base,open,small],{competence:'2026-12',day:'2026-12-13'})
 assert.deepEqual(metrics,{billed:50.3,received:100,open:50.3,overdue:50.3,recurring:0,single:50.3})
 assert.equal(financeOverview({finance:[base,open,small]},{day:'2026-12-13'}).entriesMonth,100)
 assert.equal(financeOverview({finance:[base,open,small]},{day:'2026-12-13'}).receivableOpen,50.3)
})
test('monthly fee generation deduplicates a repeated client within a batch and preserves valid dates',()=>{
 const client={id:'a',status:'Ativo',relacionamento:'Recorrente',mensalidade:100,vencimento:10.5}
 let id=0
 const first=buildMissingRecurringCharges({clients:[client,{...client,id:'a'},{...client,id:'b',vencimento:31}],competence:'2027-02',makeId:()=>String(++id)})
 assert.equal(first.length,2)
 assert.deepEqual(first.map(r=>r.vencimento),['2027-02-10','2027-02-28'])
 assert.equal(buildMissingRecurringCharges({clients:[client],finance:first,competence:'2027-02'}).length,0)
})

import {chargeDeletionError} from '../src/lib/financePro.js'
import {buildFinanceDocumentBytes} from '../src/lib/financePdf.js'
import {financePortalDocument} from '../homologacao/finance-portal.mjs'
import {processDeletionError} from '../src/lib/processHistory.js'
test('process charge and partner settlement history cannot be silently deleted',()=>{
 const process={id:'proc',status:'Novo'}
 const linked={id:'charge',valor:300,status:'Pendente',origemTipo:'Processo',origemId:'proc'}
 assert.match(processDeletionError(process,[linked]),/histórico financeiro/)
 assert.match(chargeDeletionError(linked),/vinculada a processo/)
 assert.match(chargeDeletionError({status:'Cancelado'}),/histórico/)
 assert.match(chargeDeletionError({valor:300,status:'Recebido'}),/histórico/)
 assert.match(chargeDeletionError({status:'Pendente',compartilhadoAcertos:[{id:'settlement',voidedAt:'2026-12-13'}]}),/histórico/)
 assert.equal(chargeDeletionError({id:'manual',valor:300,status:'Pendente'}),'')
})
test('canceled charges cannot produce payable invoices, including through Portal',()=>{
 const charge={id:'c',clienteId:'a',valor:300,status:'Cancelado',competencia:'2026-12',vencimento:'2026-12-10',pagamentos:[{id:'p1',data:'2026-12-02',valorRecebido:100}]}
 const client={razao:'Empresa fixture'}
 assert.throws(()=>buildFinanceDocumentBytes({type:'invoice',charge,client}),/cancelada/)
 const data={client,payload:{med_financeiro:[charge]}}
 assert.equal(financePortalDocument({client_id:'a',permissions:{finance:true}},data,{id:'c',type:'invoice'},'2026-12-13'),null)
 const receipt=Buffer.from(buildFinanceDocumentBytes({type:'receipt',charge,client})).toString('latin1')
 assert.match(receipt,/\(Cancelado\)/)
 assert.match(receipt,/TOTAL RECEBIDO/)
})
test('MED receipt of partial payment does not claim full settlement; Portal blocks settlement receipt',()=>{
 const charge={id:'p',clienteId:'a',valor:300,status:'Parcial',competencia:'2026-12',vencimento:'2026-12-10',pagamentos:[{id:'p1',data:'2026-12-02',valorRecebido:100}]}
 const client={razao:'Empresa fixture'}
 const receipt=Buffer.from(buildFinanceDocumentBytes({type:'receipt',charge,client})).toString('latin1')
 assert.match(receipt,/\(Parcial\)/)
 assert.match(receipt,/TOTAL RECEBIDO/)
 assert.equal(financePortalDocument({client_id:'a',permissions:{finance:true}},{client,payload:{med_financeiro:[charge]}},{id:'p',type:'receipt'},'2026-12-13'),null)
})

import {cashMovements,buildRecurringEntries} from '../src/lib/financeComplete.js'
import {officeCustomerCash} from '../src/lib/partnerAccounting.js'
test('each party receives: successive small payments preserve total office share in cash',()=>{
 const charge={id:'cents',clienteId:'a',valor:.03,compartilhado:true,compartilhadoRecebedor:'CadaUm',compartilhadoMinhaParte:.01,parceiroIds:['p'],compartilhadoPartesParceiros:[{parceiroId:'p',valor:.02}],status:'Recebido',pagamentos:[1,2,3].map(i=>({id:'p'+i,data:'2026-12-0'+i,valorRecebido:.01}))}
 const rows=cashMovements({finance:[charge]})
 assert.equal(rows.reduce((s,row)=>s+cents(row.valor),0),1)
 assert.equal(rows.length,1)
 assert.equal(rows[0].sourcePaymentId,'p2')
 const whole=officeCustomerCash(charge,{}, {valorRecebido:.03})
 assert.equal(whole,.01)
})
test('stable recurring identities converge on two independent devices and alternate honorarium source',()=>{
 const client={id:'a',status:'Ativo',relacionamento:'Recorrente',mensalidade:100}
 const competence='2027-01'
 const fromA=buildMissingRecurringCharges({clients:[client],competence})[0]
 const fromB=buildMissingRecurringCharges({clients:[client],competence})[0]
 assert.equal(fromA.id,fromB.id)
 const office={financeRecurrences:[{id:'r1',tipo:'receita',clienteId:'a',categoriaId:'rec-honorarios',valor:100},{id:'r2',tipo:'despesa',valor:50}]}
 const first=buildRecurringEntries(office,competence),second=buildRecurringEntries(office,competence)
 assert.equal(first.receivables[0].id,fromA.id)
 assert.deepEqual(first,second)
 assert.notEqual(first.payables[0].id,fromA.id)
 assert.equal(buildRecurringEntries({...office,finance:[fromA],financePayables:first.payables},competence).receivables.length,0)
 assert.equal(buildMissingRecurringCharges({clients:[client],finance:first.receivables,competence}).length,0)
})
