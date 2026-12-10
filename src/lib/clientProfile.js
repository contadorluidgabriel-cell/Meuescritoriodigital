import {paymentSummary,effectiveChargeStatus} from './financePro.js'
import {obligationLinkEntityType} from './entityUtils.js'
import {processIsClosed,validProcessDate} from './processCancellation.js'
const text=v=>String(v??'').trim()
const norm=v=>text(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const cents=v=>Math.round(Number(v||0)*100)
export function clientMatchesSearch(client={},query=''){
 const q=norm(query);if(!q)return true
 const raw=text(client.documento),document=raw.replace(/[^a-zA-Z0-9]/g,'').toLowerCase()
 const compact=q.replace(/[^a-z0-9]/g,'')
 return norm([client.razao,client.nome,client.fantasia,raw,client.id,client.tributacao].join(' ')).includes(q)||(/^[\d.\-/\s]+$/.test(q)&&compact&&document.includes(compact))
}
export function clientProfileError(client={},previous=null){
 const changed=k=>!previous||text(previous[k])!==text(client[k])
 if(changed('dataEntrada')&&client.dataEntrada&&!validProcessDate(client.dataEntrada))return 'Informe uma data de entrada válida.'
 if(client.status==='Inativo'){
  if((changed('dataSaida')||changed('status'))&&!validProcessDate(client.dataSaida))return 'Informe a data de saída.'
  if(client.dataSaida&&client.dataEntrada&&validProcessDate(client.dataSaida)&&validProcessDate(client.dataEntrada)&&client.dataSaida<client.dataEntrada&&(changed('dataSaida')||changed('dataEntrada')||changed('status')))return 'A data de saída não pode ser anterior à entrada.'
 }
 if(client.tipo==='PJ'){
  if(changed('mensalidade')&&text(client.mensalidade)&&(!Number.isFinite(Number(client.mensalidade))||Number(client.mensalidade)<0))return 'Informe uma mensalidade válida e não negativa.'
  if(changed('vencimento')&&text(client.vencimento)&&(!Number.isInteger(Number(client.vencimento))||Number(client.vencimento)<1||Number(client.vencimento)>31))return 'Informe um dia de vencimento entre 1 e 31.'
 }
 return ''
}
export function clientFinanceTotals(charges=[],day=''){
 let received=0,pending=0,overdue=0
 for(const charge of charges){const p=paymentSummary(charge);received+=cents(p.receivedCash);if(effectiveChargeStatus(charge,day)==='Cancelado')continue;if(day&&charge.vencimento&&charge.vencimento<day)overdue+=cents(p.balance);else pending+=cents(p.balance)}
 return {received:received/100,pending:pending/100,overdue:overdue/100}
}
export function clientObligations(office={},clientId=''){
 const clients=new Map((office.clients||[]).map(r=>[String(r.id),r])),linked=new Map((office.linkedCompanies||[]).map(r=>[String(r.id),r]))
 return (office.obligations||[]).flatMap(o=>{const rows=(o.clientes||[]).filter(l=>String(l.clienteId)===String(clientId)&&obligationLinkEntityType(l,clients,linked)==='client');return rows.length?[{...o,clientes:rows,status:rows.every(l=>['concluida','nao se aplica'].includes(norm(l.status)))?'Concluída':rows.some(l=>norm(l.status)==='em andamento')?'Em andamento':'Pendente'}]:[]})
}
export function activeClientProcesses(rows=[]){return rows.filter(r=>!processIsClosed(r))}
export function clientTimeline(client={},tasks=[],processes=[],charges=[]){
 const rows=[],add=(date,title,detail,key)=>{if(validProcessDate(String(date||'').slice(0,10)))rows.push({date:String(date).slice(0,10),title,detail:text(detail),key})}
 add(client.dataEntrada,'Entrada no escritório','Cadastro do cliente','entry')
 add(client.dataSaida,'Saída registrada',client.motivoSaida,'exit')
 for(const [i,n] of (client.comunicacoes||[]).entries())add(n.data||n.em||n.createdAt,n.tipo||'Atendimento',n.texto||n.descricao||n.observacao||n.mensagem||n.assunto||'', 'note-'+(n.id||i))
 for(const p of processes){add(p.dataAbertura,'Processo aberto',p.tipo,'open-'+p.id);if(processIsClosed(p)){add(p.cancelamentoData||p.dataConclusao, p.status==='Cancelado'?'Processo cancelado':'Processo concluído',p.tipo,'end-'+p.id)}}
 for(const t of tasks)add(t.concluidoEm||t.dataConclusao,'Tarefa concluída',t.titulo,'task-'+t.id)
 for(const c of charges)for(const p of paymentSummary(c).payments)add(p.data,'Recebimento registrado',c.descricao||'Cobrança','payment-'+c.id+'-'+p.id)
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||a.key.localeCompare(b.key))
}
export function appendClientNote(client={},note={},id='',day=''){
 if(!text(note.texto)||!validProcessDate(day)||!id)return client
 return {...client,comunicacoes:[...(client.comunicacoes||[]),{id,data:day,tipo:'Atendimento',texto:text(note.texto)}]}
}
