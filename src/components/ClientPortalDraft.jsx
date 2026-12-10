import {useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabase.js'
const labels={finance:'Financeiro e cobranças',services:'Serviços autorizados',documents:'Documentos publicados',notices:'Comunicados'}
const flags=value=>Object.fromEntries(Object.keys(labels).map(k=>[k,value?.[k]===true]))
export default function ClientPortalDraft({client,access}){
 const workspace=access?.workspace?.id||'',clientId=String(client.id||'')
 const owner=Boolean(workspace&&access?.workspace?.owner_user_id&&String(access.workspace.owner_user_id)===String(access?.membership?.user_id)&&access?.membership?.role==='admin'&&access?.membership?.status==='active')
 const stored=client.portalDraft||{},[email,setEmail]=useState(stored.email||client.email||''),[permissions,setPermissions]=useState(()=>flags(stored.permissions)),[notice,setNotice]=useState(''),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[grant,setGrant]=useState(null)
 const generation=useRef(0)
 async function request(action,extra={}){
  const {data,error}=await supabase.rpc('med_portal_draft',{p_action:action,p_workspace:workspace,p_client:clientId,...extra})
  if(error||!data||data.dataEnabled!==false||!Object.hasOwn(data,'grant'))throw Error('Não foi possível consultar ou salvar o vínculo.')
  return data.grant
 }
 useEffect(()=>{
  const ticket=++generation.current
  setLoaded(false);setBusy(false);setGrant(null);setNotice('')
  if(!owner)return
  request('get').then(row=>{if(ticket!==generation.current)return;setGrant(row);setEmail(row?.email||stored.email||client.email||'');setPermissions(flags(row?.permissions||stored.permissions));setLoaded(true);if(!row&&stored.email)setNotice('Rascunho anterior encontrado. Salve para registrar o vínculo seguro no servidor.')}).catch(()=>{if(ticket===generation.current)setNotice('Não foi possível consultar o vínculo. Reabra a ficha para tentar novamente.')})
  return()=>{generation.current++}
 },[workspace,clientId,owner,access?.membership?.user_id])
 async function save(){
  if(!owner||!loaded||busy)return
  const address=email.trim().toLowerCase()
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)||address.length>254){setNotice('Informe um e-mail válido.');return}
  const ticket=generation.current;setBusy(true);setNotice('')
  try{const row=await request('save',{p_email:address,p_permissions:permissions});if(ticket!==generation.current)return;if(row?.status!=='draft')throw Error('Resposta inválida');setGrant(row);setEmail(row.email);setPermissions(flags(row.permissions));setNotice('Rascunho registrado. Nenhum acesso foi liberado.')}catch{if(ticket===generation.current)setNotice('Não foi possível salvar. Confirme se o cliente está ativo e sincronizado.')}finally{if(ticket===generation.current)setBusy(false)}
 }
 async function revoke(){
  if(!owner||!loaded||busy||!grant||!window.confirm('Cancelar o vínculo preparado para este cliente?'))return
  const ticket=generation.current;setBusy(true);setNotice('')
  try{const row=await request('revoke');if(ticket!==generation.current)return;setGrant(row);setPermissions(flags(row?.permissions));setNotice('Vínculo cancelado. Nenhum acesso foi liberado.')}catch{if(ticket===generation.current)setNotice('Não foi possível cancelar o vínculo.')}finally{if(ticket===generation.current)setBusy(false)}
 }
 return <section className="cc-panel"><header><h2>Portal do Cliente</h2><span className="cc-tag">Desativado</span></header><p>Prepare o vínculo individual no servidor. Nesta etapa não são criadas contas, enviados convites ou liberados dados reais.</p>{owner?<><p>{!loaded?'Consultando vínculo seguro…':grant?.status==='draft'?'Vínculo preparado':grant?.status==='revoked'?'Vínculo cancelado':'Sem vínculo registrado'}</p><label className="client-field"><span>E-mail de acesso</span><input type="email" maxLength={254} value={email} disabled={!loaded||busy||grant?.status==='active'} onChange={e=>{setEmail(e.target.value);setNotice('')}}/></label><div className="cc-list">{Object.entries(labels).map(([k,label])=><label key={k}><input type="checkbox" checked={permissions[k]} disabled={!loaded||busy||grant?.status==='active'} onChange={e=>{setPermissions(v=>({...v,[k]:e.target.checked}));setNotice('')}}/> {label}</label>)}</div><button type="button" disabled={!loaded||busy||grant?.status==='active'} onClick={save}>Salvar configuração em rascunho</button>{grant&&grant.status!=='revoked'?<button type="button" disabled={busy||!loaded} onClick={revoke}>Cancelar vínculo</button>:null}{notice?<p role="status">{notice}</p>:null}</>:<p>Somente o proprietário ativo do escritório pode preparar o acesso externo.</p>}<p>Ativação, convite e publicação permanecem bloqueados até a homologação de autenticação e isolamento.</p></section>
}
