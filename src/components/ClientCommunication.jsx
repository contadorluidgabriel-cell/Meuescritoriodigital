const pushResultText=p=>!p?'':p.unavailable?' · Push indisponível; o aviso permanece no Portal.':p.attempted||p.skipped?' · Push: '+p.accepted+' aceito(s) pelo serviço, '+p.failed+' falha(s), '+p.skipped+' não tentado(s).':' · Nenhum dispositivo ativo para push.'
import {createContext,useContext,useEffect,useRef,useState} from 'react'
import {isPortalOwner} from '../lib/portalScope.js'
import {safeClientContact} from '../lib/clientCenter.js'
import {communicationClient,communicationModels,communicationWhatsApp} from '../lib/clientCommunication.js'
import {requestOfficialPortal} from './ClientCenter.jsx'
import './client-communication.css'
const Context=createContext(null)
const name=c=>c?.razao||c?.nome||c?.fantasia||'Cliente'
const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem'}).format(new Date())
const canNotify=access=>isPortalOwner(access)&&import.meta.env.VITE_MED_PORTAL_V16_ENABLED==='true'
export function ClientCommunicationProvider({access,clients=[],children,request=requestOfficialPortal,synthetic=false}){
 const [target,setTarget]=useState(null)
 const scope=String(access?.workspace?.id||'')+'|'+String(access?.membership?.user_id||'')
 const allowed=isPortalOwner(access)&&(synthetic||canNotify(access))
 const current=target&&communicationClient(clients,target.clientId)
 const open=(client,source=null)=>{const c=communicationClient(clients,client?.id);if(c)setTarget({clientId:String(c.id),document:String(c.documento||''),source,scope})}
 useEffect(()=>setTarget(null),[scope])
 return <Context.Provider value={{allowed,open}}>{children}{target&&target.scope===scope&&current&&String(current.documento||'')===target.document&&<CommunicationDialog key={scope+'|'+target.clientId+'|'+(target.source?.id||'')} client={current} source={target.source} allowed={allowed} request={request} onClose={()=>setTarget(null)}/>}</Context.Provider>
}
export function useClientCommunication(){return useContext(Context)}
export function ClientContactActions({client,record,kind,completed=false,compact=false}){
 const ctx=useClientCommunication()
 const safe=communicationClient(client?[client]:[],client?.id,record)
 if(!safe)return null
 const contact=safeClientContact(safe),source=completed&&record?.id&&kind?{kind,id:String(record.id)}:null
 return <div className={'med-client-contact-actions'+(compact?' compact':'')} onClick={e=>e.stopPropagation()}>
 {contact.whatsapp&&<a href={contact.whatsapp} target="_blank" rel="noopener noreferrer">Falar com o cliente</a>}
 {contact.drive&&<a href={contact.drive} target="_blank" rel="noopener noreferrer">Abrir pasta</a>}
 {ctx&&(contact.whatsapp||ctx.allowed)&&<button type="button" onClick={()=>ctx.open(safe,source)}>{source&&ctx.allowed?'Notificar cliente':'Mensagem rápida'}</button>}
 </div>
}
function CommunicationDialog({client,source,allowed,onClose,request}){
 const [title,setTitle]=useState(source?'Rotina concluída':''),[message,setMessage]=useState(source?'Olá! A rotina foi concluída pelo escritório. Caso precise de orientação, entre em contato.':''),[action,setAction]=useState(''),[department,setDepartment]=useState('Geral'),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[status,setStatus]=useState('')
 const group=useRef(null),lock=useRef(false),focus=useRef(null)
 useEffect(()=>{focus.current?.focus()},[])
 const whatsapp=communicationWhatsApp(client,message)
 async function publish(){
  if(!allowed||!confirmed||!title.trim()||!message.trim()||lock.current||sent)return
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
 return <div className="med-communication-overlay" role="presentation" onKeyDown={e=>{if(e.key==='Escape'&&!busy)onClose();if(e.key==='Tab'){const controls=[...e.currentTarget.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href]')];if(controls.length&&e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1).focus()}else if(controls.length&&!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0].focus()}}}}><section className="med-communication-dialog" role="dialog" aria-modal="true" aria-label="Comunicação com cliente"><header><div><h2 ref={focus} tabIndex={-1}>Falar com o cliente</h2><p>{name(client)}</p></div><button type="button" disabled={busy} onClick={onClose} aria-label="Fechar comunicação">×</button></header>
 <p>Escolha uma mensagem, revise o conteúdo e confirme o canal. Nada será enviado automaticamente.</p>
 {source&&<p className="med-communication-hint">O Portal verifica a conclusão salva no MED antes de publicar. Reabrir a rotina não apaga comunicados já enviados.</p>}
 <label>Modelo<select disabled={busy||sent} value="" onChange={e=>{const m=communicationModels[Number(e.target.value)];if(e.target.value!==''&&m){setTitle(m.title);setMessage(m.message);setAction(m.action);setDepartment(m.department);setConfirmed(false)}}}><option value="">Selecionar modelo</option>{communicationModels.map((m,i)=><option key={m.title} value={i}>{m.title}</option>)}</select></label>
 <label>Título do aviso<input maxLength={120} value={title} disabled={busy||sent} onChange={e=>{setTitle(e.target.value);setConfirmed(false)}}/></label>
 <label>Mensagem para o cliente<textarea maxLength={1500} rows={5} value={message} disabled={busy||sent} onChange={e=>{setMessage(e.target.value);setConfirmed(false)}}/></label>
 {allowed&&<><label>Abrir no Portal<select disabled={busy||sent} value={action} onChange={e=>{setAction(e.target.value);setConfirmed(false)}}><option value="">Sem direcionamento</option><option value="documents">Documentos</option><option value="agenda">Agenda</option><option value="finance">Financeiro</option><option value="services">Serviços e Processos</option><option value="obligations">Obrigações</option></select></label>
 <label className="med-communication-confirm"><input type="checkbox" checked={confirmed} disabled={busy||sent} onChange={e=>setConfirmed(e.target.checked)}/> Confirmo o destinatário, a mensagem e, se mencionados, os documentos disponibilizados.</label></>}
 <p role="status">{status}</p><div className="med-client-contact-actions">
 {whatsapp&&message.trim()&&<a href={whatsapp} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>}
 {allowed&&<button type="button" className="primary" onClick={publish} disabled={busy||sent||!confirmed||!title.trim()||!message.trim()}>{busy?'Publicando…':sent?'Aviso registrado':'Notificar pelo Portal'}</button>}
 <button type="button" disabled={busy} onClick={onClose}>Fechar</button></div></section></div>
}
