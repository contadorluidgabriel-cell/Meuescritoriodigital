import { readFileSync, writeFileSync } from 'node:fs'
export function applyFinanceRoutineFixV1411(root){
  const path=root+'src/lib/financeComplete.js'
  let source=readFileSync(path,'utf8')
  const before="    if (normalize(payable.status) === 'cancelado') return\n    payablePayments(payable).forEach(payment => {"
  const after="    // Preserve cash actually paid before the obligation was canceled.\n    payablePayments(payable).forEach(payment => {"
  if(!source.includes(after)){
    if(!source.includes(before))throw Error('Canceled payable ledger anchor missing')
    source=source.replace(before,after)
  }
  // For legacy records without detailed payment arrays, recover only explicitly recorded paid amount and date.
  const old="  if (normalize(payable.status) === 'pago' && moneyValue(payable.valor) > 0) {"
  const next="  if (normalize(payable.status) === 'cancelado' && payable.pagoEm && moneyValue(payable.valorPago) > 0) {\n    return [normalizePayablePayment({id: `legacy-${payable.id || 'payable'}`,data: payable.pagoEm,valorPago: payable.valorPago,contaId: payable.contaId || '',observacao: 'Pagamento registrado antes do cancelamento'})]\n  }\n"+old
  if(!source.includes("Pagamento registrado antes do cancelamento")){
    if(!source.includes(old))throw Error('Legacy payable payment anchor missing')
    source=source.replace(old,next)
  }
  writeFileSync(path,source)
}
