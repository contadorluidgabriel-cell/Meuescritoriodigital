import { chargePayments, paymentSummary } from './financePro.js'
import { normalizeSharedCharge, settlementEntries, individualSettlements, hasPostedSettlement, SETTLEMENT_DONE, SETTLEMENT_PENDING, sharedSplit, sharedChargeError } from './sharedWork.js'
import { partnerAllocation, partnerSettlementCash, partnerSettlementCashRows } from './partnerAccounting.js'
const cent=n=>Math.round(Math.max(0,Number(n)||0)*100)
const validDay=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')&&!isNaN(new Date(d+'T12:00:00').getTime())&&new Date(d+'T12:00:00').getDate()===Number(d.slice(-2))
const label=c=>c?.razao||c?.nome||'Cliente não identificado'
const byId=(rows,id)=>rows.find(r=>String(r.id)===String(id))
export function partnerDesk(office={},partnerId='',day=''){
  const clients=new Map((office.clients||[]).map(c=>[String(c.id),c]))
  const pending=[],waiting=[],history=[],review=[]
  for(const charge of office.finance||[]){
    const client=clients.get(String(charge.clienteId))||{},a=partnerAllocation(charge,client)
    if(!a.shared||a.receiver==='CadaUm')continue
    const n=normalizeSharedCharge(charge,client),summary=paymentSummary(charge),base={chargeId:String(charge.id),client:label(client),description:charge.descricao||'Serviço',month:charge.competencia||'',due:charge.vencimento||'',date:summary.lastPaymentDate||charge.recebidoEm||''}
    const parties=a.receiver==='Escritorio'?n.compartilhadoPartesParceiros.filter(r=>r.valor>0).map(r=>({parceiroId:String(r.parceiroId),tipo:'aPagar',contract:r.valor})):a.receiver.startsWith('partner:')&&a.mine>0?[{parceiroId:a.receiver.slice(8),tipo:'aReceber',contract:a.mine}]:[]
    for(const p of parties){
      if(partnerId&&p.parceiroId!==String(partnerId))continue
      const key=base.chargeId+':'+p.parceiroId+':'+p.tipo
      const row={...base,...p,key}
      const entry=settlementEntries(charge,client).find(e=>e.parceiroId===p.parceiroId&&e.tipo===p.tipo)
      const available=settlementEntries(charge,client,day||'9999-12-31').find(e=>e.parceiroId===p.parceiroId&&e.tipo===p.tipo)
      if(entry&&available)pending.push({...row,valor:available.valor,partial:summary.balance>0.009})
      if(entry&&cent(entry.valor)>cent(available?.valor))review.push({...row,valor:(cent(entry.valor)-cent(available?.valor))/100,reason:'Baixa sem data válida ou com data futura; confira o recebimento'})
      if(String(charge.status).toLowerCase()!=='cancelado'&&summary.balance>0.009)waiting.push({...row,valor:cent(p.contract*summary.balance/(a.total||1))/100})
      if(!Array.isArray(charge.compartilhadoAcertos)&&charge.compartilhadoAcertoStatus===SETTLEMENT_DONE){
        const bank=partnerSettlementCash(charge,client)
        if(bank)history.push({...row,id:'legacy:'+key,legacy:true,joint:a.receiver==='Escritorio'&&parties.length>1,data:bank.data,contaId:bank.contaId,valor:p.contract})
        else review.push({...row,valor:p.contract,reason:'Acerto antigo sem confirmação de caixa'})
      }
      if((charge.cancelamentoDivisaoConferir||sharedChargeError(n,client))&&summary.receivedCash>0&&!hasPostedSettlement(charge))review.push({...row,valor:p.contract,reason:'Divisão precisa ser conferida'})
    }
    for(const r of individualSettlements(charge)){
      if(partnerId&&String(r.parceiroId)!==String(partnerId))continue
      history.push({...base,...r,key:base.chargeId+':'+r.parceiroId+':'+r.tipo,legacy:false})
    }
  }
  const order=(a,b)=>String(a.due||a.date).localeCompare(String(b.due||b.date))||a.key.localeCompare(b.key)
  return {pending:pending.sort(order),waiting:waiting.sort(order),history:history.sort((a,b)=>String(b.data).localeCompare(String(a.data))),review,totals:{aReceber:pending.filter(r=>r.tipo==='aReceber').reduce((s,r)=>s+cent(r.valor),0)/100,aPagar:pending.filter(r=>r.tipo==='aPagar').reduce((s,r)=>s+cent(r.valor),0)/100}}
}
function statusAfter(charge,client,day){
  const n=normalizeSharedCharge(charge,client),s=paymentSummary(charge)
  const pending=settlementEntries({...n,compartilhadoAcertos:individualSettlements(charge)},client)
  const closed=(s.balance<=0.009||String(charge.status).toLowerCase()==='cancelado')&&!pending.length
  return {...charge,compartilhadoAcertoStatus:closed?SETTLEMENT_DONE:SETTLEMENT_PENDING,compartilhadoAcertoEm:closed?day:''}
}
// Atomic in-memory batch: validate every row before writing any charge.
// One partner, one direction and one bank date/account per batch.
export function registerPartnerBatch(office,{items,partnerId,tipo,date,accountId,day,id,note=''}){
  if(!Array.isArray(items)||!items.length||!partnerId||!['aPagar','aReceber'].includes(tipo)||!id)throw Error('Selecione os serviços do mesmo parceiro e direção.')
  if(!validDay(date)||!validDay(day)||date>day)throw Error('Informe uma data real, não futura.')
  const account=byId(office.financeAccounts||[],accountId)
  if(!account||account.ativo===false)throw Error('Selecione uma conta financeira ativa.')
  if(!byId(office.partners||[],partnerId))throw Error('Parceiro não encontrado.')
  if(new Set(items.map(r=>String(r.chargeId))).size!==items.length)throw Error('Cobrança repetida no acerto.')
  const finance=office.finance||[],changes=new Map()
  for(const item of items){
    const charge=byId(finance,item.chargeId)
    if(!charge)throw Error('Cobrança não encontrada.')
    const client=byId(office.clients||[],charge.clienteId)||{}
    if(!Array.isArray(charge.compartilhadoAcertos)&&(charge.compartilhadoAcertoPagamento||charge.compartilhadoAcertoStatus===SETTLEMENT_DONE))throw Error('Acerto antigo já liquidado; confira o histórico.')
    if(sharedChargeError(charge,client))throw Error('Confira a divisão da cobrança antes do acerto.')
    const e=settlementEntries(charge,client,date).find(r=>String(r.parceiroId)===String(partnerId)&&r.tipo===tipo)
    const value=Number(item.valor)
    if(!e||!Number.isFinite(value)||cent(value)<=0||cent(value)>cent(e.valor))throw Error('Valor superior ao acerto disponível na data informada.')
    const rows=individualSettlements(charge)
    const rowId=id+':'+charge.id
    if(rows.some(r=>r.id===rowId))throw Error('Acerto duplicado.')
    // Freeze the applicable division on the charge so later changes to the client cannot change the allocation.
    const n=normalizeSharedCharge(charge,client)
    const row={id:rowId,batchId:id,parceiroId:String(partnerId),tipo,data:date,contaId:String(accountId),valor:cent(value)/100,note:String(note||'').trim().slice(0,160)}
    changes.set(String(charge.id),statusAfter({...n,compartilhadoPersonalizado:true,compartilhadoAcertos:[...rows,row]},client,date))
  }
  office.finance=finance.map(c=>changes.get(String(c.id))||c)
}
// Correction of an erroneous registration, not a bank refund. Original entry remains auditable.
export function voidPartnerEntry(office,chargeId,entryId,day,reason){
  if(!validDay(day)||!String(reason||'').trim())throw Error('Informe o motivo da correção.')
  const charge=byId(office.finance||[],chargeId),rows=individualSettlements(charge)
  const row=rows.find(r=>r.id===entryId)
  if(!row||row.voidedAt)throw Error('Acerto já corrigido ou não encontrado.')
  const client=byId(office.clients||[],charge.clienteId)||{}
  const next=statusAfter({...charge,compartilhadoAcertos:rows.map(r=>r.id===entryId?{...r,voidedAt:day,voidReason:String(reason).trim().slice(0,160)}:r)},client,day)
  office.finance=office.finance.map(c=>String(c.id)===String(chargeId)?next:c)
}
