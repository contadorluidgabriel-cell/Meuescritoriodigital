const pushResultText=p=>!p?'':p.unavailable?' · Push indisponível; o aviso permanece no Portal.':p.attempted||p.skipped?' · Push: '+p.accepted+' aceito(s) pelo serviço, '+p.failed+' falha(s), '+p.skipped+' não tentado(s).':' · Nenhum dispositivo ativo para push.'
import {createContext,useContext,useEffect,useRef,useState} from 'react'
import {isPortalOwner} from '../lib/portalScope.js'
import {safeClientContact} from '../lib/clientCenter.js'
import {communicationClient,communicationWhatsApp} from '../lib/clientCommunication.js'
import {messageModelState,messageContext,renderMessage,messageReady,MESSAGE_ACTIONS} from '../lib/messageModels.js'
import {requestOfficialPortal} from './ClientCenter.jsx'
import './client-communication.css'
const Context=createContext(null)
const name=c=>c?.razao||c?.nome||c?.fantasia||'Cliente'
const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem'}).format(new Date())
const canNotify=access=>isPortalOwner(access)&&import.meta.env.VITE_MED_PORTAL_V16_ENABLED==='true'
export function ClientCommunicationProvider({access,clients=[],office,children,request=requestOfficialPortal,synthetic=false}){
 const [target,setTarget]=useState(null)
 const scope=String(access?.workspace?.id||'')+'|'+String(access?.membership?.user_id||'')
 const allowed=isPortalOwner(access)&&(synthetic||canNotify(access))
 const current=target&&communicationClient(clients,target.clientId)
 const open=(client,source=null,context=source)=>{const c=communicationClient(clients,client?.id);if(c)setTarget({clientId:String(c.id),document:String(c.documento||''),source,context,scope})}
 useEffect(()=>setTarget(null),[scope])
 return <Context.Provider value={{allowed,open}}>{children}{target&&target.scope===scope&&current&&String(current.documento||'')===target.document&&<CommunicationDialog key={scope+'|'+target.clientId+'|'+(target.source?.id||'')} client={current} source={target.source} models={messageModelState(isPortalOwner(access)?office?.settings:undefined)} values={messageContext({...office,clients},current,target.context)} allowed={allowed} request={request} onClose={()=>setTarget(null)}/>}</Context.Provider>
}
export function useClientCommunication(){return useContext(Context)}
export function ClientContactActions({client,record,kind,completed=false,compact=false,onComplete}){
 const ctx=useClientCommunication(),menu=useRef(null)
 const safe=communicationClient(client?[client]:[],client?.id,record)
 if(!safe)return null
 const contact=safeClientContact(safe),source=completed&&record?.id&&kind?{kind,id:String(record.id)}:null
 const context=record?.id&&kind?{kind,id:String(record.id)}:null
 const closeMenu=()=>{if(menu.current)menu.current.open=false}
 const actions=<>
 {ctx&&(contact.whatsapp||ctx.allowed)&&<button type="button" onClick={()=>{closeMenu();ctx.open(safe,source,context)}}>{source&&ctx.allowed?'Notificar cliente':'Mensagem rápida'}</button>}
 {onComplete&&ctx?.allowed&&<button type="button" onClick={()=>{closeMenu();onComplete()}}>Concluir e preparar aviso</button>}
 {contact.whatsapp&&<a href={contact.whatsapp} target="_blank" rel="noopener noreferrer">Falar com o cliente</a>}
 {contact.drive&&<a href={contact.drive} target="_blank" rel="noopener noreferrer">Abrir pasta</a>}
 </>
 if(!contact.whatsapp&&!contact.drive&&!ctx?.allowed)return null
 return <div className={'med-client-contact-actions'+(compact?' compact':'')} onClick={e=>e.stopPropagation()}>{compact?<details ref={menu} className="med-contact-menu" onKeyDown={e=>{if(e.key==='Escape'){closeMenu();menu.current?.querySelector('summary')?.focus()}}}><summary aria-label="Comunicar cliente" title="Comunicar cliente"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l2-3.5A7.5 7.5 0 1 1 20 11.5Z"/></svg></summary><div className="med-contact-menu-items">{actions}</div></details>:actions}</div>
}
function CommunicationDialog({client,source,models,values,allowed,onClose,request}){
 const initial=source?models.models.find(m=>m.id===models.favorite):null
 const [selected,setSelected]=useState(initial?.id||''),[title,setTitle]=useState(()=>initial?renderMessage(initial.title,values):'Comunicado'),[message,setMessage]=useState(()=>initial?renderMessage(initial.message,values):''),[action,setAction]=useState(initial?.action||''),[department,setDepartment]=useState(initial?.department||'Geral'),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[status,setStatus]=useState('')
 const group=useRef(null),lock=useRef(false),focus=useRef(null)
 useEffect(()=>{focus.current?.focus()},[])
 const ready=messageReady(title,message),whatsapp=ready?communicationWhatsApp(client,message):''
 function choose(id){setSelected(id);const m=models.models.find(x=>x.id===id);setTitle(m?renderMessage(m.title,values):'Comunicado');setMessage(m?renderMessage(m.message,values):'');setAction(m?.action||'');setDepartment(m?.department||'Geral');setConfirmed(false)}
 async function publish(){
  if(!allowed||!confirmed||!ready||lock.current||sent)return
  lock.current=true;setBusy(true);setStatus('')
  try{
   group.current||=crypto.randomUUID()
   const result=await request('','notice-create',{group:group.current,notice:{title:title.trim(),message:message.trim(),department,action,start:localDay(),end:'',important:false,pinned:false,state:'published'},recipients:[String(client.id)],...(source?{completion:source}:{})})
   if(result.recipients!==1)throw Error('Não foi possível confirmar a publicação.')
   setSent(true);setStatus(result.alreadySent?'Aviso já registrado para esta conclusão.':'Aviso publicado no Portal do Cliente.')
   if(result.push)setStatus(old=>old+pushResultText(result.push))
  }catch(e){setStatus(e.message||'Falha ao publicar. Confira a sincronização e tente novamente.')}
  finally{lock.current=false;setBusy(false)}
 }
 return <div className="med-communication-overlay" role="presentation" onKeyDown={e=>{if(e.key==='Escape'&&!busy)onClose();if(e.key==='Tab'){const controls=[...e.currentTarget.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],summary')].filter(el=>el.getClientRects().length>0);if(controls.length&&e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1).focus()}else if(controls.length&&!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0].focus()}}}}><section className="med-communication-dialog" role="dialog" aria-modal="true" aria-label="Comunicação com cliente"><header><div><h2 ref={focus} tabIndex={-1}>Falar com o cliente</h2><p>{name(client)}</p></div><button type="button" disabled={busy} onClick={onClose} aria-label="Fechar comunicação">×</button></header>
 <p>Escolha uma mensagem, revise o conteúdo e confirme o canal. Nada será enviado automaticamente.</p>
 {source&&<p className="med-communication-hint">O Portal verifica a conclusão salva no MED antes de publicar. Reabrir a rotina não apaga comunicados já enviados.</p>}
 <label>Modelo<select disabled={busy||sent} value={selected} onChange={e=>choose(e.target.value)}><option value="">Mensagem personalizada</option>{models.models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
 <label>Mensagem para o cliente<textarea maxLength={1500} rows={5} value={message} disabled={busy||sent} onChange={e=>{setMessage(e.target.value);setConfirmed(false)}}/></label>
 {!ready&&message.trim()&&<p className="med-communication-hint">Revise o texto e substitua todas as variáveis sem informação antes de enviar.</p>}
 <details className="med-communication-options"><summary>Opções do aviso</summary><label>Título do aviso<input maxLength={120} value={title} disabled={busy||sent} onChange={e=>{setTitle(e.target.value);setConfirmed(false)}}/></label>
 {allowed&&<label>Abrir no Portal<select disabled={busy||sent} value={action} onChange={e=>{setAction(e.target.value);setConfirmed(false)}}>{MESSAGE_ACTIONS.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>}</details>
 {allowed&&<> <label className="med-communication-confirm"><input type="checkbox" checked={confirmed} disabled={busy||sent} onChange={e=>setConfirmed(e.target.checked)}/> Confirmo o destinatário, a mensagem e, se mencionados, os documentos disponibilizados.</label></>}
 <p role="status">{status}</p><div className="med-client-contact-actions">
 {whatsapp&&message.trim()&&<a href={whatsapp} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>}
 {allowed&&<button type="button" className="primary" onClick={publish} disabled={busy||sent||!confirmed||!ready}>{busy?'Publicando…':sent?'Aviso registrado':'Notificar pelo Portal'}</button>}
 <button type="button" disabled={busy} onClick={onClose}>Fechar</button></div></section></div>
}
