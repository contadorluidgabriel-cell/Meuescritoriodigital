import { expeditionSummary, activeExpeditionCycle, priorityResult } from './expedition.js'

// This is a browser-only visual preference, not part of the shared office data.
export function panelScope(owner,day,record) {
  return {key:'med:expedition-panel:'+encodeURIComponent(String(owner||'')),scope:JSON.stringify([day,record?.status||'idle',record?.cycles?.length||0]),defaultExpanded:record?.status==='closed'}
}
export function readPanelPreference(storage,context) {
  try {
    const saved=JSON.parse(storage?.getItem(context.key)||'null')
    if(saved?.scope===context.scope&&typeof saved.expanded==='boolean')return saved.expanded
  } catch {}
  return Boolean(context.defaultExpanded)
}
export function savePanelPreference(storage,context,expanded) {
  try {storage?.setItem(context.key,JSON.stringify({scope:context.scope,expanded:Boolean(expanded)}))}catch {}
}
export function panelExpanded(preference,opening=false,closing=false) {
  return Boolean(preference||opening||closing)
}
export function compactProduction(office,record) {
  const cycle=activeExpeditionCycle(record)
  const {totals,quantities}=expeditionSummary(cycle||record)
  const result=[{key:'task',value:totals.task,label:totals.task===1?'tarefa':'tarefas'},{key:'subtask',value:totals.subtask,label:totals.subtask===1?'subtarefa':'subtarefas'}]
  const extras=[['process','processo','processos'],['step','etapa de processo','etapas de processos'],['obligation','obrigação','obrigações'],['manual','registro manual','registros manuais']]
  for(const [key,one,many] of extras)if(totals[key]>0)result.push({key,value:totals[key],label:totals[key]===1?one:many})
  const byUnit=new Map()
  for(const row of quantities) {
    const unit=String(row.unit||'unidades').trim()||'unidades'
    byUnit.set(unit,(byUnit.get(unit)||0)+row.amount)
  }
  for(const [unit,value] of byUnit)result.push({key:'quantity:'+unit,value,label:unit})
  if(cycle?.priorities?.length) {
    const completed=cycle.priorities.filter(p=>priorityResult(office,p).state==='done').length
    result.push({key:'priorities',value:completed+'/'+cycle.priorities.length,label:'prioridades'})
  }
  return result
}
