import {monthlyFeeForCompetence} from '../src/lib/financeEditing.js'
import {previewFinance} from '../src/lib/portalAdminPreview.js'
import {PIX,buildFinanceDocumentBytes} from '../src/lib/financePdf.js'
import {validProcessDate} from '../src/lib/processCancellation.js'
const rows=v=>Array.isArray(v)?v:[]
const date=v=>validProcessDate(v)?v:''
const direct=c=>c&&typeof c==='object'&&(!c.entityType||c.entityType==='client')&&(!c.entidadeTipo||['cliente','client','direto'].includes(c.entidadeTipo))&&!c.deletedAt
const moneyValid=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1e10
const eligibleCharge=c=>moneyValid(c.valor)&&(c.pagamentos==null||Array.isArray(c.pagamentos)&&c.pagamentos.every(p=>p&&typeof p==='object'&&moneyValid(p.valorRecebido??p.valor??0)&&moneyValid(p.desconto??0)&&moneyValid(p.acrescimo??0)))
// Explicitly shared collections must name the office as sole receiver; do not infer from a missing/unknown receiver.
const officeReceiver=(c,client)=>{
 const shared=!!c.compartilhado||(c.origem==='recorrente'&&client?.perfilAtendimento==='Compartilhado')
 const receiver=c.compartilhadoRecebedor||(!c.compartilhado&&shared?client?.compartilhadoRecebedor:'')
 return shared?receiver==='Escritorio':!receiver||receiver==='Escritorio'
}
export const canPay=c=>!!c && c.status!=='Cancelado' && c.status!=='Quitado' && typeof c.balance==='number' && c.balance>0
export const canReceipt=(c,day)=>!!c && c.status==='Quitado' && c.cash>0 && c.payments.length>0 && c.payments.every(p=>date(p.date)&&p.date<=day) && c.officeReceiver===true
export function financePortalData(account,data,day){
 if(account.permissions?.finance!==true)return {finance:[],financePix:null,financeContract:null}
 const c=data.client
 const source=rows(data.payload.med_financeiro),counts=new Map()
 for(const r of source){if(r&&r.id!=null){const id=String(r.id);counts.set(id,(counts.get(id)||0)+1)}}
 const candidates=source.filter(r=>direct(r)&&String(r.clienteId)===String(account.client_id))
 const owned=candidates.filter(r=>r.id!=null&&String(r.id)&&counts.get(String(r.id))===1&&eligibleCharge(r))
 const reviewCount=candidates.length-owned.length
 const byId=new Map(owned.map(r=>[String(r.id),r]))
 const finance=previewFinance(owned,account.client_id,day).map(item=>{
  const r=byId.get(item.id),office=officeReceiver(r,c)
  // The canonical legacy rule can use the due date as a placeholder; never present it as an actual payment date.
  const legacy=!(Array.isArray(r.pagamentos)&&r.pagamentos.length)&&String(r.status||'').toLowerCase()==='recebido'
  const payments=item.payments.map(p=>{const d=legacy?date(r.recebidoEm):p.date;return {...p,date:d&&d<=day?d:''}})
  const sanitized={...item,status:item.status==='Atrasado'&&!item.due?'Pendente':item.status,payments,officeReceiver:office}
  return {...sanitized,invoiceAvailable:office&&(canPay(item)||item.status==='Quitado'),receiptAvailable:canReceipt(sanitized,day),pixAvailable:office&&canPay(item)}
 })
 const monthly=monthlyFeeForCompetence(c, date(day).slice(0,7))
 const financeContract=c?.relacionamento==='Recorrente'&&Number.isFinite(monthly)&&monthly>0
  ?{description:'Honorários contábeis',periodicity:'Mensal',value:monthly}:null
 return {finance,...(reviewCount?{financeReviewCount:reviewCount}:{}),financePix:finance.some(r=>r.pixAvailable)?{key:PIX.key,name:PIX.name,bank:PIX.bank}:null,financeContract}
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
