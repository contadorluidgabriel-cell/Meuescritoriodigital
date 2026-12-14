const WEEK_MS=7*24*60*60*1000
const key=id=>'office-recovery-request-v1:'+String(id)
// Device-local reminder metadata only; never save the exported data in this key.
export function recoveryReminder(workspaceId,now=Date.now(),storage){
 let last=null
 if(workspaceId){try{
  const raw=(storage??globalThis.localStorage).getItem(key(workspaceId))
  const date=raw?Date.parse(raw):NaN
  if(Number.isFinite(date)&&date<=now)last=date
 }catch{}}
 return {last,next:last===null?null:last+WEEK_MS,due:last===null||now-last>=WEEK_MS}
}
export function markRecoveryRequested(workspaceId,date=new Date(),storage){
 if(!workspaceId)return
 try{(storage??globalThis.localStorage).setItem(key(workspaceId),date.toISOString())}catch{}
}
// Local recovery file: use only the office snapshot, never the auth session or storage keys.
export function downloadOfficeRecovery(office,workspaceId,date=new Date()){
 const createdAt=date.toISOString()
 const blob=new Blob([JSON.stringify({workspaceId,createdAt,office},null,2)],{type:'application/json'})
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url
 a.download='MED-recuperacao-local-'+createdAt.slice(0,10)+'.json'
 try{
  document.body.appendChild(a)
  a.click()
  markRecoveryRequested(workspaceId,date)
 }finally{
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 return true
}
