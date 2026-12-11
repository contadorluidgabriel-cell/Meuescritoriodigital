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

// General DAS calendar reference, never an individual assessment or payment status.
// December 2026 checked 2026-12-11 against the RFB agenda:
// https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria/2026/Dezembro/dia-21-12-2026
const verifiedDasDates=Object.freeze({'2026-12':'2026-12-21'})
const shiftMonth=(month,n)=>{const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)}
const taxRegime=client=>client?.type==='PJ'&&['MEI','Simples Nacional'].includes(client.regime)?client.regime:''
const dasTitle=value=>/^DAS(?:[\s–—-]+(?:MEI|SIMPLES NACIONAL))?$/i.test(String(value||'').trim())
export function nextTaxReference(account={},today=portalToday()){
 if(account.permissions?.agenda!==true||!validDay(today))return null
 const regime=taxRegime(account.client)
 const events=rows(account.agenda).filter(e=>e&&validDay(e.date)&&e.date>=today&&e.category!=='Financeiro'&&e.key!=='finance'&&!String(e.id||'').startsWith('finance|')&&!['completed','paid','cancelled'].includes(e.status)).sort((a,b)=>a.date.localeCompare(b.date))
 if(!regime){const next=events[0];return {key:'agenda',label:'Próximos prazos',value:next?.date||'',kind:'date',detail:next?.title||'Nenhum prazo não financeiro publicado',competence:next?.competence||'',reference:next?'published':'none'}}
 const currentMonth=today.slice(0,7)
 const regularDate=month=>{
  if(verifiedDasDates[month])return verifiedDasDates[month]
  const d=new Date(month+'-20T12:00:00Z')
  while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()+1)
  return d.toISOString().slice(0,10)
 }
 const published=events.find(e=>dasTitle(e.title)&&(/^\d{4}-(0[1-9]|1[0-2])$/).test(e.competence||''))
 if(published)return {key:'agenda',label:'Impostos e tributos',value:published.date,kind:'date',detail:published.title,competence:published.competence,reference:'published'}
 const month=regularDate(currentMonth)>=today?currentMonth:shiftMonth(currentMonth,1)
 return {key:'agenda',label:'Impostos e tributos',value:regularDate(month),kind:'date',detail:regime==='MEI'?'DAS-MEI':'DAS — Simples Nacional',competence:shiftMonth(month,-1),reference:verifiedDasDates[month]?'general':'estimate'}
}
export function portalHomeSummary(account={},today=portalToday()){
 const p=account.permissions||{},cards=[]
 if(p.finance===true){
  const totals=financeByDueMonth(account.finance,today)
  cards.push({key:'finance',filter:'payable',label:'Honorários e serviços contábeis',kind:'finance',current:totals.current,overdue:totals.overdue,undated:totals.undated,nextDue:totals.nextDue,nextFuture:!!totals.nextDue&&totals.nextDue.slice(0,7)>today.slice(0,7)})
 }
 if(p.agenda===true){
  const tax=nextTaxReference(account,today);if(tax)cards.push(tax)
  cards.push({key:'obligations',label:'Obrigações',value:rows(account.obligations).filter(o=>o.status!=='Concluída').length,kind:'count',detail:'Em acompanhamento'})
 }
 if(p.services===true)cards.push({key:'services',label:'Serviços e processos',value:rows(account.services).filter(s=>!['Concluído','Cancelado'].includes(s.status)).length,kind:'count',detail:'Em andamento'})
 return cards
}
