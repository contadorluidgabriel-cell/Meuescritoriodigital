import {visibleNotices} from './notice-center.mjs'
import {companyPortalProfile,companyPortalObligations} from './company-portal.mjs'
import {financePortalData} from './finance-portal.mjs'
import {directPreviewProcesses} from '../src/lib/portalAdminPreview.js'
import {servicePortalItem} from './service-portal.mjs'
import {directObligationChoices, preparationAgenda, preparationReminders, requestCategories} from '../src/lib/portalPreparation.js'

import {clientDriveProjection} from './drive-documents.mjs'

export {requestCategories}
export const moduleNames = ['finance', 'services', 'agenda', 'notices', 'documents', 'requests']
export const permissionsFor = value => Object.fromEntries(moduleNames.map(key => [key, value?.[key] === true]))
export const text = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : ''
export const rows = value => Array.isArray(value) ? value : []
const civilFormatter = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Belem'})
const day = () => civilFormatter.format(new Date())

export function eligibleSources(payload, clientId) {
  return {
    services: directPreviewProcesses(payload.med_processos, clientId),
    agenda: directObligationChoices(payload.med_obrigacoes, clientId),
  }
}

export function project(account, data, publications, requests) {
  const {payload, client} = data
  const clientId = account.client_id
  const permissions = permissionsFor(account.permissions)
  const today=day()
  const serviceSources=permissions.services?new Map(directPreviewProcesses(payload.med_processos,clientId).map(s=>[String(s.id),s])):new Map()
  const agendaSources=permissions.agenda?new Map(directObligationChoices(payload.med_obrigacoes,clientId).map(s=>[s.id,s])):new Map()
  const financial = financePortalData(account,data,today)
  const {finance}=financial
  const grouped=new Map()
  for(const p of rows(publications)){
    if(!p||permissions[p.kind]!==true||(p.client_id!=null&&String(p.client_id)!==String(clientId)))continue
    if(!grouped.has(p.kind))grouped.set(p.kind,[])
    grouped.get(p.kind).push(p)
  }
  const active=kind=>grouped.get(kind)||[]
  const services = permissions.services ? active('services').flatMap(p => {
    const source=serviceSources.get(p.source_id)
    const item=source?servicePortalItem(source,p):null
    return item?[item]:[]
  }) : []
  const obligations = permissions.agenda ? active('agenda').flatMap(p => {
    const source=agendaSources.get(p.source_id)
    return source ? [{...source,id:p.id,title:p.title}] : []
  }) : []
  const agenda=permissions.agenda ? preparationAgenda(finance, obligations) : []
  return {
    client:companyPortalProfile(client),
    permissions,
    ...financial,
    services,
    agenda,
    obligations:companyPortalObligations(permissions,obligations),
    reminders:permissions.agenda && permissions.notices ? preparationReminders(agenda,today) : [],
    notices:visibleNotices(active('notices'),permissions,today),
    ...(permissions.documents?clientDriveProjection(data):{driveFolderUrl:null,driveDepartments:[]}),
    documents:permissions.documents ? active('documents').map(p => ({id:p.id,title:p.title})) : [],
    requests:permissions.requests ? requests : [],
  }
}
