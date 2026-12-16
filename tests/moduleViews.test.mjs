import test from 'node:test'
import assert from 'node:assert/strict'
import { canManageRoutineModels, obligationViewOf, partnerViewOf, processViewOf, taskViewOf } from '../src/lib/moduleViews.js'

test('processos são classificados sem duplicar a base', () => {
  assert.equal(processViewOf({ status: 'Concluído', etapas: [] }), 'completed')
  assert.equal(processViewOf({
    status: 'Aguardando cliente',
    etapaAtual: 0,
    etapas: [{ id: 'e1', nome: 'Documentos', status: 'Aguardando cliente', responsavelTipo: 'cliente', ativa: true, ordem: 0 }],
  }), 'waiting')
  assert.equal(processViewOf({
    status: 'Em andamento',
    etapaAtual: 0,
    etapas: [{ id: 'e1', nome: 'Analisar', status: 'Em andamento', responsavelTipo: 'interno', ativa: true, ordem: 0 }],
  }), 'active')
})

test('tarefas usam apenas A Fazer e Concluidas', () => {
  assert.equal(taskViewOf({ status: 'Pendente', responsavelUserId: 'u1' }), 'todo')
  assert.equal(taskViewOf({ status: 'Em andamento', responsavelUserId: 'u2' }), 'todo')
  assert.equal(taskViewOf({ status: 'Aguardando cliente', responsavelUserId: 'u1' }), 'todo')
  assert.equal(taskViewOf({ status: 'Concluída', responsavelUserId: 'u1' }), 'completed')
})

test('obrigações usam o andamento agregado dos vínculos', () => {
  assert.equal(obligationViewOf({ clientes: [{ status: 'Pendente' }, { status: 'Pendente' }] }), 'pending')
  assert.equal(obligationViewOf({ clientes: [{ status: 'Em andamento' }, { status: 'Pendente' }] }), 'progress')
  assert.equal(obligationViewOf({ clientes: [{ status: 'Aguardando cliente' }] }), 'progress')
  assert.equal(obligationViewOf({ clientes: [{ status: 'Concluída' }, { status: 'Pendente' }] }), 'progress')
  assert.equal(obligationViewOf({ clientes: [{ status: 'Concluída' }, { status: 'Não se aplica' }] }), 'completed')
})

test('parceiros ativos e inativos continuam na mesma coleção', () => {
  assert.equal(partnerViewOf({ status: 'Ativo' }), 'active')
  assert.equal(partnerViewOf({ status: 'Inativo' }), 'inactive')
  assert.equal(partnerViewOf({}), 'active')
})

test('modelos de rotinas exigem vínculo administrativo ativo e a permissão da rotina', () => {
  const workspace = { id: 'office', owner_user_id: 'owner' }
  const membership = { user_id: 'owner', role: 'admin', status: 'active' }
  const can = (changes, key) => canManageRoutineModels({ workspace, membership: { ...membership, ...changes } }, key)
  for (const key of ['tasks', 'processes']) {
    assert.equal(can({}, key), true)
    assert.equal(can({ permissions: { [key]: false } }, key), false)
    assert.equal(can({ status: 'inactive' }, key), false)
    assert.equal(can({ user_id: 'other' }, key), false)
    assert.equal(canManageRoutineModels(undefined, key), false)
    assert.equal(canManageRoutineModels({ membership }, key), false)
    for (const role of ['collaborator', 'partner', 'pending']) {
      for (const access_v2 of [false, true]) {
        assert.equal(can({ user_id: 'other', role, permissions: { access_v2, tasks: true, processes: true } }, key), false)
      }
    }
  }
  const scoped = { user_id: 'other', permissions: { access_v2: true, processes: true } }
  assert.equal(can(scoped, 'processes'), true)
  assert.equal(can(scoped, 'tasks'), false)
  assert.equal(can(scoped, 'modelos-mensagens'), false)
})
