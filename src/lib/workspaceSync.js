import { supabase } from './supabase.js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase.js'
import { deepEqual } from './deepEqual.js'
import {assertIdentity,assertTenant,scopedPreference,rememberScopedPreference} from './tenantSecurity.js'

export const ACTIVE_WORKSPACE_KEY = 'med_active_workspace_id'
const arrayNames = new Set(['clients','linkedCompanies','partners','tasks','taskTemplates','processes','obligations','processModels','finance','financeAccounts','financePayables','financeMovements','financeCategories','financeRecurrences','financeClosings','financeCollectionEvents','departments','history'])
const officeNames = ['clients','linkedCompanies','partners','tasks','taskTemplates','processes','obligations','processModels','finance','financeAccounts','financePayables','financeMovements','financeCategories','financeRecurrences','financeClosings','financeCollectionEvents','financeConfig','settings','departments','ui','history','meta','lastBackup']
const clone = value => value == null ? value : structuredClone(value)
const recordKey = (name, record = {}) => name === 'departments' ? String(record.name || '') : name === 'financeClosings' ? String(record.competencia || record.id || '') : String(record.id || '')
const same = deepEqual

function edgeFunctionMessageFromBody(body) {
  if (body == null) return ''
  if (typeof body === 'string') {
    const text = body.trim()
    if (!text) return ''
    try { return edgeFunctionMessageFromBody(JSON.parse(text)) || '' } catch { return text.startsWith('<') ? '' : text }
  }
  if (typeof body === 'object') {
    for (const key of ['message', 'error_description', 'error']) {
      const value = body?.[key]
      if (typeof value === 'string' && value.trim()) return value.trim()
    }
  }
  return ''
}

function parseEdgeFunctionBody(text = '') {
  const value = String(text || '').trim()
  if (!value) return null
  try { return JSON.parse(value) } catch { return value }
}

export async function invokeEdgeJson(functionName, {
  body = {},
  token = '',
  fallback = 'Falha ao executar a operação.',
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!functionName) throw new Error(fallback)
  if (!token) throw new Error('Sua sessão expirou. Entre novamente.')
  if (typeof fetchImpl !== 'function') throw new Error(fallback)

  let response
  try {
    response = await fetchImpl(`${SUPABASE_URL}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body || {}),
    })
  } catch (error) {
    const message = String(error?.message || '').trim()
    throw new Error(message || fallback)
  }

  const text = await response.text().catch(() => '')
  const data = parseEdgeFunctionBody(text)
  if (!response.ok) throw Object.assign(new Error(edgeFunctionMessageFromBody(data) || fallback),{status:response.status,code:data?.error})
  if (data && typeof data === 'object' && data.error) throw new Error(edgeFunctionMessageFromBody(data) || fallback)
  return data
}

async function invoke(action, body = {}, expectedUser = '') {
  const { data: sessionData } = await supabase.auth.getSession()
  assertIdentity(expectedUser,sessionData.session)
  const token = sessionData.session?.access_token
  if (!token) throw Object.assign(new Error('Sua sessão expirou. Entre novamente.'),{status:401})
  return invokeEdgeJson('office-workspace-web', {
    body: { action, ...body },
    token,
    fallback: 'Falha ao acessar o escritório.',
  })
}

export function preferredWorkspaceId(userId='') { return scopedPreference(localStorage,userId) }
export function rememberWorkspace(workspaceId = '') { if (workspaceId) localStorage.setItem(ACTIVE_WORKSPACE_KEY, String(workspaceId)) }
export async function loadWorkspace(workspaceId = '',userId='') { const data = await invoke('load', { workspace_id: workspaceId || preferredWorkspaceId(userId) },userId); if(userId){assertTenant(userId,workspaceId,data);rememberScopedPreference(localStorage,userId,data.workspace.id)} else if(data?.workspace?.id)rememberWorkspace(data.workspace.id); return data }
export async function saveWorkspace(workspaceId, patch,userId='') { if(!workspaceId)throw Error('Escritório não identificado.'); const data = await invoke('save', { workspace_id: workspaceId, patch },userId); if(userId)assertTenant(userId,workspaceId,data); return data }
export async function loadWorkspaceContext(workspaceId = '') { const data = await invoke('context', { workspace_id: workspaceId || preferredWorkspaceId() }); if (data?.workspace?.id) rememberWorkspace(data.workspace.id); return data }
export const listWorkspaceMembers = workspaceId => invoke('members', { workspace_id: workspaceId })
export const listWorkspaceAssignees = workspaceId => invoke('assignees', { workspace_id: workspaceId })
export const inviteWorkspaceMember = (workspaceId, values) => invoke('invite', { workspace_id: workspaceId, ...values })
export const updateWorkspaceMember = (workspaceId, values) => invoke('update_member', { workspace_id: workspaceId, ...values })
export const removeWorkspaceMember = (workspaceId, memberId) => invoke('remove_member', { workspace_id: workspaceId, member_id: memberId })
export async function deleteWorkspaceUser(workspaceId, memberId, confirmation) {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Sua sessão expirou. Entre novamente.')
  return invokeEdgeJson('office-user-admin', {
    body: { action: 'delete_user', workspace_id: workspaceId, member_id: memberId, confirmation },
    token,
    fallback: 'Falha ao excluir o usuário.',
  })
}
export const loadWorkspaceAudit = workspaceId => invoke('audit', { workspace_id: workspaceId })
export function roleLabel(role = '') { if (role === 'admin') return 'Administrador'; if (role === 'partner') return 'Parceiro'; return 'Colaborador' }
export function isAdminAccess(access = {}) { return access?.membership?.role === 'admin' }
export function isPartnerAccess(access = {}) { return access?.membership?.role === 'partner' }

function membershipOf(access = {}) { return access?.membership || access || {} }
function ownerIdOf(access = {}) { return String(access?.workspace?.owner_user_id || membershipOf(access)?.workspace?.owner_user_id || '') }
function isOwnerAccess(access = {}) {
  const membership = membershipOf(access)
  return Boolean(ownerIdOf(access) && membership.user_id && ownerIdOf(access) === String(membership.user_id))
}
function isInternalV2Access(access = {}) {
  const membership = membershipOf(access)
  return (membership.role === 'admin' || membership.role === 'collaborator') && membership.permissions?.access_v2 === true && !isOwnerAccess(access)
}

export function hasAnyFinanceAccess(access = {}) {
  const membership = membershipOf(access)
  const role = membership.role || ''
  if (isOwnerAccess(access) || role === 'partner') return true
  if (role === 'admin' && !isInternalV2Access(access)) return true
  const p = membership.permissions || {}
  return Boolean(p.finance_receivables ?? p.finance) || Boolean(p.finance_payables) || Boolean(p.finance_cash) || Boolean(p.finance_reports)
}

function allowedNames(access = {}) {
  const membership = membershipOf(access)
  const role = membership.role || 'collaborator'
  const permissions = membership.permissions || {}
  const v2 = isInternalV2Access(access)

  if (isOwnerAccess(access) || (role === 'admin' && !v2)) return new Set(officeNames)
  if (role === 'partner') return new Set(['tasks','processes','obligations'])

  const result = new Set(['history'])
  if (permissions.tasks === true || (!v2 && permissions.tasks !== false)) {
    result.add('tasks')
    if (!v2 || role === 'admin') result.add('taskTemplates')
  }
  if (permissions.processes === true || (!v2 && permissions.processes !== false)) {
    result.add('processes')
    if (!v2 || role === 'admin') result.add('processModels')
  }
  if (permissions.obligations === true || (!v2 && permissions.obligations !== false)) result.add('obligations')
  if (permissions.clients && permissions.manage_clients) { result.add('clients'); result.add('linkedCompanies') }

  const canEditFinance = v2
    ? Boolean(permissions.finance_receivables || permissions.finance_payables || permissions.finance_cash)
    : Boolean(permissions.finance_edit)
  const receivables = Boolean(permissions.finance_receivables ?? permissions.finance)
  if (receivables && canEditFinance) { result.add('finance'); result.add('financeCollectionEvents') }
  if (permissions.finance_payables && canEditFinance) result.add('financePayables')
  if (permissions.finance_cash && canEditFinance) { result.add('financeAccounts'); result.add('financeMovements') }
  if (v2 && role === 'admin' && (receivables || permissions.finance_payables || permissions.finance_cash || permissions.finance_reports)) result.add('financeCategories')
  return result
}

function arrayPatch(name, before = [], after = []) {
  const beforeMap = new Map((Array.isArray(before) ? before : []).map(item => [recordKey(name, item), item]).filter(([key]) => key))
  const afterMap = new Map((Array.isArray(after) ? after : []).map(item => [recordKey(name, item), item]).filter(([key]) => key))
  const upserts = [], deletes = []
  for (const [key, item] of afterMap) { const previous = beforeMap.get(key); if (!previous || !same(previous, item)) upserts.push(clone(item)) }
  for (const key of beforeMap.keys()) if (!afterMap.has(key)) deletes.push(key)
  return upserts.length || deletes.length ? { upserts, deletes } : null
}

export function buildOfficePatch(before = {}, after = {}, access = {}) {
  const allowed = allowedNames(access), patch = {}
  for (const name of officeNames) {
    if (!allowed.has(name)) continue
    if (arrayNames.has(name)) { const change = arrayPatch(name, before[name], after[name]); if (change) patch[name] = change }
    else if (!same(before[name], after[name])) patch[name] = { replace: clone(after[name]) }
  }
  return patch
}

export function hasOfficePatch(patch = {}) { return Object.keys(patch || {}).length > 0 }
