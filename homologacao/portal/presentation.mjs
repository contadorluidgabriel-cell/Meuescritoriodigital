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
// Civil dates in the office time zone; competence is never used to classify a due date.
export function portalToday(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]))
 return parts.year+'-'+parts.month+'-'+parts.day
}
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v
export function financeTiming(c,today=portalToday()){
 if(!c||['Cancelado','Quitado','Recebido'].includes(c.status)||cents(c.balance)<=0)return 'settled'
 if(!validDay(c.due)||!validDay(today))return 'undated'
 if(c.due<today)return 'overdue'
 return c.due.slice(0,7)===today.slice(0,7)?'current':'future'
}
export function financeByDueMonth(finance,today=portalToday()){
 const sums={current:0,overdue:0,future:0,undated:0}
 let nextDue=''
 for(const c of rows(finance)){
  const bucket=financeTiming(c,today)
  if(bucket==='settled')continue
  sums[bucket]+=cents(c.balance)
  if(['current','future'].includes(bucket)&&(!nextDue||c.due<nextDue))nextDue=c.due
 }
 return {...Object.fromEntries(Object.entries(sums).map(([k,v])=>[k,v/100])),nextDue}
}
export function visibleFinance(finance,status='all',period='all',today=portalToday()){
 return rows(finance).filter(c=>{
  const timing=financeTiming(c,today)
  const matches=status==='all'||(status==='payable'?['current','overdue'].includes(timing):status==='open'?timing!=='settled':['current','overdue','future','undated'].includes(status)?timing===status:c.status===status)
  return matches&&(period==='all'||c.competence===period)
 })
}
export function serviceProgress(value){return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?Math.round(value):null}

export const portalModules=Object.freeze({company:'Minha Empresa',documents:'Documentos',agenda:'Agenda',finance:'Financeiro',notices:'Comunicados',services:'Serviços e Processos',obligations:'Obrigações'})
export function portalNavigation(permissions={}){
 return Object.keys(portalModules).filter(key=>key==='company'||permissions?.[key==='obligations'?'agenda':key]===true)
}
export function portalHomeSummary(account={},today=portalToday()){
 const p=account.permissions||{},cards=[]
 if(p.finance===true){
  const totals=financeByDueMonth(account.finance,today)
  cards.push({key:'finance',filter:'current',label:'A pagar neste mês',value:totals.current,kind:'money',detail:'Vencimentos do mês ainda não vencidos'})
  cards.push({key:'finance',filter:'overdue',label:'Em atraso',value:totals.overdue,kind:'money',detail:'Saldo vencido de todos os meses'})
  cards.push({key:'finance',filter:totals.nextDue&&totals.nextDue.slice(0,7)>today.slice(0,7)?'future':'current',label:'Próximo vencimento financeiro',value:totals.nextDue,kind:'date',detail:totals.nextDue&&totals.nextDue.slice(0,7)>today.slice(0,7)?'Cobrança de mês futuro':'Próxima cobrança não vencida'})
  if(totals.undated>0)cards.push({key:'finance',filter:'undated',label:'Sem vencimento informado',value:totals.undated,kind:'money',detail:'Consulte o escritório'})
 }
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
