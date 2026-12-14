import { effectiveChargeStatus, paymentSummary, chargePayments } from './financePro.js'

import { rescaleShared, settledPrincipal } from './financeEditing.js'
const money = value => Number.isFinite(Number(value))?Math.round(Math.max(0,Number(value))*100)/100:0
const cents=value=>Math.round(money(value)*100)
export function validProcessDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+'T12:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value}
export const validProcessMoney=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0&&Number.isSafeInteger(Math.round(Number(value)*100))
const principalPaid=charge=>settledPrincipal(charge)
const normalize = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

export function processIsCancelled(process = {}) {
  return normalize(process.status) === 'cancelado'
}

export function processIsClosed(process = {}) {
  const status = normalize(process.status)
  return status === 'cancelado' || status === 'concluido' || status === 'concluida'
}

export function processCancellationSummary(process = {}, finance = []) {
  const contracted = money(process.financeiroValor)
  const due = processIsCancelled(process) ? money(process.cancelamentoValorDevido) : contracted
  const charges = (finance || []).filter(charge =>
    Boolean(process.id) && String(charge.origemTipo || '').toLowerCase() === 'processo'
    && String(charge.origemId || '') === String(process.id || '')
  )
  const paid = money(charges.reduce((sum, charge) => sum + paymentSummary(charge).receivedCash, 0))
  const applied=money(charges.reduce((sum,charge)=>sum+principalPaid(charge),0))
  const balance = money(Math.max(0, due - applied))
  const overpaid = money(Math.max(0, applied - due))
  return { contracted, due, paid, balance, overpaid, charges }
}

export function processCancellationError(process = {}) {
  if (!processIsCancelled(process)) return ''
  if (!String(process.cancelamentoPor || '').trim()) return 'Informe quem solicitou o cancelamento.'
  if (!String(process.cancelamentoMotivo || '').trim()) return 'Informe o motivo do cancelamento.'
  if (!validProcessDate(process.cancelamentoData)) return 'Informe uma data de cancelamento válida.'
  if(process.cancelamentoValorDevido!==''&&process.cancelamentoValorDevido!=null&&!validProcessMoney(process.cancelamentoValorDevido))return 'Informe um valor devido válido e não negativo.'
  if (money(process.cancelamentoValorDevido) > money(process.financeiroValor) && money(process.financeiroValor) > 0) {
    return 'O valor devido no cancelamento não pode ser maior que o valor contratado.'
  }
  return ''
}


function linkedProcessCharge(charge = {}, process = {}) {
  return String(charge.origemTipo || '').toLowerCase() === 'processo'
    && String(charge.origemId || '') === String(process.id || '')
}

// Apply already liquidated principal first; distribute only the remaining agreement over original unpaid capacity.
function allocateCancellationTotal(charges=[],total=0){
 const target=cents(total),original=charges.map(c=>cents(c.cancelamentoValorOriginal??c.valor)),paid=charges.map(c=>cents(principalPaid(c)))
 const paidTotal=paid.reduce((a,b)=>a+b,0)
 function distribute(amount,weights){
  const weightTotal=weights.reduce((a,b)=>a+b,0)
  if(!weights.length)return []
  if(!weightTotal){const base=Math.floor(amount/weights.length),rest=amount-base*weights.length;return weights.map((_,i)=>base+(i<rest?1:0))}
  let cumulative=0,previous=0
  return weights.map(weight=>{cumulative+=weight;const next=Math.round(amount*cumulative/weightTotal),value=next-previous;previous=next;return value})
 }
 if(target<=paidTotal)return distribute(target,paid).map(n=>n/100)
 const remaining=target-paidTotal
 const shares=distribute(remaining,original.map((v,i)=>Math.max(0,v-paid[i])))
 return paid.map((v,i)=>(v+shares[i])/100)
}

export function reconcileProcessCancellationFinance(finance = [], process = {}, day = '') {
  if (!processIsCancelled(process) || !process?.id) return { finance, changed: false }
  const linked = (finance || []).filter(charge => linkedProcessCharge(charge, process))
  if (!linked.length) return { finance, changed: false }
  const linkedIds = linked.map(charge => String(charge.id || ''))
  if (linkedIds.some(id => !id) || new Set(linkedIds).size !== linkedIds.length) return { finance, changed: false, error: 'Cobranças vinculadas com identificadores ausentes ou duplicados. Confira o financeiro antes de conciliar.' }

  if(process.cancelamentoValorDevido!==''&&process.cancelamentoValorDevido!=null&&!validProcessMoney(process.cancelamentoValorDevido))return {finance,changed:false,error:'Valor devido inválido.'}
  const due = money(process.cancelamentoValorDevido)
  const cancellationKey = `${String(process.cancelamentoData || '')}:${due.toFixed(2)}`
  const active=linked.filter(c=>normalize(c.status)!=='cancelado')
  const targetBalance=Math.max(0,cents(due)-linked.reduce((sum,c)=>sum+cents(principalPaid(c)),0))
  // Keep an already correct agreement stable even when subsequent installments are paid.
  if(linked.every(c=>String(c.cancelamentoProcessoChave||'')===cancellationKey)&&active.reduce((sum,c)=>sum+cents(c.valor),0)===cents(due)&&active.reduce((sum,c)=>sum+cents(paymentSummary(c).balance),0)===targetBalance)return {finance,changed:false}
  const allocated = allocateCancellationTotal(linked, due)
  const linkedIndexes = new Map(linked.map((charge, index) => [String(charge.id || ''), index]))
  let changed = false

  const next = (finance || []).map(charge => {
    if (!linkedProcessCharge(charge, process)) return charge
    const linkedIndex = linkedIndexes.get(String(charge.id || ''))
    if (linkedIndex == null) return charge

    const original = money(charge.cancelamentoValorOriginal ?? charge.valor)
    const value = money(allocated[linkedIndex] || 0)
    const alreadyAdjusted = String(charge.cancelamentoProcessoChave || '') === cancellationKey
      && money(charge.cancelamentoValorOriginal) === original
      && (value <= 0 ? String(charge.status || '').toLowerCase() === 'cancelado' : money(charge.valor) === value)
    if (alreadyAdjusted) return charge

    // Persist legacy payments before changing status/value. Keep the original split for already collected money.
    const payments = chargePayments(charge)
    const originalSplit=charge.cancelamentoDivisaoOriginal || (charge.compartilhado?{valor:original,compartilhadoMinhaParte:charge.compartilhadoMinhaParte,compartilhadoPartesParceiros:charge.compartilhadoPartesParceiros,compartilhadoParceiroParte:charge.compartilhadoParceiroParte}:null)
    let nextCharge = {
      ...charge,
      ...(payments.length?{pagamentos:payments,valorRecebido:paymentSummary(charge).receivedCash}:{}),
      ...(originalSplit?{cancelamentoDivisaoOriginal:originalSplit,cancelamentoDivisaoConferir:payments.length>0}:{}),
      cancelamentoValorOriginal: original,
      cancelamentoProcessoChave: cancellationKey,
      cancelamentoProcessoId: String(process.id || ''),
      cancelamentoProcessoEm: String(process.cancelamentoData || day || ''),
      cancelamentoProcessoMotivo: String(process.cancelamentoMotivo || ''),
    }

    if (value <= 0) {
      nextCharge.status = 'Cancelado'
      nextCharge.saldo = 0
      nextCharge.recebidoEm = ''
    } else {
      if(originalSplit){nextCharge=rescaleShared({...nextCharge,...originalSplit},value)}
      nextCharge.valor = value
      // A cash split already applied must remain tied to the original contract; flag later negotiation.
      if(originalSplit&&payments.length)nextCharge.cancelamentoDivisaoConferir=true
      const summary = paymentSummary(nextCharge)
      nextCharge.status = effectiveChargeStatus({ ...nextCharge, status: 'Pendente' }, day)
      nextCharge.valorRecebido = summary.receivedCash
      nextCharge.saldo = summary.balance
      nextCharge.recebidoEm = nextCharge.status === 'Recebido' ? summary.lastPaymentDate : ''
    }
    changed = true
    return nextCharge
  })

  return { finance: next, changed }
}
