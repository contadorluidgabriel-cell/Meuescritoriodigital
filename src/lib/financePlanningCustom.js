// V14.1 — pure, backwards-compatible planning preferences and allocation rules.
export const DEFAULT_BUCKETS=[{id:'marketing',name:'Marketing',icon:'megaphone',goal:0,cap:false},{id:'reserve',name:'Reserva PJ',icon:'shield',goal:0,cap:false}]
const validMonth=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m||''))
const validId=id=>/^[a-zA-Z0-9_-]{1,100}$/.test(String(id||''))&&!['__proto__','constructor','prototype'].includes(id)
const money=n=>Math.round(Number(n)*100)
const amount=n=>{if(!Number.isFinite(Number(n))||Number(n)<0||Number(n)>1e9)throw Error('Informe um valor válido.');return money(n)/100}
const percent=n=>{const v=Number(n);if(!Number.isFinite(v)||v<0||v>100)throw Error('Percentual deve ficar entre 0 e 100.');return Math.round(v*100)/100}
const nameOf=n=>{const s=String(n||'').trim().slice(0,80);if(!s)throw Error('Informe um nome.');return s}
export const BUCKET_ICONS=['megaphone','shield','laptop','book','rocket','wallet','target']
export function planningBuckets(office={}) {
  const rows=office.financeConfig?.planningBuckets
  return Array.isArray(rows)?rows:DEFAULT_BUCKETS
}
export function bucketAt(bucket,month){return !bucket.archivedFrom||month<bucket.archivedFrom}
export function saveBucket(office,draft) {
  const id=String(draft.id||'')
  if(!validId(id))throw Error('Identificador inválido.')
  const rows=planningBuckets(office),old=rows.find(r=>r.id===id)
  if(!old&&rows.length>=50)throw Error('Limite de 50 caixinhas.')
  const name=nameOf(draft.name)
  if(rows.some(r=>r.id!==id&&r.name.trim().toLowerCase()===name.toLowerCase()))throw Error('Já existe caixinha com esse nome.')
  const goal=amount(draft.goal||0)
  const row={id,name,icon:BUCKET_ICONS.includes(draft.icon)?draft.icon:'wallet',goal,cap:Boolean(draft.cap&&goal>0),...(old?.archivedFrom?{archivedFrom:old.archivedFrom}:{})}
  office.financeConfig={...(office.financeConfig||{}),planningBuckets:old?rows.map(r=>r.id===id?row:r):[...rows,row]}
}
export function archiveBucket(office,id,month) {
  if(!validMonth(month))throw Error('Competência inválida.')
  const rows=planningBuckets(office)
  if(!rows.some(r=>r.id===id))throw Error('Caixinha não encontrada.')
  office.financeConfig={...(office.financeConfig||{}),planningBuckets:rows.map(r=>r.id===id?{...r,archivedFrom:r.archivedFrom||month}:r)}
}
export function restoreBucket(office,id) {
  const rows=planningBuckets(office)
  if(!rows.some(r=>r.id===id))throw Error('Caixinha não encontrada.')
  office.financeConfig={...(office.financeConfig||{}),planningBuckets:rows.map(r=>r.id===id?{...r,archivedFrom:undefined}:r)}
}
export function withdrawalRules(policy){
  if(!policy)return []
  return Array.isArray(policy.withdrawalRules)?policy.withdrawalRules:[
    {id:'fixed',name:'Retirada fixa',mode:'fixed',value:Number(policy.fixed||0),end:''},
    {id:'variable',name:'Retirada variável',mode:'surplus',value:Number(policy.variablePct||0),end:''}
  ]
}
export function allocationRules(policy){
  if(!policy)return []
  return Array.isArray(policy.allocationRules)?policy.allocationRules:[
    {bucketId:'marketing',mode:'percent',value:Number(policy.marketingPct||0)},
    {bucketId:'reserve',mode:'percent',value:100-Number(policy.marketingPct||0)}
  ]
}
export function validateFlexiblePolicy(office,policy){
  if(!validMonth(policy.start))throw Error('Vigência inválida.')
  const withdrawals=withdrawalRules(policy).map(r=>{
    if(!validId(r.id)||!['fixed','revenue','result','surplus'].includes(r.mode)||r.start&&!validMonth(r.start)||r.end&&(!validMonth(r.end)||r.end<(r.start||policy.start)))throw Error('Regra de retirada inválida.')
    return {id:r.id,name:nameOf(r.name),mode:r.mode,value:r.mode==='fixed'?amount(r.value):percent(r.value),start:r.start||'',end:r.end||''}
  })
  if(new Set(withdrawals.map(r=>r.id)).size!==withdrawals.length||withdrawals.length>30)throw Error('Regras de retirada duplicadas ou em excesso.')
  const known=new Set(planningBuckets(office).map(b=>b.id))
  const allocation=allocationRules(policy).map(r=>{
    if(!known.has(r.bucketId)||!['fixed','percent','manual'].includes(r.mode))throw Error('Regra de aporte inválida.')
    return {bucketId:r.bucketId,mode:r.mode,value:r.mode==='manual'?0:r.mode==='fixed'?amount(r.value):percent(r.value)}
  })
  if(new Set(allocation.map(r=>r.bucketId)).size!==allocation.length)throw Error('Uma regra de aporte por caixinha.')
  if(allocation.filter(r=>r.mode==='percent').reduce((n,r)=>n+Math.round(r.value*100),0)>10000)throw Error('Os percentuais das caixinhas não podem exceder 100%.')
  return {start:policy.start,withdrawalRules:withdrawals,allocationRules:allocation}
}
export function withdrawalTargets(values,policy,month){
  const rules=withdrawalRules(policy).filter(r=>(!r.start||month>=r.start)&&(!r.end||month<=r.end))
  const revenue=values.recurring+values.outsourcing+values.extras+values.other
  const operating=revenue-values.expenses
  const fixed=Math.max(values.fixed,rules.filter(r=>r.mode==='fixed').reduce((n,r)=>n+money(r.value),0))
  let variable=0
  for(const r of rules.filter(r=>r.mode!=='fixed')){
    const base=r.mode==='revenue'?revenue:r.mode==='result'?operating:operating-fixed-variable
    variable+=Math.round(Math.max(0,base)*Number(r.value)/100)
  }
  return {fixed,variable:Math.max(values.variable,variable)}
}
// All money here is integer cents. Fixed contributions take priority; percent of remaining
// balance, in rule order. Capped or archived allocations remain free, not redistributed.
export function distributeBuckets(office,policy,month,retained,balances={}){
  const byId=new Map(planningBuckets(office).map(b=>[b.id,b]))
  const rules=allocationRules(policy).filter(r=>byId.has(r.bucketId)&&bucketAt(byId.get(r.bucketId),month))
  let left=policy?Math.max(0,retained):0
  const allocations={}
  const available=(r,wanted)=>{
    const b=byId.get(r.bucketId),cap=b.cap&&b.goal>0?Math.max(0,money(b.goal)-money(balances[r.bucketId]||0)):Infinity
    const value=Math.max(0,Math.min(left,Math.round(wanted),cap))
    allocations[r.bucketId]=value/100;left-=value
  }
  for(const r of rules.filter(r=>r.mode==='fixed'))available(r,money(r.value))
  const base=left,percentRules=rules.filter(r=>r.mode==='percent')
  // Cumulative rounding guarantees an exact 100% split down to the last cent.
  let cumulative=0,previous=0
  for(const r of percentRules){
    cumulative+=Math.round(Number(r.value)*100)
    const next=Math.round(base*cumulative/10000)
    available(r,next-previous);previous=next
  }
  return {allocations,free:left/100}
}
export const GOAL_TYPES={recurring:'Receita recorrente mensal',reserve:'Saldo de caixinha',clients:'Clientes recorrentes ativos',expenses:'Limite de despesas mensais',revenue:'Receita mensal do escritório'}
export function planningGoals(office){return office.financeConfig?.planningGoals||[]}
export function savePlanningGoal(office,draft){
  if(!validId(draft.id)||!Object.hasOwn(GOAL_TYPES,draft.type))throw Error('Tipo de meta inválido.')
  const target=amount(draft.target);if(target<=0||draft.type==='clients'&&!Number.isInteger(target))throw Error('Informe uma meta positiva válida.')
  if(draft.type==='reserve'&&!planningBuckets(office).some(b=>b.id===draft.bucketId))throw Error('Selecione uma caixinha.')
  const row={id:draft.id,type:draft.type,name:nameOf(draft.name||GOAL_TYPES[draft.type]),target,bucketId:draft.type==='reserve'?draft.bucketId:''}
  const rows=planningGoals(office);if(!rows.some(r=>r.id===row.id)&&rows.length>=30)throw Error('Limite de 30 metas.')
  office.financeConfig={...(office.financeConfig||{}),planningGoals:[...rows.filter(r=>r.id!==row.id),row]}
}
export function removePlanningGoal(office,id){office.financeConfig={...(office.financeConfig||{}),planningGoals:planningGoals(office).filter(r=>r.id!==id)}}
export function goalProgress(office,goal,monthData,balances){
  const current=goal.type==='reserve'?(balances[goal.bucketId]||0):goal.type==='clients'?(office.clients||[]).filter(c=>c.status!=='Inativo'&&c.relacionamento==='Recorrente').length:goal.type==='expenses'?monthData.actual.expenses:goal.type==='revenue'?monthData.actual.revenue:monthData.planned.recurring
  return {current,ratio:Math.max(0,Math.min(100,current/goal.target*100)),limit:goal.type==='expenses',exceeded:goal.type==='expenses'&&current>goal.target}
}
