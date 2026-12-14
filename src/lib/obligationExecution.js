import { deepEqual } from './deepEqual.js'
import { today } from './storage.js'
import { obligationLinkEntityType } from './entityUtils.js'
import { updateObligationLinkQuantity, validPeople, recordedPeople } from './obligationQuantity.js'

const normalized = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
const settled = status => normalized(status) === 'concluida' || normalized(status) === 'nao se aplica'

export function completeObligationLink(obligations = [], obligationId = '', clientId = '', completedAt = today(), entityType = '') {
  const targetObligationId = String(obligationId || '')
  const targetClientId = String(clientId || '')
  if (!targetObligationId || !targetClientId) return { changed: false, obligations, error: 'CNPJ pendente não identificado.' }

  const matches = (obligations || []).filter(o => String(o.id) === targetObligationId)
  if (matches.length !== 1) return {changed:false,obligations,error:'Obrigação não identificada ou ambígua.'}
  const target = matches[0]
  const candidates=(target?.clientes||[]).filter(l=>String(l.clienteId)===targetClientId&&(!entityType||obligationLinkEntityType(l)===entityType))
  if(candidates.length!==1)return {changed:false,obligations,error:'Vínculo não identificado ou ambíguo.'}
  if(target?.quantitativo){
    const link=candidates[0]
    if(!link||settled(link.status)||!validPeople(link.quantidadePessoas)||Number(link.quantidadePessoas)<=0)return {changed:false,obligations,error:'Obrigação quantitativa indisponível.'}
    // Não inventar produção: o usuário deve lançar a quantidade executada antes de concluir.
    if(!validPeople(link.quantidadeConcluida)||recordedPeople(link)<Number(link.quantidadePessoas))return {changed:false,obligations,error:'Informe a produção restante antes de concluir a obrigação.'}
    return updateObligationLinkQuantity(obligations,obligationId,clientId,link.quantidadePessoas,completedAt,entityType)
  }
  let changed = false
  let completedLink = null
  const next = (Array.isArray(obligations) ? obligations : []).map(obligation => {
    if (String(obligation?.id || '') !== targetObligationId) return obligation
    const links = (Array.isArray(obligation.clientes) ? obligation.clientes : []).map(link => {
      if (changed || String(link?.clienteId || '') !== targetClientId || (entityType&&obligationLinkEntityType(link)!==entityType) || settled(link?.status)) return link
      changed = true
      completedLink = { ...link, status: 'Concluída', concluidoEm: completedAt || today() }
      return completedLink
    })
    return changed ? { ...obligation, clientes: links } : obligation
  })

  if (!changed) return { changed: false, obligations, error: 'Este CNPJ já foi concluído ou não está mais pendente.' }
  return { changed: true, obligations: next, link: completedLink }
}

/** Merge only edited links. Never overwrite changes to a different company or a stale edited link. */
export function mergeObligationDetails(original = [], edited = [], latest = [], keyOf = row => obligationLinkEntityType(row)+'|'+String(row.clienteId)) {
  const index = rows => new Map(rows.map(row => [keyOf(row), row]))
  const base = index(original), proposed = index(edited), current = index(latest)
  const conflict = {ok:false, rows:latest}
  if (base.size !== original.length || proposed.size !== edited.length || current.size !== latest.length || base.size !== proposed.size || [...base.keys()].some(key => !proposed.has(key))) return conflict
  const changes = new Map()
  for (const [key, row] of proposed) {
    if (deepEqual(base.get(key), row)) continue
    if (!current.has(key) || !deepEqual(base.get(key), current.get(key))) return conflict
    changes.set(key,row)
  }
  return {ok:true, rows:latest.map(row => changes.get(keyOf(row)) || row)}
}
