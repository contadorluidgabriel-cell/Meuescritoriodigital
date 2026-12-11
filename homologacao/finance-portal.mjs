import {previewFinance} from '../src/lib/portalAdminPreview.js'
import {PIX,buildFinanceDocumentBytes} from '../src/lib/financePdf.js'
import {validProcessDate} from '../src/lib/processCancellation.js'
const rows=v=>Array.isArray(v)?v:[]
const date=v=>validProcessDate(v)?v:''
export const canPay=c=>!!c && c.status!=='Cancelado' && c.status!=='Quitado' && typeof c.balance==='number' && c.balance>0
export const canReceipt=c=>!!c && c.status==='Quitado' && c.cash>0 && c.payments.some(p=>date(p.date))
export function financePortalData(account,data,day){
 if(account.permissions?.finance!==true)return {finance:[],financePix:null,financeContract:null}
 const finance=previewFinance(data.payload.med_financeiro,account.client_id,day)
  .map(c=>({...c,invoiceAvailable:canPay(c)||c.status==='Quitado',receiptAvailable:canReceipt(c)}))
 const c=data.client
 const monthly=Number(c?.mensalidade)
 const financeContract=c?.relacionamento==='Recorrente'&&Number.isFinite(monthly)&&monthly>0
  ?{description:'Honorários contábeis',periodicity:'Mensal',value:monthly}:null
 return {finance,financePix:finance.some(canPay)?{key:PIX.key,name:PIX.name,bank:PIX.bank}:null,financeContract}
}
export function financePortalDocument(account,data,body,day){
 if(account.permissions?.finance!==true||typeof body?.id!=='string'||body.id.length>200||!['invoice','receipt'].includes(body.type))return null
 const eligible=financePortalData(account,data,day).finance.filter(c=>c.id===body.id)
 if(eligible.length!==1)return null
 const c=eligible[0]
 if(body.type==='invoice'&&!c.invoiceAvailable||body.type==='receipt'&&!c.receiptAvailable)return null
 const sources=rows(data.payload.med_financeiro).filter(r=>String(r?.id)===c.id&&String(r?.clienteId)===String(account.client_id)&&!r.deletedAt&&(!r.entityType||r.entityType==='client')&&(!r.entidadeTipo||['cliente','client','direto'].includes(r.entidadeTipo)))
 if(sources.length!==1)return null
 const source=sources[0]
 const charge={id:c.id,descricao:c.description,valor:c.total,vencimento:c.due,competencia:c.competence,status:c.status==='Quitado'?'Recebido':c.status,
  faturaEmitidaEm:date(source.faturaEmitidaEm)||day,reciboEmitidoEm:date(source.reciboEmitidoEm),
  pagamentos:c.payments.map(p=>({data:p.date,valorRecebido:p.value,desconto:p.discount,acrescimo:p.surcharge}))}
 const client={razao:String(data.client.razao||data.client.nome||data.client.fantasia||'Cliente').slice(0,200),documento:String(data.client.documento||'').slice(0,32)}
 return Buffer.from(buildFinanceDocumentBytes({type:body.type,charge,client}))
}
