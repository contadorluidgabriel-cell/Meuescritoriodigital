import {validPeople,recordedPeople} from './obligationQuantity.js'
// Internal MED preparation records, never external publications or authorization.
import {validProcessDate} from './processCancellation.js'
import {financialEvents,uniqueEvents,reminders} from '../../portal/agenda.mjs'
const rows=v=>Array.isArray(v)?v:[]
const str=(v,max=160)=>typeof v==='string'?v.trim().slice(0,max):''
const id=v=>typeof v==='string'||typeof v==='number'?String(v):''
const norm=v=>str(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const month=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v)?v:''
const date=v=>validProcessDate(v)?v:''
const obligationCompetence=v=>month(v)||(typeof v==='string'&&/^\d{4}$/.test(v)?v:'')
const publicDepartments=Object.freeze({'contabil':'Contábil','fiscal':'Fiscal','dp':'Departamento Pessoal','departamento pessoal':'Departamento Pessoal','societario':'Societário','administrativo':'Administrativo','outros':'Outros'})
const publicDepartment=v=>publicDepartments[norm(v)]||''
export const preparationKinds=['documents','obligations','requests','notices']
export const documentCategories=['Guias e impostos','Declarações','Recibos e comprovantes','Certidões','Folha de pagamento','Societário','Outros']
export const requestCategories=['Envio de documentos','Admissão','Demissão','Alteração cadastral','Outros serviços']
export const requestStatuses=['Pendente','Em andamento','Concluída','Cancelada']
export function normalizePreparationItem(kind,value={}){
 const key=str(value.id,120),title=str(value.title,120)
 if(!preparationKinds.includes(kind)||!key||!title)return null
 const item={id:key,title,body:str(value.body,1500)}
 if(kind==='documents'){if(!documentCategories.includes(value.category))return null;return {...item,category:value.category,competence:month(value.competence)}}
 if(kind==='obligations'){const sourceId=str(value.sourceId,200);return sourceId?{id:key,title,sourceId}:null}
 if(kind==='requests'){if(!requestCategories.includes(value.category))return null;return {...item,category:value.category,due:date(value.due),status:requestStatuses.includes(value.status)?value.status:'Pendente'}}
 return {...item,date:date(value.date)}
}
export function readPreparation(raw={}){
 return Object.fromEntries(preparationKinds.map(k=>{const seen=new Set();return [k,rows(raw?.[k]).map(v=>normalizePreparationItem(k,v)).filter(v=>v&&!seen.has(v.id)&&seen.add(v.id)).slice(0,100)]}))
}
// Mutates only the selected internal client record through the existing MED update routine.
export function changePreparation(office,clientId,kind,action,value){
 if(!preparationKinds.includes(kind)||!id(clientId)||!Array.isArray(office?.clients))return false
 const matches=office.clients.filter(c=>id(c?.id)===id(clientId))
 if(matches.length!==1||matches[0].status!=='Ativo')return false
 const client=matches[0],current=readPreparation(client.portalPreparationV1),list=current[kind]
 if(action==='remove'){const key=id(value);if(!list.some(x=>x.id===key))return false;current[kind]=list.filter(x=>x.id!==key)}
 else if(action==='save'){const item=normalizePreparationItem(kind,value);if(!item)return false
  const old=list.findIndex(x=>x.id===item.id);if(old<0&&list.length>=100)return false
  if(kind==='obligations'&&list.some(x=>x.sourceId===item.sourceId&&x.id!==item.id))return false
  current[kind]=old>=0?list.map(x=>x.id===item.id?item:x):[...list,item]
 }else return false
 client.portalPreparationV1=current;return true
}
export function directObligationChoices(obligations,clientId){
 if(!id(clientId))return []
 const source=rows(obligations),counts=new Map()
 for(const o of source){const key=id(o?.id);if(key)counts.set(key,(counts.get(key)||0)+1)}
 return source.flatMap(o=>{
  if(!o||!id(o.id)||counts.get(id(o.id))!==1||o.deletedAt)return []
  const links=rows(o.clientes).filter(l=>l&&id(l.clienteId)===id(clientId)&&(!l.entityType||l.entityType==='client')&&(!l.entidadeTipo||['client','cliente','direto'].includes(l.entidadeTipo)))
  if(links.length!==1)return []
  const l=links[0];let status=norm(l.status||o.status)
  if(['cancelado','cancelada','nao se aplica','nao aplicavel'].includes(status))return []
  if(o.quantitativo){
   const total=Number(l.quantidadePessoas),recorded=l.quantidadeConcluida
   if(!validPeople(l.quantidadePessoas)||total<=0||recorded!=null&&(!validPeople(recorded)||Number(recorded)>total))status=''
   else if(recordedPeople(l)>=total)status='concluida'
   else if(status!=='aguardando cliente'&&(recorded!=null||['pendente','em andamento','concluido','concluida','entregue','recebido'].includes(status)))status=recordedPeople(l)>0?'em andamento':'pendente'
  }
  const done=['concluido','concluida','entregue','recebido'].includes(status)
  const department=publicDepartment(o.categoria)
  return [{id:id(o.id),internalLabel:str(o.nome||o.titulo,120)||'Obrigação',due:date(l.vencimento||o.vencimento),competence:obligationCompetence(l.competencia||o.competencia),status:done?'Concluída':status==='em andamento'?'Em andamento':status==='aguardando cliente'?'Aguardando cliente':status==='pendente'?'Pendente':'Situação não informada',...(department?{department}:{})}]
 })
}
export function preparedObligations(obligations,clientId,drafts){
 const choices=new Map(directObligationChoices(obligations,clientId).map(x=>[x.id,x]))
 return rows(drafts).flatMap(v=>{const d=normalizePreparationItem('obligations',v),o=d&&choices.get(d.sourceId);if(!o)return [];return [{id:d.id,title:d.title,due:o.due,competence:o.competence,status:o.status}]})
}
export function preparationAgenda(finance,obligations){
 return uniqueEvents([...financialEvents(finance),...rows(obligations).filter(x=>date(x.due)).map(x=>({id:'obligation|'+x.id+'|'+x.due,title:x.title,category:'Obrigação',date:x.due,competence:x.competence,status:x.status==='Concluída'?'completed':'unknown',estimated:false}))])
}
export function preparationReminders(events,day,offsets=[7,3,1,0],late=true){
 if(!date(day))return []
 // Delivery/filing status is not a tax payment status. Completed obligations are not reminded.
 return reminders(rows(events).filter(e=>e.status!=='completed'),day,offsets,late)
}
