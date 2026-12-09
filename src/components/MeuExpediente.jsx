import { useEffect, useId, useState } from 'react'
import { panelScope, readPanelPreference, savePanelPreference, panelExpanded, compactProduction } from '../lib/expeditionPanel.js'
import { expeditionOwner, expeditionDay, expeditionForDay, expeditionRecords, expeditionSummary, startExpedition, closeExpedition, addExpeditionManual, removeExpeditionManual, activeExpeditionCycle, setExpeditionPriorities, priorityResult, priorityRecord, expeditionComparison, expeditionWeek, expeditionMessage } from '../lib/expedition.js'
import { buildWorkHorizon } from '../lib/workHorizons.js'
import { linkProductivity } from '../lib/obligationProductivity.js'
import './expedition-v13.css'
import { OpeningRitual, ClosingRitual } from './ExpeditionRitual.jsx'
import ExpeditionStoryExport from './ExpeditionStoryExport.jsx'

const metrics=[['task','Tarefas concluídas'],['subtask','Subtarefas realizadas'],['process','Processos concluídos'],['step','Etapas de processos'],['obligation','Entregas de obrigações'],['manual','Registros manuais']]
const kinds=Object.fromEntries(metrics)
const dateLabel=day=>new Date(day+'T12:00:00').toLocaleDateString('pt-BR')
const timeLabel=stamp=>stamp?new Date(stamp).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'—'
const statusLabel=status=>({open:'Em andamento',closed:'Encerrado',unclosed:'Sem fechamento',idle:'Produção sem abertura'}[status]||'Registrado')
export function useExpeditionDay() {
  const [day,setDay]=useState(()=>expeditionDay())
  useEffect(()=>{
    const refresh=()=>setDay(expeditionDay())
    const timer=setInterval(refresh,30000)
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[])
  return day
}
function operationalItems(office,day) {
  const map=new Map()
  for(const item of buildWorkHorizon(office,{day,horizon:'today'}).operational) {
    if(!item.id||item.type==='obligation'&&!item.clientId)continue
    const key=JSON.stringify([item.type,String(item.id),item.type==='obligation'?String(item.clientId):''])
    if(!map.has(key))map.set(key,{...item,key})
  }
  return [...map.values()]
}
const snapshot=(office,day)=>({keys:operationalItems(office,day).map(item=>item.key)})
function goalsAtOpen(office,day) {
  return (office.obligations||[]).flatMap(obligation=>!obligation.quantitativo?[]:(obligation.clientes||[]).flatMap(link=>{
    const p=linkProductivity(link,link.vencimento||obligation.vencimento||'',day)
    const target=Math.min(p.pending,p.remainingToday)
    return target>0?[{key:JSON.stringify(['obligationQuantity',String(obligation.id),String(link.clienteId)]),label:obligation.nome||'Obrigação',unit:obligation.unidade||'pessoas',target}]:[]
  }))
}
function priorityFrom(item,office,day) {
  const p={key:item.key,type:item.type,id:String(item.id),clientId:String(item.clientId||''),label:[item.title||'Atividade',item.client].filter(Boolean).join(' · ')}
  if(item.type==='obligation'){
    const goal=goalsAtOpen(office,day).find(g=>g.key===JSON.stringify(['obligationQuantity',p.id,p.clientId]))
    if(goal){p.target=goal.target;p.unit=goal.unit;p.baseline=Number(priorityRecord(office,p)?.quantidadeConcluida||0)}
  }
  return p
}
function PriorityList({priorities=[],office,onRemove,historical=false}) {
  if(!priorities.length)return <p>Nenhuma prioridade definida. Você pode seguir normalmente.</p>
  return <ul className="med-exp-priorities">{priorities.map(p=>{
    const result=priorityResult(office,p,{historical})
    return <li key={p.key}><div><strong>{p.label}</strong><small className={result.state==='done'?'med-exp-done':''}>{result.label}{result.state==='done'&&p.target?' · Concluída':''}</small></div>{onRemove?<button type="button" className="med-exp-link" onClick={()=>onRemove(p.key)} aria-label={'Remover prioridade '+p.label}>Remover</button>:null}</li>
  })}</ul>
}
function PriorityPicker({priorities,office,day,onChange}) {
  const options=operationalItems(office,day).filter(item=>!priorities.some(p=>p.key===item.key))
  return <div className="med-exp-planning"><div><b>Prioridades deste expediente</b><p>Até 3 atividades já cadastradas · opcional</p></div>
    <PriorityList priorities={priorities} office={office} onRemove={key=>onChange(priorities.filter(p=>p.key!==key))}/>
    {priorities.length<3?<label className="med-exp-select"><span>Adicionar prioridade ({priorities.length}/3)</span><select value="" onChange={e=>{const item=options.find(row=>row.key===e.target.value);if(item)onChange([...priorities,priorityFrom(item,office,day)])}}><option value="">Selecione uma atividade</option>{options.map(item=><option key={item.key} value={item.key}>{item.title} · {item.client||'Interna'}</option>)}</select></label>:null}
  </div>
}
function Production({record,removeManual,showGoals=false}) {
  const {totals,rows,quantities,adjustments}=expeditionSummary(record)
  return <>
    <div className="med-exp-metrics">{metrics.map(([key,label])=><div key={key}><strong>{totals[key]}</strong><span>{label}</span></div>)}</div>
    {quantities.length?<div className="med-exp-quantities"><b>Produção quantitativa</b>{quantities.map(row=><div key={row.key}><span>{row.label}</span><strong>+{row.amount} {row.unit}</strong></div>)}</div>:null}
    {showGoals&&record?.goals?.length?<div className="med-exp-quantities"><b>Metas restantes na abertura</b>{record.goals.map(goal=><div key={goal.key}><span>{goal.label}</span><strong>{Math.max(0,quantities.find(row=>row.key===goal.key)?.amount||0)}/{goal.target} {goal.unit}</strong></div>)}</div>:null}
    <details className="med-exp-details"><summary>Detalhes do que foi registrado</summary>
      {rows.length||record?.manual?.length||adjustments.length?<ul>{rows.map(row=><li key={row.key}><span>{row.label}<small>{kinds[row.kind]||'Produção quantitativa'}</small></span><strong>+{row.amount} {row.unit}</strong></li>)}{(record?.manual||[]).map((row,i)=><li key={'manual-'+i}><span>{row.label}<small>Registro manual</small></span>{removeManual?<button type="button" className="med-exp-link" onClick={()=>removeManual(i)}>Remover</button>:null}</li>)}{adjustments.map(row=><li key={'adjust-'+row.key}><span>{row.label}<small>Ajuste de produção · {kinds[row.kind]||'Quantidade'}</small></span><strong>{row.amount} {row.unit}</strong></li>)}</ul>:<p>Nenhuma produção registrada neste período.</p>}
    </details>
  </>
}
function Comparison({cycle}) {
  const c=expeditionComparison(cycle)
  if(!c)return null
  return <details className="med-exp-details"><summary>Comparativo de abertura e fechamento</summary><div className="med-exp-comparison"><div><strong>{c.initial}</strong><small>Registros disponíveis na abertura</small></div><div><strong>{c.final}</strong><small>Registros disponíveis no fechamento</small></div></div>{c.newlyVisible!==null?<p>{c.newlyVisible} passaram a ficar disponíveis · {c.noLongerVisible} deixaram de ficar disponíveis. Isso pode incluir novas demandas, alterações e conclusões.</p>:null}</details>
}
function Cycles({record,office,day}) {
  const cycles=record?.cycles||[]
  const outside=record?.outside
  const outsidePresent=Boolean(outside?.activity?.length||outside?.manual?.length)
  return <details className="med-exp-details med-exp-cycles"><summary>Histórico dos expedientes ({cycles.length})</summary>
    {cycles.map(c=><details className="med-exp-details med-exp-cycle" key={c.id}><summary>{c.number}º ciclo · {statusLabel(c.status==='open'&&record.day<day?'unclosed':c.status)} · {timeLabel(c.openedAt)}{c.closedAt?' – '+timeLabel(c.closedAt):''}</summary><PriorityList priorities={c.priorities} office={office} historical={c.status!=='open'||record.day<day}/><Production record={c}/><Comparison cycle={c}/>{c.legacy?<p>Histórico importado da V13.0. Ciclos anteriores não individualizados naquela versão.</p>:null}</details>)}
    {outsidePresent?<details className="med-exp-details"><summary>Produção fora de um expediente aberto</summary><Production record={outside}/></details>:null}
    {!cycles.length&&!outsidePresent?<p>Nenhum ciclo registrado.</p>:null}
  </details>
}
function ManualForm({manual,setManual,onSubmit}) {
  return <form className="med-exp-manual" onSubmit={onSubmit}><input aria-label="Atividade realizada fora do MED" placeholder="Registrar atendimento, pesquisa ou outra atividade (opcional)" maxLength={240} value={manual} onChange={e=>setManual(e.target.value)}/><button type="submit" className="med-exp-secondary" disabled={!manual.trim()}>Registrar</button></form>
}
function browserStorage() {
  try {return typeof window==='undefined'?null:window.localStorage}catch{return null}
}
function usePanelPreference(context) {
  const identity=context.key+':'+context.scope
  const [choice,setChoice]=useState(()=>({identity,expanded:readPanelPreference(browserStorage(),context)}))
  // Re-read on owner/day/cycle changes; no preference from a previous cycle leaks.
  const expanded=choice.identity===identity?choice.expanded:readPanelPreference(browserStorage(),context)
  const change=value=>{
    setChoice({identity,expanded:Boolean(value)})
    savePanelPreference(browserStorage(),context,value)
  }
  return [expanded,change]
}
function CompactSummary({office,record,message='',emptyMessage='Produção registrada automaticamente'}) {
  const items=compactProduction(office,record)
  return <div className="med-exp-mini-stack"><div className="med-exp-mini" aria-label="Resumo da produção">{items.length?items.map(item=><span key={item.key}><strong>{item.value}</strong> {item.label}</span>):<span className="med-exp-mini-empty">{emptyMessage}</span>}</div>{message?<p className="med-exp-mini-phrase">{message}</p>:null}</div>
}
export default function MeuExpediente({office,update,owner,day=expeditionDay()}) {
  const [opening,setOpening]=useState(false),[closing,setClosing]=useState(false),[selected,setSelected]=useState([]),[manual,setManual]=useState('')
  const detailsId=useId()
  const record=expeditionForDay(office,owner,day)
  const cycle=activeExpeditionCycle(record)
  const isOpen=Boolean(cycle),isClosed=record?.status==='closed'
  const context=panelScope(owner,day,record)
  const [preferred,setPreferred]=usePanelPreference(context)
  const expanded=panelExpanded(preferred,opening,closing)
  useEffect(()=>{setOpening(false);setClosing(false);setSelected([]);setManual('')},[owner,day])
  if(!owner)return null
  const message=expeditionMessage(record||{day},isOpen?'active':isClosed&&!opening?'closed':'opening')
  const begin=()=>{setSelected([]);setOpening(true);setClosing(false)}
  const cancelOpening=()=>{setOpening(false);setSelected([])}
  const open=()=>{const stamp=new Date().toISOString(),actual=expeditionDay(stamp);if(actual!==day)return;const priorities=selected;update(draft=>{startExpedition(draft,owner,actual,stamp,snapshot(draft,actual),goalsAtOpen(draft,actual),priorities)});setOpening(false)}
  const close=()=>{const stamp=new Date().toISOString();if(expeditionDay(stamp)!==day)return;update(draft=>{closeExpedition(draft,owner,day,stamp,snapshot(draft,day))});setClosing(false)}
  const add=event=>{event.preventDefault();const label=manual.trim(),stamp=new Date().toISOString();if(!label||expeditionDay(stamp)!==day)return;update(draft=>{addExpeditionManual(draft,owner,day,label,stamp)});setManual('')}
  const remove=i=>update(draft=>{removeExpeditionManual(draft,owner,day,i)})
  const updatePriorities=values=>update(draft=>{setExpeditionPriorities(draft,owner,day,values)})
  const status=opening?(isClosed?'Preparando reabertura':'Preparando abertura'):isOpen?'Em andamento · '+cycle.number+'º ciclo':isClosed?'Encerrado · '+record.cycles.length+'º ciclo':'Não iniciado'
  return <section className={'med-exp-panel med-exp-disclosure'+(isClosed&&!opening?' med-exp-closed':'')+(expanded?' is-expanded':' is-compact')} aria-label="Meu Expediente">
    <header className="med-exp-compact-header">
      <button type="button" className="med-exp-toggle" aria-expanded={expanded} aria-controls={detailsId} disabled={opening||closing} onClick={()=>setPreferred(!expanded)} title={expanded?'Recolher detalhes':'Expandir detalhes'}>
        <span className="med-exp-toggle-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18M10 13v2h4v-2"/></svg></span>
        <span className="med-exp-toggle-text"><strong>Meu Expediente</strong><span>{status}</span></span>
        <span className="med-exp-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>
      </button>
      {!expanded?<CompactSummary office={office} record={record} message={message.title} emptyMessage={isClosed?'Expediente registrado':'Produção registrada automaticamente'}/>:null}
      <div className="med-exp-header-actions">
        {opening?<button type="button" className="med-exp-secondary" onClick={cancelOpening}>Cancelar abertura</button>:isOpen?<button type="button" className="med-exp-secondary" onClick={()=>setClosing(v=>!v)}>{closing?'Cancelar fechamento':'Encerrar expediente'}</button>:<button type="button" className={isClosed?'med-exp-secondary':'med-exp-primary'} onClick={begin}>{isClosed?'Reabrir expediente':'Iniciar expediente'}</button>}
      </div>
    </header>
    <div id={detailsId} className="med-exp-expanded-content" hidden={!expanded}>
      {expanded?<>{opening?<OpeningRitual office={office} record={record} day={day}/>:isClosed?<ClosingRitual office={office} record={record} day={day}/>:<div className="med-exp-detail-intro"><span className="med-exp-eyebrow">{dateLabel(day)}</span><p><b>{message.title}</b> {message.body}</p></div>}
      {opening?<><PriorityPicker priorities={selected} office={office} day={day} onChange={setSelected}/><div className="med-exp-actions"><button type="button" className="med-exp-secondary" onClick={cancelOpening}>Voltar</button><button type="button" className="med-exp-primary" onClick={open}>{isClosed?'Confirmar reabertura':'Confirmar abertura'}</button></div></>:null}
      {!opening&&isOpen?<><PriorityPicker priorities={cycle.priorities} office={office} day={day} onChange={updatePriorities}/><b className="med-exp-section-label">Realizado neste ciclo</b><Production record={cycle} removeManual={remove} showGoals/><details className="med-exp-details"><summary>Consolidado do dia</summary><Production record={record}/></details><ManualForm manual={manual} setManual={setManual} onSubmit={add}/></>:null}
      {!opening&&!isOpen&&isClosed?<details className="med-exp-details"><summary>Detalhes da produção do dia</summary><Production record={record}/></details>:null}
      {!opening&&!isOpen&&!isClosed?<><div className="med-exp-available"><strong>{operationalItems(office,day).length}</strong> registros operacionais disponíveis.</div>{record?<Production record={record} removeManual={remove}/>:<p>As atividades também serão contabilizadas se você esquecer de abrir o expediente.</p>}<ManualForm manual={manual} setManual={setManual} onSubmit={add}/></>:null}
      {isOpen&&closing?<div className="med-exp-close"><div><strong>Confirmar fechamento?</strong><p>Você pode encerrar mesmo com prioridades pendentes. Seus prazos não serão alterados.</p></div><button type="button" className="med-exp-secondary" onClick={()=>setClosing(false)}>Voltar</button><button type="button" className="med-exp-primary" onClick={close}>Confirmar fechamento</button></div>:null}
      {!opening&&record?<Cycles record={record} office={office} day={day}/>:null}</>:null}
    </div>
  </section>
}
export function ExpedienteHistory({office,access}) {
  const owner=expeditionOwner(access)
  const day=useExpeditionDay()
  const records=expeditionRecords(office,owner).slice().sort((a,b)=>b.day.localeCompare(a.day))
  const [limit,setLimit]=useState(10)
  if(!owner)return null
  const week=expeditionWeek(office,owner,day)
  return <section className="med-exp-panel med-exp-history" aria-label="Histórico de expedientes"><header><div><span className="med-exp-eyebrow">PRODUTIVIDADE</span><h2>Histórico de expedientes</h2><p>Produção por ciclo, dia e semana, sem controle de horas.</p></div></header>
    <div className="med-exp-week"><div className="med-exp-week-mast"><b>Consolidado desta semana</b><ExpeditionStoryExport phase="weekly" day={week.end} ritual={{start:week.start,items:compactProduction(office,week)}}/></div><p>{dateLabel(week.start)} a {dateLabel(week.end)} · {week.cycles} ciclos registrados</p><CompactSummary office={office} record={week} emptyMessage="Nenhuma produção registrada nesta semana"/><details className="med-exp-details"><summary>Detalhes da produção semanal</summary><Production record={week}/></details></div>
    <details className="med-exp-details med-exp-history-days"><summary>Consultar histórico diário ({records.length})</summary>
      {!records.length?<p>Nenhum expediente registrado.</p>:records.slice(0,limit).map(record=><details key={record.day} className="med-exp-details"><summary>{dateLabel(record.day)} · {statusLabel(record.status==='open'&&record.day<day?'unclosed':record.status)}</summary><Production record={record}/><Cycles record={record} office={office} day={day}/></details>)}
      {records.length>limit?<button type="button" className="med-exp-secondary" onClick={()=>setLimit(n=>n+10)}>Ver mais expedientes</button>:null}
    </details>
  </section>
}
