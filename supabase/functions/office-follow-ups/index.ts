import { createClient } from 'npm:@supabase/supabase-js@2.57.4'

const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (data: unknown, code = 200) => new Response(JSON.stringify(data), { status: code, headers })
const id = (value: unknown) => String(value || '').trim()
const max = (value: unknown, length: number) => id(value).slice(0, length)
const day = (value: unknown) => { const text = id(value); if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text + 'T12:00:00Z')) || new Date(text + 'T12:00:00Z').toISOString().slice(0, 10) !== text) throw new Error('Informe uma data de conferência válida.'); return text }
const actorCanSee = (row: any, membership: any, workspace: any) => {
  const owner = id(workspace.owner_user_id) === id(membership.user_id)
  if (membership.role !== 'admin' && id(row.responsible_user_id) !== id(membership.user_id)) return false
  if (membership.permissions?.access_v2 === true && !owner) {
    const allowed = new Set((membership.permissions.client_ids || []).map(id))
    if (row.client_id && !allowed.has(id(row.client_id))) return false
  }
  return true
}
const actorCanEdit = (row: any, membership: any, workspace: any) => actorCanSee(row, membership, workspace)
const publicRow = (row: any) => ({ id: row.id, clientId: row.client_id, sourceType: row.source_type, sourceId: row.source_id, title: row.title, checkDate: row.check_date, protocol: row.protocol, consultationUrl: row.consultation_url, description: row.description, responsibleUserId: row.responsible_user_id, createdBy: row.created_by, status: row.status, history: row.history || [], confirmedAt: row.confirmed_at, createdAt: row.created_at, updatedAt: row.updated_at })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return json({ message: 'Método não permitido.' }, 405)
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    if (!supabaseUrl || !secret) throw new Error('Serviço indisponível.')
    const service = createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } })
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
    if (!token) return json({ message: 'Entre novamente para acessar os acompanhamentos.' }, 401)
    const { data: auth, error: authError } = await service.auth.getUser(token)
    if (authError || !auth?.user || auth.user.is_anonymous === true || auth.user.app_metadata?.portal_only === true) return json({ message: 'Sessão inválida.' }, 401)
    const body = await req.json().catch(() => ({}))
    const workspaceId = id(body.workspace_id)
    if (!workspaceId) return json({ message: 'Escritório não identificado.' }, 400)
    const { data: membership, error: memberError } = await service.from('office_members').select('user_id,role,status,permissions').eq('workspace_id', workspaceId).eq('user_id', auth.user.id).eq('status', 'active').maybeSingle()
    if (memberError || !membership || membership.role === 'partner') return json({ message: 'Acesso não autorizado.' }, 403)
    const { data: workspace, error: workspaceError } = await service.from('office_workspaces').select('id,owner_user_id').eq('id', workspaceId).single()
    if (workspaceError || !workspace) return json({ message: 'Escritório não encontrado.' }, 404)
    const action = id(body.action || 'list')
    const table = service.from('med_result_followups')
    if (action === 'list') {
      const [{ data: rows, error }, { data: team }] = await Promise.all([
        table.select('*').eq('workspace_id', workspaceId).order('check_date', { ascending: true }).limit(1500),
        service.from('office_members').select('user_id,display_name,role,permissions').eq('workspace_id', workspaceId).eq('status', 'active').neq('role', 'partner'),
      ])
      if (error) throw error
      const filtered = (rows || []).filter(row => actorCanSee(row, membership, workspace)).map(publicRow)
      const members = (team || []).filter(member => member.user_id && (membership.role === 'admin' || id(member.user_id) === id(auth.user.id))).map(member => ({ id: member.user_id, name: member.display_name || 'Usuário' }))
      return json({ records: filtered, members })
    }
    const recordId = id(body.id)
    if (action === 'create' || action === 'update') {
      const sourceType = ['manual','process','task'].includes(id(body.sourceType)) ? id(body.sourceType) : 'manual'
      const sourceId = sourceType === 'manual' ? '' : max(body.sourceId, 160)
      if (sourceType !== 'manual' && !sourceId) throw new Error('Informe o trabalho de origem.')
      const title = max(body.title, 240)
      if (!title) throw new Error('Informe o assunto do acompanhamento.')
      const checkDate = day(body.checkDate)
      const responsible = id(body.responsibleUserId) || id(auth.user.id)
      const { data: assigned } = await service.from('office_members').select('user_id,role,status').eq('workspace_id', workspaceId).eq('user_id', responsible).eq('status', 'active').neq('role', 'partner').maybeSingle()
      if (!assigned) throw new Error('O responsável precisa ser um usuário ativo do escritório.')
      let clientId = max(body.clientId, 160)
      if (sourceType !== 'manual') {
        const { data: snapshot, error: snapshotError } = await service.from('office_workspace_snapshots').select('payload').eq('workspace_id', workspaceId).single()
        if (snapshotError) throw snapshotError
        const collection = sourceType === 'process' ? snapshot.payload?.med_processos : snapshot.payload?.med_tarefas
        const source = (Array.isArray(collection) ? collection : []).find((item: any) => id(item.id) === sourceId)
        if (!source) throw new Error('O processo ou serviço vinculado não existe neste escritório.')
        clientId = id(source.clientId)
      }
      const owner = id(workspace.owner_user_id) === id(auth.user.id)
      if (membership.permissions?.access_v2 === true && !owner && clientId && !(membership.permissions.client_ids || []).map(id).includes(clientId)) throw new Error('Cliente fora da sua carteira autorizada.')
      const consultationUrl = max(body.consultationUrl, 1000)
      if (consultationUrl && !/^https:\/\/[^\s]+$/i.test(consultationUrl)) throw new Error('O link de consulta precisa começar com https://.')
      const fields = { title, check_date: checkDate, client_id: clientId, source_type: sourceType, source_id: sourceId, protocol: max(body.protocol, 240), consultation_url: consultationUrl, description: max(body.description, 4000), responsible_user_id: responsible, updated_at: new Date().toISOString() }
      if (action === 'create') {
        if (membership.role !== 'admin' && responsible !== id(auth.user.id)) throw new Error('Você só pode atribuir novos acompanhamentos a si mesmo.')
        const { data: created, error } = await table.insert({ ...fields, workspace_id: workspaceId, created_by: auth.user.id, status: 'active' }).select('*').single()
        if (error?.code === '23505') throw new Error('Este processo ou serviço já tem um acompanhamento ativo.')
        if (error) throw error
        return json({ record: publicRow(created) })
      }
      const { data: existing } = await table.select('*').eq('workspace_id', workspaceId).eq('id', recordId).maybeSingle()
      if (!existing || !actorCanEdit(existing, membership, workspace)) return json({ message: 'Acompanhamento não encontrado ou sem permissão.' }, 403)
      if (membership.role !== 'admin' && responsible !== id(auth.user.id)) throw new Error('Somente gestores podem transferir um acompanhamento para outra pessoa.')
      const { data: updated, error } = await table.update(fields).eq('workspace_id', workspaceId).eq('id', recordId).select('*').single()
      if (error?.code === '23505') throw new Error('Este processo ou serviço já tem um acompanhamento ativo.')
      if (error) throw error
      return json({ record: publicRow(updated) })
    }
    const { data: existing, error: findError } = await table.select('*').eq('workspace_id', workspaceId).eq('id', recordId).maybeSingle()
    if (findError) throw findError
    if (!existing || !actorCanEdit(existing, membership, workspace)) return json({ message: 'Acompanhamento não encontrado ou sem permissão.' }, 403)
    if (action === 'delete') {
      const { error } = await table.delete().eq('workspace_id', workspaceId).eq('id', recordId)
      if (error) throw error
      return json({ ok: true })
    }
    const now = new Date().toISOString()
    let status = existing.status, checkDate = existing.check_date, confirmedAt = existing.confirmed_at
    const history = Array.isArray(existing.history) ? [...existing.history] : []
    if (action === 'defer') {
      if (status !== 'active') throw new Error('Reabra o acompanhamento antes de registrar uma nova consulta.')
      checkDate = day(body.checkDate)
      history.push({ at: now, by: auth.user.id, type: 'consultation', note: max(body.note, 1000), nextDate: checkDate })
    } else if (action === 'confirm') {
      if (status !== 'active') throw new Error('Este acompanhamento já está encerrado.')
      status = 'confirmed'; confirmedAt = now
      history.push({ at: now, by: auth.user.id, type: 'confirmed' })
    } else if (action === 'reopen') {
      if (status !== 'confirmed') throw new Error('Este acompanhamento já está ativo.')
      status = 'active'; confirmedAt = null; checkDate = day(body.checkDate || existing.check_date)
      history.push({ at: now, by: auth.user.id, type: 'reopened' })
    } else return json({ message: 'Ação desconhecida.' }, 400)
    const { data: updated, error } = await table.update({ status, check_date: checkDate, confirmed_at: confirmedAt, history: history.slice(-200), updated_at: now }).eq('workspace_id', workspaceId).eq('id', recordId).eq('updated_at', existing.updated_at).select('*').maybeSingle()
    if (error?.code === '23505') throw new Error('Este trabalho já tem outro acompanhamento ativo.')
    if (error) throw error
    if (!updated) throw new Error('O acompanhamento foi alterado por outra pessoa. Atualize e tente novamente.')
    return json({ record: publicRow(updated) })
  } catch (error) {
    console.error('office-follow-ups:', (error as Error)?.message || String(error))
    return json({ message: (error as Error)?.message || 'Não foi possível acessar os acompanhamentos.' }, 400)
  }
})