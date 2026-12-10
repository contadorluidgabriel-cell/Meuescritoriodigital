import {supabase} from './supabase.js'
export const portalLabels={finance:'Financeiro e cobranças',services:'Serviços autorizados',documents:'Documentos publicados',notices:'Comunicados'}
export const portalFlags=value=>Object.fromEntries(Object.keys(portalLabels).map(k=>[k,value?.[k]===true]))
import {isPortalOwner} from './portalScope.js'
export {isPortalOwner,PORTAL_WORKSPACE_ID} from './portalScope.js'
export async function portalOwnerRequest(access,action,clientId=null,permissions=null){
 if(!isPortalOwner(access))throw Error('Acesso não autorizado')
 const {data,error}=await supabase.rpc('med_portal_v156',{p_action:action,p_workspace:access.workspace.id,p_client:clientId,p_permissions:permissions})
 if(error||!data||data.authEnabled!==false||data.dataEnabled!==false)throw Error('Operação indisponível')
 return data
}
export function portalOfficeUrl(){return 'https://portal-cliente-luid-gabriel.vercel.app/'}
