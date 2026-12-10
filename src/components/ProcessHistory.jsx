import {processActionState} from '../lib/processPlanning.js'
import {processIsClosed,processIsCancelled} from '../lib/processCancellation.js'
import {processWaitingDays,processCancellationReview} from '../lib/processHistory.js'
import {today} from '../lib/storage.js'
import '../process-v1462.css'
const money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const date=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'Sem data'
export function ProcessTimeline({process}){
 const rows=Array.isArray(process.historicoMovimentacoes)?process.historicoMovimentacoes:[]
 return <details className="process-timeline"><summary>Histórico de movimentações <span>{rows.length}</span></summary>{rows.length?<ol>{rows.slice().reverse().map(row=><li key={row.id}><header><strong>{date(row.em)} · {new Date(row.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</strong><small>{row.usuarioNome||(row.usuarioId?'Usuário '+row.usuarioId.slice(0,8):'Responsável não identificado')}</small></header><ul>{(row.eventos||[]).map((event,i)=><li key={i}>{event.descricao}</li>)}</ul></li>)}</ol>:<p>Não há movimentações registradas nesta versão. O histórico anterior não foi reconstruído.</p>}</details>
}
export function ProcessOperationalSummary({process}){
 if(processIsClosed(process))return <div className="process-next-card"><strong>{processIsCancelled(process)?'Cancelado':'Concluído'}</strong><small>{date(processIsCancelled(process)?process.cancelamentoData:process.dataConclusao)}</small></div>
 const a=processActionState(process),waiting=processWaitingDays(process,today())
 return <div className={'process-next-card level-'+a.level}><small>Próxima ação</small><strong>{a.actionLabel}</strong><div><span>{a.actionDate?'Agir em '+date(a.actionDate):'Sem data de ação'}</span>{waiting!==null?<span>{waiting===0?'Aguardando desde hoje':waiting+' '+(waiting===1?'dia aguardando':'dias aguardando')}</span>:null}</div></div>
}
export function CancellationReview({process,finance}){
 const s=processCancellationReview(process,finance)
 return <div className="process-cancel-review"><strong>Conferência financeira</strong><dl>{[['Contratado',s.contracted],['Recebido em caixa',s.paid],['Valor devido no cancelamento',s.due],['Saldo a cobrar',s.balance]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>{s.excessoParaConferir>0?<p role="note">Excesso liquidado de {money(s.excessoParaConferir)}. Confira descontos, acréscimos e eventual devolução. Nenhum estorno será gerado automaticamente.</p>:null}{s.charges.some(c=>c.compartilhado)?<p>Repasses já registrados serão preservados. Confira a divisão da parceria após o cancelamento.</p>:null}</div>
}
