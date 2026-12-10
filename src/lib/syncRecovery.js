import { KEYS } from './storage.js'
import { buildOfficePatch } from './workspaceSync.js'
import { reconcileGuardedPatch } from '../../supabase/functions/office-workspace/syncConflict.js'
const keyOf=(name,r)=>String(name==='departments'?r?.name:name==='financeClosings'?r?.competencia||r?.id:r?.id||'')
// Rebase only edits made AFTER the in-flight snapshot. Remote changes unrelated to those edits are retained.
export function rebasePendingOffice(sent,local,remote,access){
 const visible=Object.fromEntries(Object.entries(KEYS).map(([name,key])=>[key,remote[name]]))
 const patch=reconcileGuardedPatch(visible,buildOfficePatch(sent,local,access))
 const next=structuredClone(remote)
 for(const [name,change] of Object.entries(patch)){
  if(Array.isArray(change.upserts)||Array.isArray(change.deletes)){
   const map=new Map((Array.isArray(next[name])?next[name]:[]).map(row=>[keyOf(name,row),row]))
   for(const row of change.upserts||[])map.set(keyOf(name,row),row)
   for(const key of change.deletes||[])map.delete(String(key))
   next[name]=[...map.values()]
  }else if(Object.prototype.hasOwnProperty.call(change,'replace'))next[name]=change.replace
 }
 return next
}
