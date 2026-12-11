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

export const portalModules=Object.freeze({company:'Minha Empresa',documents:'Documentos',agenda:'Agenda',finance:'Financeiro',notices:'Comunicados',services:'Serviços e Processos',obligations:'Obrigações'})
export function portalNavigation(permissions={}){
 return Object.keys(portalModules).filter(key=>key==='company'||permissions?.[key==='obligations'?'agenda':key]===true)
}
export function portalHomeSummary(account={},today=''){
 const p=account.permissions||{},cards=[]
 if(p.finance===true){const totals=financeDisplayTotals(account.finance);cards.push({key:'finance',label:'Honorários e serviços em aberto',value:totals.open,kind:'money',detail:totals.overdue>0?'Há saldo vencido':'Consulte suas cobranças'})}
 if(p.agenda===true){
  const next=rows(account.agenda).filter(e=>typeof e.date==='string'&&e.date>=today&&!['completed','paid','cancelled'].includes(e.status)).sort((a,b)=>a.date.localeCompare(b.date))[0]
  cards.push({key:'agenda',label:'Próximo prazo',value:next?.date||'',kind:'date',detail:next?.title||'Sem prazo futuro disponibilizado'})
  const open=rows(account.obligations).filter(o=>o.status!=='Concluída').length
  cards.push({key:'obligations',label:'Obrigações em acompanhamento',value:open,kind:'count',detail:'Somente obrigações publicadas'})
 }
 if(p.services===true)cards.push({key:'services',label:'Serviços em andamento',value:rows(account.services).filter(s=>!['Concluído','Cancelado'].includes(s.status)).length,kind:'count',detail:'Acompanhe seus serviços'})
 if(p.documents===true)cards.push({key:'documents',label:'Documentos',value:account.driveFolderUrl?'Pasta disponível':rows(account.documents).length?'Arquivos disponíveis':'Consultar',kind:'text',detail:'Arquivos compartilhados'})
 if(p.notices===true)cards.push({key:'notices',label:'Comunicados',value:rows(account.notices).length,kind:'count',detail:'Orientações do escritório'})
 return cards
}
