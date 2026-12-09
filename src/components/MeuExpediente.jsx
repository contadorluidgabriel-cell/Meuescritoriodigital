import { useState } from 'react'
import { expeditionOwner, expeditionDay, expeditionForDay, expeditionRecords, expeditionSummary, startExpedition, closeExpedition, addExpeditionManual, removeExpeditionManual } from '../lib/expedition.js'
import { buildWorkHorizon } from '../lib/workHorizons.js'
import { linkProductivity } from '../lib/obligationProductivity.js'
import './expedition-v13.css'

const metrics = [['task','Tarefas concluídas'],['subtask','Subtarefas concluídas'],['process','Processos concluídos'],['step','Etapas de processos'],['obligation','Entregas de obrigações'],['manual','Registros manuais']]
const kinds = Object.fromEntries(metrics)
const dateLabel = day => new Date(day+'T12:00:00').toLocaleDateString('pt-BR')
const statusLabel = status => status === 'open' ? 'Em andamento' : status === 'closed' ? 'Encerrado' : 'Sem fechamento'
const available = (office, day) => buildWorkHorizon(office, {day, horizon:'today'}).operational.length
function goalsAtOpen(office, day) {
  return (office.obligations || []).flatMap(obligation => !obligation.quantitativo ? [] : (obligation.clientes || []).flatMap(link => {
    const p = linkProductivity(link, link.vencimento || obligation.vencimento || '', day)
    const target = Math.min(p.pending, p.remainingToday)
    return target > 0 ? [{key:JSON.stringify(['obligationQuantity',String(obligation.id),String(link.clienteId)]), label:obligation.nome || 'Obrigação', unit:obligation.unidade || 'unidades', target}] : []
  }))
}
function Production({record, removeManual}) {
  const {totals, rows, quantities} = expeditionSummary(record)
  return <>
    <div className="med-exp-metrics">{metrics.map(([key,label]) => <div key={key}><strong>{totals[key]}</strong><span>{label}</span></div>)}</div>
    {quantities.length ? <div className="med-exp-quantities"><b>Produção quantitativa</b>{quantities.map(row => <div key={row.key}><span>{row.label}</span><strong>+{row.amount} {row.unit}</strong></div>)}</div> : null}
    {record?.goals?.length ? <div className="med-exp-quantities"><b>Metas restantes na abertura</b>{record.goals.map(goal => {
      const amount = Math.max(0, quantities.find(row=>row.key===goal.key)?.amount || 0)
      return <div key={goal.key}><span>{goal.label}</span><strong>{amount}/{goal.target} {goal.unit}</strong></div>
    })}</div> : null}
    <details className="med-exp-details"><summary>Realizado no expediente</summary>
      {rows.length || record?.manual?.length ? <ul>{rows.map(row => <li key={row.key}><span>{row.label}<small>{kinds[row.kind] || 'Produção quantitativa'}</small></span><strong>+{row.amount} {row.unit}</strong></li>)}{(record?.manual || []).map((row,i) => <li key={i}><span>{row.label}<small>Registro manual</small></span>{removeManual ? <button type="button" className="med-exp-link" onClick={()=>removeManual(i)}>Remover</button> : null}</li>)}</ul> : <p>Nenhuma produção registrada neste expediente.</p>}
    </details>
  </>
}
export default function MeuExpediente({office, update, owner, day = expeditionDay()}) {
  const [closing,setClosing] = useState(false)
  const [manual,setManual] = useState('')
  if (!owner) return null
  const record = expeditionForDay(office,owner,day)
  const isOpen = record?.status === 'open'
  const pending = available(office,day)
  const open = () => { const stamp = new Date().toISOString(); update(draft => {startExpedition(draft,owner,expeditionDay(stamp),stamp,available(draft,expeditionDay(stamp)),goalsAtOpen(draft,expeditionDay(stamp)))}) ; setClosing(false) }
  const close = () => { const stamp = new Date().toISOString(); update(draft=>{closeExpedition(draft,owner,day,stamp,available(draft,day))});setClosing(false) }
  const add = event => {event.preventDefault(); const label=manual.trim();if(!label)return;const stamp=new Date().toISOString();update(draft=>{addExpeditionManual(draft,owner,day,label,stamp)});setManual('')}
  return <section className="med-exp-panel" aria-label="Meu Expediente">
    <header><div><span className="med-exp-eyebrow">MEU EXPEDIENTE · {dateLabel(day)}</span><h2>{isOpen ? 'Expediente em andamento' : record?.status === 'closed' ? 'Expediente encerrado' : 'Organize seu expediente'}</h2><p>{isOpen ? 'Acompanhe o trabalho realizado, inclusive o progresso parcial.' : record ? 'Revise sua produção ou retome o expediente.' : 'Inicie para registrar automaticamente seu progresso de hoje.'}</p></div>
      {isOpen ? <button type="button" className="med-exp-secondary" onClick={()=>setClosing(v=>!v)}>Encerrar expediente</button> : <button type="button" className="med-exp-primary" onClick={open}>{record?'Retomar expediente':'Iniciar expediente'}</button>}
    </header>
    {!record ? <div className="med-exp-available"><strong>{pending}</strong> registros operacionais disponíveis, incluindo atrasados.</div> : <Production record={record} removeManual={isOpen ? i=>update(draft=>{removeExpeditionManual(draft,owner,day,i)}) : null}/>}
    {isOpen ? <form className="med-exp-manual" onSubmit={add}><input aria-label="Atividade realizada fora do MED" placeholder="Registrar atendimento, pesquisa ou outra atividade (opcional)" maxLength={240} value={manual} onChange={e=>setManual(e.target.value)}/><button type="submit" className="med-exp-secondary" disabled={!manual.trim()}>Registrar</button></form> : null}
    {isOpen && closing ? <div className="med-exp-close"><div><strong>Confirmar fechamento?</strong><p>{pending} registros ainda disponíveis. As pendências permanecem com seus prazos originais.</p></div><button type="button" className="med-exp-secondary" onClick={()=>setClosing(false)}>Voltar</button><button type="button" className="med-exp-primary" onClick={close}>Confirmar fechamento</button></div> : null}
    {record?.status==='closed' ? <p className="med-exp-note">Registros disponíveis no fechamento: {record.pendingAtClose ?? '—'}. Os prazos das atividades não foram alterados.</p> : null}
  </section>
}
export function ExpedienteHistory({office, access}) {
  const owner = expeditionOwner(access)
  const records = expeditionRecords(office,owner).slice().sort((a,b)=>b.day.localeCompare(a.day))
  const [limit,setLimit]=useState(10)
  if (!owner) return null
  return <section className="med-exp-panel med-exp-history" aria-label="Histórico de expedientes"><header><div><span className="med-exp-eyebrow">PRODUTIVIDADE</span><h2>Histórico de expedientes</h2><p>Consulte sua produção por dia, sem metas de horas.</p></div></header>
    {!records.length ? <p>Nenhum expediente registrado.</p> : records.slice(0,limit).map(record=><details key={record.day} className="med-exp-details"><summary>{dateLabel(record.day)} · {statusLabel(record.status === 'open' && record.day < expeditionDay() ? 'unclosed' : record.status)}</summary><Production record={record}/></details>)}
    {records.length>limit ? <button type="button" className="med-exp-secondary" onClick={()=>setLimit(n=>n+10)}>Ver mais expedientes</button> : null}
  </section>
}
