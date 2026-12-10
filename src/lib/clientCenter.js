// Read-only internal presentation selectors. These are not a public authorization boundary.
import {clientFinanceTotals,activeClientProcesses,clientTimeline} from './clientProfile.js'
import {paymentSummary,effectiveChargeStatus} from './financePro.js'
import {orderedProcessSteps,processStepSettled,processActionState} from './processPlanning.js'
import {validProcessDate,processIsClosed} from './processCancellation.js'
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const closed=v=>['concluida','concluido','cancelada','cancelado','nao se aplica','recebido'].includes(norm(v))
export function clientKind(client={},outsourcing={}){
 if(client.perfilAtendimento==='Terceirizador'||outsourcing.companyCount>0)return 'outsourcing'
 if(client.tipo==='PF')return 'person'
 return client.relacionamento==='Avulso'?'oneoff':'recurring'
}
export function clientCompetenceCharges(charges=[],month=''){return month?charges.filter(c=>String(c.competencia||'')===month):charges}
export function clientProcessCard(process={},day=''){
 const steps=orderedProcessSteps(process).filter(s=>s.ativa!==false)
 const done=steps.filter(processStepSettled).length
 const action=processIsClosed(process)?null:processActionState(process,{day})
 return {id:process.id,title:process.tipo||'Processo',status:process.status||'Novo',done,total:steps.length,percent:steps.length?Math.round(done*100/steps.length):0,action}
}
export function clientCenterSummary({client={},tasks=[],processes=[],obligations=[],charges=[],outsourcing={},day=''}={}){
 const openTasks=tasks.filter(t=>!closed(t.status)),openProcesses=activeClientProcesses(processes),openObligations=obligations.filter(o=>!closed(o.status))
 const finance=clientFinanceTotals(charges,day)
 const alerts=[]
 const push=(kind,key,title,date,detail='')=>{if(validProcessDate(date)&&date<=day)alerts.push({kind,key,title,date,detail,overdue:date<day})}
 for(const c of charges)if(effectiveChargeStatus(c,day)!=='Cancelado'&&paymentSummary(c).balance>0)push('finance','charge-'+c.id,c.descricao||'Cobrança',c.vencimento,'Saldo em aberto')
 for(const o of openObligations)for(const l of o.clientes||[])if(!closed(l.status))push('obligations','obligation-'+o.id+'-'+l.clienteId,o.nome||'Obrigação',l.vencimento||o.vencimento,'Obrigação pendente')
 for(const t of openTasks)push('tasks','task-'+t.id,t.titulo||'Tarefa',t.prazo,'Tarefa aberta')
 for(const p of openProcesses){const a=processActionState(p,{day});const date=[a.actionDate,a.officialDue,a.internalDue].filter(validProcessDate).sort()[0];push('processes','process-'+p.id,p.tipo||'Processo',date,a.actionLabel)}
 const history=clientTimeline(client,tasks,processes,charges)
 for(const o of obligations)for(const l of o.clientes||[])if(closed(l.status)&&norm(l.status)!=='nao se aplica'&&validProcessDate(l.concluidoEm))history.push({date:l.concluidoEm,title:'Obrigação concluída',detail:o.nome||'Obrigação',key:'obligation-'+o.id+'-'+l.clienteId})
 history.sort((a,b)=>b.date.localeCompare(a.date)||a.key.localeCompare(b.key))
 return {kind:clientKind(client,outsourcing),finance,openTasks,openProcesses,openObligations,alerts:alerts.sort((a,b)=>a.date.localeCompare(b.date)||a.key.localeCompare(b.key)),history}
}
export function safeClientContact(client={}){
 const phone=String(client.whatsapp||client.telefone||'').replace(/\D/g,'')
 const whatsapp=phone.length===10||phone.length===11?'55'+phone:phone.length===12||phone.length===13?phone:''
 const email=String(client.email||'').trim()
 let drive='';try{const url=new URL(client.drive);if(url.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(url.hostname)&&!url.username&&!url.password)drive=url.href}catch{}
 return {whatsapp:whatsapp?'https://wa.me/'+whatsapp:'',email:/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email)?'mailto:'+email:'',drive}
}
