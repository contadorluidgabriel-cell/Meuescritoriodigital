// Display-only aggregation of already-authorized, server-calculated amounts.
const rows=value=>Array.isArray(value)?value:[]
const cents=value=>typeof value==='number'&&Number.isFinite(value)?Math.round(value*100):0
export function financeDisplayTotals(finance){
 const totals=rows(finance).reduce((a,c)=>{
  a.received+=cents(c.cash)
  if(c.status!=='Cancelado'){a.open+=cents(c.balance);a.billed+=cents(c.total);if(c.overdue===true)a.overdue+=cents(c.balance)}
  return a
 },{received:0,open:0,billed:0,overdue:0})
 return Object.fromEntries(Object.entries(totals).map(([key,value])=>[key,value/100]))
}
export function visibleFinance(finance,status='all',period='all'){
 return rows(finance).filter(c=>(status==='all'||(status==='open'?c.status!=='Cancelado'&&c.balance>0:status==='overdue'?c.status!=='Cancelado'&&c.overdue===true&&c.balance>0:c.status===status))&&(period==='all'||c.competence===period))
}
export function serviceProgress(value){return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?Math.round(value):null}
