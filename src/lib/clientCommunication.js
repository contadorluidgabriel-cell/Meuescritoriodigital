// Communication uses direct records only. Backend rechecks the saved source before publishing.
import {safeClientContact} from './clientCenter.js'
import {taskCompletionBlocker,quantitativeTaskError} from './taskProgress.js'
import {processStepSettled,orderedProcessSteps} from './processPlanning.js'
import {normalizedObligationLinkQuantity} from './obligationQuantity.js'
const rows=v=>Array.isArray(v)?v:[]
const id=v=>typeof v==='number'||typeof v==='string'?String(v):''
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
const direct=r=>r&&typeof r==='object'&&!r.deletedAt&&!r.terceirizado&&(!r.entityType||r.entityType==='client')&&(!r.entidadeTipo||['cliente','client','direto'].includes(r.entidadeTipo))
export function communicationClient(clients,clientId,record){
 const key=id(clientId);if(!key||record&&!direct(record))return null
 if(record){
  const owners=[record.clientId,record.clienteId].filter(v=>v!==undefined&&v!==null&&v!=='')
  if(!owners.length||owners.some(v=>id(v)!==key))return null
 }
 const matches=rows(clients).filter(c=>id(c?.id)===key)
 return matches.length===1&&matches[0].status==='Ativo'&&matches[0].perfilAtendimento!=='Terceirizador'?matches[0]:null
}
const done=v=>['concluida','concluido'].includes(norm(v))
export function completedCommunicationSource(payload,clientId,kind,sourceId){
 const key=id(clientId),source=id(sourceId)
 if(!key||!source||source.length>200||!['task','obligation','process'].includes(kind))return false
 if(!communicationClient(payload?.med_clientes,key))return false
 const matches=rows(payload?.[{task:'med_tarefas',obligation:'med_obrigacoes',process:'med_processos'}[kind]]).filter(r=>id(r?.id)===source)
 if(matches.length!==1)return false
 const r=matches[0];if(!direct(r))return false
 if(kind==='obligation'){
  const links=rows(r.clientes).filter(l=>id(l?.clienteId)===key)
  if(links.length!==1||!direct(links[0])||!done(links[0].status))return false
  return !r.quantitativo||normalizedObligationLinkQuantity(links[0],true).status==='Concluída'
 }
 if(id(r.clientId)!==key||!done(r.status))return false
 if(kind==='task'){
  if(r.subtarefas!=null&&(!Array.isArray(r.subtarefas)||r.subtarefas.some(s=>!s||typeof s!=='object'||Array.isArray(s))))return false
  if(r.quantitativo&&quantitativeTaskError(r))return false
  return !taskCompletionBlocker(r)
 }
 if(!Array.isArray(r.etapas)||r.etapas.some(s=>!s||typeof s!=='object'||Array.isArray(s)))return false
 const steps=orderedProcessSteps(r)
 return steps.length>0&&steps.every(processStepSettled)
}
export const communicationModels=Object.freeze([
 {title:'Solicitar documentos',message:'Olá! Poderia enviar os documentos necessários para darmos continuidade ao atendimento?',action:'',department:'Geral'},
 {title:'Documentos disponíveis',message:'Olá! Os documentos foram disponibilizados na sua pasta do Google Drive. Confira pelo Portal do Cliente.',action:'documents',department:'Geral'},
 {title:'Lembrete de vencimento',message:'Olá! Confira os próximos vencimentos na Agenda do Portal do Cliente.',action:'agenda',department:'Fiscal'},
 {title:'Honorários',message:'Olá! Confira os honorários disponíveis no Financeiro do Portal do Cliente.',action:'finance',department:'Administrativo'},
 {title:'Informações pendentes',message:'Olá! Precisamos de algumas informações para continuar o atendimento. Podemos conversar?',action:'',department:'Geral'},
 {title:'Serviço concluído',message:'Olá! O serviço foi concluído pelo escritório. Caso precise de orientação, entre em contato.',action:'',department:'Geral'}
].map(Object.freeze))
export function communicationWhatsApp(client,message=''){
 const base=safeClientContact(client).whatsapp
 if(!base)return ''
 return base+(String(message).trim()?'?text='+encodeURIComponent(String(message).trim().slice(0,1500)):'')
}
