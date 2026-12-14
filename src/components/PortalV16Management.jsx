import {useEffect,useState} from 'react'
import PortalDriveFolders from './PortalDriveFolders.jsx'

const labels={finance:'Financeiro',services:'Serviços',agenda:'Agenda',notices:'Comunicados',documents:'Documentos',requests:'Solicitações'}
const states={none:'Sem vínculo',pending:'Aguardando definição de senha',active:'Acesso ativo',revoked:'Revogado'}

export async function requestPortalAdmin(origin,user,clientId,operation,extra) {
  const res=await fetch(origin+'/api/portal/admin',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.access_token},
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

export default function PortalV16Management(props) {
  return <PortalV16ClientManagement key={String(props.client.id)+':'+String(props.session?.user?.id||'owner')} {...props}/>
}
function PortalV16ClientManagement({client,session,request,portalUrl,update,syntheticDocuments=false}) {
  const [data,setData]=useState(null)
  const [permissions,setPermissions]=useState({})
  const [claim,setClaim]=useState('')
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(true)
  const [retry,setRetry]=useState(0)
  const [kind,setKind]=useState('services')
  const [source,setSource]=useState('')
  const load=async()=>{
    const next=await request(client.id,'status')
    setData(next)
    setPermissions(next.permissions)
  }
  useEffect(()=>{
    let current=true
    setLoading(true)
    setData(null)
    setPermissions({})
    setClaim('')
    setStatus('')
    request(client.id,'status').then(next=>{
      if(current){setData(next);setPermissions(next.permissions||{})}
    }).catch(()=>{if(current)setStatus('Não foi possível consultar o vínculo. Tente novamente.')})
      .finally(()=>{if(current)setLoading(false)})
    return ()=>{current=false}
  },[session,client.id,request,retry])
  async function perform(operation,extra={}) {
    if(busy) return
    setBusy(true)
    setStatus('')
    setClaim('')
    try {
      const result=await request(client.id,operation,extra)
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

  const canManage=!loading && data?.eligible && ['active','pending'].includes(data.state)
  const selectedCount=Object.keys(labels).filter(key=>permissions[key]===true).length
  const savedCount=Object.keys(labels).filter(key=>data?.permissions?.[key]===true).length
  const dirty=!!data&&Object.keys(labels).some(key=>!!permissions[key]!==!!data.permissions?.[key])
  let invitation=''
  if (/^[A-Za-z0-9_-]{43}$/.test(claim)) {
    const link=new URL(portalUrl)
    link.hash='primeiro-acesso='+claim
    invitation=[
      'Olá! O Portal do Cliente do escritório Contador Luid Gabriel está disponível para você consultar as informações que compartilhamos.',
      'Abra seu link de primeiro acesso\n'+link.href,
      'Informe seu CPF ou CNPJ cadastrado e crie uma senha com pelo menos 8 caracteres.',
      'O link é de uso único e vale por 30 minutos a partir da emissão.',
      'Para entrar depois, acesse '+portalUrl+' com seu CPF ou CNPJ e a senha que você criou.',
    ].join('\n\n')
  }
  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(invitation)
      setStatus('Mensagem copiada. Envie pelo canal que você já usa com o cliente.')
    } catch {
      setStatus('Abra Ver mensagem e selecione o texto para copiar.')
    }
  }
  return <section className="cc-panel med-portal-owner med-portal-v16" aria-busy={loading||busy}>
    <header><h2>Portal do Cliente</h2><span className="cc-tag">{states[data?.state] || (loading?'Consultando vínculo':'Consulta indisponível')}</span></header>
    <p>{syntheticDocuments?'Homologação · cadastro sintético':'O cliente abre a pasta do Google Drive registrada na ficha.'}</p>
    <details className="notice">
      <summary>Documentos no Google Drive: compartilhamento e revogação</summary>
      <p>Mantenha a pasta como Restrita e compartilhe somente com o e-mail Google do cliente, como Leitor. Cada cliente deve ter uma pasta exclusiva.</p>
      <p>Ao desmarcar Documentos ou revogar o acesso no MED, o portal deixa de oferecer o link. O compartilhamento do Drive não é revogado automaticamente; remova também a permissão no Google Drive se quiser encerrar o acesso aos arquivos.</p>
    </details>
    <label className="client-field"><span>CPF/CNPJ</span><input readOnly value={client.documento}/></label>
    {!loading&&!data&&<button type="button" disabled={busy} onClick={()=>setRetry(value=>value+1)}>Tentar novamente</button>}
    <p className="med-v16-permission-summary">Módulos selecionados: {selectedCount} de 6 · Permissões salvas: {savedCount} de 6</p>
    {dirty&&<p className="med-portal-hint">Alterações ainda não salvas. Confirme em Salvar permissões ou na emissão do acesso.</p>}
    {data&&!data.eligible&&<p className="med-portal-hint">Este cadastro não está habilitado para administrar acessos ao portal.</p>}
    <fieldset className="med-v16-permission-grid" disabled={loading||!data?.eligible || busy}><legend>Permissões individuais</legend>
      {Object.entries(labels).map(([key,label])=><label className="med-check" key={key}><input type="checkbox" checked={!!permissions[key]}
        onChange={e=>setPermissions({...permissions,[key]:e.target.checked})}/> {label}</label>)}
    </fieldset>
    <div className="med-portal-actions">
      {!loading && data?.eligible && data.state!=='active' && <button disabled={busy} onClick={()=>perform('issue',{permissions})}>Emitir primeiro acesso</button>}
      {!loading && data?.state==='active' && <button disabled={busy} onClick={()=>perform('recover',{permissions})}>Recuperar acesso</button>}
      {canManage && <button disabled={busy||!dirty} onClick={()=>perform('permissions',{permissions})}>Salvar permissões</button>}
      {!loading && ['active','pending'].includes(data?.state) && <button disabled={busy} onClick={()=>perform('revoke')}>Revogar acesso</button>}
    </div>
    <p role="status">{status}</p>
    {!loading&&data?.eligible&&typeof update==='function'&&client.status==='Ativo'?<PortalDriveFolders key={client.id} client={client} update={update} enabled={data.permissions?.documents===true}/>:null}
    {invitation && <div className="notice">
      <button type="button" onClick={copyInvitation}>Copiar mensagem para o cliente</button>
      <details>
        <summary>Ver mensagem</summary>
        <label className="client-field"><span>Mensagem de primeiro acesso</span>
          <textarea aria-label="Mensagem de primeiro acesso" readOnly rows={9} value={invitation} onFocus={event=>event.target.select()}/></label>
        <label className="client-field"><span>Código de uso único · válido por 30 minutos</span>
          <input readOnly value={claim} onFocus={event=>event.target.select()}/></label>
      </details>
      <button type="button" onClick={()=>setClaim('')}>Ocultar mensagem</button>
    </div>}
    {canManage && <section>
      <h3>Publicações</h3>
      {syntheticDocuments && <form onSubmit={upload}>
        <label className="client-field"><span>Adicionar PDF privado (até 5 MB)</span>
          <input name="document" type="file" accept=".pdf,application/pdf" required disabled={busy}/></label>
        <button type="submit" disabled={busy}>Guardar PDF</button>
      </form>}
      <form onSubmit={event=>{
        event.preventDefault()
        const fields=new FormData(event.currentTarget)
        void perform('publish',{kind,source,title:fields.get('title'),body:fields.get('message')})
      }}>
        <label className="client-field"><span>Módulo</span><select value={kind} onChange={e=>{setKind(e.target.value);setSource('')}}>
          {['services','agenda','notices',...(syntheticDocuments?['documents']:[])].map(key=><option key={key} value={key}>{labels[key]}</option>)}
        </select></label>
        {kind!=='notices' && <label className="client-field"><span>Registro do cliente</span><select required value={source} onChange={e=>setSource(e.target.value)}>
          <option value="">Selecione</option>{data.sources[kind].map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>}
        <label className="client-field"><span>Título para o cliente</span><input name="title" required maxLength={120}/></label>
        <label className="client-field"><span>Mensagem para o cliente</span><textarea name="message" maxLength={1500}/></label>
        <button disabled={busy}>Publicar</button>
      </form>
      <ul>{data.publications.map(pub=><li key={pub.id}>{labels[pub.kind]} · {pub.title} {pub.kind==='notices'&&String(pub.source_id).startsWith('notice-v1:')?<small> · Gerenciar na Central de Comunicados</small>:<button disabled={busy} onClick={()=>perform('unpublish',{id:pub.id})}>Retirar publicação</button>}</li>)}</ul>
      <h3>Solicitações recebidas</h3>
      {data.requests.map(req=><article key={req.id}><h4>{req.title}</h4><p>{req.body}</p>
        <label>Andamento <select disabled={busy} value={req.status} onChange={e=>perform('request-status',{id:req.id,status:e.target.value})}>
          {['Pendente','Em andamento','Concluída','Cancelada'].map(value=><option key={value}>{value}</option>)}
        </select></label></article>)}
    </section>}
  </section>
}
