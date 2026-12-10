export const tenantScope=(uid,wid)=>uid&&wid?String(uid)+'_ws_'+String(wid):'';
export function assertIdentity(expected,session){if(expected&&String(session?.user?.id||'')!==String(expected))throw Object.assign(new Error('A sessão mudou. Operação cancelada.'),{status:403,code:'identity_changed'});}
export function assertTenant(expectedUser,expectedWorkspace,result){if(!expectedUser||String(result?.membership?.user_id||'')!==String(expectedUser)||result?.membership?.status!=='active'||!result?.workspace?.id||(expectedWorkspace&&String(result.workspace.id)!==String(expectedWorkspace)))throw Object.assign(new Error('Acesso ao escritório não confirmado.'),{status:403,code:'tenant_mismatch'});return result;}
export const isAccessDenied=e=>e?.status===401||e?.status===403||e?.code==='identity_changed'||e?.code==='tenant_mismatch';
export const sameScope=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.workspaceId===b.workspaceId&&a.generation===b.generation;
export function scopedPreference(storage,userId){try{return userId?storage.getItem('med_user_workspace_'+String(userId))||'':''}catch{return ''}}
export function rememberScopedPreference(storage,userId,workspaceId){if(userId&&workspaceId)try{storage.setItem('med_user_workspace_'+String(userId),String(workspaceId))}catch{}}
