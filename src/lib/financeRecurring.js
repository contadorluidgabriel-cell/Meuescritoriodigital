import { monthlyFeeForCompetence, rescaleShared } from './financeEditing.js'
import { normalizedSharedClientFields, SETTLEMENT_PENDING } from './sharedWork.js'

const clientName = client => client?.razao || client?.nome || client?.fantasia || 'Cliente'

export function buildMissingRecurringCharges({ clients = [], finance = [], competence = '', clientId = '', makeId } = {}) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(competence || ''))
  if (!match) return []

  const year = Number(match[1])
  const month = Number(match[2])
  if (!year || month < 1 || month > 12) return []

  const existing = new Set(
    finance
      .filter(charge => (charge?.origem === 'recorrente' || charge?.origem === 'recorrencia_financeira' && charge?.categoriaId === 'rec-honorarios') && charge?.competencia === competence)
      .map(charge => String(charge?.clienteId || '')),
  )

  return clients
    .filter(client => {
      const id = String(client?.id || '')
      const monthlyValue = monthlyFeeForCompetence(client, competence)
      const eligible = id
        && client?.status !== 'Inativo'
        && client?.relacionamento === 'Recorrente'
        && (!client.dataEntrada || String(client.dataEntrada).slice(0,7)<=competence)
        && (!client.dataSaida || String(client.dataSaida).slice(0,7)>=competence)
        && monthlyValue > 0
        && (!clientId || id === String(clientId))
        && !existing.has(id)
      if (eligible) existing.add(id)
      return eligible
    })
    .map(client => {
      const requestedDay = Math.max(1, Math.trunc(Number(client?.vencimento) || 10))
      const lastDay = new Date(year, month, 0).getDate()
      const dueDay = Math.min(requestedDay, lastDay)
      const monthlyValue = monthlyFeeForCompetence(client, competence)
      const base = {
        id: typeof makeId === 'function' ? makeId() : `fin-${competence}-${client.id}`,
        clienteId: String(client.id),
        cliente: clientName(client),
        descricao: 'Honorários contábeis',
        competencia: competence,
        vencimento: `${competence}-${String(dueDay).padStart(2, '0')}`,
        valor: monthlyValue,
        status: 'Pendente',
        recebidoEm: '',
        origem: 'recorrente',
      }

      if (client?.perfilAtendimento !== 'Compartilhado') return base
      // The stored split describes the current monthly fee. A historical fee
      // must not inherit amounts that add up to the new fee after a price change.
      const currentFee = Number(client.mensalidade ?? client.honorario ?? 0)
      const current = normalizedSharedClientFields({ ...client, mensalidade: currentFee > 0 ? currentFee : monthlyValue })
      const shared = currentFee > 0 && Math.round(currentFee * 100) !== Math.round(monthlyValue * 100)
        ? rescaleShared({ ...current, compartilhado: true, valor: currentFee }, monthlyValue)
        : current
      return {
        ...base,
        compartilhado: true,
        parceiroIds: shared.parceiroIds,
        parceiroId: shared.parceiroId,
        compartilhadoRecebedor: shared.compartilhadoRecebedor,
        compartilhadoMinhaParte: shared.compartilhadoMinhaParte,
        compartilhadoPartesParceiros: shared.compartilhadoPartesParceiros,
        compartilhadoParceiroParte: shared.compartilhadoParceiroParte,
        compartilhadoAcertoStatus: SETTLEMENT_PENDING,
        compartilhadoAcertoEm: '',
        compartilhadoObservacao: '',
        compartilhadoPersonalizado: false,
      }
    })
}
