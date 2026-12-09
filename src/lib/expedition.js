// V13 — personal expedition. No timer and no changes to operational records.
const list = value => Array.isArray(value) ? value : []
const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const done = value => /^concluid[oa]$/.test(norm(value))
const qty = value => Math.max(0, Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : 0)
const index = (rows, key = 'id') => new Map(list(rows).filter(row => row?.[key] != null && String(row[key]) !== '').map(row => [String(row[key]), row]))
const keyOf = (...parts) => JSON.stringify(parts.map(String))
const titleOf = (row, fallback) => String(row?.titulo || row?.nome || row?.tipo || fallback)
export const expeditionOwner = access => {
  const id = String(access?.membership?.user_id || '')
  return id && access?.membership?.role === 'admin' && id === String(access?.workspace?.owner_user_id || '') ? id : ''
}
export const expeditionDay = (stamp = new Date()) => {
  const d = new Date(stamp)
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
export const expeditionRecords = (office, owner) => owner ? list(office?.ui?.meuExpedienteV13).filter(row => row?.owner === owner) : []
export const expeditionForDay = (office, owner, day) => expeditionRecords(office, owner).find(row => row.day === day) || null
function saveRecord(office, record) {
  if (!office.ui || typeof office.ui !== 'object' || Array.isArray(office.ui)) office.ui = {}
  const records = list(office.ui.meuExpedienteV13)
  office.ui.meuExpedienteV13 = [...records.filter(row => row.owner !== record.owner || row.day !== record.day), record]
}
export function startExpedition(office, owner, day, stamp, pending = 0, goals = []) {
  if (!owner || !day) return false
  const existing = expeditionForDay(office, owner, day)
  if (existing?.status === 'open') return false
  // Prior days are retained, without inventing a closing timestamp.
  for (const previous of expeditionRecords(office, owner)) {
    if (previous.day < day && previous.status === 'open') saveRecord(office, {...previous, status:'unclosed'})
  }
  saveRecord(office, existing ? {...existing, status:'open', closedAt:null, pendingAtClose:null} : {
    owner, day, status:'open', openedAt:stamp, closedAt:null, pendingAtOpen:pending,
    pendingAtClose:null, goals:list(goals), activity:[], manual:[]
  })
  return true
}
export function closeExpedition(office, owner, day, stamp, pending = 0) {
  const record = expeditionForDay(office, owner, day)
  if (record?.status !== 'open') return false
  saveRecord(office, {...record, status:'closed', closedAt:stamp, pendingAtClose:pending})
  return true
}
export function addExpeditionManual(office, owner, day, text, stamp) {
  const record = expeditionForDay(office, owner, day)
  const label = String(text || '').trim().slice(0, 240)
  if (record?.status !== 'open' || !label) return false
  saveRecord(office, {...record, manual:[...list(record.manual), {label, stamp}]})
  return true
}
export function removeExpeditionManual(office, owner, day, at) {
  const record = expeditionForDay(office, owner, day)
  if (record?.status !== 'open') return false
  saveRecord(office, {...record, manual:list(record.manual).filter((_, i) => i !== at)})
  return true
}
function completedSteps(row) { return list(row?.etapas).filter(step => step.ativa !== false && done(step.status)).length }
function completedSubs(row) { return list(row?.subtarefas).filter(step => step.concluida === true).length }
const flag = value => Number(Boolean(value))
export function expeditionChanges(before = {}, after = {}) {
  const changes = []
  const push = (kind, key, label, amount, unit = '', parentId = '') => {
    if (amount) changes.push({kind,key,label,amount,unit,parentId})
  }
  const clients = index([...list(after.clients), ...list(after.linkedCompanies)])
  const clientLabel = id => { const row = clients.get(String(id)); return row ? ' · ' + String(row.razao || row.nome || row.fantasia || 'Cliente') : '' }
  for (const [id, old] of index(before.tasks)) {
    const row = index(after.tasks).get(id)
    if (!row) continue
    const label = titleOf(row, 'Tarefa') + clientLabel(row.clientId)
    push('task', keyOf('task', id), label, flag(done(row.status))-flag(done(old.status)))
    push('subtask', keyOf('subtask', id), label, completedSubs(row)-completedSubs(old))
    if (old.quantitativo && row.quantitativo) push('quantity', keyOf('taskQuantity', id), label, qty(row.quantidadeConcluida)-qty(old.quantidadeConcluida), row.unidade || 'unidades')
  }
  for (const [id, old] of index(before.processes)) {
    const row = index(after.processes).get(id)
    if (!row) continue
    const label = titleOf(row, 'Processo') + clientLabel(row.clientId)
    push('process', keyOf('process', id), label, flag(done(row.status))-flag(done(old.status)))
    push('step', keyOf('step', id), label, completedSteps(row)-completedSteps(old))
  }
  for (const [id, old] of index(before.obligations)) {
    const row = index(after.obligations).get(id)
    if (!row) continue
    const links = index(row.clientes, 'clienteId')
    for (const [clientId, prev] of index(old.clientes, 'clienteId')) {
      const next = links.get(clientId)
      if (!next) continue
      const label = titleOf(row, 'Obrigação') + clientLabel(clientId)
      push('obligation', keyOf('obligation', id, clientId), label, flag(done(next.status))-flag(done(prev.status)))
      if (old.quantitativo && row.quantitativo) push('quantity', keyOf('obligationQuantity', id, clientId), label,
        qty(next.quantidadeConcluida)-qty(prev.quantidadeConcluida), row.unidade || 'unidades', id)
    }
  }
  return changes
}
export function recordExpeditionMutation(before, after, owner, stamp = new Date().toISOString()) {
  const day = expeditionDay(stamp)
  const record = expeditionForDay(before, owner, day)
  const current = expeditionForDay(after, owner, day)
  if (record?.status !== 'open' || current?.status !== 'open') return false
  const changes = expeditionChanges(before, after)
  if (!changes.length) return false
  const merged = new Map(list(current.activity).map(row => [row.key, row]))
  for (const change of changes) {
    const previous = merged.get(change.key)
    merged.set(change.key, {...change, amount:(previous?.amount || 0)+change.amount, stamp})
  }
  saveRecord(after, {...current, activity:[...merged.values()].filter(row => row.amount !== 0)})
  return true
}
export function expeditionSummary(record) {
  const totals = {task:0, subtask:0, process:0, step:0, obligation:0, manual:list(record?.manual).length}
  const rows = list(record?.activity).filter(row => row.amount > 0)
  for (const row of rows) if (Object.hasOwn(totals, row.kind) && row.kind !== 'manual') totals[row.kind] += row.amount
  return {totals, rows, quantities:rows.filter(row => row.kind === 'quantity')}
}
