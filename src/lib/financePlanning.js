import { planningBuckets, bucketAt, validateFlexiblePolicy, withdrawalTargets, distributeBuckets } from './financePlanningCustom.js'
import { buildMissingRecurringCharges } from './financeRecurring.js'
import { buildRecurringEntries, cashMovements, DEFAULT_FINANCE_CATEGORIES } from './financeComplete.js'
import { partnerAllocation } from './partnerAccounting.js'

const isMonth=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m||''))
const isDay=d=>/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(String(d||''))&&!Number.isNaN(new Date(d+'T12:00:00').getTime())&&new Date(d+'T12:00:00').getDate()===Number(d.slice(-2))
const cents=n=>Math.round((Number.isFinite(Number(n))?Number(n):0)*100)
const brl=n=>n/100
const positive=n=>Math.max(0,cents(n))
const canceled=r=>String(r?.status||'').toLowerCase()==='cancelado'
const fixedId='desp-prolabore',variableId='desp-retirada-socio'
const categories=[
  {id:'rec-terceirizacao',nome:'Terceirização',tipo:'receita',grupo:'Receita operacional',ativo:true},
  {id:variableId,nome:'Retirada variável do titular',tipo:'despesa',grupo:'Retiradas do titular',ativo:true},
]
export const POLICY_EXAMPLE={fixed:0,variablePct:25,marketingPct:50}
export function policyForMonth(office,month) {
  return (office.financeConfig?.planningPolicies||[]).filter(p=>isMonth(p.start)&&p.start<=month).slice().sort((a,b)=>a.start.localeCompare(b.start)).at(-1)||null
}
export function savePlanningPolicy(office,policy) {
  const {start}=policy
  const fixed=Number(policy.fixed),variablePct=Number(policy.variablePct),marketingPct=Number(policy.marketingPct)
  if(!Array.isArray(policy.withdrawalRules)&&!Array.isArray(policy.allocationRules)&&(!isMonth(start)||[fixed,variablePct,marketingPct].some(n=>!Number.isFinite(n)||n<0)||variablePct>100||marketingPct>100||fixed>1e9))throw Error('Informe competência, valor e percentuais válidos (0 a 100%).')
  const p=Array.isArray(policy.withdrawalRules)||Array.isArray(policy.allocationRules)?validateFlexiblePolicy(office,policy):{start,fixed:brl(positive(fixed)),variablePct,marketingPct}
  const history=office.financeConfig?.planningPolicyHistory||[]
  const prior=(office.financeConfig?.planningPolicies||[]).find(row=>row.start===start)
  office.financeConfig={...(office.financeConfig||{}),planningPolicies:[...(office.financeConfig?.planningPolicies||[]).filter(row=>row.start!==start),p],planningPolicyHistory:[...history,{date:new Date().toISOString(),start,previous:prior||null,policy:p}]}
  const existing=office.financeCategories?.length?office.financeCategories:DEFAULT_FINANCE_CATEGORIES
  office.financeCategories=[...existing,...categories.filter(c=>!existing.some(row=>row.id===c.id))]
}
function empty(){return {recurring:0,outsourcing:0,extras:0,other:0,expenses:0,fixed:0,variable:0}}
function typeOfIncome(row,client={}) {
  if(row.categoriaId==='rec-terceirizacao'||client.perfilAtendimento==='Terceirizador')return 'outsourcing'
  if(row.origem==='recorrente'||row.categoriaId==='rec-honorarios')return 'recurring'
  if(row.categoriaId==='rec-servicos'||row.origemTipo==='processo'||row.origem==='manual'&&row.clienteId)return 'extras'
  return 'other'
}
function typeOfExpense(row){return row.categoriaId===fixedId?'fixed':row.categoriaId===variableId?'variable':'expenses'}
function finish(values,policy,office,month,balances,manualCommitted=0) {
  const revenue=values.recurring+values.outsourcing+values.extras+values.other
  const operating=revenue-values.expenses
  const {fixed,variable}=withdrawalTargets(values,policy,month)
  const retained=operating-fixed-variable
  const available=Math.max(0,retained-manualCommitted)
  const {allocations,free}=distributeBuckets(office,policy,month,available,balances)
  return {...Object.fromEntries(Object.entries({...values,revenue,operating,plannedFixed:fixed,plannedVariable:variable,actualAfterWithdrawals:operating-values.fixed-values.variable,retained}).map(([k,v])=>[k,brl(v)])),marketing:allocations.marketing||0,reserve:allocations.reserve||0,allocations,manualCommitted:brl(manualCommitted),free:policy?free:brl(available)}
}
function add(values,rows,key,label,value,source){
  values[key]+=value
  rows.push({key,label,value:brl(value),source})
}
function monthOf(row){return String(row.competencia||row.vencimento||row.data||'').slice(0,7)}
export function planningMonth(office={},month,day,projectedBalances=null) {
  if(!isMonth(month)||!isDay(day))throw Error('Período inválido.')
  const current=day.slice(0,7),policy=policyForMonth(office,month)
  const planned=empty(),actual=empty(),details=[]
  const clients=new Map((office.clients||[]).map(c=>[String(c.id),c]))
  const charges=new Map((office.finance||[]).map(c=>[String(c.id),c]))
  const receivables=(office.finance||[]).filter(r=>monthOf(r)===month)
  const payables=(office.financePayables||[]).filter(r=>monthOf(r)===month)
  const virtual=new Set()
  if(month>=current){
    let id=0
    const generated=buildRecurringEntries(office,month,prefix=>'plan:'+prefix+':'+(++id))
    const billedRecurringClients=new Set(receivables.filter(r=>r.origem==='recorrente').map(r=>String(r.clienteId||'')))
    const extraRecurring=generated.receivables.filter(r=>!(r.categoriaId==='rec-honorarios'&&billedRecurringClients.has(String(r.clienteId||''))))
    const explicitHonorarios=new Set([...receivables,...extraRecurring].filter(r=>r.origem!=='recorrente'&&r.categoriaId==='rec-honorarios').map(r=>String(r.clienteId||'')))
    const recurring=buildMissingRecurringCharges({clients:(office.clients||[]).filter(c=>!explicitHonorarios.has(String(c.id))&&(!c.dataEntrada||String(c.dataEntrada).slice(0,7)<=month)&&(!c.dataSaida||String(c.dataSaida).slice(0,7)>=month)),finance:office.finance||[],competence:month,makeId:()=> 'plan:client:'+(++id)})
    for(const r of [...extraRecurring,...recurring]){receivables.push(r);virtual.add(r)}
    for(const r of generated.payables){payables.push(r);virtual.add(r)}
  }
  for(const charge of receivables){
    if(canceled(charge))continue
    const client=clients.get(String(charge.clienteId))||{}
    const allocation=partnerAllocation(charge,client)
    add(planned,details,typeOfIncome(charge,client),[client.razao||client.nome||charge.cliente,charge.descricao].filter(Boolean).join(' · ')||'Receita',positive(allocation.mine),virtual.has(charge)?'Projeção':'Lançamento')
  }
  for(const row of payables){
    if(canceled(row))continue
    add(planned,details,typeOfExpense(row),row.descricao||'Despesa',positive(row.valor),virtual.has(row)?'Projeção':'Lançamento')
  }
  // Standalone movements are not generated from charges/payables, so include them once.
  for(const row of office.financeMovements||[]){
    if(String(row.data||'').slice(0,7)!==month||!['entrada','saida'].includes(row.tipo))continue
    add(planned,details,row.tipo==='entrada'?typeOfIncome(row):typeOfExpense(row),row.descricao||'Movimentação avulsa',positive(row.valor),row.realizado===false?'Previsão avulsa':'Movimentação avulsa')
  }
  let partnerHeld=0,partnerPaid=0,bankNet=0,unassigned=0
  const cashByCharge=new Map()
  for(const row of cashMovements(office).sort((a,b)=>String(a.data).localeCompare(String(b.data))||String(a.id).localeCompare(String(b.id)))){
    if(row.realizado===false||row.transfer||!row.data||row.data>day)continue
    const amount=positive(row.valor)
    const inMonth=row.data.slice(0,7)===month
    if(!inMonth){if(row.sourceType==='receivable'&&row.tipo==='entrada')cashByCharge.set(String(row.sourceId),(cashByCharge.get(String(row.sourceId))||0)+amount);continue}
    bankNet+=row.tipo==='entrada'?amount:-amount
    if(!row.contaId)unassigned+=amount
    const charge=charges.get(String(row.sourceId))
    const client=clients.get(String(charge?.clienteId||row.clienteId))||{}
    if(row.sourceType==='partner-settlement'||row.partnerSettlement){
      if(row.tipo==='entrada')actual[typeOfIncome(charge||row,client)]+=amount
      else partnerPaid+=amount
      continue
    }
    if(row.tipo==='entrada'){
      let own=amount
      if(row.sourceType==='receivable'&&charge){
        const a=partnerAllocation(charge,client,true)
        if(a.shared&&a.receiver==='Escritorio'&&a.total>0){const prior=cashByCharge.get(String(row.sourceId))||0;own=Math.round((prior+amount)*a.mine/a.total)-Math.round(prior*a.mine/a.total);partnerHeld+=amount-own;cashByCharge.set(String(row.sourceId),prior+amount)}
      }
      actual[typeOfIncome(charge||row,client)]+=own
    }else actual[typeOfExpense(row)]+=amount
  }
  const existing=activeAllocation(office,month)
  const ledger=budgetEntries(office),before=existing?ledger.slice(0,ledger.findIndex(r=>r.id===existing.id)):ledger
  // Once confirmed, reproduce the balance and manual commitments as of confirmation,
  // not today's balance after subsequent utilization or transfer.
  const balances=existing?(existing.basis?.balances||balancesFromRows(office,before)):budgetBalances(office)
  const manual=existing?(existing.basis?.manualCents??committedCents(before,month,'contribution')):committedCents(ledger,month,'contribution')
  const plannedResult=finish(planned,policy,office,month,existing?balances:(projectedBalances||balances),manual)
  const actualResult=finish(actual,policy,office,month,balances,manual)
  const committed=committedCents(ledger,month)
  const available=Math.max(0,cents(actualResult.retained)-committed)
  actualResult.committed=brl(committed)
  actualResult.available=brl(available)
  actualResult.overcommitted=brl(Math.max(0,committed-Math.max(0,cents(actualResult.retained))))
  if(existing)actualResult.free=brl(available)
  return {month,policy,planned:plannedResult,actual:actualResult,details,partnerHeld:brl(partnerHeld),partnerPaid:brl(partnerPaid),bankNet:brl(bankNet),unassigned:brl(unassigned),future:month>current,historyOnly:month<current}
}
export function annualPlanning(office,year,day) {
  if(!Number.isInteger(Number(year))||Number(year)<2000||Number(year)>2100)throw Error('Ano inválido.')
  if(!isDay(day))throw Error('Período inválido.')
  const balances=budgetBalances(office),current=day.slice(0,7),first=String(year)+'-01',last=String(year)+'-12'
  const nextMonth=m=>{const [y,n]=m.split('-').map(Number);return n===12?(y+1)+'-01':y+'-'+String(n+1).padStart(2,'0')}
  // Roll all intervening months forward, including the current year before a future year.
  const result=[]
  for(let month=first<current?first:current;month<=last;month=nextMonth(month)){
    const existing=activeAllocation(office,month)
    const data=planningMonth(office,month,day,month>=current&&!existing?balances:null)
    if(month>=current&&!existing)for(const [id,value] of Object.entries(data.planned.allocations))balances[id]=brl(cents(balances[id]||0)+cents(value))
    if(month>=first)result.push(data)
  }
  return result
}
export function budgetEntries(office){return Array.isArray(office.financeConfig?.planningBudget)?office.financeConfig.planningBudget:[]}
export function budgetAmounts(row){
  return row.amounts&&typeof row.amounts==='object'?row.amounts:{marketing:Number(row.marketing||0),reserve:Number(row.reserve||0)}
}
function balancesFromRows(office,rows) {
  const result=Object.fromEntries(planningBuckets(office).map(b=>[b.id,0]))
  for(const row of rows)for(const [id,value] of Object.entries(budgetAmounts(row)))if(Object.hasOwn(result,id))result[id]+=cents(value)
  return Object.fromEntries(Object.entries(result).map(([id,value])=>[id,brl(value)]))
}
export function budgetBalances(office){return balancesFromRows(office,budgetEntries(office))}
// Usage and transfers do not release the original monthly commitment for reuse.
// An explicit reversal releases only the matching original commitment.
function committedCents(rows,month,kind=null){
  const reversed=new Set(rows.filter(r=>r.kind==='reversal').map(r=>r.reverses))
  return rows.filter(r=>['allocation','contribution'].includes(r.kind)&&(!kind||r.kind===kind)&&(r.month||String(r.date||'').slice(0,7))===month&&!reversed.has(r.id)).reduce((sum,r)=>sum+Object.values(budgetAmounts(r)).reduce((n,v)=>n+positive(v),0),0)
}
export function activeAllocation(office,month){
  const rows=budgetEntries(office),reversed=new Set(rows.filter(r=>r.kind==='reversal').map(r=>r.reverses))
  return rows.find(r=>r.kind==='allocation'&&r.month===month&&!reversed.has(r.id))||null
}
function append(office,row) {
  const rows=budgetEntries(office)
  if(!row.id||rows.some(r=>r.id===row.id))throw Error('Registro duplicado.')
  const balances=budgetBalances(office)
  for(const [id,value] of Object.entries(budgetAmounts(row))){
    if(!Object.hasOwn(balances,id)||!Number.isFinite(Number(value)))throw Error('Caixinha ou valor inválido.')
    if(cents(balances[id])+cents(value)<0)throw Error('Saldo da caixinha insuficiente.')
  }
  office.financeConfig={...(office.financeConfig||{}),planningBudget:[...rows,row]}
}
export function allocateBudget(office,month,day,id) {
  if(!isDay(day)||!isMonth(month)||month>day.slice(0,7))throw Error('Selecione um mês atual ou passado.')
  if(activeAllocation(office,month))throw Error('Já existe destinação confirmada para esse mês.')
  const data=planningMonth(office,month,day)
  const amounts=data.actual.allocations
  if(!data.policy||data.actual.retained<=0||!Object.values(amounts).some(v=>v>0))throw Error('Não há sobra realizada disponível para destinação.')
  const total=Object.values(amounts).reduce((n,v)=>n+cents(v),0)
  if(total>cents(data.actual.available))throw Error('Saldo livre insuficiente para a destinação.')
  append(office,{id,kind:'allocation',month,date:day,amounts,marketing:amounts.marketing||0,reserve:amounts.reserve||0,basis:{balances:budgetBalances(office),manualCents:committedCents(budgetEntries(office),month,'contribution')}})
}
function validateOperation(office,bucket,value,day){
  if(!isDay(day)||!planningBuckets(office).some(b=>b.id===bucket)||!Number.isFinite(Number(value))||positive(value)<=0||Number(value)>1e9)throw Error('Informe um valor válido.')
}
function ensureActive(office,id,day){
  if(!planningBuckets(office).some(b=>b.id===id&&bucketAt(b,day.slice(0,7))))throw Error('Caixinha arquivada ou inexistente.')
}
export function useBudget(office,bucket,value,day,id,note='') {
  validateOperation(office,bucket,value,day)
  append(office,{id,kind:'use',date:day,amounts:{[bucket]:-brl(positive(value))},note:String(note||'').trim().slice(0,160)})
}
export function contributeBudget(office,bucket,value,day,id,note='',month=String(day||'').slice(0,7)){
  validateOperation(office,bucket,value,day);ensureActive(office,bucket,day)
  if(!isMonth(month)||month>day.slice(0,7))throw Error('Selecione uma competência de origem atual ou passada.')
  const data=planningMonth(office,month,day)
  if(positive(value)>cents(data.actual.available))throw Error('Saldo livre insuficiente na competência de origem.')
  append(office,{id,kind:'contribution',month,date:day,amounts:{[bucket]:brl(positive(value))},note:String(note||'').trim().slice(0,160)})
}
export function transferBudget(office,from,to,value,day,id,note=''){
  validateOperation(office,from,value,day);validateOperation(office,to,value,day);ensureActive(office,to,day)
  if(from===to)throw Error('Escolha duas caixinhas diferentes.')
  const v=brl(positive(value));append(office,{id,kind:'transfer',date:day,amounts:{[from]:-v,[to]:v},note:String(note||'').trim().slice(0,160)})
}
export function reverseBudget(office,id,day,newId) {
  if(!isDay(day))throw Error('Data inválida.')
  const rows=budgetEntries(office),row=rows.find(r=>r.id===id)
  if(!row||row.kind==='reversal'||rows.some(r=>r.reverses===id))throw Error('Registro já estornado ou não encontrado.')
  append(office,{id:newId,kind:'reversal',date:day,reverses:id,month:row.month,amounts:Object.fromEntries(Object.entries(budgetAmounts(row)).map(([k,v])=>[k,-v]))})
}
export function simulatePlanning(office,month,day,{clients=0,fee=0,cost=0,lostRevenue=0}={}){
  const nums=[clients,fee,cost,lostRevenue].map(Number)
  if(nums.some(n=>!Number.isFinite(n)||n<0||n>1e9)||!Number.isInteger(nums[0]))throw Error('Cenário inválido.')
  const base=planningMonth(office,month,day),v=base.planned
  const values=Object.fromEntries(Object.keys(empty()).map(k=>[k,positive(v[k])]))
  values.recurring=Math.max(0,values.recurring+positive(nums[0]*nums[1])-positive(nums[3]))
  values.expenses+=positive(nums[2])
  return {base:v,scenario:finish(values,base.policy,office,month,budgetBalances(office),cents(v.manualCommitted))}
}
