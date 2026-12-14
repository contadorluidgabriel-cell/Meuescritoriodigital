// V15.8/15.9 — internal owner preview only. NOT an external authorization boundary.
import {paymentSummary,effectiveChargeStatus} from './financePro.js'
import {orderedProcessSteps,processStepSettled,currentProcessStep,normalizeProcessStepStatus} from './processPlanning.js'
import {processIsClosed,processIsCancelled,validProcessDate} from './processCancellation.js'
import {normalizePermissions} from '../../supabase/functions/office-client-portal/projection.js'
const rows=v=>Array.isArray(v)?v:[]
const str=(v,max=200)=>typeof v==='string'?v.trim().slice(0,max):''
const id=v=>typeof v==='string'||typeof v==='number'?String(v):''
const date=v=>validProcessDate(v)?v:''
const cents=v=>Math.round(Number(v||0)*100)
const same=(a,b)=>Boolean(id(a))&&id(a)===id(b)
const direct=r=>r&&typeof r==='object'&&(!r.entityType||r.entityType==='client')&&(!r.entidadeTipo||['cliente','client','direto'].includes(r.entidadeTipo))
export function directPreviewProcesses(processes,clientId){
 const source=rows(processes),counts=new Map()
 for(const p of source){const key=id(p?.id);if(key)counts.set(key,(counts.get(key)||0)+1)}
 return source.filter(p=>direct(p)&&same(p.clientId,clientId)&&id(p.id)&&counts.get(id(p.id))===1&&!p.deletedAt)
}
export function previewFinance(charges,clientId,day=''){
 return rows(charges).filter(c=>direct(c)&&same(c.clienteId,clientId)&&id(c.id)&&!c.deletedAt).map(c=>{
  // Sanitize money and payment fields before using the same financial rules as MED.
  const amounts=paymentSummary(c)
  const status=effectiveChargeStatus(c,day)
  const canceled=status==='Cancelado',balance=canceled?0:amounts.balance
  const description=c.origem==='recorrente'||c.categoriaId==='rec-honorarios'?'Honorários contábeis':c.origemTipo==='Processo'?'Serviço avulso':'Cobrança de serviços'
  return {id:id(c.id),description,competence:typeof c.competencia==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(c.competencia)?c.competencia:'',due:date(c.vencimento),total:amounts.total,cash:amounts.receivedCash,discounts:amounts.discounts,surcharges:amounts.surcharges,applied:amounts.applied,balance,status:canceled?'Cancelado':status==='Recebido'?'Quitado':status,overdue:balance>0&&!!date(c.vencimento)&&!!day&&c.vencimento<day,payments:amounts.payments.map(p=>({date:date(p.data),value:p.valorRecebido,discount:p.desconto,surcharge:p.acrescimo}))}
 }).sort((a,b)=>(b.due||b.competence).localeCompare(a.due||a.competence)||a.id.localeCompare(b.id))
}
export function previewFinanceTotals(finance=[]){
 const result=rows(finance).reduce((a,c)=>{a.received+=cents(c.cash);if(c.status!=='Cancelado'){a.open+=cents(c.balance);a.billed+=cents(c.total);if(c.overdue)a.overdue+=cents(c.balance)}return a},{received:0,open:0,billed:0,overdue:0})
 return Object.fromEntries(Object.entries(result).map(([k,v])=>[k,v/100]))
}
export function previewService(process,publication){
 const title=str(publication?.title,120);if(!title||!process||!id(process.id))return null
 const source={...process,etapas:rows(process.etapas).filter(s=>s&&typeof s==='object')}
 const steps=orderedProcessSteps(source),done=steps.filter(processStepSettled).length
 const canceled=processIsCancelled(source),closed=processIsClosed(source),current=closed?null:currentProcessStep(source).step
 const waiting=!!current&&(normalizeProcessStepStatus(current.status)==='Aguardando cliente'||(normalizeProcessStepStatus(current.status)==='Pendente'&&current.responsavelTipo==='cliente'))
 const status=canceled?'Cancelado':closed?'Concluído':waiting?'Aguardando cliente':'Em andamento'
 return {id:id(publication.id)||id(process.id),sourceId:id(process.id),title,description:str(publication.body,1000),status,progress:steps.length?Math.round(done*100/steps.length):null,done,total:steps.length,next:closed?'Nenhuma ação pendente.':waiting?'Entre em contato com o escritório para verificar a pendência.':steps.length&&done===steps.length?'Aguardando encerramento pelo escritório.':'O escritório está acompanhando o serviço.'}
}
export function buildAdminPortalPreview({clientId,authorized,charges=[],processes=[],drafts=[],day=''}={}){
 // The caller opens this only after a successful existing owner RPC. Never use these local selectors for public routes.
 if(!same(authorized?.client?.id,clientId))return null
 const permissions=normalizePermissions(authorized?.grant?.permissions)
 const eligible=directPreviewProcesses(processes,clientId),byId=new Map(eligible.map(p=>[id(p.id),p]))
 const published=permissions.services?rows(authorized.publications).filter(p=>p?.kind==='service'&&p.published===true&&same(p.client_id,clientId)&&byId.has(id(p.source_id))).map(p=>previewService(byId.get(id(p.source_id)),p)).filter(Boolean):[]
 const seen=new Set(published.map(p=>p.sourceId)),simulated=[]
 if(permissions.services)for(const draft of rows(drafts)){const key=id(draft?.sourceId);if(!byId.has(key)||seen.has(key))continue;const item=previewService(byId.get(key),draft);if(item){seen.add(key);simulated.push(item)}}
 return {permissions,finance:permissions.finance?previewFinance(charges,clientId,day):[],published,simulated}
}
