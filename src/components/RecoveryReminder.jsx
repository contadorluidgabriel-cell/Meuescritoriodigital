import {useEffect,useState} from 'react'
import {recoveryReminder} from '../lib/officeRecoveryDownload.js'
import './recoveryReminder.css'
export default function RecoveryReminder({access,session,downloadSyncBackup,always=false}){
 const id=access?.workspace?.id
 const owner=Boolean(id&&session?.user?.id&&access?.membership?.status==='active'&&access?.membership?.role==='admin'&&String(access.workspace.owner_user_id)===String(session.user.id))
 const [now,setNow]=useState(()=>Date.now()),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 useEffect(()=>{
  const refresh=()=>setNow(Date.now())
  const interval=setInterval(refresh,60000)
  window.addEventListener('focus',refresh)
  window.addEventListener('storage',refresh)
  return ()=>{clearInterval(interval);window.removeEventListener('focus',refresh);window.removeEventListener('storage',refresh)}
 },[])
 const status=recoveryReminder(id,now)
 if(!owner||!always&&!status.due&&!notice)return null
 const date=value=>new Date(value).toLocaleDateString('pt-BR')
 async function download(){
  if(busy||typeof downloadSyncBackup!=='function')return
  setBusy(true);setNotice('')
  try{
   const result=await downloadSyncBackup()
   setNow(Date.now())
   setNotice(result===true?'Download solicitado. Confira o arquivo na pasta de downloads.':'Não foi possível iniciar a exportação. Confira o acesso.')
  }catch{setNotice('Não foi possível gerar o arquivo.')}
  finally{setBusy(false)}
 }
 return <section className="med-recovery-reminder" aria-label="Cópia semanal dos dados"><div><strong>{status.due?'Cópia semanal dos dados pendente':'Cópia semanal dos dados em dia'}</strong><p>{status.last===null?'Nenhuma cópia solicitada neste dispositivo.':'Última solicitação: '+date(status.last)+' · Próxima: '+date(status.next)}</p>{always&&<p>Lembrete a cada sete dias neste dispositivo. O download depende da sua confirmação.</p>}{notice&&<p role="status">{notice}</p>}</div><button type="button" disabled={busy||typeof downloadSyncBackup!=='function'} onClick={download}>{busy?'Preparando…':'Baixar cópia dos dados (JSON)'}</button></section>
}
