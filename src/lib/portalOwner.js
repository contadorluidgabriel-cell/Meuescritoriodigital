import {supabase} from './supabase.js'
export const portalLabels={finance:'Financeiro e cobranças',services:'Serviços autorizados',documents:'Documentos publicados',notices:'Comunicados'}
export const portalFlags=value=>Object.fromEntries(Object.keys(portalLabels).map(k=>[k,value?.[k]===true]))
export function isPortalOwner(access){return Boolean(access?.workspace?.id&&access?.workspace?.owner_user_id&&access.workspace.owner_user_id===access?.membership?.user_id&&access?.membership?.role==='admin'&&access?.membership?.status==='active')}
export async function portalOwnerRequest(access,action,clientId=null,permissions=null){
 if(!isPortalOwner(access))throw Error('Acesso não autorizado')
 const {data,error}=await supabase.rpc('med_portal_v156',{p_action:action,p_workspace:access.workspace.id,p_client:clientId,p_permissions:permissions})
 if(error||!data||data.authEnabled!==false||data.dataEnabled!==false)throw Error('Operação indisponível')
 return data
}
export function portalOfficeUrl(scope){return typeof scope==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(scope)?'https://portal-cliente-luid-gabriel.vercel.app/?escritorio='+encodeURIComponent(scope):''}
