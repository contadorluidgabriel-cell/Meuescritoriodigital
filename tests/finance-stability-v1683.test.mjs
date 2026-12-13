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
