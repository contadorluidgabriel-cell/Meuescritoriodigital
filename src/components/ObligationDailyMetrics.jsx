import './obligation-daily-metrics.css'
const n=v=>Number(v||0).toLocaleString('pt-BR')
export default function ObligationDailyMetrics({metric,individual=false}){
 if(!metric||metric.completedAll||!(metric.total>0))return null
 const goal=individual?metric.dailyGoal:metric.dailyGoalToday,rate=individual?metric.requiredPerDay:metric.requiredToday
 return <span className="odm" aria-label="Produtividade diária"><span className="odm-grid">{[['Meta diária',goal],['Feitas hoje',metric.doneToday],['Faltam para a meta',metric.remainingToday],['Ritmo necessário',rate]].map(([label,value],i)=><span key={label}><small>{label}</small><b>{n(value)}{i===3?'/dia':''}</b></span>)}</span>{metric.overdue?<small className="odm-warning">Prazo vencido · {n(metric.pending)} pendentes</small>:null}{metric.goalBelowRequired?<small className="odm-warning">META ABAIXO DO NECESSÁRIO · confira o prazo</small>:null}</span>
}
