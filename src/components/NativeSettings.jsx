import {useState} from 'react'
import {normalizeDepartments} from '../lib/departments.js'
import SettingsTxtExports from './SettingsTxtExports.jsx'
import PlatformAdmin from './PlatformAdmin.jsx'
import './nativeSettings.css'
const labels={office:'Nome de exibição do escritório',system:'Nome do sistema',user:'Nome de exibição do usuário',initials:'Iniciais'}
export default function NativeSettings({office,update,session,access,sync,refreshWorkspace,downloadSyncBackup,onNavigate}){
 const [tab,setTab]=useState('general'),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 const owner=Boolean(session?.user?.id&&access?.membership?.status==='active'&&access?.membership?.role==='admin'&&String(access.workspace?.owner_user_id)===String(session.user.id))
 const [draft,setDraft]=useState(()=>Object.fromEntries(Object.keys(labels).map(k=>[k,String(office?.settings?.[k]||'')])))
 const run=async(fn)=>{if(busy)return;setBusy(true);setNotice('');try{await fn();setNotice('Confira o status de sincronização e os downloads.')}catch{setNotice('Não foi possível concluir. Verifique a conexão.')}finally{setBusy(false)}}
 const save=e=>{e.preventDefault();if(!owner)return;update(next=>{next.settings={...(next.settings||{}),...Object.fromEntries(Object.entries(draft).map(([k,v])=>[k,v.trim().slice(0,k==='initials'?4:120)]))}});setNotice('Alterações encaminhadas para sincronização.')}
 return <div className="med-native-settings"><header><div><small>MED · V15.4</small><h1>Configurações</h1><p>Preferências, dados e administração do escritório.</p></div><span>{sync}</span></header><PlatformAdmin key={session?.user?.id||'none'} session={session}/><nav aria-label="Seções de configurações">{[['general','Geral'],['departments','Departamentos'],['data','Dados e backup'],['models','Modelos'],['integrations','Integrações']].map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>{setTab(id);setNotice('')}}>{label}</button>)}</nav><section className="med-settings-section">
 {tab==='general'&&<><h2>Identidade do escritório</h2><p>Conta: {session?.user?.email||'Não informada'}</p><p>Escritório autorizado: {access?.workspace?.name||'Não informado'}</p>{owner?<form onSubmit={save}>{Object.entries(labels).map(([k,label])=><label key={k}>{label}<input value={draft[k]} required={k==='office'} maxLength={k==='initials'?4:120} onChange={e=>setDraft(v=>({...v,[k]:e.target.value}))}/></label>)}<button type="submit">Salvar preferências</button></form>:<p>Somente o proprietário pode editar a identidade do escritório.</p>}</>}
 {tab==='departments'&&<><h2>Departamentos</h2><p>Áreas disponíveis para classificação dos trabalhos.</p><div className="med-settings-depts">{normalizeDepartments(office?.departments).map(d=><span key={d.name}>{d.name}</span>)}</div></>}
 {tab==='data'&&<><h2>Dados e backup</h2><p>As operações utilizam a sessão atual e o escritório autorizado.</p><div className="med-settings-actions"><button disabled={busy} onClick={()=>run(refreshWorkspace)}>Atualizar da nuvem</button>{owner&&<button disabled={busy} onClick={()=>run(downloadSyncBackup)}>Baixar cópia de recuperação</button>}</div>{owner&&<SettingsTxtExports office={office||{}}/>}<p>Importações e restaurações integrais não são executadas pela tela legada. A recuperação em caso de conflito continua disponível no fluxo próprio do MED.</p></>}
 {tab==='models'&&<><h2>Modelos</h2><p>Os modelos de tarefas e processos são gerenciados no módulo Modelos.</p><button onClick={()=>onNavigate('modelos')}>Abrir Modelos</button></>}
 {tab==='integrations'&&<><h2>Integrações</h2><p>As configurações de notificações estão na central de notificações. As sincronizações externas antigas não são executadas nesta tela.</p></>}
 {notice&&<p role="status">{notice}</p>}
 </section></div>
}
