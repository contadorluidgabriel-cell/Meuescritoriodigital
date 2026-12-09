import { useMemo, useState } from 'react'
import { today, uid } from '../lib/storage.js'
import { annualPlanning, POLICY_EXAMPLE, policyForMonth, savePlanningPolicy, budgetBalances, budgetEntries, activeAllocation, allocateBudget, useBudget, reverseBudget } from '../lib/financePlanning.js'
import { planningBuckets } from '../lib/financePlanningCustom.js'
import { FlexiblePolicy, FlexibleBuckets, PlanningExtras } from './FinancePlanningCustom.jsx'
import '../finance-planning.css'
const money=n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const months=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
const rows=[
  ['recurring','Honorários recorrentes'],['outsourcing','Terceirização'],['extras','Serviços extras'],['other','Outras receitas'],['revenue','Receitas do escritório','total'],
  ['expenses','Despesas operacionais'],['operating','Resultado antes das retiradas','total'],['plannedFixed','Retirada fixa prevista / provisionada'],['plannedVariable','Retirada variável prevista / provisionada'],['retained','Sobra após retiradas','result'],['marketing','Destinação sugerida · Marketing'],['reserve','Destinação sugerida · Reserva PJ']
]
const actualRows=[['revenue','Receitas do escritório'],['expenses','Despesas operacionais'],['operating','Resultado antes das retiradas'],['fixed','Retirada fixa registrada'],['variable','Retirada variável registrada'],['actualAfterWithdrawals','Sobra efetiva após retiradas'],['plannedFixed','Retirada fixa total a considerar'],['plannedVariable','Retirada variável total a considerar'],['retained','Sobra após provisionar retiradas'],['marketing','Marketing sugerido'],['reserve','Reserva PJ sugerida']]
export default function FinancePlanning({office,update}){
  const day=today(),current=day.slice(0,7)
  const [year,setYear]=useState(Number(current.slice(0,4))),[month,setMonth]=useState(current),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const plan=useMemo(()=>annualPlanning(office,year,day),[office,year,day])
  const buckets=planningBuckets(office)
  const annualRows=[...rows.filter(r=>!['marketing','reserve'].includes(r[0])),...buckets.map(b=>['bucket:'+b.id,'Destinação · '+b.name]),['free','Sobra livre']]
  const detailRows=[...actualRows.filter(r=>!['marketing','reserve'].includes(r[0])),...buckets.map(b=>['bucket:'+b.id,'Destinação · '+b.name]),['free','Sobra livre']]
  const metric=(v,k)=>k.startsWith('bucket:')?(v.allocations?.[k.slice(7)]||0):v[k]
  const selected=plan.find(m=>m.month===month)||plan[0]
  function action(fn,message){
    try{
      // Validate against a copy first, then repeat inside the workspace update.
      const copy={...office,financeConfig:structuredClone(office.financeConfig||{}),financeCategories:structuredClone(office.financeCategories||[])}
      fn(copy);update(draft=>fn(draft));setError('');setNotice(message);return true
    }catch(e){setError(e.message||'Não foi possível salvar.');setNotice('');return false}
  }
  function switchYear(value){const y=Number(value);setYear(y);setMonth(String(y)+'-'+current.slice(5))}
  return <div className="fp-root">
    <section className="fc-panel fp-heading"><header><div><span>Gestão financeira</span><h2>Planejamento do escritório</h2><p>Previsões sem criar cobranças. Valores realizados por data de recebimento ou pagamento.</p></div><label className="fp-year">Ano<select value={year} onChange={e=>switchYear(e.target.value)}>{Array.from({length:9},(_,i)=>Number(current.slice(0,4))-3+i).map(y=><option key={y} value={y}>{y}</option>)}</select></label></header>
    {error?<p role="alert" className="fp-error">{error}</p>:null}{notice?<p role="status" className="fp-notice">{notice}</p>:null}
    <div className="fp-kpis"><div><small>Receita anual prevista · parte do escritório</small><strong>{money(plan.reduce((n,m)=>n+m.planned.revenue,0))}</strong></div><div><small>Receitas realizadas no ano</small><strong>{money(plan.reduce((n,m)=>n+m.actual.revenue,0))}</strong></div><div><small>Despesas operacionais realizadas</small><strong>{money(plan.reduce((n,m)=>n+m.actual.expenses,0))}</strong></div></div>
    <p className="fp-note">Meses anteriores mostram somente lançamentos existentes, não são reconstruídos com a carteira de hoje. Meses atuais e futuros incluem recorrências ainda não geradas e contratos cadastrados, sem alterar o financeiro. Valores previstos não garantem recebimento.</p></section>
    <section className="fc-panel"><header><div><span>Visão anual</span><h2>Resultado mensal previsto</h2><p>Selecione um mês para conferir o realizado e os lançamentos que compõem a previsão.</p></div></header>
    <div className="fp-table-scroll"><table className="fp-table"><thead><tr><th>Conta / mês</th>{plan.map((m,i)=><th key={m.month} className={m.month===selected.month?'selected':''}><button type="button" aria-pressed={m.month===selected.month} onClick={()=>setMonth(m.month)}>{months[i]}</button></th>)}<th>Total</th></tr></thead><tbody>{annualRows.map(([key,label,kind])=><tr key={key} className={kind||''}><th>{label}</th>{plan.map(m=><td key={m.month} className={m.month===selected.month?'selected':''}>{key.startsWith('bucket:')&&!m.policy?'—':money(metric(m.planned,key))}</td>)}<td>{key.startsWith('bucket:')&&!plan.some(m=>m.policy)?'—':money(plan.reduce((sum,m)=>sum+metric(m.planned,key),0))}</td></tr>)}</tbody></table></div></section>
    <section className="fc-panel"><header><div><span>Previsto x realizado</span><h2>{months[Number(selected.month.slice(-2))-1]} / {year}</h2><p>{selected.future?'Mês futuro · sem distribuição de recursos ainda.':selected.policy?'Política vigente desde '+selected.policy.start:'Política financeira ainda não configurada para este mês.'}</p></div><select aria-label="Mês detalhado" value={selected.month} onChange={e=>setMonth(e.target.value)}>{plan.map((m,i)=><option key={m.month} value={m.month}>{months[i]}</option>)}</select></header>
    <div className="fp-table-scroll"><table className="fp-detail"><thead><tr><th>Indicador</th><th>Previsto</th><th>Realizado / base de caixa</th></tr></thead><tbody>{detailRows.map(([key,label])=><tr key={key} className={key==='retained'?'result':''}><th>{label}</th><td>{['fixed','variable','actualAfterWithdrawals'].includes(key)?'—':!selected.policy&&key.startsWith('bucket:')?'—':money(metric(selected.planned,key))}</td><td>{selected.future||!selected.policy&&key.startsWith('bucket:')?'—':money(metric(selected.actual,key))}</td></tr>)}</tbody></table></div>
    <p className="fp-note">Valores de caixa não são faturamento por competência; recebimentos de meses anteriores entram na data efetiva. A base de distribuição considera apenas a participação do escritório nas receitas recebidas, reserva a parte de parceiros e provisiona as retiradas previstas ainda não realizadas. Não é saldo bancário nem apuração fiscal de lucro. Fluxo bancário líquido registrado no mês: {money(selected.bankNet)}.</p>
    {selected.unassigned>0?<p className="fp-note">Há {money(selected.unassigned)} em movimentações sem conta vinculada. Confira o extrato antes de destinar recursos.</p>:null}
    <details className="fp-details"><summary>Composição da previsão ({selected.details.length} registros)</summary><div className="fp-table-scroll"><table className="fp-detail"><thead><tr><th>Descrição</th><th>Origem</th><th>Valor</th></tr></thead><tbody>{selected.details.map((r,i)=><tr key={i}><td>{r.label}</td><td>{r.source}</td><td>{money(r.value)}</td></tr>)}</tbody></table></div></details></section>
    <FlexibleBuckets office={office} selected={selected} day={day} action={action}/>
    <FlexiblePolicy office={office} month={selected.month} action={action}/>
    <PlanningExtras office={office} selected={selected} day={day} action={action}/>
  </div>
}
