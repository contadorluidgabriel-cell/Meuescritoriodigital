import {normalizePortalDocument} from '../supabase/functions/_shared/portal-credentials.mjs'
import {validProcessDate} from '../src/lib/processCancellation.js'
const text=(v,max=200)=>typeof v==='string'?v.trim().slice(0,max):''
// Only the authenticated client's own customer-facing registration fields. Never spread the MED record.
export function companyPortalProfile(client={}){
 const individual=client.tipo==='PF'
 const digits=normalizePortalDocument(client.documento??client.cnpj??client.cpf)||''
 const document=individual
  ?(digits.length===11?'***.***.'+digits.slice(6,9)+'-**':'')
  :(digits.length===14?digits.replace(/^([A-Z0-9]{2})([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]{4})(\d{2})$/,'$1.$2.$3/$4-$5'):'')
 return {
  name:text(client.razao||client.nome||client.fantasia)||'Cliente',
  type:individual?'PF':'PJ',
  document,
  tradeName:individual?'':text(client.fantasia),
  regime:individual?'':text(client.tributacao,80),
  activity:individual?'':text(client.atividade,120),
  officeStatus:client.status==='Ativo'?'Ativo':client.status==='Inativo'?'Inativo':'',
  relationship:['Recorrente','Avulso'].includes(client.relacionamento)?client.relacionamento:'',
  since:validProcessDate(client.dataEntrada)?client.dataEntrada:'',
  address:text(client.endereco,400),
  email:text(client.email,200),
  phone:text(client.telefone||client.whatsapp,40)
 }
}
// Same explicitly published obligations already eligible for Agenda. No independent permission escalation.
export function companyPortalObligations(permissions,obligations){
 if(permissions?.agenda!==true)return []
 return (Array.isArray(obligations)?obligations:[]).map(o=>({
  id:o.id,title:o.title,due:o.due,competence:o.competence,status:o.status,...(['Contábil','Fiscal','Departamento Pessoal','Societário','Administrativo','Outros'].includes(o.department)?{department:o.department}:{})
 }))
}
