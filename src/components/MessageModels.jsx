import {useState} from 'react'
import {isPortalOwner} from '../lib/portalScope.js'
import {MESSAGE_VARIABLES,MESSAGE_ACTIONS,messageModelState,editMessageSettings,renderMessage,PORTAL_URL} from '../lib/messageModels.js'
import './message-models.css'
const blank=()=>({id:'custom-'+crypto.randomUUID(),name:'',title:'',message:'',action:'',department:'Geral'})
const example={cliente:'Cliente Exemplo',empresa:'Empresa Exemplo',tarefa:'Apuração mensal',competencia:'11/2026',vencimento:'20/12/2026',portal:PORTAL_URL}
export default function MessageModels({office,access,update,expanded=false}){
 const [draft,setDraft]=useState(null),[notice,setNotice]=useState(''),[deleting,setDeleting]=useState('')
 if(!isPortalOwner(access))return null
 const state=messageModelState(office?.settings)
 function apply(change){
  let result
  const accepted=update(next=>{result=editMessageSettings(next.settings,change);if(result.ok)next.settings=result.settings})
  if(accepted===false||result?.ok!==true){setNotice(result?.error||'Não foi possível atualizar. Confira a sincronização.');return false}
  setNotice('Alteração registrada no MED e encaminhada para sincronização.');return true
 }
 const field=(key,value)=>setDraft(d=>({...d,[key]:value}))
 return <section className="med-message-models" aria-label="Modelos de mensagens">
 <details open={expanded?true:undefined}><summary><strong>Modelos de mensagens</strong><span>{state.custom.length} personalizados</span></summary>
 <p>Personalize mensagens para o Portal e WhatsApp. Os modelos originais permanecem disponíveis.</p>
 <button type="button" className="primary" onClick={()=>{setDraft(blank());setDeleting('');setNotice('')}}>+ Novo modelo</button>
 {draft&&<form onSubmit={e=>{e.preventDefault();if(apply({type:'save',model:draft}))setDraft(null)}}><h3>Editar modelo</h3>
 <label>Nome do modelo<input required maxLength={80} value={draft.name} onChange={e=>field('name',e.target.value)}/></label>
 <label>Título do aviso<input required maxLength={120} value={draft.title} onChange={e=>field('title',e.target.value)}/></label>
 <label>Mensagem<textarea required maxLength={1500} rows={5} value={draft.message} onChange={e=>field('message',e.target.value)}/></label>
 <div className="med-message-model-actions" aria-label="Inserir variável">{MESSAGE_VARIABLES.map(v=><button key={v} type="button" onClick={()=>setDraft(d=>({...d,message:(d.message+' {'+v+'}').slice(0,1500)}))}>{'{'+v+'}'}</button>)}</div>
 <label>Abrir no Portal<select value={draft.action} onChange={e=>field('action',e.target.value)}>{MESSAGE_ACTIONS.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
 <label>Departamento<input maxLength={80} value={draft.department} onChange={e=>field('department',e.target.value)}/></label>
 <div className="med-message-preview"><small>Exemplo de preenchimento (dados fictícios)</small><strong>{renderMessage(draft.title,example)}</strong><p>{renderMessage(draft.message,example)}</p></div>
 <div className="med-message-model-actions"><button className="primary" type="submit">Salvar modelo</button><button type="button" onClick={()=>setDraft(null)}>Cancelar</button></div></form>}
 <div className="med-message-model-list">{state.models.map(m=><article key={m.id}><div><strong>{m.name}</strong><small>{m.standard?'Padrão':'Personalizado'}{state.favorite===m.id?' · Favorito para conclusão':''}</small></div><div className="med-message-model-actions">
 {!m.standard&&<button type="button" onClick={()=>{setDraft({...m});setDeleting('')}}>Editar</button>}
 <button type="button" onClick={()=>{setDraft({...blank(),name:('Cópia de '+m.name).slice(0,80),title:m.title,message:m.message,action:m.action,department:m.department});setDeleting('')}}>Duplicar</button>
 {state.favorite!==m.id&&<button type="button" onClick={()=>apply({type:'favorite',id:m.id})}>Favoritar</button>}
 {!m.standard&&<button type="button" onClick={()=>setDeleting(m.id)}>Excluir</button>}</div>
 {deleting===m.id&&<div className="med-message-model-actions"><span>Excluir este modelo?</span><button type="button" onClick={()=>{if(apply({type:'delete',id:m.id})){setDeleting('');if(draft?.id===m.id)setDraft(null)}}}>Confirmar exclusão</button><button type="button" onClick={()=>setDeleting('')}>Cancelar</button></div>}</article>)}</div>
 {notice&&<p role="status">{notice}</p>}</details></section>
}
