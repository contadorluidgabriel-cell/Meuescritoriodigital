import { Children } from 'react'
import { planningMonth, budgetBalances, annualPlanning } from '../lib/financePlanning.js'
import { planningGoals } from '../lib/financePlanningCustom.js'
const money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
export default function FinanceOverviewCustom({office,update,day,competence,enabled,children}){
  const original=Children.toArray(children)
  if(!enabled)return <section className="fc-metrics">{original}</section>
  return <OwnerOverview office={office} update={update} day={day} competence={competence} original={original}/>
}
function OwnerOverview({office,update,day,competence,original}){
  const month=/^\d{4}-(0[1-9]|1[0-2])$/.test(competence||'')?competence:day.slice(0,7),p=planningMonth(office,month,day)
  const metrics=original.map((child,i)=>({id:'base-'+String(child.props?.label||i).replace(/Previsão \d+ dias/,'Previsão de caixa'),label:child.props?.label||'Indicador',node:child}))
  const extra=[
    ['recurring','Receita recorrente prevista',money(p.planned.recurring),'Participação do escritório'],
    ['extras','Serviços extras previstos',money(p.planned.extras),'Competência selecionada'],
    ['expenses','Despesas operacionais realizadas',money(p.actual.expenses),'Base de caixa'],
    ['withdrawals','Retiradas registradas',money(p.actual.fixed+p.actual.variable),'Base de caixa'],
    ['buckets','Saldo das caixinhas',money(Object.values(budgetBalances(office)).reduce((s,n)=>s+n,0)),'Verbas internas'],
    ['annual','Projeção anual',money(annualPlanning(office,Number(month.slice(0,4)),day).reduce((s,m)=>s+m.planned.revenue,0)),'Receita prevista no ano'],
    ['goals','Metas cadastradas',String(planningGoals(office).length),'Planejamento']
  ].map(([id,label,value,detail])=>({id,label,node:<article className="fc-metric"><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>}))
  const all=[...metrics,...extra],saved=office.financeConfig?.planningOverviewMetrics
  const visible=Array.isArray(saved)?saved:metrics.map(m=>m.id)
  function toggle(id,checked){update(d=>{const old=Array.isArray(d.financeConfig?.planningOverviewMetrics)?d.financeConfig.planningOverviewMetrics:metrics.map(m=>m.id);d.financeConfig={...(d.financeConfig||{}),planningOverviewMetrics:checked?[...new Set([...old,id])]:old.filter(k=>k!==id)}})}
  return <><details className="fp-overview-config"><summary>Personalizar indicadores</summary><div>{all.map(m=><label key={m.id}><input type="checkbox" checked={visible.includes(m.id)} onChange={e=>toggle(m.id,e.target.checked)}/>{m.label}</label>)}<button type="button" className="fp-small" onClick={()=>update(d=>{d.financeConfig={...(d.financeConfig||{}),planningOverviewMetrics:metrics.map(m=>m.id)}})}>Restaurar padrão</button></div></details><section className="fc-metrics">{all.filter(m=>visible.includes(m.id)).map(m=><div key={m.id} className="fp-metric-wrap">{m.node}</div>)}</section>{!all.some(m=>visible.includes(m.id))?<p className="fp-note">Nenhum indicador selecionado. Use Personalizar indicadores.</p>:null}</>
}
