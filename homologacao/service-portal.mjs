import {previewService} from '../src/lib/portalAdminPreview.js'
import {orderedProcessSteps,currentProcessStep,normalizeProcessStepStatus,processStepSettled} from '../src/lib/processPlanning.js'
import {processIsClosed} from '../src/lib/processCancellation.js'
// Only publication title/body and normalized progress metadata are public.
// Raw step labels, internal ids, notes, protocols, people, dates and financial values are never projected.
export function servicePortalItem(process,publication){
 const item=previewService(process,publication)
 if(!item)return null
 const source={...process,etapas:Array.isArray(process.etapas)?process.etapas.filter(s=>s&&typeof s==='object'):[]}
 const steps=orderedProcessSteps(source),closed=processIsClosed(source)
 const current=closed?-1:currentProcessStep(source).index
 const normalized=normalizeProcessStepStatus(steps[current]?.status)
 const status=item.status==='Em andamento'&&['Aguardando órgão','Aguardando terceiro','Em análise','Em exigência'].includes(normalized)?normalized:item.status
 const timeline=steps.slice(0,100).map((step,index)=>{
  const value=normalizeProcessStepStatus(step.status)
  const state=value==='Não se aplica'?'Não se aplica':processStepSettled(step)?'Concluída':index===current?(status==='Aguardando cliente'?'Aguardando cliente':normalized==='Pendente'?'Etapa atual':normalized):closed?'Não concluída':'Pendente'
  return {number:index+1,status:state,current:index===current}
 })
 const next=status==='Cancelado'?'Serviço cancelado. Consulte o escritório se precisar de informações.':status==='Concluído'?'Serviço encerrado pelo escritório.':status==='Aguardando cliente'?'Entre em contato com o escritório para verificar a pendência.':status==='Aguardando órgão'||status==='Aguardando terceiro'?'O escritório acompanha o retorno externo.':item.next
 return {id:item.id,title:item.title,description:item.description,status,progress:item.progress,done:item.done,total:item.total,currentStep:current>=0?current+1:null,steps:timeline,next}
}
