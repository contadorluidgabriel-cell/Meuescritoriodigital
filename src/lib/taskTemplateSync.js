import { isDone, uid } from './storage.js'
import { deepEqual } from './deepEqual.js'

const text = value => String(value ?? '').trim()
const title = item => text(item?.titulo ?? item?.nome ?? item)
const fields = { titulo: '', descricao: '', departamento: '', prioridade: 'Normal' }

export function isOpenTemplateTask(task, modelId) {
  return Boolean(text(modelId) && text(task?.templateId) === text(modelId) &&
    !isDone(task.status) && !/cancelad|arquivad|excluíd/i.test(text(task.status)))
}

// Match each occurrence once. A repeated title must never share an id or a checkmark.
function reconcileSteps(current, before, after, makeId) {
  const remaining = [...current]
  const previous = before.map(title)
  const result = []
  for (const name of after.map(title).filter(Boolean)) {
    const oldIndex = previous.indexOf(name)
    if (oldIndex >= 0) previous.splice(oldIndex, 1)
    const index = remaining.findIndex(item => title(item) === name)
    if (index >= 0) result.push(remaining.splice(index, 1)[0])
    else if (oldIndex < 0) result.push({ id: makeId('sub'), titulo: name, concluida: false })
    // A step deleted from the individual task stays deleted.
  }
  for (const item of remaining) {
    const index = previous.indexOf(title(item))
    if (index >= 0) previous.splice(index, 1)
    if (index < 0 || item.concluida) result.push(item)
  }
  return result
}

// Explicit application in the task editor retains existing work and the task's calendar.
export function applyTemplateContent(task, model, makeId = uid) {
  const next = { ...task, templateId: text(model.id) }
  for (const [key, fallback] of Object.entries(fields)) next[key] = text(model[key]) || fallback
  next.subtarefas = reconcileSteps(task.subtarefas || [], [], model.subtarefas || [], makeId)
  return next
}

export function syncTemplateTasks(tasks, before, after, { makeId = uid, now = new Date().toISOString() } = {}) {
  if (!before || !text(before.id) || text(before.id) !== text(after.id)) return 0
  let count = 0
  const oldSteps = before.subtarefas || []
  const newSteps = after.subtarefas || []
  const stepsChanged = !deepEqual(oldSteps.map(title), newSteps.map(title))
  for (const task of tasks) {
    if (!isOpenTemplateTask(task, before.id)) continue
    let changed = false
    for (const [key, fallback] of Object.entries(fields)) {
      const previous = text(before[key]) || fallback
      const next = text(after[key]) || fallback
      if (previous !== next && (text(task[key]) || fallback) === previous) {
        task[key] = next
        changed = true
      }
    }
    if (stepsChanged) {
      const current = task.subtarefas || []
      const steps = reconcileSteps(current, oldSteps, newSteps, makeId)
      if (!deepEqual(current, steps)) {
        task.subtarefas = steps
        changed = true
      }
    }
    if (changed) {
      task.updatedAt = now
      count++
    }
  }
  return count
}
