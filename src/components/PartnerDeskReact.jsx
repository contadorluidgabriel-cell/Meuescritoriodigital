import { useEffect, useMemo, useRef, useState } from 'react'
import { today, uid } from '../lib/storage.js'
import { partnerDesk, registerPartnerBatch, voidPartnerEntry } from '../lib/partnerDesk.js'
import PartnerFlowReact from './PartnerFlowReact.jsx'
import { allPartnerBalances } from '../lib/sharedWork.js'
import './partner-flow.css'
import MonthNavigator,{useMonthView} from './MonthNavigator.jsx'
const money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const dateBr=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.split('-').reverse().join('/'):'—'
const direction=t=>t==='aReceber'?'A receber':'A repassar'
const title=t=>t==='aReceber'?'Registrar recebimento':'Registrar repasse'
const sum=rows=>Math.round(rows.reduce((s,r)=>s+Number(r.valor||0),0)*100)/100
function BatchForm({rows,office,day,onClose,onSubmit}){
  const [values,setValues]=useState(()=>Object.fromEntries(rows.map(r=>[r.key,String(r.valor)])))
  const accounts=(office.financeAccounts||[]).filter(a=>a.ativo!==false)
  const [account,setAccount]=useState(()=>accounts.find(a=>String(a.id)===String(office.financeConfig?.defaultAccountId))?.id||accounts[0]?.id||'')
  const [date,setDate]=useState(day),[note,setNote]=useState('')
  const total=sum(rows.map(r=>({valor:values[r.key]})))
  const dialogRef=useRef(null),closeRef=useRef(onClose)
  closeRef.current=onClose
  useEffect(()=>{
    const previous=document.activeElement,oldOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    const focusable=()=>[...(dialogRef.current?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')||[])].filter(el=>el.getClientRects().length)
    focusable()[0]?.focus()
    function keydown(e){
      if(e.key==='Escape'){e.preventDefault();closeRef.current();return}
      if(e.key==='Tab'){const els=focusable(),first=els[0],last=els.at(-1);if(e.shiftKey&&(document.activeElement===first||!dialogRef.current?.contains(document.activeElement))){e.preventDefault();last?.focus()}else if(!e.shiftKey&&(document.activeElement===last||!dialogRef.current?.contains(document.activeElement))){e.preventDefault();first?.focus()}}
    }
    document.addEventListener('keydown',keydown)
    return()=>{document.body.style.overflow=oldOverflow;document.removeEventListener('keydown',keydown);previous?.focus?.()}
  },[])
  return <div className="pd-overlay" role="dialog" aria-modal="true" aria-label={title(rows[0].tipo)}><form ref={dialogRef} className="pd-dialog" onSubmit={e=>{e.preventDefault();onSubmit({items:rows.map(r=>({chargeId:r.chargeId,valor:Number(values[r.key])})),partnerId:rows[0].parceiroId,tipo:rows[0].tipo,date,accountId:account,note})}}>
    <header><h2>{title(rows[0].tipo)}</h2><button type="button" onClick={onClose} aria-label="Fechar">×</button></header>
    <p>Registre somente o dinheiro que efetivamente entrou ou saiu. Ajuste os valores se o acerto foi parcial.</p>
    <div className="pd-detail">{rows.map(r=><label key={r.key}><span><b>{r.client}</b><small>{r.description} · disponível {money(r.valor)}</small></span><input aria-label={'Valor de '+r.client+' '+r.description} type="number" required min=".01" max={r.valor} step=".01" value={values[r.key]} onChange={e=>setValues(s=>({...s,[r.key]:e.target.value}))}/></label>)}</div>
    <div className="partner-flow-filters"><label>Data<input required type="date" max={day} value={date} onChange={e=>setDate(e.target.value)}/></label><label>Conta financeira<select required value={account} onChange={e=>setAccount(e.target.value)}><option value="">Selecione</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.nome}</option>)}</select></label><label>Observação<input maxLength={160} value={note} onChange={e=>setNote(e.target.value)}/></label></div>
    {!accounts.length?<p className="partner-flow-alert">Cadastre uma conta em Configurações do Financeiro.</p>:null}
    <footer><strong>Total: {money(total)}</strong><button type="button" onClick={onClose}>Cancelar</button><button className="pd-primary" disabled={!account||total<=0}>Confirmar acerto</button></footer>
  </form></div>
}
export default function PartnerDeskReact({office,update,onOpenReceivables}){
  const day=today(),[partner,setPartner]=useState(''),[mode,setMode]=useState('pending'),[pendingMonth,setPendingMonth]=useMonthView('partner-competence','',true),[historyMonth,setHistoryMonth]=useMonthView('partner-settlement-date','',true),[search,setSearch]=useState(''),[selection,setSelection]=useState({}),[batch,setBatch]=useState(null),[notice,setNotice]=useState(''),[error,setError]=useState('')
  const month=mode==='history'?historyMonth:pendingMonth,setMonth=mode==='history'?setHistoryMonth:setPendingMonth
  const desk=useMemo(()=>partnerDesk(office,partner,day),[office,partner,day])
  const names=new Map((office.partners||[]).map(p=>[String(p.id),p.nome||p.razao||'Parceiro']))
  const accountNames=new Map((office.financeAccounts||[]).map(a=>[String(a.id),a.nome]))
  const filtered=rows=>rows.filter(r=>(!month||String(mode==='history'?r.data:r.month||r.due).slice(0,7)===month)&&(!search||[r.client,r.description,names.get(r.parceiroId)].join(' ').toLowerCase().includes(search.toLowerCase())))
  const groups=new Map()
  for(const row of filtered(desk.pending)){const key=row.parceiroId+':'+row.tipo;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}
  function changeFilter(fn,v){fn(v);setSelection({})}
  function execute(fn,msg){
    try{const copy={...office,finance:structuredClone(office.finance||[])};fn(copy);update(d=>fn(d));setError('');setNotice(msg);return true}catch(e){setError(e.message||'Não foi possível registrar o acerto.');setNotice('');return false}
  }
  function submit(data){const id=uid('acerto');if(execute(d=>registerPartnerBatch(d,{...data,day,id}),'Acerto registrado. Caixa e pendências atualizados.')){setBatch(null);setSelection({})}}
  const pending=filtered(desk.pending),waiting=filtered(desk.waiting),history=filtered(desk.history)
  return <section className="fc-panel pd-root">
    <header><div><span>Financeiro compartilhado</span><h2>Acertos com parceiros</h2><p>Registre o repasse sem sair desta aba.</p></div><button type="button" onClick={onOpenReceivables}>Abrir cobranças</button></header>
    {error?<p role="alert" className="partner-flow-alert">{error}</p>:null}{notice?<p role="status" className="pd-notice">{notice}</p>:null}
    <div className="pd-kpis"><article><small>A receber dos parceiros</small><strong className="positive">{money(desk.totals.aReceber)}</strong></article><article><small>A repassar aos parceiros</small><strong className="negative">{money(desk.totals.aPagar)}</strong></article></div>
    <p className="partner-flow-footnote">Saldos pendentes de todas as competências para o parceiro selecionado; o filtro de mês afeta somente a lista abaixo.</p>
    <nav className="pd-tabs">{[['pending','Acertos pendentes',desk.pending.length],['waiting','Aguardando cliente',desk.waiting.length],['history','Histórico',desk.history.length],['review','Conferir',desk.review.length]].map(([k,label,count])=><button type="button" key={k} aria-pressed={mode===k} onClick={()=>{setMode(k);setSelection({})}}>{label} <small>{count}</small></button>)}</nav>
    <div className="partner-flow-filters"><label>Parceiro<select value={partner} onChange={e=>changeFilter(setPartner,e.target.value)}><option value="">Todos</option>{(office.partners||[]).map(p=><option key={p.id} value={String(p.id)}>{names.get(String(p.id))}</option>)}</select></label><MonthNavigator label={mode==='history'?'Mês do repasse':'Competência'} value={month} allowAll onChange={v=>changeFilter(setMonth,v)}/><label>Pesquisar<input placeholder="Cliente ou serviço" value={search} onChange={e=>changeFilter(setSearch,e.target.value)}/></label></div>
    {mode==='pending'?<div className="pd-groups">{[...groups.entries()].map(([key,rows])=>{const picked=rows.filter(r=>selection[r.key]);return <article className="pd-group" key={key}><header><div><h3>{names.get(rows[0].parceiroId)||'Parceiro não identificado'}</h3><small>{rows.length} serviço(s) · {direction(rows[0].tipo)}</small></div><strong className={rows[0].tipo==='aReceber'?'positive':'negative'}>{money(sum(rows))}</strong></header><div className="pd-list">{rows.map(r=><div key={r.key}><label><input type="checkbox" checked={!!selection[r.key]} onChange={e=>setSelection(s=>({...s,[r.key]:e.target.checked}))}/><span><b>{r.client}</b><small>{r.description} · {r.month||dateBr(r.due)}{r.partial?' · cliente pagou parcialmente':''}</small></span></label><b>{money(r.valor)}</b><button type="button" onClick={()=>{setError('');setBatch([r])}}>{title(r.tipo)}</button></div>)}</div><footer><label><input type="checkbox" checked={picked.length===rows.length} onChange={e=>{const checked=e.target.checked;setSelection(s=>({...s,...Object.fromEntries(rows.map(r=>[r.key,checked]))}))}}/> Selecionar todos</label><button type="button" className="pd-primary" disabled={!picked.length} onClick={()=>{setError('');setBatch(picked)}}>{title(rows[0].tipo)} · {money(sum(picked))}</button></footer></article>})}{!pending.length?<p className="fc-empty">Nenhum acerto pendente para este filtro.</p>:null}</div>:null}
    {mode==='waiting'?<><p className="partner-flow-footnote">Somente a parte ainda não quitada pelo cliente. Não é repasse disponível.</p><div className="pd-list">{waiting.map(r=><div key={r.key}><span><b>{r.client}</b><small>{names.get(r.parceiroId)} · {r.description} · {r.month||dateBr(r.due)}</small></span><b>{money(r.valor)}</b><span>Aguardando cliente</span></div>)}</div>{!waiting.length?<p className="fc-empty">Nenhuma cobrança aguardando cliente.</p>:null}</>:null}
    {mode==='history'?<><div className="pd-list">{history.map(r=><div key={r.id}><span><b>{r.client}</b><small>{names.get(String(r.parceiroId))||'Parceiro'} · {r.description} · {dateBr(r.data)} · {accountNames.get(String(r.contaId))||'Conta não identificada'}{r.voidedAt?' · Corrigido em '+dateBr(r.voidedAt):r.legacy?(r.joint?' · Repasse conjunto anterior, sem comprovação individual':' · Registro anterior'):''}{r.note?' · '+r.note:''}{r.voidReason?' · '+r.voidReason:''}</small></span><b className={r.voidedAt?'pd-voided':r.tipo==='aReceber'?'positive':'negative'}>{r.tipo==='aReceber'?'+':'−'} {money(r.valor)}</b>{!r.legacy&&!r.voidedAt?<button type="button" onClick={()=>{const reason=window.prompt('Informe o motivo da correção de um acerto lançado indevidamente. Esta ação não registra devolução bancária.');if(reason?.trim())execute(d=>voidPartnerEntry(d,r.chargeId,r.id,day,reason),'Acerto corrigido; histórico preservado.')}}>Corrigir</button>:<span>{r.voidedAt?'Corrigido':'Liquidado'}</span>}</div>)}</div>{!history.length?<p className="fc-empty">Nenhum acerto registrado neste filtro.</p>:null}<details className="pd-full-history"><summary>Extrato detalhado de cobranças e baixas</summary><PartnerFlowReact office={office} partnerBalances={allPartnerBalances(office.finance||[],office.clients||[],office.partners||[])}/></details></>:null}
    {mode==='review'?<><p className="partner-flow-footnote">Acertos antigos ou divisões inconsistentes exigem conferência. Nenhum caixa é criado automaticamente.</p><div className="pd-list">{filtered(desk.review).map((r,i)=><div key={r.key+':'+i}><span><b>{r.client}</b><small>{names.get(r.parceiroId)} · {r.description} · {r.reason}</small></span><b>{money(r.valor)}</b><button type="button" onClick={onOpenReceivables}>Conferir cobrança</button></div>)}</div>{!filtered(desk.review).length?<p className="fc-empty">Nenhuma pendência de conferência.</p>:null}</>:null}
    {batch?<BatchForm key={batch.map(r=>r.key).join('|')} rows={batch} office={office} day={day} onClose={()=>setBatch(null)} onSubmit={submit}/>:null}
    {batch&&error?<div className="pd-modal-error" role="alert">{error}</div>:null}
  </section>
}
