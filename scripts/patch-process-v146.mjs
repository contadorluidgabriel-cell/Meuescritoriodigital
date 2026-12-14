import {readFileSync,writeFileSync} from 'node:fs'
function edit(root,path,fn){const p=root+path,s=readFileSync(p,'utf8');if(s.includes('MED_PROCESS_V146'))return;writeFileSync(p,'// MED_PROCESS_V146\n'+fn(s))}
function replace(s,a,b){if(!s.includes(a))throw Error('Process V14.6 anchor missing: '+a.slice(0,130));return s.replace(a,b)}
export function applyProcessV146(root){
 edit(root,'src/lib/processPlanning.js',s=>{
  s="import {processIsCancelled,validProcessDate} from './processCancellation.js'\n"+s
  s=replace(s,"if (!match) return null","if (!match || !validProcessDate(value)) return null")
  s=replace(s,"let remaining = Math.max(0, Math.trunc(Number(amount) || 0))","if(!Number.isSafeInteger(Number(amount))||Number(amount)<0||Number(amount)>36600)return ''\n  let remaining=Number(amount)")
  s=replace(s,"const requested = Math.max(0, Math.min(Number(process.etapaAtual || 0), steps.length - 1))","const raw=Number(process.etapaAtual||0),requested=Math.max(0,Math.min(Number.isFinite(raw)?Math.trunc(raw):0,steps.length-1))")
  s=replace(s,"const next = clone(process) || {}\n  if (next.previsaoConclusao","const next = clone(process) || {}\n  if(processIsCancelled(next))return next\n  if (next.previsaoConclusao")
  for(const fn of ['setCurrentProcessStep','setProcessStepStatus','continueProcessWaiting']){
   const a=s.indexOf('export function '+fn+'('),b=s.indexOf('  let next = clone(process) || {}',a);if(a<0||b<a)throw Error('Process guard '+fn)
   const anchor='  let next = clone(process) || {}';s=s.slice(0,b)+anchor+"\n  if(processIsCancelled(next))return {process:next,changed:false,error:'Processo cancelado. Abra um novo processo se o serviço for retomado.'}"+s.slice(b+anchor.length)
  }
  s=replace(s,"if (index < 0) return { process: next, changed: false, error: 'Etapa não encontrada.' }","if (index < 0) return { process: next, changed: false, error: 'Etapa não encontrada.' }\n  if(processStepSettled(steps[index]))return {process:next,changed:false,error:'Selecione uma etapa pendente.'}")
  s=replace(s,"{ waitingTarget = '', baseDate = today() } = {}","{ waitingTarget, baseDate = today() } = {}")
  s=replace(s,"if (!target) return { process: next, changed: false, error: 'Etapa não encontrada.' }","if (!target || target.ativa===false) return { process: next, changed: false, error: 'Etapa não encontrada ou inativa.' }")
  s=replace(s,"aguardandoEm: waitingTarget !== '' ? String(waitingTarget || '').trim()","aguardandoEm: waitingTarget !== undefined ? String(waitingTarget || '').trim() : newWaiting ? ''")
  s=replace(s,"  if (!reopening) return result","  if (!result.changed || !reopening) return result")
  return s
 })
 edit(root,'src/components/ProcessesReact.jsx',s=>{
  s="import {processHasFinanceHistory} from '../lib/processFinance.js'\nimport '../process-v146.css'\n"+s
  s=replace(s,"const exists = processHasFinanceCharge(process, draftOffice.finance || [])","const exists = processHasFinanceHistory(process, draftOffice.finance || [])")
  s=replace(s,"const charges = buildProcessFinanceCharges(process, client, uid)","if(processFinanceError(process,client)||!client.id){process.gerarCobranca=false;process.financeiroErro='Confira os dados financeiros antes de gerar a cobrança.';return}\n          const charges = buildProcessFinanceCharges(process, client, uid)")
  s=replace(s,"        process.gerarCobranca = false\n        process.cobrancaGeradaEm = today()","        process.gerarCobranca = false\n        process.financeiroErro=''\n        process.cobrancaGeradaEm = today()")
  s=replace(s,"update(draftOffice => { draftOffice.finance = nextFinance })","update(draftOffice => { let current=draftOffice.finance||[];for(const process of draftOffice.processes||[]){if(processIsCancelled(process))current=reconcileProcessCancellationFinance(current,process,today()).finance}draftOffice.finance=current })")
  s=replace(s,"function setCurrent(stepId) { mutate","function setCurrent(stepId) { if(processIsCancelled(process))return;mutate")
  s=replace(s,"function toggleStep(stepId) { mutate","function toggleStep(stepId) { if(processIsCancelled(process))return;mutate")
  s=replace(s,"function addStep() { const name","function addStep() { if(processIsCancelled(process))return;const name")
  s=replace(s,"function continueWaiting() { mutate","function continueWaiting() { if(processIsClosed(process))return;mutate")
  s=replace(s,"function saveProcess(process) {","function saveProcess(process) { const previous=(office.processes||[]).find(p=>String(p.id)===String(process.id));if(previous&&processIsCancelled(previous)&&!processIsCancelled(process)){setNotice('Processo cancelado: crie um novo processo para retomar o serviço, sem alterar o histórico financeiro.');return}")
  s=replace(s,"const saved = normalized.id ? normalized : { ...normalized, id: uid('proc') }","const saved = normalized.id ? normalized : { ...normalized, id: uid('proc') }")
  s=replace(s,"status: 'Novo', dataAbertura: today(), dataConclusao: '', prazoFinal: '', previsaoConclusao: '', previsaoConclusaoInicial: '', etapaAtual: 0, etapas:","status: 'Novo', dataAbertura: today(), dataConclusao: '', prazoFinal: '', previsaoConclusao: '', previsaoConclusaoInicial: '', cobrancaGeradaEm:'',gerarCobranca:false,financeiroErro:'',cancelamentoPor:'',cancelamentoMotivo:'',cancelamentoData:'',cancelamentoValorDevido:'',etapaAtual: 0, etapas:")
  s=replace(s,"aguardandoDesde: '', concluidoEm: '', ativadaEm: '' })), protocolos: []","aguardandoDesde: '', aguardandoEm:'', concluidoEm: '', ativadaEm: '' })), protocolos: []")
  s=replace(s,"aguardandoEm: step.aguardandoEm || previous?.aguardandoEm || ''","aguardandoEm: step.aguardandoEm ?? previous?.aguardandoEm ?? ''")
  s=replace(s,"{action.actionLabel}</strong>","{processIsCancelled(process)?'Processo cancelado':action.actionLabel}</strong>")
  s=replace(s,"<p>O processo entra no radar por esta ação, sem perder o prazo final.</p>","<p>{processIsCancelled(process)?'Histórico preservado. Etapas encerradas para edição rápida.':'O processo entra no radar por esta ação, sem perder o prazo final.'}</p>")
  s=replace(s,"'cobrança gerada' : 'cobrança ainda não gerada'","'cobrança gerada' : processHasFinanceHistory(process,office.finance||[])?'cobranças canceladas':process.financeiroErro?'conferir dados financeiros':'cobrança ainda não gerada'")
  return s
 })
}
