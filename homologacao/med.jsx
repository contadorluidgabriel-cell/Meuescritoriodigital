import {createClient} from '@supabase/supabase-js'
import {createRoot} from 'react-dom/client'
import {createContext,useContext,useEffect,useState} from 'react'
import ClientCenter from '../src/components/ClientCenter.jsx'
import {PORTAL_WORKSPACE_ID} from '../src/lib/portalScope.js'
import '../src/components/portalOwner.css'
import '../portal/auth-preview.css'
import './med.css'

const fixture=await fetch('/api/portal/fixture').then(r=>r.json())
const sdk=createClient(location.origin+'/api/portal/sdk',fixture.key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}})
const labels={finance:'Financeiro',services:'Serviços',agenda:'Agenda',notices:'Comunicados',documents:'Documentos',requests:'Solicitações'}
const states={none:'Sem vínculo',pending:'Aguardando definição de senha',active:'Acesso ativo',revoked:'Revogado'}

async function admin(user,clientId,operation,extra) {
  const res=await fetch('/api/portal/admin',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.access_token},
    body:JSON.stringify({clientId,operation,...extra})})
  const data=await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}

async function uploadDocument(session,clientId,file) {
  const params=new URLSearchParams({clientId})
  const response=await fetch('/api/portal/document-upload?'+params,{method:'POST',headers:{
    'Content-Type':'application/pdf','X-Document-Name':encodeURIComponent(file.name),Authorization:'Bearer '+session.access_token,
  },body:file})
  const data=await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}

function Management({client,session}) {
  const [data,setData]=useState(null)
  const [permissions,setPermissions]=useState({})
  const [claim,setClaim]=useState('')
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [kind,setKind]=useState('services')
  const [source,setSource]=useState('')
  const load=async()=>{
    const next=await admin(session,client.id,'status')
    setData(next)
    setPermissions(next.permissions)
  }
  useEffect(()=>{load().catch(e=>setStatus(e.message))},[session,client.id])
  async function perform(operation,extra={}) {
    if(busy) return
    setBusy(true)
    setStatus('')
    setClaim('')
    try {
      const result=await admin(session,client.id,operation,extra)
      if(result.claim) setClaim(result.claim)
      setStatus('Alteração registrada.')
      await load()
    } catch(e) {setStatus(e.message)}
    finally {setBusy(false)}
  }
  async function upload(event) {
    event.preventDefault()
    if (busy) return
    const form=event.currentTarget
    const file=new FormData(form).get('document')
    if (!file?.size) return
    setBusy(true)
    setStatus('')
    setClaim('')
    try {
      const result=await uploadDocument(session,client.id,file)
      await load()
      setKind('documents')
      setSource(result.source)
      form.reset()
      setStatus('Arquivo guardado. Revise o título e publique para compartilhar com o cliente.')
    } catch (error) {setStatus(error.message)}
    finally {setBusy(false)}
  }

  const canManage=data?.eligible && ['active','pending'].includes(data.state)
  return <section className="cc-panel med-portal-owner">
    <header><h2>Portal do Cliente</h2><span className="cc-tag">{states[data?.state] || 'Consultando vínculo'}</span></header>
    <p>Homologação · cadastro sintético</p>
    <label className="field"><span>CPF/CNPJ</span><input readOnly value={client.documento}/></label>
    <fieldset disabled={!data?.eligible || busy}><legend>Permissões individuais</legend>
      {Object.entries(labels).map(([key,label])=><label className="med-check" key={key}><input type="checkbox" checked={!!permissions[key]}
        onChange={e=>setPermissions({...permissions,[key]:e.target.checked})}/> {label}</label>)}
    </fieldset>
    <div className="med-portal-actions">
      {data?.eligible && data.state!=='active' && <button disabled={busy} onClick={()=>perform('issue',{permissions})}>Emitir primeiro acesso</button>}
      {data?.state==='active' && <button disabled={busy} onClick={()=>perform('recover',{permissions})}>Recuperar acesso</button>}
      {canManage && <button disabled={busy} onClick={()=>perform('permissions',{permissions})}>Salvar permissões</button>}
      {['active','pending'].includes(data?.state) && <button disabled={busy} onClick={()=>perform('revoke')}>Revogar acesso</button>}
    </div>
    <p role="status">{status}</p>
    {claim && <div className="notice"><label className="field"><span>Código de uso único · válido por 30 minutos</span>
      <input readOnly value={claim} onFocus={event=>event.target.select()}/></label>
      <button onClick={()=>setClaim('')}>Ocultar código</button></div>}
    {canManage && <section>
      <h3>Publicações</h3>
      {!data.driveDocuments && <form onSubmit={upload}>
        <label className="field"><span>Adicionar PDF privado (até 5 MB)</span>
          <input name="document" type="file" accept=".pdf,application/pdf" required disabled={busy}/></label>
        <button type="submit" disabled={busy}>Guardar PDF</button>
      </form>}
      <form onSubmit={event=>{
        event.preventDefault()
        const fields=new FormData(event.currentTarget)
        void perform('publish',{kind,source,title:fields.get('title'),body:fields.get('message')})
      }}>
        <label className="field"><span>Módulo</span><select value={kind} onChange={e=>{setKind(e.target.value);setSource('')}}>
          {['services','agenda','notices','documents'].map(key=><option key={key} value={key}>{labels[key]}</option>)}
        </select></label>
        {kind==='documents' && data.driveDocuments && (data.driveFolder?
          <label className="field"><span>Link do PDF no Google Drive</span>
            <input type="url" required maxLength={240} value={source} onChange={e=>setSource(e.target.value)}/></label>
          :<p>Cadastre uma pasta exclusiva do Drive na ficha do cliente.</p>)}
        {kind!=='notices' && !(kind==='documents' && data.driveDocuments) && <label className="field"><span>Registro do cliente</span><select required value={source} onChange={e=>setSource(e.target.value)}>
          <option value="">Selecione</option>{data.sources[kind].map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>}
        <label className="field"><span>Título para o cliente</span><input name="title" required maxLength={120}/></label>
        <label className="field"><span>Mensagem para o cliente</span><textarea name="message" maxLength={1500}/></label>
        <button disabled={busy || kind==='documents' && data.driveDocuments && !data.driveFolder}>Publicar</button>
      </form>
      <ul>{data.publications.map(pub=><li key={pub.id}>{labels[pub.kind]} · {pub.title} <button disabled={busy} onClick={()=>perform('unpublish',{id:pub.id})}>Retirar publicação</button></li>)}</ul>
      <h3>Solicitações recebidas</h3>
      {data.requests.map(req=><article key={req.id}><h4>{req.title}</h4><p>{req.body}</p>
        <label>Andamento <select disabled={busy} value={req.status} onChange={e=>perform('request-status',{id:req.id,status:e.target.value})}>
          {['Pendente','Em andamento','Concluída','Cancelada'].map(value=><option key={value}>{value}</option>)}
        </select></label></article>)}
    </section>}
  </section>
}

function App() {
  const [session,setSession]=useState(null)
  const [selected,setSelected]=useState('')
  const [ownerId,setOwnerId]=useState('')
  const [notice,setNotice]=useState('')
  async function signIn(event){
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    event.currentTarget.reset()
    const result=await sdk.auth.signInWithPassword({email:fields.get('email'),password:fields.get('password')})
    if(result.error) setNotice('Não foi possível entrar com a conta de homologação.')
    else {
      const verified=await fetch('/api/portal/owner',{method:'POST',headers:{
        'Content-Type':'application/json',Authorization:'Bearer '+result.data.session.access_token},body:'{}'})
      setOwnerId(verified.ok?(await verified.json()).id:'')
      setSession(result.data.session)
      setNotice('')
    }
  }
  const client=fixture.clients.find(c=>c.id===selected)
  const access=ownerId?{
    workspace:{id:PORTAL_WORKSPACE_ID,owner_user_id:ownerId},membership:{user_id:ownerId,role:'admin',status:'active'},
  }:null

  if(!session)return <main className="login-shell"><h1>MED · Homologação V16.0</h1>
    <form className="login-card" onSubmit={signIn}>
      <label className="field"><span>E-mail sintético</span><input name="email" type="email" autoComplete="username" required/></label>
      <label className="field"><span>Senha</span><input name="password" type="password" autoComplete="current-password" required/></label>
      <button type="submit">Entrar</button><p role="status">{notice}</p>
    </form></main>
  return <main className="homolog-med"><h1>MED · Homologação V16.0</h1>
    <p>Fichas com dados sintéticos. Somente o proprietário ativo pode administrar o portal.</p>
    <div className="med-portal-actions">{fixture.clients.map(item=><button type="button" key={item.id} onClick={()=>setSelected(item.id)}>{item.nome || item.razao}</button>)}
      <button type="button" onClick={()=>{void sdk.auth.signOut({scope:'local'});setSession(null);setSelected('');setOwnerId('')}}>Sair do MED</button>
    </div>
    {client && <SessionContext.Provider value={session}><ClientCenter key={client.id} client={client} tasks={[]} processes={[]} obligations={[]} charges={[]}
      access={access} onClose={()=>setSelected('')} PortalManagement={ManagedPortal}/></SessionContext.Provider>}
  </main>
}

const SessionContext=createContext(null)
function ManagedPortal(props) {return <Management {...props} session={useContext(SessionContext)}/>}
createRoot(document.querySelector('#root')).render(<App/>)
