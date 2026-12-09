import { compactProduction, resumeActivitySummary } from './expeditionPanel.js'
import { expeditionMessage } from './expedition.js'

const completedLabels={task:['Tarefa concluída','Tarefas concluídas'],subtask:['Subtarefa realizada','Subtarefas realizadas'],process:['Processo concluído','Processos concluídos'],step:['Etapa de processo','Etapas de processos'],obligation:['Obrigação entregue','Obrigações entregues'],manual:['Registro manual','Registros manuais']}
export function openingRitual(office,record,day) {
  const counts=resumeActivitySummary(office,day)
  return {message:expeditionMessage(record||{day},'opening'),number:(record?.cycles?.length||0)+1,items:[
    {key:'task',value:counts.task,label:counts.task===1?'Tarefa':'Tarefas'},
    {key:'process',value:counts.process,label:counts.process===1?'Processo':'Processos'},
    {key:'obligation',value:counts.obligation,label:counts.obligation===1?'Obrigação':'Obrigações'}
  ]}
}
export function closingRitual(office,record) {
  const items=compactProduction(office,record).filter(item=>item.key!=='priorities').map(item=>{
    const labels=completedLabels[item.key]
    return {...item,label:labels?labels[item.value===1?0:1]:item.label}
  })
  const last=record?.cycles?.at(-1)
  // A closed cycle is a historical snapshot, not a live priority evaluation.
  const priorities=last?.status==='closed'?(last.priorities||[]):[]
  const known=priorities.filter(p=>p.result && ['done','pending','unavailable'].includes(p.result.state))
  const done=known.filter(p=>p.result.state==='done').length
  return {message:expeditionMessage(record,'closed'),items,priority:priorities.length&&known.length===priorities.length?{done,total:priorities.length}:null}
}
