// V13 — personal expedition. No timer and no changes to operational records.
const list = value => Array.isArray(value) ? value : []
const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const done = value => /^concluid[oa]$/.test(norm(value))
const qty = value => Math.max(0, Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : 0)
const index = (rows, key = 'id') => new Map(list(rows).filter(row => row?.[key] != null && String(row[key]) !== '').map(row => [String(row[key]), row]))
const keyOf = (...parts) => JSON.stringify(parts.map(String))
const titleOf = (row, fallback) => String(row?.titulo || row?.nome || row?.tipo || fallback)
export const expeditionOwner = access => {
  const id = String(access?.membership?.user_id || '')
  return id && access?.membership?.role === 'admin' && id === String(access?.workspace?.owner_user_id || '') ? id : ''
}
export const expeditionDay = (stamp = new Date()) => {
  const d = new Date(stamp)
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}

const MAX_PRIORITIES = 3
const emptyBucket = () => ({activity:[],manual:[]})
const bucket = value => ({activity:list(value?.activity),manual:list(value?.manual)})
function mergeActivity(...groups) {
  const merged = new Map()
  for (const row of groups.flatMap(list)) {
    if (!row?.key || !Number.isFinite(Number(row.amount))) continue
    const previous = merged.get(row.key)
    merged.set(row.key,{...row,amount:Number(previous?.amount || 0)+Number(row.amount)})
  }
  return [...merged.values()].filter(row=>row.amount!==0)
}
function pendingSnapshot(value) {
  const keys = Array.isArray(value?.keys) ? [...new Set(value.keys.map(String))] : null
  const count = keys ? keys.length : Math.max(0,Number(value?.count ?? value ?? 0)||0)
  return {count,keys}
}
function normalizeCycle(cycle,day,i) {
  return {...cycle,id:cycle.id || day+':'+(i+1),number:i+1,status:cycle.status || 'unclosed',priorities:list(cycle.priorities).slice(0,MAX_PRIORITIES),goals:list(cycle.goals),...bucket(cycle)}
}
function normalizeRecord(raw) {
  if (!raw) return null
  // V13.0 stored a single day. Retain its data as one legacy cycle.
  const cycles = Array.isArray(raw.cycles) ? raw.cycles.map((c,i)=>normalizeCycle(c,raw.day,i)) :
    raw.openedAt ? [normalizeCycle({status:raw.status,openedAt:raw.openedAt,closedAt:raw.closedAt,
      pendingAtOpen:raw.pendingAtOpen,pendingAtClose:raw.pendingAtClose,goals:raw.goals,
      activity:raw.activity,manual:raw.manual,priorities:[],legacy:true},raw.day,0)] : []
  const outside = Array.isArray(raw.cycles) ? bucket(raw.outside) : cycles.length ? emptyBucket() : bucket(raw)
  const last = cycles.at(-1)
  return {...raw,cycles,outside,status:last?.status || 'idle',
    openedAt:cycles[0]?.openedAt || null,closedAt:last?.closedAt || null,
    pendingAtOpen:cycles[0]?.pendingAtOpen ?? null,pendingAtClose:last?.pendingAtClose ?? null,
    activity:mergeActivity(...cycles.map(c=>c.activity),outside.activity),
    manual:[...cycles.flatMap(c=>c.manual),...outside.manual]}
}
export const expeditionRecords = (office, owner) => owner ? list(office?.ui?.meuExpedienteV13).filter(row=>row?.owner===owner).map(normalizeRecord) : []
export const expeditionForDay = (office, owner, day) => expeditionRecords(office,owner).find(row=>row.day===day) || null
// Weekly summaries contain a numeric cycle count, not an array of cycle records.
export const activeExpeditionCycle = record => Array.isArray(record?.cycles) && record.cycles.at(-1)?.status==='open' ? record.cycles.at(-1) : null
export const expeditionIsClosed = record => record?.status==='closed'
function saveRecord(office,record) {
  if (!office.ui || typeof office.ui!=='object' || Array.isArray(office.ui)) office.ui={}
  const records=list(office.ui.meuExpedienteV13)
  // Only persist source buckets, never derived daily totals.
  const saved={schema:2,owner:record.owner,day:record.day,cycles:record.cycles,outside:record.outside}
  office.ui.meuExpedienteV13=[...records.filter(row=>row.owner!==saved.owner || row.day!==saved.day),saved]
}
function dayRecord(office,owner,day) {
  return expeditionForDay(office,owner,day) || normalizeRecord({owner,day,cycles:[],outside:emptyBucket()})
}
function preserveUnclosed(office,owner,day) {
  for (const record of expeditionRecords(office,owner)) {
    if (record.day>=day || record.status!=='open') continue
    const cycles=record.cycles.map(c=>c.status==='open'?{...c,status:'unclosed',closedAt:null}:c)
    saveRecord(office,{...record,cycles})
  }
}
function replaceActive(record,transform) {
  const current=activeExpeditionCycle(record)
  if(!current) return {...record,outside:transform(record.outside)}
  return {...record,cycles:record.cycles.map(c=>c.id===current.id?transform(c):c)}
}
function cleanPriorities(values) {
  const result=[]
  for (const p of list(values)) {
    if (!p?.key || !p?.id || !['task','process','obligation'].includes(p.type) || result.some(r=>r.key===p.key)) continue
    result.push({key:String(p.key),type:p.type,id:String(p.id),clientId:String(p.clientId||''),label:String(p.label||'Atividade'),baseline:qty(p.baseline),target:qty(p.target),unit:String(p.unit||'')})
    if(result.length===MAX_PRIORITIES)break
  }
  return result
}
export function priorityRecord(office,p) {
  if(p.type==='task')return index(office?.tasks).get(String(p.id))
  if(p.type==='process')return index(office?.processes).get(String(p.id))
  if(p.type==='obligation')return index(index(office?.obligations).get(String(p.id))?.clientes,'clienteId').get(String(p.clientId))
  return null
}
export function priorityResult(office,p,{historical=false}={}) {
  if (p.result) return p.result
  if(historical)return {state:'unknown',label:'Situação não conferida no fechamento'}
  const row=priorityRecord(office,p)
  if(!row)return {state:'unavailable',label:'Registro indisponível'}
  const status=norm(row.status)
  if(/cancelad|nao se aplica/.test(status))return {state:'unavailable',label:'Não aplicável'}
  if(p.target>0) {
    const amount=Math.max(0,qty(row.quantidadeConcluida)-qty(p.baseline))
    const complete=amount>=p.target || done(row.status)
    return {state:complete?'done':'pending',label:amount+'/'+p.target+' '+(p.unit||'unidades'),amount}
  }
  return done(row.status)?{state:'done',label:'Concluída'}:{state:'pending',label:'Em aberto'}
}
export function startExpedition(office,owner,day,stamp,pending=0,goals=[],priorities=[]) {
  if (!owner || !day || expeditionDay(stamp)!==day) return false
  const record=dayRecord(office,owner,day)
  if(activeExpeditionCycle(record))return false
  preserveUnclosed(office,owner,day)
  const number=record.cycles.length+1
  const cycle={id:day+':'+number,number,status:'open',openedAt:stamp,closedAt:null,
    pendingAtOpen:pendingSnapshot(pending).count,pendingSnapshotAtOpen:pendingSnapshot(pending),pendingAtClose:null,
    priorities:cleanPriorities(priorities),goals:list(goals),...emptyBucket()}
  saveRecord(office,{...record,cycles:[...record.cycles,cycle]})
  return true
}
export function setExpeditionPriorities(office,owner,day,priorities) {
  const record=expeditionForDay(office,owner,day)
  if(!activeExpeditionCycle(record))return false
  saveRecord(office,replaceActive(record,cycle=>({...cycle,priorities:cleanPriorities(priorities)})))
  return true
}
export function closeExpedition(office,owner,day,stamp,pending=0) {
  const record=expeditionForDay(office,owner,day)
  if(!activeExpeditionCycle(record) || expeditionDay(stamp)!==day)return false
  saveRecord(office,replaceActive(record,cycle=>({...cycle,status:'closed',closedAt:stamp,
    pendingAtClose:pendingSnapshot(pending).count,pendingSnapshotAtClose:pendingSnapshot(pending),
    priorities:cycle.priorities.map(p=>({...p,result:priorityResult(office,p)}))})))
  return true
}
export function addExpeditionManual(office,owner,day,text,stamp) {
  const label=String(text||'').trim().slice(0,240)
  if(!owner || !label || expeditionDay(stamp)!==day)return false
  const record=dayRecord(office,owner,day)
  preserveUnclosed(office,owner,day)
  saveRecord(office,replaceActive(record,b=>({...b,manual:[...list(b.manual),{label,stamp}]})))
  return true
}
export function removeExpeditionManual(office,owner,day,at) {
  const record=expeditionForDay(office,owner,day)
  if(!record)return false
  const target=activeExpeditionCycle(record)||record.outside
  if(!Number.isInteger(at)||at<0||at>=target.manual.length)return false
  saveRecord(office,replaceActive(record,b=>({...b,manual:list(b.manual).filter((_,i)=>i!==at)})))
  return true
}
// Count only changes to existing children, not insertion, removal or deactivation.
// Legacy subtasks may lack IDs, so use label + occurrence; index is a last resort
// only when the structure length has not changed.
function childIndex(rows,allowIndex) {
  const result=new Map(),occurrences=new Map()
  list(rows).forEach((row,i)=>{
    const label=norm(row?.titulo || row?.nome || row?.descricao)
    const id=row?.id!=null && String(row.id)!==''?'id:'+String(row.id):label?'label:'+label:allowIndex?'index:'+i:''
    if(!id)return
    const n=(occurrences.get(id)||0)+1
    occurrences.set(id,n);result.set(id+'#'+n,row)
  })
  return result
}
function changedChildren(oldRows,newRows,completed,active=()=>true) {
  const allowIndex=list(oldRows).length===list(newRows).length
  const before=childIndex(oldRows,allowIndex),after=childIndex(newRows,allowIndex)
  let delta=0
  for(const [key,previous] of before) {
    const next=after.get(key)
    if(!next||!active(previous)||!active(next))continue
    delta+=Number(completed(next))-Number(completed(previous))
  }
  return delta
}
const flag = value => Number(Boolean(value))
export function expeditionChanges(before = {}, after = {}) {
  const changes = []
  const push = (kind, key, label, amount, unit = '', parentId = '') => {
    if (amount) changes.push({kind,key,label,amount,unit,parentId})
  }
  const clients = index([...list(after.clients), ...list(after.linkedCompanies)])
  const clientLabel = id => { const row = clients.get(String(id)); return row ? ' · ' + String(row.razao || row.nome || row.fantasia || 'Cliente') : '' }
  const afterTasks=index(after.tasks),afterProcesses=index(after.processes),afterObligations=index(after.obligations)
  for (const [id, old] of index(before.tasks)) {
    const row = afterTasks.get(id)
    if (!row) continue
    const label = titleOf(row, 'Tarefa') + clientLabel(row.clientId)
    push('task', keyOf('task', id), label, flag(done(row.status))-flag(done(old.status)))
    push('subtask', keyOf('subtask', id), label, changedChildren(old.subtarefas,row.subtarefas,s=>Boolean(s.concluida)))
    if (old.quantitativo && row.quantitativo) push('quantity', keyOf('taskQuantity', id), label, qty(row.quantidadeConcluida)-qty(old.quantidadeConcluida), row.unidade || 'unidades')
  }
  for (const [id, old] of index(before.processes)) {
    const row = afterProcesses.get(id)
    if (!row) continue
    const label = titleOf(row, 'Processo') + clientLabel(row.clientId)
    push('process', keyOf('process', id), label, flag(done(row.status))-flag(done(old.status)))
    push('step', keyOf('step', id), label, changedChildren(old.etapas,row.etapas,s=>done(s.status),s=>s.ativa!==false))
  }
  for (const [id, old] of index(before.obligations)) {
    const row = afterObligations.get(id)
    if (!row) continue
    const links = index(row.clientes, 'clienteId')
    for (const [clientId, prev] of index(old.clientes, 'clienteId')) {
      const next = links.get(clientId)
      if (!next) continue
      const label = titleOf(row, 'Obrigação') + clientLabel(clientId)
      push('obligation', keyOf('obligation', id, clientId), label, flag(done(next.status))-flag(done(prev.status)))
      if (old.quantitativo && row.quantitativo) push('quantity', keyOf('obligationQuantity', id, clientId), label,
        qty(next.quantidadeConcluida)-qty(prev.quantidadeConcluida), row.unidadeQuantidade || row.unidade || 'Pessoas', id)
    }
  }
  return changes
}

export function recordExpeditionMutation(before,after,owner,stamp=new Date().toISOString()) {
  if(!owner)return false
  const day=expeditionDay(stamp)
  const changes=expeditionChanges(before,after)
  if(!changes.length)return false
  const record=dayRecord(after,owner,day)
  preserveUnclosed(after,owner,day)
  saveRecord(after,replaceActive(record,b=>({...b,activity:mergeActivity(b.activity,changes.map(row=>({...row,stamp})))})))
  return true
}
export function expeditionSummary(record) {
  const totals={task:0,subtask:0,process:0,step:0,obligation:0,manual:list(record?.manual).length}
  const rows=list(record?.activity).filter(row=>row&&row.amount>0)
  for(const row of rows)if(Object.hasOwn(totals,row.kind)&&row.kind!=='manual')totals[row.kind]+=row.amount
  return {totals,rows,quantities:rows.filter(row=>row.kind==='quantity'),adjustments:list(record?.activity).filter(row=>row&&row.amount<0)}
}
export function expeditionWeek(office,owner,day=expeditionDay()) {
  const date=new Date(day+'T12:00:00')
  date.setDate(date.getDate()-(date.getDay()+6)%7)
  const start=expeditionDay(date)
  const records=expeditionRecords(office,owner).filter(r=>r.day>=start&&r.day<=day)
  const consolidated={activity:mergeActivity(...records.map(r=>r.activity)),manual:records.flatMap(r=>r.manual)}
  return {start,end:day,days:records.length,cycles:records.reduce((n,r)=>n+r.cycles.length,0),...consolidated}
}
export function expeditionComparison(cycle) {
  if(cycle?.pendingAtOpen==null || cycle?.pendingAtClose==null)return null
  const from=cycle.pendingSnapshotAtOpen?.keys,to=cycle.pendingSnapshotAtClose?.keys
  const initial=cycle.pendingAtOpen,final=cycle.pendingAtClose
  return {initial,final,change:final-initial,newlyVisible:Array.isArray(from)&&Array.isArray(to)?to.filter(key=>!from.includes(key)).length:null,
    noLongerVisible:Array.isArray(from)&&Array.isArray(to)?from.filter(key=>!to.includes(key)).length:null}
}
const phrases={
  opening:[['Um passo de cada vez.','Escolha o que merece sua atenção agora.'],['Comece pelo que importa.','As prioridades são uma orientação, não uma obrigação.'],['Seu dia tem espaço para avançar.','Organize o necessário e siga no seu ritmo.'],['Planeje o próximo passo.','Você pode ajustar o plano durante o expediente.'],['Hoje é uma nova oportunidade.','Concentre-se nas atividades que fazem sentido neste momento.']],
  reopening:[['Um novo momento de trabalho.','O que você já realizou permanece registrado.'],['Retome de onde fizer sentido.','Defina novas prioridades se precisar.'],['O próximo ciclo começa aqui.','O fechamento anterior continua no histórico.'],['Mais um passo, se necessário.','Você não precisa repetir o que já fez.'],['Organize esta nova etapa.','Escolha apenas o que cabe neste momento.']],
  active:[['O progresso também está nas etapas.','Seu trabalho é registrado mesmo antes de concluir uma tarefa.'],['Mantenha o foco no próximo passo.','As prioridades podem mudar.'],['Uma atividade de cada vez.','O que você realiza fica registrado.'],['O plano pode se adaptar.','Ajuste as prioridades conforme surgirem demandas.'],['O trabalho está sendo registrado.','As conclusões e os avanços fazem parte do seu dia.']],
  priorities:[['Você cumpriu o que planejou.','As prioridades deste ciclo foram concluídas.'],['Você realizou suas prioridades.','O trabalho deste ciclo está registrado.'],['O plano se tornou resultado.','Você concluiu as atividades prioritárias escolhidas.'],['Prioridades concluídas.','Reconheça o trabalho que realizou neste ciclo.'],['Você avançou no que escolheu.','As prioridades deste ciclo foram atendidas.']],
  progress:[['Você avançou hoje.','Cada etapa realizada também conta.'],['Bom trabalho neste expediente.','Seu progresso está registrado.'],['O trabalho deste expediente fez diferença.','Cada etapa realizada fica registrada.'],['Reconheça o que realizou.','O próximo passo pode ficar para outro expediente.'],['Seu esforço deixou resultados.','As atividades realizadas ficaram registradas.']],
  quiet:[['Cada dia tem seu próprio ritmo.','Nem todo trabalho aparece nos indicadores.'],['Expediente registrado.','Você pode encerrar mesmo sem concluir todas as atividades.'],['Há momentos para trabalhar e para encerrar.','As pendências permanecem disponíveis.'],['Reconheça o que realizou até aqui.','Você pode retomar quando precisar.'],['Seu dia não se resume aos números.','O histórico preserva o que foi registrado.']]
}
export function expeditionMessage(record,phase='closed') {
  const cycle=record?.cycles?.at(-1)
  const allDone=cycle?.priorities?.length>0&&cycle.priorities.every(p=>p.result?.state==='done')
  const summary=expeditionSummary(record)
  const hasProgress=summary.rows.length>0||summary.totals.manual>0
  const category=phase==='opening'?(record?.cycles?.length?'reopening':'opening'):phase==='active'?'active':allDone?'priorities':hasProgress?'progress':'quiet'
  const variants=phrases[category]
  const day=String(record?.day||'').replace(/[^0-9]/g,'')
  const position=(Number(day||0)+(record?.cycles?.length||0))%variants.length
  const [title,body]=variants[position]
  return {title,body}
}
