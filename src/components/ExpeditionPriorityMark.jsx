import { matchingExpeditionPriorities } from '../lib/expeditionPanel.js'
export default function ExpeditionPriorityMark({item,priorities}) {
  const matches=matchingExpeditionPriorities(item,priorities)
  if(!matches.length)return null
  const description=matches.map(p=>p.label||'Atividade selecionada').join(' • ')
  return <span className="med-exp-priority-mark" title={description} aria-label={'Prioridade do expediente: '+description}>Prioridade do expediente</span>
}
