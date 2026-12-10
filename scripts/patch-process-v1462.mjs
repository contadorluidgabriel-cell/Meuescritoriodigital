import {readFileSync,writeFileSync} from 'node:fs'
function edit(root,path,fn){const p=root+path,s=readFileSync(p,'utf8');if(s.includes('MED_PROCESS_V1462'))return;writeFileSync(p,'// MED_PROCESS_V1462\n'+fn(s))}
function replace(s,a,b){if(!s.includes(a))throw Error('Process 14.6.2 anchor missing: '+a.slice(0,150));return s.replace(a,b)}
export function applyProcessV1462(root){
 edit(root,'src/hooks/useOfficeData.js',s=>{
  s="import {validateProcessMutation,recordProcessMutation} from '../lib/processHistory.js'\n"+s
  s=replace(s,"    recipe(draft)\n","    recipe(draft)\n    const processMutationError=validateProcessMutation(current,draft)\n    if(processMutationError){setSync(processMutationError);return false}\n    recordProcessMutation(current,draft,accessRef.current?.membership||{})\n")
  return s
 })
 edit(root,'src/components/ProcessesReact.jsx',s=>{
  s="import {ProcessTimeline,ProcessOperationalSummary,CancellationReview} from './ProcessHistory.jsx'\nimport {processSearchMatches,processEditError,processCancellationReview} from '../lib/processHistory.js'\n"+s
  s=replace(s,"(!query || normalize(`${process.tipo} ${clientName(clientsById.get(String(process.clientId)))} ${process.terceiroNome || ''} ${process.terceiroCnpj || ''}`).includes(normalize(query)))","processSearchMatches(process,clientName(clientsById.get(String(process.clientId))),query)")
  s=replace(s,'placeholder="Buscar processo ou cliente"','placeholder="Buscar processo, cliente ou protocolo"')
  s=replace(s,"const previous = previousByName.get(normalize(step.nome));","const previous = (process?.etapas||[]).find(old=>String(old.id)===String(step.id)) || ((process?.etapas||[]).filter(old=>normalize(old.nome)===normalize(step.nome)).length===1?previousByName.get(normalize(step.nome)):undefined);")
  s=replace(s,"id: previous?.id || step.id || uid('et')","id: step.id || previous?.id || uid('et')")
  s=replace(s,"    const financeError = processFinanceError(draft, financeClient)","    const editError=processEditError(process,{...draft,etapas:process?.etapas,protocolos:process?.protocolos},office.finance||[]);if(editError){setError(editError);return}\n    const financeError = processFinanceError(draft, financeClient)")
  // Confirm the effective agreement before any mutation, including revisions of a canceled process.
  s=replace(s,"onSave({ ...draft, ...workResponsibilityFields","if(processIsCancelled(draft)&&(!processIsCancelled(process||{})||Number(draft.cancelamentoValorDevido||0)!==Number(process?.cancelamentoValorDevido||0))){const r=processCancellationReview(draft,office.finance||[]);const fmt=v=>Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});if(!window.confirm('Confirmar cancelamento?\\nContratado: '+fmt(r.contracted)+'\\nRecebido: '+fmt(r.paid)+'\\nDevido: '+fmt(r.due)+'\\nSaldo a cobrar: '+fmt(r.balance)+(r.excessoParaConferir?'\\nExcesso a conferir: '+fmt(r.excessoParaConferir):'')+'\\nOs recebimentos e repasses registrados serão preservados.'))return}\n    onSave({ ...draft, ...workResponsibilityFields")
  s=replace(s,'<Field label="Resumo financeiro do cancelamento" full>','<Field label="Conferência antes do cancelamento" full><CancellationReview process={draft} finance={office.finance||[]}/></Field><Field label="Resumo financeiro do cancelamento" full>')
  s=replace(s,"function mutate(recipe) { update(draft =>","function mutate(recipe) { if(processIsCancelled(process))return;update(draft =>")
  s=replace(s,"if (item) recipe(item)","if (item&&!processIsCancelled(item)) recipe(item)")
  s=replace(s,"const saved = normalized.id ? normalized : { ...normalized, id: uid('proc') }","const saved = normalized.id ? normalized : { ...normalized, id: uid('proc') }\n    if(previous&&processIsCancelled(previous)){saved.etapas=previous.etapas;saved.protocolos=previous.protocolos}\n    const saveError=processEditError(previous,saved,office.finance||[]);if(saveError){setNotice(saveError);return}")
  s=replace(s,'<section><h3>Observações</h3>','<ProcessTimeline process={process}/><section><h3>Observações</h3>')
  s=replace(s,'<Progress value={progress} />','<Progress value={progress} /><ProcessOperationalSummary process={process}/>')
  s=replace(s,"cobrancaGeradaEm:'',gerarCobranca:false,financeiroErro:'',","cobrancaGeradaEm:'',gerarCobranca:false,financeiroErro:'',historicoMovimentacoes:[],")
  s=replace(s,"onClick={() => deleteStep(step.id)}","disabled={processIsClosed(process)} onClick={() => deleteStep(step.id)}")
  s=replace(s,"onClick={() => deleteProtocol(item.id)}","disabled={processIsClosed(process)} onClick={() => deleteProtocol(item.id)}")
  s=replace(s,"onClick={addStep}>Adicionar","disabled={processIsClosed(process)} onClick={addStep}>Adicionar")
  // New copies must not inherit prior operational metadata.
  return s
 })
}
