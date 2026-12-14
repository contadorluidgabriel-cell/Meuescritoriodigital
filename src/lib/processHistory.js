import {processIsCancelled,processIsClosed,processCancellationSummary,validProcessDate} from './processCancellation.js'
import {processHasFinanceHistory} from './processFinance.js'
import {processActionState,processStepSettled,orderedProcessSteps} from './processPlanning.js'
const id=v=>String(v??'')
const equal=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null)
const index=rows=>new Map((rows||[]).map(r=>[id(r.id),r]))
const text=v=>String(v??'').trim()
const contractKeys=['clientId','cobradoAParte','financeiroValor','financeiroParcelas','financeiroVencimento','financeiroDescricao','financeiroRecebedor','financeiroMinhaParte','financeiroParceiroIds','financeiroPartesParceiros']
const numericKeys=new Set(['financeiroValor','financeiroParcelas','financeiroMinhaParte'])
const contractValue=(r,k)=>numericKeys.has(k)?Number(r[k]||0):k==='cobradoAParte'?Boolean(r[k]):k==='financeiroParceiroIds'?Array.isArray(r[k])?r[k].map(String).sort():[]:k==='financeiroPartesParceiros'?(r[k]||[]).map(p=>({parceiroId:String(p.parceiroId),valor:Number(p.valor||0)})).sort((a,b)=>a.parceiroId.localeCompare(b.parceiroId)):text(r[k])
export function processDeletionError(process,finance=[]){
 if(processHasFinanceHistory(process,finance)||process?.cobrancaGeradaEm)return 'Processo com histórico financeiro não pode ser excluído. Use o cancelamento.'
 if(processIsClosed(process)||process?.historicoMovimentacoes?.some(r=>(r.eventos||[]).some(e=>e.tipo!=='abertura'))||(process?.protocolos||[]).length||(process?.etapas||[]).some(s=>processStepSettled(s)))return 'Processo com histórico operacional não pode ser excluído. Preserve o registro.'
 return ''
}
export function processEditError(previous,next,finance=[]){
 if(!previous)return ''
 if(processIsCancelled(previous)&&!processIsCancelled(next))return 'Processo cancelado: abra um novo processo para retomar o serviço.'
 if(processIsCancelled(previous)&&(!equal(previous.etapas,next.etapas)||!equal(previous.protocolos,next.protocolos)))return 'Etapas e protocolos de processos cancelados não podem ser alterados.'
 if(processHasFinanceHistory(previous,finance)&&contractKeys.some(k=>(['clientId','cobradoAParte','financeiroValor'].includes(k)||previous[k]!=null&&previous[k]!=='')&&!equal(contractValue(previous,k),contractValue(next,k))))return 'Já existem cobranças vinculadas. Altere o financeiro diretamente ou use o valor devido no cancelamento.'
 return ''
}
export function validateProcessMutation(before={},after={}){
 const next=index(after.processes)
 for(const previous of before.processes||[]){
   const row=next.get(id(previous.id))
   const error=row?processEditError(previous,row,before.finance||[]):processDeletionError(previous,before.finance||[])
   if(error)return error
 }
 return ''
}
function changes(old,row){
 const events=[]
 const add=(tipo,descricao)=>events.push({tipo,descricao})
 if(!old){add('abertura','Processo registrado');return events}
 if(old.status!==row.status)add('status',text(old.status||'Novo')+' → '+text(row.status||'Novo'))
 for(const [field,label] of [['prazoFinal','Prazo final'],['previsaoConclusao','Previsão interna'],['cancelamentoValorDevido','Valor devido no cancelamento'],['clientId','Cliente vinculado'],['tipo','Tipo de serviço']]){
  if(!equal(old[field]??'',row[field]??''))add('cadastro',label+' alterado')
 }
 if(!equal(old.cancelamentoMotivo??'',row.cancelamentoMotivo??'')||!equal(old.cancelamentoPor??'',row.cancelamentoPor??'')||!equal(old.cancelamentoData??'',row.cancelamentoData??''))add('cancelamento','Informações do cancelamento alteradas')
 const steps=index(old.etapas),updated=index(row.etapas)
 for(const step of row.etapas||[]){
  const previous=steps.get(id(step.id)),name=text(step.nome||'Etapa')
  if(!previous){add('etapa',name+' · adicionada');continue}
  if(previous.status!==step.status)add('etapa',name+' · '+text(previous.status||'Pendente')+' → '+text(step.status||'Pendente'))
  if(['prazoEtapa','proximaRevisao','aguardandoEm','aguardandoDesde','responsavelTipo','nome','ativa','ordem'].some(k=>!equal(previous[k]??'',step[k]??'')))add('acompanhamento',name+' · acompanhamento ou configuração atualizada')
 }
 for(const step of old.etapas||[])if(!updated.has(id(step.id)))add('etapa',text(step.nome||'Etapa')+' · removida')
 if(!equal(old.etapaAtual??0,row.etapaAtual??0))add('etapa','Etapa atual alterada')
 if(!equal(old.protocolos||[],row.protocolos||[]))add('protocolo','Protocolos atualizados')
 if(!equal(old.observacoes??'',row.observacoes??'')||!equal(old.drive??'',row.drive??''))add('cadastro','Observações ou documentos atualizados')
 if(!old.cobrancaGeradaEm&&row.cobrancaGeradaEm)add('financeiro','Geração de cobrança registrada')
 return events
}
export function recordProcessMutation(before={},after={},membership={},at=new Date().toISOString()){
 const old=index(before.processes)
 for(const row of after.processes||[]){
  const previous=old.get(id(row.id)),history=Array.isArray(previous?.historicoMovimentacoes)?previous.historicoMovimentacoes:[]
  const events=changes(previous,row)
  // Never trust a stale editor or copied record to replace an existing timeline.
  if(history.length||events.length)row.historicoMovimentacoes=[...history,...(events.length?[{id:at+'-'+(history.length+1),em:at,usuarioId:id(membership?.user_id),usuarioNome:text(membership?.display_name||membership?.nome||''),eventos:events}]:[])]
 }
}
export function processWaitingDays(process={},day=''){
 if(processIsClosed(process))return null
 const action=processActionState(process,{day})
 if(action.dependency==='interno'||!validProcessDate(action.waitingSince)||!validProcessDate(day)||action.waitingSince>day)return null
 return Math.round((Date.parse(day+'T12:00:00Z')-Date.parse(action.waitingSince+'T12:00:00Z'))/86400000)
}
export function processCancellationReview(process={},finance=[]){
 const s=processCancellationSummary(process,finance)
 // Excess principal may include discounts; it is not an automatic cash refund.
 return {...s,excessoParaConferir:s.overpaid,possibleCashRefund:Math.max(0,Math.round((s.paid-s.due)*100)/100)}
}
export function processSearchMatches(process={},clientName='',query=''){
 const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
 const q=norm(query);if(!q)return true
 return norm([process.tipo,clientName,process.status,process.terceiroNome,process.terceiroCnpj,...(process.protocolos||[]).flatMap(p=>[p.numero,p.orgao]),...orderedProcessSteps(process).map(s=>s.nome)].join(' ')).includes(q)
}
