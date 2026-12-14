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
 }finally{
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
}
