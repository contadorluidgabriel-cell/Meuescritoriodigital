import {supabase} from './supabase.js'
export const portalLabels={finance:'Financeiro e cobranças',services:'Serviços autorizados',documents:'Documentos publicados',notices:'Comunicados'}
export const portalFlags=value=>Object.fromEntries(Object.keys(portalLabels).map(k=>[k,value?.[k]===true]))
export const PORTAL_WORKSPACE_ID='119182a3-b58f-4088-ae9e-27e4fa1b1022'
export function isPortalOwner(access){return Boolean(access?.workspace?.id===PORTAL_WORKSPACE_ID&&access?.workspace?.owner_user_id&&access.workspace.owner_user_id===access?.membership?.user_id&&access?.membership?.role==='admin'&&access?.membership?.status==='active')}
export async function portalOwnerRequest(access,action,clientId=null,permissions=null){
 if(!isPortalOwner(access))throw Error('Acesso não autorizado')
 const {data,error}=await supabase.rpc('med_portal_v156',{p_action:action,p_workspace:access.workspace.id,p_client:clientId,p_permissions:permissions})
 if(error||!data||data.authEnabled!==false||data.dataEnabled!==false)throw Error('Operação indisponível')
 return data
}
export function portalOfficeUrl(){return 'https://portal-cliente-luid-gabriel.vercel.app/'}
