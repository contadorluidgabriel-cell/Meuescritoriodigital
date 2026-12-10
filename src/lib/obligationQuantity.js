import { appendProductionHistory } from './obligationProductivity.js'
import { today } from './storage.js'
import {obligationLinkEntityType} from './entityUtils.js'
const ignored=link=>String(link?.status||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()==='nao se aplica'
export const validPeople=value=>value!==''&&value!=null&&Number.isSafeInteger(Number(value))&&Number(value)>=0
export const recordedPeople=link=>link?.quantidadeConcluida==null&&(link?.fechado||link?.status==='Concluída')?nonNegativeInteger(link.quantidadePessoas):Math.min(nonNegativeInteger(link.quantidadePessoas),nonNegativeInteger(link.quantidadeConcluida))
const nonNegativeInteger = value => Number.isFinite(Number(value))?Math.max(0, Math.trunc(Number(value))):0

export function usesQuantityControl(record = {}) {
  return Boolean(record.quantitativo)
}

export function normalizedQuantityUnit(record = {}) {
  return usesQuantityControl(record) ? 'Pessoas' : ''
}

export function normalizedObligationLinkQuantity(link = {}, quantitative = false) {
  if (!quantitative) {
    const next = { ...link }
    delete next.quantidadePessoas
    delete next.quantidadeConcluida
    delete next.fechado
    return next
  }
  const total = nonNegativeInteger(link.quantidadePessoas)
  const requestedDone = nonNegativeInteger(link.quantidadeConcluida)
  const done = link.quantidadeConcluida==null&&(link.fechado||link.status==='Concluída')?total:Math.min(total,requestedDone)
  if(ignored(link))return {...link,quantidadePessoas:total,quantidadeConcluida:done,fechado:false,status:'Não se aplica'}
  const closed = total>0&&done>=total
  return {
    ...link,
    quantidadePessoas: total,
    quantidadeConcluida: done,
    fechado: closed,
    status: closed ? 'Concluída' : link.status==='Aguardando cliente'?'Aguardando cliente':done > 0 ? 'Em andamento' : 'Pendente',
    ...(!closed&&link.concluidoEm?{concluidoEm:''}:{}),
  }
}

export function quantityValidationError(links = [], quantitative = false) {
  if (!quantitative) return ''
  if (!Array.isArray(links) || !links.length) return 'Selecione pelo menos uma empresa.'
  if (links.some(link => !ignored(link)&&(!validPeople(link.quantidadePessoas)||Number(link.quantidadePessoas)<1))) return 'Informe a quantidade de pessoas de cada empresa selecionada.'
  return ''
}

export function obligationQuantitySummary(obligation = {}) {
  const links = Array.isArray(obligation.clientes) ? obligation.clientes : []
  const applicable=links.filter(link=>!ignored(link))
  const totalPessoas = applicable.reduce((sum, link) => sum + nonNegativeInteger(link.quantidadePessoas), 0)
  const pessoasConcluidas = applicable.reduce((sum,link)=>sum+recordedPeople(link),0)
  const fechadas = applicable.filter(link=>nonNegativeInteger(link.quantidadePessoas)>0&&recordedPeople(link)>=nonNegativeInteger(link.quantidadePessoas)).length
  return {
    empresas: links.length,
    totalPessoas,
    pessoasConcluidas,
    pessoasPendentes: Math.max(0, totalPessoas - pessoasConcluidas),
    fechadas,
    pendentes: Math.max(0, applicable.length - fechadas),
    percentualFechamento: totalPessoas ? Math.round((pessoasConcluidas / totalPessoas) * 100) : (links.length ? Math.round((fechadas / links.length) * 100) : 0),
  }
}


export function updateObligationLinkQuantity(obligations = [], obligationId = '', clientId = '', completedPeople = 0, completedAt = today(), entityType = '') {
  const targetObligationId = String(obligationId || '')
  const targetClientId = String(clientId || '')
  if(!validPeople(completedPeople))return {changed:false,obligations,error:'Informe uma quantidade inteira válida.'}
  const candidates=(obligations||[]).filter(o=>String(o.id)===targetObligationId).flatMap(o=>(o.clientes||[]).filter(l=>String(l.clienteId)===targetClientId&&(!entityType||obligationLinkEntityType(l)===entityType)))
  if(candidates.length!==1||ignored(candidates[0]))return {changed:false,obligations,error:'Vínculo não identificado, ambíguo ou não aplicável.'}
  const requested = nonNegativeInteger(completedPeople)
  let changed = false
  let updatedLink = null
  const next = (obligations || []).map(obligation => {
    if (String(obligation?.id || '') !== targetObligationId || !obligation.quantitativo) return obligation
    const links = (obligation.clientes || []).map(link => {
      if (String(link?.clienteId || '') !== targetClientId || (entityType&&obligationLinkEntityType(link)!==entityType)) return link
      const total = nonNegativeInteger(link.quantidadePessoas)
      if (!total) return link
      const done = Math.min(total, requested)
      const closed = done >= total
      updatedLink = {
        ...link,
        quantidadeConcluida: done,
        historicoProducao: appendProductionHistory(link, recordedPeople(link), done, completedAt),
        fechado: closed,
        status: closed ? 'Concluída' : link.status==='Aguardando cliente'?'Aguardando cliente':done > 0 ? 'Em andamento' : 'Pendente',
        concluidoEm: closed ? (link.concluidoEm || completedAt) : '',
      }
      changed = true
      return updatedLink
    })
    return changed ? { ...obligation, clientes: links } : obligation
  })
  if (!changed) return { changed: false, obligations, error: 'Não foi possível atualizar a quantidade desta obrigação.' }
  return { changed: true, obligations: next, link: updatedLink }
}
