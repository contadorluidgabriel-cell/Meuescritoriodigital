import {createClient} from '@supabase/supabase-js'
import {createRoot} from 'react-dom/client'
import {createContext,useCallback,useContext,useState} from 'react'
import ClientCenter from '../src/components/ClientCenter.jsx'
import PortalV16Management,{requestPortalAdmin} from '../src/components/PortalV16Management.jsx'
import {PORTAL_WORKSPACE_ID} from '../src/lib/portalScope.js'
import '../src/components/portalOwner.css'
import '../portal/auth-preview.css'
import './med.css'

const fixture=await fetch('/api/portal/fixture').then(r=>r.json())
const sdk=createClient(location.origin+'/api/portal/sdk',fixture.key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}})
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
function ManagedPortal(props) {
  const session=useContext(SessionContext)
  const request=useCallback((...args)=>requestPortalAdmin('',session,...args),[session])
  return <PortalV16Management {...props} session={session} request={request} portalUrl={new URL('./portal/',window.location.href).href} syntheticDocuments/>
}
createRoot(document.querySelector('#root')).render(<App/>)
