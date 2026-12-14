import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {buildFinanceDocumentBytes} from '../src/lib/financePdf.js'
import {financePortalDocument} from '../homologacao/finance-portal.mjs'
const dir=process.argv[2]
if(!dir) throw Error('Informe diretório temporário de auditoria.')
mkdirSync(dir,{recursive:true})
const client={razao:'Empresa Fictícia de Testes de Documentos e Conferência Financeira Ltda',documento:'00000000000000'}
const base={id:'fixture',clienteId:'c',valor:300,descricao:'Serviço de teste',competencia:'2026-12',vencimento:'2026-12-20',status:'Pendente',faturaEmitidaEm:'2026-12-13',reciboEmitidoEm:'2026-12-13'}
const payment={id:'p',data:'2026-12-12',valorRecebido:100}
const partial={...base,status:'Parcial',pagamentos:[payment]}
const paid={...base,status:'Recebido',pagamentos:[{...payment,valorRecebido:300}]}
const canceled={...partial,status:'Cancelado'}
const account={client_id:'c',permissions:{finance:true}}
const portal=(charge,type)=>financePortalDocument(account,{client,payload:{med_financeiro:[charge]}},{id:charge.id,type},'2026-12-13')
const cases=[
 ['med-open',buildFinanceDocumentBytes({type:'invoice',charge:base,client}),/FATURA/,/300,00/],
 ['med-partial',buildFinanceDocumentBytes({type:'invoice',charge:partial,client}),/FATURA/,/200,00/],
 ['med-receipt',buildFinanceDocumentBytes({type:'receipt',charge:partial,client}),/Parcial/,/100,00/],
 ['med-canceled-receipt',buildFinanceDocumentBytes({type:'receipt',charge:canceled,client}),/Cancelado/,/100,00/],
 ['portal-open',portal(base,'invoice'),/FATURA/,/300,00/],
 ['portal-paid',portal(paid,'receipt'),/RECIBO/,/300,00/],
]
for(const [name,bytes,label,value] of cases){
 assert.ok(bytes,name)
 const file=join(dir,name+'.pdf')
 writeFileSync(file,bytes)
 const info=execFileSync('pdfinfo',[file],{encoding:'utf8'})
 assert.match(info,/Pages:\s+1\b/)
 const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'})
 assert.match(text,label)
 assert.match(text,value)
 execFileSync('pdftoppm',['-f','1','-l','1','-r','110','-png','-singlefile',file,join(dir,name)])
 assert.ok(statSync(join(dir,name+'.png')).size>1000)
 console.log('PDF_RENDER_OK',name)
}
assert.equal(portal(canceled,'invoice'),null)
assert.equal(portal(partial,'receipt'),null)
