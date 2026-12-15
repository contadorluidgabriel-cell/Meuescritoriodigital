import {communicationClient,communicationModels} from './clientCommunication.js'
export const MESSAGE_SETTINGS_KEY='communicationModelsV1681'
export const PORTAL_URL='https://portal-cliente-luid-gabriel.vercel.app'
export const MESSAGE_VARIABLES=Object.freeze(['cliente','empresa','tarefa','competencia','vencimento','portal'])
export const MESSAGE_ACTIONS=Object.freeze([['','Sem direcionamento'],['documents','Documentos'],['agenda','Agenda'],['finance','Financeiro'],['services','Serviços e Processos'],['obligations','Obrigações']])
const actions=new Set(MESSAGE_ACTIONS.map(x=>x[0]))
const scalar=v=>typeof v==='string'?v.trim():''
const tokenPattern=/\{([^{}]+)\}/g
const known=new Set(MESSAGE_VARIABLES)
export const standardMessageModels=Object.freeze(communicationModels.map((m,i)=>Object.freeze({...m,id:'standard-'+i,name:m.title,standard:true})))
export const DEFAULT_COMPLETION_MODEL='standard-5'
export function normalizeMessageModel(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const id=scalar(value.id),name=scalar(value.name),title=scalar(value.title),message=scalar(value.message),action=scalar(value.action),department=scalar(value.department)||'Geral'
 if(!/^custom-[a-zA-Z0-9_-]{1,80}$/.test(id)||!name||name.length>80||!title||title.length>120||!message||message.length>1500||!actions.has(action)||department.length>80)return null
 if([...title.matchAll(tokenPattern),...message.matchAll(tokenPattern)].some(m=>!known.has(m[1])))return null
 return {id,name,title,message,action,department}
}
export function messageModelState(settings){
 const raw=settings?.[MESSAGE_SETTINGS_KEY],seen=new Set(),custom=[]
 for(const item of Array.isArray(raw?.models)?raw.models:[]){
  const m=normalizeMessageModel(item)
  if(m&&!seen.has(m.id)&&custom.length<40){seen.add(m.id);custom.push(m)}
 }
 const models=[...standardMessageModels,...custom]
 const favorite=models.some(m=>m.id===raw?.favorite)?raw.favorite:DEFAULT_COMPLETION_MODEL
 return {models,custom,favorite}
}
export function editMessageSettings(settings,change){
 const state=messageModelState(settings)
 let custom=state.custom.slice(),favorite=state.favorite
 if(change.type==='save'){
  const model=normalizeMessageModel(change.model)
  if(!model)return {ok:false,error:'Confira o nome, título, mensagem e variáveis do modelo.'}
  const i=custom.findIndex(m=>m.id===model.id)
  if(i===-1){if(custom.length>=40)return {ok:false,error:'Limite de 40 modelos personalizados.'};custom.push(model)}
  else custom[i]=model
 }else if(change.type==='delete'){
  if(!custom.some(m=>m.id===change.id))return {ok:false,error:'Modelo não encontrado ou padrão protegido.'}
  custom=custom.filter(m=>m.id!==change.id)
  if(favorite===change.id)favorite=DEFAULT_COMPLETION_MODEL
 }else if(change.type==='favorite'){
  if(!state.models.some(m=>m.id===change.id))return {ok:false,error:'Modelo não encontrado.'}
  favorite=change.id
 }else return {ok:false,error:'Ação inválida.'}
 return {ok:true,settings:{...(settings||{}),[MESSAGE_SETTINGS_KEY]:{models:custom,favorite}}}
}
const competence=v=>{
 const s=scalar(v)
 if(/^\d{4}-(0[1-9]|1[0-2])$/.test(s))return s.slice(5)+'/'+s.slice(0,4)
 if(/^(0[1-9]|1[0-2])\/\d{4}$/.test(s)||/^\d{4}$/.test(s))return s
 return ''
}
const date=v=>{
 const s=scalar(v)
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return ''
 const d=new Date(s+'T00:00:00Z')
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):''
}
// Resolve only a unique, currently linked direct record. Never expose notes, IDs or internal descriptions.
export function messageContext(office,client,context){
 const values={cliente:scalar(client?.nome)||scalar(client?.fantasia)||scalar(client?.razao),empresa:scalar(client?.razao)||scalar(client?.fantasia)||scalar(client?.nome),portal:PORTAL_URL,tarefa:'',competencia:'',vencimento:''}
 const kind=context?.kind,key=String(context?.id||''),list=office?.[{task:'tasks',process:'processes',obligation:'obligations'}[kind]]
 if(!key||!Array.isArray(list))return values
 const matches=list.filter(r=>String(r?.id)===key)
 if(matches.length!==1)return values
 const record=matches[0]
 if(!record||record.deletedAt||record.terceirizado)return values
 let link=null
 if(kind==='obligation'){
  const links=(Array.isArray(record.clientes)?record.clientes:[]).filter(l=>String(l?.clienteId)===String(client?.id)&&(!l.entityType||l.entityType==='client')&&!l.terceirizado&&!l.deletedAt)
  if(links.length!==1||!communicationClient(office.clients,client?.id,links[0]))return values
  link=links[0]
 }else if(!communicationClient(office.clients,client?.id,record))return values
 values.tarefa=scalar(record.titulo)||scalar(record.nome)
 values.competencia=competence(record.competencia)
 values.vencimento=date(link?.vencimento||record.vencimento||record.prazo||record.dataPrazo)
 return values
}
export function renderMessage(text,values={}){
 return String(text||'').replace(tokenPattern,(all,key)=>known.has(key)&&scalar(values[key])?scalar(values[key]):all)
}
export function messageReady(title,message){
 const t=scalar(title),m=scalar(message)
 return Boolean(t&&m&&t.length<=120&&m.length<=1500&&!/[{}]/.test(t+m))
}
