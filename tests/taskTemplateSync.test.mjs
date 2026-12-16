import test from 'node:test'
import assert from 'node:assert/strict'
import { applyTemplateContent, syncTemplateTasks } from '../src/lib/taskTemplateSync.js'
import { createTaskFromClientTemplate } from '../src/lib/clientServices.js'
import { appendNextRecurringTask } from '../src/lib/taskRecurrence.js'
import { buildOfficePatch } from '../src/lib/workspaceSync.js'
import { taskCompletionBlocker } from '../src/lib/taskProgress.js'

const model = { id: 'a', titulo: 'Folha', descricao: 'Anterior', departamento: 'DP', prioridade: 'Normal', subtarefas: ['Revisar', 'Emitir'] }
const next = { ...model, titulo: 'Folha mensal', descricao: 'Novo texto', departamento: 'Pessoal', prioridade: 'Alta', subtarefas: ['Revisar', 'Enviar'] }
const makeTask = (id, overrides = {}) => ({
  ...createTaskFromClientTemplate(model, { id: 'c', dataEntrada: '2026-06-01' }), id, ...overrides,
})
const owner = { workspace: { id: 'w', owner_user_id: 'u' }, membership: { status: 'active', role: 'admin', user_id: 'u' } }

test('só as abertas vinculadas mudam, no mesmo patch do modelo, sem exclusões', () => {
  const tasks = ['Pendente', 'Em andamento', 'Aguardando cliente', 'Concluída', 'Cancelada', 'Arquivada']
    .map((status, i) => makeTask(String(i), { status }))
  tasks.push(makeTask('other', { templateId: 'b' }), makeTask('legacy', { templateId: undefined }))
  const before = { tasks, taskTemplates: [model] }
  const after = { tasks: structuredClone(tasks), taskTemplates: [next] }
  assert.equal(syncTemplateTasks(after.tasks, model, next, { now: 'updated' }), 3)
  assert.deepEqual(after.tasks.slice(3), tasks.slice(3))
  for (const task of after.tasks.slice(0, 3)) {
    for (const key of ['titulo', 'descricao', 'departamento', 'prioridade']) assert.equal(task[key], next[key])
    assert.equal(task.status, tasks[Number(task.id)].status)
    assert.equal(task.updatedAt, 'updated')
  }
  const patch = buildOfficePatch(before, after, owner)
  assert.deepEqual(patch.tasks.upserts.map(t => t.id), ['0', '1', '2'])
  assert.deepEqual(patch.tasks.deletes, [])
  assert.deepEqual(patch.taskTemplates.upserts, [next])
  assert.equal(syncTemplateTasks(after.tasks, model, next), 0)
})

test('preserva ajustes individuais, calendário, comentários, responsáveis e progresso', () => {
  const task = makeTask('t', { titulo: 'Folha especial', prioridade: 'Urgente', descricao: '',
    status: 'Em andamento', responsavelUserId: 'u', competencia: '2026-06', recorrencia: 'monthly',
    quantidadeConcluida: 7, comentarios: [{ texto: 'Parcial' }], observacao: 'Anotação' })
  task.subtarefas[0].concluida = true
  task.subtarefas.push({ id: 'extra', titulo: 'Individual', concluida: false })
  const old = structuredClone(task)
  assert.equal(syncTemplateTasks([task], model, { ...next, diasPrazo: 10, recorrencia: 'daily' },
    { makeId: () => 'added', now: 'now' }), 1)
  assert.deepEqual(task, { ...old, departamento: 'Pessoal', updatedAt: 'now',
    subtarefas: [old.subtarefas[0], { id: 'added', titulo: 'Enviar', concluida: false }, old.subtarefas[2]] })
  assert.ok(taskCompletionBlocker(task))
})

test('subtarefas repetidas mantêm identidade e uma etapa concluída não é apagada', () => {
  const task = makeTask('t')
  task.subtarefas[0].concluida = true
  const completed = structuredClone(task.subtarefas[0])
  syncTemplateTasks([task], model, { ...model, subtarefas: ['Emitir', 'Emitir'] })
  assert.equal(new Set(task.subtarefas.map(step => step.id)).size, 3)
  assert.deepEqual(task.subtarefas[2], completed)
  assert.equal(task.subtarefas[1].concluida, false)
})

test('não recria etapas removidas pelo usuário nem adivinha vínculos por título', () => {
  const task = makeTask('t', { subtarefas: [] })
  const old = structuredClone(task)
  assert.equal(syncTemplateTasks([task], null, next), 0)
  assert.equal(syncTemplateTasks([task], model, { ...next, id: 'b' }), 0)
  assert.deepEqual(task, old)
  syncTemplateTasks([task], model, next)
  assert.deepEqual(task.subtarefas.map(item => item.titulo), ['Enviar'])
})

test('aplicação explícita a tarefa antiga preserva calendário e etapas já realizadas', () => {
  const task = makeTask('t', { templateId: '', prazo: '2026-11-30' })
  task.subtarefas[0].concluida = true
  const result = applyTemplateContent(task, next)
  assert.equal(result.templateId, next.id)
  assert.equal(result.titulo, next.titulo)
  assert.equal(result.prazo, task.prazo)
  assert.deepEqual(result.subtarefas[0], task.subtarefas[0])
  assert.equal(result.subtarefas.length, 3)
  assert.deepEqual(applyTemplateContent(result, next), result)
  assert.equal(task.templateId, '')
})

test('ocorrência seguinte herda o vínculo sem reescrever a concluída', () => {
  const source = makeTask('origin', { recorrencia: 'monthly', status: 'Concluída' })
  const tasks = appendNextRecurringTask([source], source, [{ id: 'c', status: 'Ativo' }])
  assert.equal(syncTemplateTasks(tasks, model, next), 1)
  assert.deepEqual(tasks[0], source)
  assert.equal(tasks[1].titulo, next.titulo)
  assert.equal(tasks[1].prazo, '2026-07-01')
})
