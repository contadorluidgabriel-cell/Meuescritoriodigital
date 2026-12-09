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
  if(!isMonth(start)||[fixed,variablePct,marketingPct].some(n=>!Number.isFinite(n)||n<0)||variablePct>100||marketingPct>100||fixed>1e9)throw Error('Informe competência, valor e percentuais válidos (0 a 100%).')
  const p={start,fixed:brl(positive(fixed)),variablePct,marketingPct}
  office.financeConfig={...(office.financeConfig||{}),planningPolicies:[...(office.financeConfig?.planningPolicies||[]).filter(row=>row.start!==start),p]}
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
function finish(values,policy) {
  const revenue=values.recurring+values.outsourcing+values.extras+values.other
  const operating=revenue-values.expenses
  // Recorded withdrawals are never counted as operating expenses or deducted twice.
  const fixed=policy?Math.max(values.fixed,positive(policy.fixed)):values.fixed
  const base=operating-fixed
  const variable=policy?Math.max(values.variable,Math.round(Math.max(0,base)*policy.variablePct/100)):values.variable
  const retained=base-variable
  const distributable=policy?Math.max(0,retained):0
  const marketing=policy?Math.round(distributable*policy.marketingPct/100):0
  return Object.fromEntries(Object.entries({...values,revenue,operating,plannedFixed:fixed,plannedVariable:variable,actualAfterWithdrawals:operating-values.fixed-values.variable,retained,marketing,reserve:distributable-marketing}).map(([k,v])=>[k,brl(v)]))
}
function add(values,rows,key,label,value,source){
  values[key]+=value
  rows.push({key,label,value:brl(value),source})
}
function monthOf(row){return String(row.competencia||row.vencimento||row.data||'').slice(0,7)}
export function planningMonth(office={},month,day) {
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
  for(const row of cashMovements(office)){
    if(row.realizado===false||row.transfer||!row.data||row.data>day||row.data.slice(0,7)!==month)continue
    const amount=positive(row.valor)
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
        const a=partnerAllocation(charge,client)
        if(a.shared&&a.receiver==='Escritorio'&&a.total>0){own=Math.round(amount*a.mine/a.total);partnerHeld+=amount-own}
      }
      actual[typeOfIncome(charge||row,client)]+=own
    }else actual[typeOfExpense(row)]+=amount
  }
  return {month,policy,planned:finish(planned,policy),actual:finish(actual,policy),details,partnerHeld:brl(partnerHeld),partnerPaid:brl(partnerPaid),bankNet:brl(bankNet),unassigned:brl(unassigned),future:month>current,historyOnly:month<current}
}
export function annualPlanning(office,year,day) {
  if(!Number.isInteger(Number(year))||Number(year)<2000||Number(year)>2100)throw Error('Ano inválido.')
  return Array.from({length:12},(_,i)=>planningMonth(office,String(year)+'-'+String(i+1).padStart(2,'0'),day))
}
export function budgetEntries(office){return Array.isArray(office.financeConfig?.planningBudget)?office.financeConfig.planningBudget:[]}
export function budgetBalances(office) {
  const result={marketing:0,reserve:0}
  for(const row of budgetEntries(office)){result.marketing+=cents(row.marketing);result.reserve+=cents(row.reserve)}
  return {marketing:brl(result.marketing),reserve:brl(result.reserve)}
}
export function activeAllocation(office,month){
  const rows=budgetEntries(office),reversed=new Set(rows.filter(r=>r.kind==='reversal').map(r=>r.reverses))
  return rows.find(r=>r.kind==='allocation'&&r.month===month&&!reversed.has(r.id))||null
}
function append(office,row) {
  const rows=budgetEntries(office)
  if(!row.id||rows.some(r=>r.id===row.id))throw Error('Registro duplicado.')
  const balances=budgetBalances(office)
  if(cents(balances.marketing)+cents(row.marketing)<0||cents(balances.reserve)+cents(row.reserve)<0)throw Error('Saldo da caixinha insuficiente.')
  office.financeConfig={...(office.financeConfig||{}),planningBudget:[...rows,row]}
}
export function allocateBudget(office,month,day,id) {
  if(!isDay(day)||!isMonth(month)||month>day.slice(0,7))throw Error('Selecione um mês atual ou passado.')
  if(activeAllocation(office,month))throw Error('Já existe destinação confirmada para esse mês.')
  const data=planningMonth(office,month,day)
  if(!data.policy||data.actual.retained<=0)throw Error('Não há sobra realizada disponível para destinação.')
  append(office,{id,kind:'allocation',month,date:day,marketing:data.actual.marketing,reserve:data.actual.reserve})
}
export function useBudget(office,bucket,value,day,id,note='') {
  if(!isDay(day)||!['marketing','reserve'].includes(bucket)||!Number.isFinite(Number(value))||positive(value)<=0)throw Error('Informe um valor válido.')
  append(office,{id,kind:'use',date:day,marketing:bucket==='marketing'?-brl(positive(value)):0,reserve:bucket==='reserve'?-brl(positive(value)):0,note:String(note||'').trim().slice(0,160)})
}
export function reverseBudget(office,id,day,newId) {
  if(!isDay(day))throw Error('Data inválida.')
  const rows=budgetEntries(office),row=rows.find(r=>r.id===id)
  if(!row||row.kind==='reversal'||rows.some(r=>r.reverses===id))throw Error('Registro já estornado ou não encontrado.')
  append(office,{id:newId,kind:'reversal',date:day,reverses:id,month:row.month,marketing:-row.marketing,reserve:-row.reserve})
}
