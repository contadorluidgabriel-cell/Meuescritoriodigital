import {readFileSync,writeFileSync} from 'node:fs'
function edit(root,path,fn){const p=root+path;writeFileSync(p,fn(readFileSync(p,'utf8')))}
function replace(s,a,b){if(s.includes(b))return s;if(!s.includes(a))throw Error('Sync recovery anchor missing: '+a.slice(0,150));return s.replace(a,b)}
export function applySyncRecoveryV143(root){
 edit(root,'src/hooks/useOfficeData.js',s=>{
  if(s.includes('MED_SYNC_RECOVERY_V143'))return s
  s="import { rebasePendingOffice } from '../lib/syncRecovery.js'\n"+s
  s=replace(s,"  const [office, setOfficeState] = useState(loadOffice)","  const [office, setOfficeState] = useState(loadOffice)\n  const officeRef=useRef(office)\n  const [syncConflict,setSyncConflict]=useState(false)\n  const activeSave=useRef(null)\n  const generation=useRef(0)\n  const installOffice=useCallback(value=>{officeRef.current=value;setOfficeState(value)},[])")
  // All hydration and refresh installations also update the current state ref.
  s=s.replaceAll('setOfficeState(remote)','installOffice(remote)').replaceAll('setOfficeState(next)','installOffice(next)').replaceAll('setOfficeState(local)','installOffice(local)')
  s=replace(s,"      hydratedKey.current = ''\n      cloudWriteAllowed.current = false","      generation.current+=1\n      activeSave.current=null\n      setSyncConflict(false)\n      hydratedKey.current = ''\n      cloudWriteAllowed.current = false")
  s=replace(s,"    let active = true\n    clearSyncRetry()","    let active = true\n    generation.current+=1\n    activeSave.current=null\n    setSyncConflict(false)\n    clearSyncRetry()")
  // Use the scope captured at start; do not send an old patch to the currently-selected workspace.
  const begin=s.indexOf('    const timer = setTimeout(() => {\n      const snapshot = structuredClone(office)')
  const end=s.indexOf('\n    return () => clearTimeout(timer)',begin)
  if(begin<0||end<0)throw Error('Sync save effect not found')
  s=s.slice(0,begin)+`    const requestGeneration=generation.current,workspaceId=workspaceIdRef.current,scope=storageScopeRef.current
    const timer=setTimeout(async()=>{
      if(generation.current!==requestGeneration||!cloudWriteAllowed.current||activeSave.current)return
      const snapshot=structuredClone(officeRef.current),sentVersion=dirtyVersion.current
      const patch=buildOfficePatch(baseOffice.current,snapshot,accessRef.current)
      if(!hasOfficePatch(patch)){syncedVersion.current=Math.max(syncedVersion.current,sentVersion);setSync('Sincronizado · equipe');return}
      const request={generation:requestGeneration,workspaceId,scope}
      activeSave.current=request
      const stillCurrent=()=>generation.current===requestGeneration&&workspaceIdRef.current===workspaceId&&storageScopeRef.current===scope
      try{
        const result=await saveWorkspace(workspaceId,patch)
        if(!stillCurrent())return
        const remote=payloadToOffice(result.payload||{})
        const pending=dirtyVersion.current>sentVersion
        // Do not replace local changes made while the cloud operation was in flight.
        const next=pending?rebasePendingOffice(snapshot,officeRef.current,remote,accessRef.current):remote
        baseOffice.current=structuredClone(remote)
        writeSyncBaseline(scope,remote)
        syncedVersion.current=Math.max(syncedVersion.current,sentVersion)
        clearSyncRetry()
        saveOffice(next,scope,{touch:pending})
        installOffice(next)
        setSync(pending?'Salvando para a equipe…':'Sincronizado · equipe')
      }catch(error){
        if(!stillCurrent())return
        if(String(error?.message||'').includes('CONFLITO_MED')){cloudWriteAllowed.current=false;setSyncConflict(true);clearSyncRetry();setSync('Conflito de sincronização · dados locais preservados');return}
        setSync('Falha ao sincronizar · nova tentativa automática agendada')
        scheduleSyncRetry()
      }finally{
        if(activeSave.current===request)activeSave.current=null
        if(stillCurrent()&&cloudWriteAllowed.current&&dirtyVersion.current>syncedVersion.current&&!retryTimer.current)setSyncRetryTick(n=>n+1)
      }
    },650)
`+s.slice(end)
  s=replace(s,"  const update = useCallback(recipe => setOfficeState(current => {","  const update = useCallback(recipe => {\n    const current=officeRef.current")
  s=replace(s,"    dirtyVersion.current += 1\n    return draft\n  }), [])","    dirtyVersion.current += 1\n    installOffice(draft)\n  }, [installOffice])")
  s=replace(s,"    if (!id || id === workspaceIdRef.current) return\n    clearSyncRetry()","    if (!id || id === workspaceIdRef.current) return\n    if(dirtyVersion.current>syncedVersion.current||activeSave.current){setSync('Sincronize as alterações antes de trocar de escritório.');return}\n    clearSyncRetry()")
  s=replace(s,"    if (!workspaceIdRef.current || dirtyVersion.current > syncedVersion.current) return false\n    const result = await loadWorkspace(workspaceIdRef.current)","    if (!workspaceIdRef.current || dirtyVersion.current > syncedVersion.current || !cloudWriteAllowed.current) return false\n    const start=generation.current,workspaceId=workspaceIdRef.current\n    const result = await loadWorkspace(workspaceId)\n    if(start!==generation.current||workspaceId!==workspaceIdRef.current||dirtyVersion.current>syncedVersion.current)return false")
  s=replace(s,"  return { office, update, ready, sync, access, switchWorkspace, refreshWorkspace }",`  const downloadSyncBackup=useCallback(()=>{
    const blob=new Blob([JSON.stringify({workspaceId:workspaceIdRef.current,createdAt:new Date().toISOString(),office:officeRef.current},null,2)],{type:'application/json'})
    const url=URL.createObjectURL(blob),a=document.createElement('a')
    a.href=url;a.download='MED-recuperacao-local-'+new Date().toISOString().slice(0,10)+'.json'
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
  },[])
  const recoverCloud=useCallback(async()=>{
    if(!window.confirm('Os dados locais serão mantidos em uma cópia de recuperação, mas esta sessão passará a exibir os dados da nuvem. Confirma?'))return
    const scope=storageScopeRef.current,workspace=workspaceIdRef.current,start=generation.current
    try{
      localStorage.setItem(syncBaselineKey(scope)+'_recovery_'+Date.now(),JSON.stringify(officeRef.current))
      const result=await loadWorkspace(workspace)
      if(start!==generation.current||workspace!==workspaceIdRef.current)return
      const remote=payloadToOffice(result.payload||{})
      baseOffice.current=structuredClone(remote);writeSyncBaseline(scope,remote)
      saveOffice(remote,scope,{touch:false});installOffice(remote)
      syncedVersion.current=dirtyVersion.current
      cloudWriteAllowed.current=true;clearSyncRetry();setSyncConflict(false);setSync('Sincronizado · equipe')
    }catch(error){setSync('Não foi possível recuperar a nuvem: '+(error?.message||'erro de conexão'))}
  },[clearSyncRetry,installOffice])
  return { office, update, ready, sync, access, switchWorkspace, refreshWorkspace, syncConflict, downloadSyncBackup, recoverCloud }`)
  return '// MED_SYNC_RECOVERY_V143\n'+s
 })
 edit(root,'src/App.jsx',s=>{
  s=replace(s,"const { office, update, ready, sync, access, switchWorkspace, refreshWorkspace } = useOfficeData(session)","const { office, update, ready, sync, access, switchWorkspace, refreshWorkspace, syncConflict, downloadSyncBackup, recoverCloud } = useOfficeData(session)")
  s=replace(s,'if (!ready && !localPreview) return <div className="react-loading"><span>ED</span><b>Carregando seus dados…</b></div>',`if (!ready && !localPreview) return <div className="react-loading"><span>ED</span><b>Carregando seus dados…</b></div>
  if(syncConflict&&!localPreview)return <div className="med-sync-recovery"><section role="alert"><h1>Conflito de sincronização</h1><p>Outro acesso alterou dados enquanto havia alterações locais pendentes. O MED bloqueou novas gravações para proteger seus registros.</p><p>{sync}</p><p>Baixe uma cópia local para conferir o que ainda precisa ser registrado. Depois você pode voltar aos dados da nuvem; não haverá mesclagem financeira automática.</p><div><button type="button" onClick={downloadSyncBackup}>Baixar cópia local</button><button type="button" onClick={recoverCloud}>Voltar aos dados da nuvem</button><button type="button" onClick={signOut}>Sair</button></div></section></div>`)
  return s
 })
}
