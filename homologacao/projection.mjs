import {visibleNotices} from './notice-center.mjs'
import {companyPortalProfile,companyPortalObligations} from './company-portal.mjs'
import {financePortalData} from './finance-portal.mjs'
import {directPreviewProcesses} from '../src/lib/portalAdminPreview.js'
import {servicePortalItem} from './service-portal.mjs'
import {directObligationChoices, preparationAgenda, preparationReminders, requestCategories} from '../src/lib/portalPreparation.js'

import {clientDriveLink,clientDriveDepartments} from './drive-documents.mjs'

export {requestCategories}
export const moduleNames = ['finance', 'services', 'agenda', 'notices', 'documents', 'requests']
export const permissionsFor = value => Object.fromEntries(moduleNames.map(key => [key, value?.[key] === true]))
export const text = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : ''
export const rows = value => Array.isArray(value) ? value : []
const day = () => new Intl.DateTimeFormat('en-CA', {timeZone:'America/Belem'}).format(new Date())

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
  const sources = eligibleSources(payload, clientId)
  const financial = financePortalData(account,data,day())
  const {finance}=financial
  const active = kind => rows(publications).filter(p => p&&p.kind===kind&&(p.client_id==null||String(p.client_id)===String(clientId)))
  const services = permissions.services ? active('services').flatMap(p => {
    const matches=sources.services.filter(s => String(s.id) === p.source_id)
    const item=matches.length===1?servicePortalItem(matches[0],p):null
    return item?[item]:[]
  }) : []
  const obligations = permissions.agenda ? active('agenda').flatMap(p => {
    const matches=sources.agenda.filter(o => o.id === p.source_id)
    return matches.length===1 ? [{...matches[0],id:p.id,title:p.title}] : []
  }) : []
  const agenda=permissions.agenda ? preparationAgenda(finance, obligations) : []
  return {
    client:companyPortalProfile(client),
    permissions,
    ...financial,
    services,
    agenda,
    obligations:companyPortalObligations(permissions,obligations),
    reminders:permissions.agenda && permissions.notices ? preparationReminders(agenda,day()) : [],
    notices:visibleNotices(active('notices'),permissions,day()),
    driveFolderUrl:permissions.documents ? clientDriveLink(data) : null,
    driveDepartments:permissions.documents ? clientDriveDepartments(data) : [],
    documents:permissions.documents ? active('documents').map(p => ({id:p.id,title:p.title})) : [],
    requests:permissions.requests ? requests : [],
  }
}
