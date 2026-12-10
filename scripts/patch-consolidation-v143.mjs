import {readFileSync,writeFileSync} from 'node:fs'
function edit(root,path,fn){const p=root+path;writeFileSync(p,fn(readFileSync(p,'utf8')))}
function replace(s,a,b){if(s.includes(b))return s;if(!s.includes(a))throw Error('Consolidation anchor missing: '+a.slice(0,150));return s.replace(a,b)}
export function applyConsolidationV143(root){
 edit(root,'src/lib/financeComplete.js',s=>{
   // Existing partner-accounting patch already preserves explicit payments on canceled charges.
   s=replace(s,"      const exists = (office.finance || []).some(row => String(row.recorrenciaId || '') === String(recurrence.id) && String(row.competencia || '') === competence)","      const exists = (office.finance || []).some(row => String(row.competencia || '') === competence && (String(row.recorrenciaId || '') === String(recurrence.id) || recurrence.categoriaId === 'rec-honorarios' && recurrence.clienteId && row.origem === 'recorrente' && String(row.clienteId) === String(recurrence.clienteId))) || (recurrence.categoriaId === 'rec-honorarios' && recurrence.clienteId && receivables.some(row=>row.categoriaId==='rec-honorarios'&&String(row.clienteId)===String(recurrence.clienteId)))")
   return s
 })
 edit(root,'src/lib/workspaceSync.js',s=>{
   s=replace(s,'const upserts = [], deletes = []','const upserts = [], deletes = [], expected = []')
   s=replace(s,'if (!previous || !same(previous, item)) upserts.push(clone(item))','if (!previous || !same(previous, item)) { upserts.push(clone(item)); expected.push({key,record:previous?clone(previous):null}) }')
   s=replace(s,'if (!afterMap.has(key)) deletes.push(key)','if (!afterMap.has(key)) { deletes.push(key); expected.push({key,record:clone(beforeMap.get(key))}) }')
   s=replace(s,'? { upserts, deletes } : null','? { upserts, deletes, expected } : null')
   s=replace(s,'patch[name] = { replace: clone(after[name]) }','patch[name] = { replace: clone(after[name]), expectedValue: clone(before[name] ?? null) }')
   return s
 })
 edit(root,'src/hooks/useOfficeData.js',s=>{
   s=replace(s,'const SYNC_RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000]',"const SYNC_RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000]\nconst syncBaselineKey=scope=>'med_user_'+String(scope).replace(/[^a-zA-Z0-9_-]/g,'_')+'__sync_base_v143'\nfunction readSyncBaseline(scope){try{return JSON.parse(localStorage.getItem(syncBaselineKey(scope))||'null')}catch{return null}}\nfunction writeSyncBaseline(scope,office){try{localStorage.setItem(syncBaselineKey(scope),JSON.stringify(office))}catch{}}")
   s=replace(s,'      if (localIsNewer) {\n        const patch = buildOfficeRecoveryPatch(remote, local, nextAccess)',"      let recoveryBlocked=false\n      if (localIsNewer) {\n        const savedBase=readSyncBaseline(scope)\n        if(!savedBase&&hasOfficePatch(buildOfficeRecoveryPatch(remote,local,nextAccess))){next=local;localSyncPending=true;recoveryBlocked=true}\n        const patch = savedBase?buildOfficeRecoveryPatch(savedBase, local, nextAccess):{}")
   s=replace(s,'            next = local\n            localSyncPending = true','            next = local\n            localSyncPending = true\n            remoteBase=savedBase || remote\n            recoveryBlocked=true')
   s=replace(s,'      cloudWriteAllowed.current = true\n      setSync(localSyncPending ?','      cloudWriteAllowed.current = !recoveryBlocked\n      setSyncConflict(recoveryBlocked)\n      if(!localSyncPending)writeSyncBaseline(scope,remoteBase)\n      setSync(recoveryBlocked ? \'Conflito de sincronização · dados locais preservados; não sobrescreva a nuvem\' : localSyncPending ?')
   s=replace(s,'        baseOffice.current = structuredClone(remote)\n        saveOffice(remote','        baseOffice.current = structuredClone(remote)\n        writeSyncBaseline(storageScopeRef.current,remote)\n        saveOffice(remote')
   s=replace(s,'          saveOffice(remote, storageScopeRef.current, { touch: false })','          writeSyncBaseline(storageScopeRef.current,remote)\n          saveOffice(remote, storageScopeRef.current, { touch: false })')
   s=replace(s,"      }).catch(() => {\n        setSync('Falha ao sincronizar · nova tentativa automática agendada')","      }).catch(error => {\n        if(String(error?.message||'').includes('CONFLITO_MED')){cloudWriteAllowed.current=false;setSyncConflict(true);clearSyncRetry();setSync('Conflito de sincronização · dados locais preservados; confira antes de continuar');return}\n        setSync('Falha ao sincronizar · nova tentativa automática agendada')")
   return s
 })
 edit(root,'src/components/FinanceCompleteReact.jsx',s=>{
   s=replace(s,'<label>Competência<input type="month" value={competence} onChange={e => setCompetence(e.target.value)} /></label>',"{!['planejamento','parceiros'].includes(tab)?<label>Competência<input type=\"month\" value={competence} onChange={e => setCompetence(e.target.value)} /></label>:null}")
   return s
 })
}
