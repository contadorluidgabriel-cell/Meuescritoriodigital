import {createHash} from 'node:crypto'
import {validProcessDate} from '../src/lib/processCancellation.js'
export const NOTICE_PREFIX='notice-v1:'
export const noticeDepartments=['Contábil','Fiscal','Departamento Pessoal','Societário','Administrativo','Geral']
export const noticeActions=['','documents','finance','agenda','services','obligations']
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
export const groupKey=value=>typeof value==='string'&&value.startsWith(NOTICE_PREFIX)&&uuid.test(value.slice(NOTICE_PREFIX.length))
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
export const noticeDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem'}).format(new Date())
export function normalizeNotice(value={},today=noticeDay()){
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const title=clean(value.title,120),message=clean(value.message,1500),start=value.start||today,end=value.end||''
 if(!title||!message||!validProcessDate(start)||end&&(!validProcessDate(end)||end<start)||!noticeDepartments.includes(value.department)||!noticeActions.includes(value.action)||!['draft','published'].includes(value.state))return null
 return {title,meta:{message,department:value.department,action:value.action,start,end,important:value.important===true,pinned:value.pinned===true,state:value.state,readAt:''}}
}
export function noticeMeta(row){
 if(!groupKey(row?.source_id))return {message:clean(row?.body,1500),department:'Geral',action:'',start:'',end:'',important:false,pinned:false,state:'published',readAt:'',legacy:true}
 try{const m=JSON.parse(row.body);const v=normalizeNotice({title:row.title,...m,state:m.state==='archived'?'published':m.state},m.start);if(!v)return null;return {...v.meta,state:m.state==='archived'?'archived':v.meta.state,readAt:typeof m.readAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(m.readAt)?m.readAt:''}}catch{return null}
}
export function noticeStatus(meta,today){
 if(!meta)return 'invalid'
 if(meta.state==='archived')return 'archived'
 if(meta.state==='draft')return 'draft'
 if(meta.end&&meta.end<today)return 'expired'
 if(meta.start&&meta.start>today)return 'scheduled'
 return 'published'
}
export function visibleNotices(rows,permissions,today=noticeDay()){
 if(permissions?.notices!==true)return []
 return rows.flatMap(row=>{const m=noticeMeta(row);if(noticeStatus(m,today)!=='published')return [];const action=m.action&&permissions[m.action==='obligations'?'agenda':m.action]===true?m.action:'';return [{id:row.id,title:clean(row.title,120),body:m.message,department:m.department,date:m.start,end:m.end,important:m.important,pinned:m.pinned,readAt:m.readAt,canConfirm:!m.legacy,action}]}).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||Number(b.important)-Number(a.important)||b.date.localeCompare(a.date)||a.title.localeCompare(b.title,'pt-BR'))
}
export function summarizeNotices(rows,today=noticeDay()){
 const groups=new Map()
 for(const row of rows){const m=noticeMeta(row);if(!m)continue;const key=groupKey(row.source_id)?row.source_id:row.id;let g=groups.get(key);if(!g){g={id:key,title:row.title,message:m.message,department:m.department,action:m.action,start:m.start,end:m.end,important:m.important,pinned:m.pinned,status:noticeStatus(m,today),legacy:!!m.legacy,recipients:0,read:0};groups.set(key,g)}g.recipients++;if(m.readAt)g.read++}
 return [...groups.values()].sort((a,b)=>b.start.localeCompare(a.start)||a.title.localeCompare(b.title,'pt-BR'))
}
export function eligibleNoticeDirectory(clients,accounts,normalizeDocument){
 const counts=new Map(),ids=new Map()
 for(const c of clients){const doc=normalizeDocument(c?.documento??c?.cnpj??c?.cpf);if(doc)counts.set(doc,(counts.get(doc)||0)+1);const id=String(c?.id||'');ids.set(id,(ids.get(id)||0)+1)}
 const byId=new Map(clients.map(c=>[String(c?.id||''),c]))
 return accounts.flatMap(a=>{const c=byId.get(a.client_id),doc=normalizeDocument(c?.documento??c?.cnpj??c?.cpf);if(!c||c.status!=='Ativo'||!a.client_id||ids.get(a.client_id)!==1||!doc||counts.get(doc)!==1||doc!==a.document_key||!(c.tipo==='PJ'&&doc.length===14||c.tipo==='PF'&&doc.length===11)||!['active','pending'].includes(a.state)||a.prepared_status!=='prepared'||a.prepared_document!==doc||a.permissions?.notices!==true||a.prepared_permissions?.notices!==true)return [];return [{id:a.client_id,document:doc,name:clean(c.razao||c.nome||c.fantasia,200)||'Cliente',regime:c.tipo==='PF'?'Pessoa física':clean(c.tributacao,80)||'Não informado'}]}).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))
}

export function completionNoticeKey(office,clientId,document,kind,sourceId){
 const digest=createHash('sha256').update(JSON.stringify([office,clientId,document,kind,sourceId])).digest('hex').slice(0,32)
 return NOTICE_PREFIX+[digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20)].join('-')
}
