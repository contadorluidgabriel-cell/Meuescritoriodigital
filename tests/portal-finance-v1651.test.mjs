import {test} from 'node:test'
import assert from 'node:assert/strict'
import {financePortalData,financePortalDocument} from '../homologacao/finance-portal.mjs'
const day='2026-12-11'
const account={client_id:'a',permissions:{finance:true}}
const data={client:{razao:'Cliente sintético',relacionamento:'Recorrente',mensalidade:250},payload:{med_financeiro:[
 {id:'a1',clienteId:'a',descricao:'NOTA INTERNA',origem:'recorrente',valor:250,vencimento:'2026-12-15',competencia:'2026-12',status:'Pendente'},
 {id:'a2',clienteId:'a',valor:200,status:'Recebido',recebidoEm:'2026-12-02',vencimento:'2026-12-01'},
 {id:'a3',clienteId:'a',valor:100,status:'Cancelado'},
 {id:'b1',clienteId:'b',valor:999,status:'Pendente'},
 {id:'p1',clienteId:'a',entityType:'partner',valor:900}
]}}
test('financeiro: somente cobranças diretas e PIX com saldo autorizado',()=>{const r=financePortalData(account,data,day);assert.deepEqual(r.finance.map(c=>c.id).sort(),['a1','a2','a3']);assert.ok(r.financePix.key);assert.equal(r.financeContract.value,250);assert.ok(!JSON.stringify(r).includes('NOTA INTERNA'));assert.deepEqual(financePortalData({...account,permissions:{}},data,day),{finance:[],financePix:null,financeContract:null})})
test('financeiro: baixa do MED controla situação e disponibilidade de PIX',()=>{const d=structuredClone(data);d.payload.med_financeiro[0].status='Recebido';d.payload.med_financeiro[0].recebidoEm=day;const r=financePortalData(account,d,day);assert.equal(r.finance.find(c=>c.id==='a1').status,'Quitado');assert.equal(r.financePix,null);assert.equal(r.finance.find(c=>c.id==='a1').receiptAvailable,true)})
test('financeiro: documentos reavaliam autorização, vínculo e situação',()=>{for(const id of ['b1','p1','a3','inexistente'])assert.equal(financePortalDocument(account,data,{id,type:'invoice'},day),null);assert.equal(financePortalDocument(account,data,{id:'a1',type:'receipt'},day),null);assert.equal(financePortalDocument({...account,permissions:{}},data,{id:'a1',type:'invoice'},day),null);for(const [id,type,title] of [['a1','invoice','FATURA'],['a2','receipt','RECIBO']]){const pdf=financePortalDocument(account,data,{id,type},day).toString('latin1');assert.match(pdf,/^%PDF-1.4/);assert.ok(pdf.includes(title));assert.ok(!pdf.includes('NOTA INTERNA'))}})
test('financeiro: pagamento parcial preserva saldo e não emite recibo de quitação',()=>{const d=structuredClone(data);d.payload.med_financeiro[0].pagamentos=[{data:day,valorRecebido:100,desconto:10,acrescimo:5}];const c=financePortalData(account,d,day).finance.find(c=>c.id==='a1');assert.equal(c.balance,145);assert.equal(c.status,'Parcial');assert.equal(c.receiptAvailable,false)})
