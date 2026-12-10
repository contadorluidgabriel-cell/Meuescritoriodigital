import { today } from './storage.js'
const integer = value => Number.isFinite(Number(value)) ? Math.max(0,Math.trunc(Number(value))) : 0
const ignored=link=>String(link?.status||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()==='nao se aplica'
const legacyClosed=link=>link?.quantidadeConcluida==null && (link?.fechado||link?.status==='Concluída')
export function signedProductionOn(link={},day=''){return (Array.isArray(link.historicoProducao)?link.historicoProducao:[]).filter(r=>isoDay(r?.data)===isoDay(day)).reduce((sum,r)=>sum+(Number.isFinite(Number(r?.quantidade))?Math.trunc(Number(r.quantidade)):0),0)}
const isoDay = value => String(value || '').slice(0, 10)

function parseDay(value) {
  const day = isoDay(value)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const date = new Date(day + 'T12:00:00')
  return Number.isNaN(date.getTime()) || formatIso(date)!==day ? null : date
}

function formatIso(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function calendarDaysInclusive(from, to) {
  const start = parseDay(from)
  const end = parseDay(to)
  if (!start || !end || start > end) return 0
  const diff = Math.round((Date.UTC(end.getFullYear(),end.getMonth(),end.getDate()) - Date.UTC(start.getFullYear(),start.getMonth(),start.getDate())) / 86400000)
  return diff + 1
}

// Mantidos por compatibilidade com chamadas antigas; o ritmo produtivo usa dias corridos.
export function isBusinessDay(value) {
  return Boolean(value instanceof Date ? !Number.isNaN(value.getTime()) : parseDay(value))
}

export function businessDaysInclusive(from, to) {
  return calendarDaysInclusive(from, to)
}

export function productionDoneOn(link = {}, day = '') {
  const target = isoDay(day)
  return Math.max(0,signedProductionOn(link,target))
}

export function addCalendarDays(from, amount = 0) {
  const start = parseDay(from)
  const total = Math.max(0, Math.trunc(Number(amount) || 0))
  if (!start) return ''
  const cursor = new Date(start)
  cursor.setDate(cursor.getDate() + total)
  return formatIso(cursor)
}

export function addBusinessDays(from, amount = 0) {
  return addCalendarDays(from, amount)
}

function historyPace(link = {}, day = '') {
  const currentDay = isoDay(day)
  const history = (Array.isArray(link.historicoProducao) ? link.historicoProducao : [])
    .filter(item => isoDay(item?.data) && isoDay(item.data) <= currentDay)
    .sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')))
  if (!history.length) return { historyDays: 0, elapsedDays: 0, produced: 0, averagePerDay: 0, firstProductionDay: '' }

  const firstProductionDay = isoDay(history[0].data)
  const produced = Math.max(0, Math.round(history.reduce((sum, item) => sum + Number(item?.quantidade || 0), 0)))
  const elapsedDays = Math.max(1, calendarDaysInclusive(firstProductionDay, currentDay))
  return {
    historyDays: history.length,
    elapsedDays,
    produced,
    averagePerDay: produced > 0 ? Math.round(produced / elapsedDays) : 0,
    firstProductionDay,
  }
}

export function linkProductivity(link = {}, due = '', day = today()) {
  const total = ignored(link)?0:integer(link.quantidadePessoas)
  const completed = legacyClosed(link)?total:Math.min(total, integer(link.quantidadeConcluida))
  const pending = Math.max(0, total - completed)
  const rawDue=isoDay(due || link.vencimento)
  const dueDay=parseDay(rawDue)?rawDue:''
  const currentDay = isoDay(day)
  const doneToday = ignored(link)?0:productionDoneOn(link, currentDay)
  const pendingAtStart=Math.max(0,Math.min(total,pending+signedProductionOn(link,currentDay)))
  const pace = historyPace(link, currentDay)

  if (!total) return {
    total, completed, pending, due: dueDay, daysRemaining: 0, requiredPerDay: 0,
    todayTarget: 0, dailyGoal: 0, goalIsCustom: false, goalBelowRequired: false,
    suggestedDailyGoal: 0, doneToday, remainingToday: 0, todayAvailable: true,
    overdue: false, completedAll: false, averagePerDay: pace.averagePerDay,
    projectedFinish: '', projectedDays: 0, paceStatus: 'sem-dados',
  }

  const completedAll = pending === 0
  const overdue = Boolean(dueDay && currentDay > dueDay && !completedAll)
  const daysRemaining = dueDay && currentDay <= dueDay ? calendarDaysInclusive(currentDay, dueDay) : 0

  // Ritmo vivo: sempre divide o saldo atual pelos dias corridos restantes.
  // Se o usuário avança mais hoje, o ritmo cai imediatamente; se avança menos, sobe.
  const requiredPerDay = completedAll
    ? 0
    : daysRemaining > 0
      ? Math.ceil(pending / daysRemaining)
      : pending
  // A meta personalizada não substitui o ritmo necessário recalculado pelo prazo.
  const savedDailyGoal = integer(link.metaDiariaPersonalizada)
  // The daily target uses the opening balance; the live pace uses the remaining balance.
  const suggestedDailyGoal=daysRemaining>0?Math.ceil(pendingAtStart/daysRemaining):pendingAtStart
  const dailyGoal=Math.min(pendingAtStart,savedDailyGoal>0?savedDailyGoal:suggestedDailyGoal)
  const goalIsCustom = savedDailyGoal > 0
  const goalBelowRequired = !completedAll && goalIsCustom && dailyGoal < requiredPerDay

  const averagePerDay = pace.averagePerDay
  const projectedDays = completedAll ? 0 : averagePerDay > 0 ? Math.ceil(pending / averagePerDay) : 0
  const projectedFinish = projectedDays > 0 ? addCalendarDays(currentDay, projectedDays) : ''

  let paceStatus = 'sem-dados'
  if (completedAll) paceStatus = 'concluida'
  else if (overdue) paceStatus = 'atrasada'
  else if (averagePerDay > 0) {
    const ratio = averagePerDay / Math.max(1, requiredPerDay)
    paceStatus = ratio >= 1.1 ? 'adiantada' : ratio >= 0.9 ? 'no-ritmo' : ratio >= 0.7 ? 'atencao' : 'abaixo'
  }

  return {
    total,
    completed,
    pending,
    due: dueDay,
    daysRemaining,
    requiredPerDay,
    todayTarget: dailyGoal,
    dailyGoal,
    goalIsCustom,
    goalBelowRequired,
    suggestedDailyGoal,
    doneToday,
    remainingToday: Math.min(pending,Math.max(0,dailyGoal - signedProductionOn(link,currentDay))),
    todayAvailable: true,
    overdue,
    completedAll,
    averagePerDay,
    projectedFinish,
    projectedDays,
    paceStatus,
    historyDays: pace.historyDays,
    elapsedDays: pace.elapsedDays,
  }
}

export function obligationProductivity(obligation = {}, day = today()) {
  const links = Array.isArray(obligation.clientes) ? obligation.clientes : []
  const rows = links.filter(link=>!ignored(link)&&integer(link.quantidadePessoas)>0).map(link => linkProductivity(link, link.vencimento || obligation.vencimento || '', day))
  const active = rows.filter(row => !row.completedAll)
  const total = rows.reduce((sum, row) => sum + row.total, 0)
  const completed = rows.reduce((sum, row) => sum + row.completed, 0)
  const pending = rows.reduce((sum, row) => sum + row.pending, 0)
  const doneToday = rows.reduce((sum, row) => sum + row.doneToday, 0)
  const requiredToday = active.reduce((sum, row) => sum + row.requiredPerDay, 0)
  const dailyGoalToday = rows.reduce((sum, row) => sum + row.dailyGoal, 0)
  const goalBelowRequired = active.some(row => row.goalBelowRequired)
  const nextRequiredPerDay = requiredToday
  const remainingToday = active.reduce((sum, row) => sum + row.remainingToday, 0)
  const dueDays = active.map(row => row.due).filter(Boolean)
  const sameDue = dueDays.length > 0 && new Set(dueDays).size === 1
  const daysRemaining = sameDue && active.every(row=>row.due) ? active[0]?.daysRemaining || 0 : null
  return {
    total,
    completed,
    pending,
    doneToday,
    requiredToday,
    dailyGoalToday,
    goalBelowRequired,
    nextRequiredPerDay,
    remainingToday,
    daysRemaining,
    due: sameDue ? dueDays[0] : '',
    mixedDue: dueDays.length > 1 && !sameDue,
    overdue: active.some(row => row.overdue),
    completedAll: pending === 0 && total > 0,
  }
}

export function appendProductionHistory(link = {}, previousCompleted = 0, nextCompleted = 0, day = today()) {
  const previous = integer(previousCompleted)
  const next = integer(nextCompleted)
  const delta = next - previous
  if (!delta) return Array.isArray(link.historicoProducao) ? link.historicoProducao : []
  const target = isoDay(day)
  const history = Array.isArray(link.historicoProducao) ? link.historicoProducao.map(item => ({ ...item })) : []
  const index = history.findIndex(item => isoDay(item?.data) === target)
  if (index >= 0) {
    history[index] = {
      ...history[index],
      data: target,
      quantidade: Number(history[index].quantidade || 0) + delta,
      totalApos: next,
    }
  } else {
    history.push({ data: target, quantidade: delta, totalApos: next })
  }
  return history.sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')))
}

export function productionHistorySummary(link = {}) {
  const history = Array.isArray(link.historicoProducao) ? link.historicoProducao : []
  const positiveDays = history.filter(item => Number(item.quantidade || 0) > 0)
  const grossProduced = positiveDays.reduce((sum, item) => sum + Number(item.quantidade || 0), 0)
  const produced=history.reduce((sum,item)=>sum+(Number.isFinite(Number(item.quantidade))?Number(item.quantidade):0),0)
  return {
    days: positiveDays.length,
    produced,
    grossProduced,
    corrections:produced-grossProduced,
    averagePerProductionDay: positiveDays.length ? Math.round(produced / positiveDays.length) : 0,
  }
}
