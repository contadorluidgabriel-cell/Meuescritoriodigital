import ExpeditionStoryExport from './ExpeditionStoryExport.jsx'
import { openingRitual, closingRitual } from '../lib/expeditionRitual.js'
const dateLabel=day=>new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'})
const format=value=>Number(value).toLocaleString('pt-BR')
function RitualIcon({closed}) {
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{closed?<><circle cx="24" cy="24" r="17"/><path d="m16 24 6 6 11-13"/></>:<><path d="M7 33h34M12 28a12 12 0 0 1 24 0M24 6v7M6 14l5 5M42 14l-5 5M10 39h28"/></>}</svg>
}
function RitualMetrics({items}) {
  return <div className="med-ritual-metrics">{items.map(item=><div key={item.key} className="med-ritual-metric"><strong>{format(item.value)}</strong><span>{item.label}</span></div>)}</div>
}
export function OpeningRitual({office,record,day}) {
  const data=openingRitual(office,record,day)
  const {message,number,items}=data
  return <><div className="med-ritual med-ritual-opening"><div className="med-ritual-mast"><span className="med-ritual-brand">Meu Escritório <span>Digital</span></span><div className="med-ritual-mast-end"><span>{dateLabel(day)}</span><ExpeditionStoryExport phase="opening" day={day} ritual={data}/></div></div>
    <div className="med-ritual-hero"><div><span className="med-ritual-eyebrow">{number>1?'REABERTURA':'ABERTURA'} · {number}º CICLO</span><h2>{message.title}</h2><p>{message.body}</p></div><div className="med-ritual-icon"><RitualIcon/></div></div>
    <div className="med-ritual-rule"/><span className="med-ritual-eyebrow">Disponíveis no Meu Dia</span><RitualMetrics items={items}/>
    <div className="med-ritual-footer"><span>MEU EXPEDIENTE</span><span>Comece pelo essencial.</span></div>
  </div></>
}
export function ClosingRitual({office,record,day}) {
  const data=closingRitual(office,record)
  const {message,items,priority}=data
  return <><div className="med-ritual med-ritual-closing"><div className="med-ritual-mast"><span className="med-ritual-brand">Meu Escritório <span>Digital</span></span><div className="med-ritual-mast-end"><span>{dateLabel(day)}</span><ExpeditionStoryExport phase="closing" day={day} ritual={data}/></div></div>
    <div className="med-ritual-hero"><div><span className="med-ritual-eyebrow">EXPEDIENTE ENCERRADO · {record?.cycles?.length||1}º CICLO</span><h2>{message.title}</h2><p>{message.body}</p></div><div className="med-ritual-icon"><RitualIcon closed/></div></div>
    <div className="med-ritual-rule"/><span className="med-ritual-eyebrow">Resultados do dia até aqui</span>
    {items.length?<RitualMetrics items={items}/>:<p className="med-ritual-empty">Seu expediente está registrado. Nem todo trabalho aparece nos números.</p>}
    {priority?<div className="med-ritual-priority"><span>Prioridades do último ciclo</span><strong>{priority.done} de {priority.total} realizadas</strong></div>:null}
    <div className="med-ritual-footer"><span>MEU EXPEDIENTE</span><span>Seu trabalho ficou registrado.</span></div>
  </div></>
}
