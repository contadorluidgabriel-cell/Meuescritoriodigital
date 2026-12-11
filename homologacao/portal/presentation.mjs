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
const officeDateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'})
export function portalToday(now=new Date()){
 const parts=Object.fromEntries(officeDateFormatter.formatToParts(now).map(p=>[p.type,p.value]))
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
export const shiftMonth=(month,n)=>{const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)}
const validMonth=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&validDay(m+'-01')
const regularDasDate=month=>{if(verifiedDasDates[month])return verifiedDasDates[month];const d=new Date(month+'-20T12:00:00Z');while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)}
const taxRegime=client=>client?.type==='PJ'&&['MEI','Simples Nacional'].includes(client.regime)?client.regime:''
const dasTitle=value=>/^DAS(?:[\s–—-]+(?:MEI|SIMPLES NACIONAL))?$/i.test(String(value||'').trim())
export function nextTaxReference(account={},today=portalToday()){
 if(account.permissions?.agenda!==true||!validDay(today))return null
 const regime=taxRegime(account.client)
 const events=rows(account.agenda).filter(e=>e&&validDay(e.date)&&e.date>=today&&e.category!=='Financeiro'&&e.key!=='finance'&&!String(e.id||'').startsWith('finance|')&&!['completed','paid','cancelled'].includes(e.status)).sort((a,b)=>a.date.localeCompare(b.date))
 if(!regime){const next=events[0];return {key:'agenda',label:'Próximos prazos',value:next?.date||'',kind:'date',detail:next?.title||'Nenhum prazo não financeiro publicado',competence:next?.competence||'',reference:next?'published':'none'}}
 const currentMonth=today.slice(0,7)
 const regularDate=regularDasDate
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
  cards.push({key:'obligations',label:'Obrigações',value:obligationStats(portalObligationList(account,{},today)).open,kind:'count',detail:'Em acompanhamento'})
 }
 if(p.services===true)cards.push({key:'services',label:'Serviços e processos',value:rows(account.services).filter(s=>!['Concluído','Cancelado'].includes(s.status)).length,kind:'count',detail:'Em andamento'})
 return cards
}

// Monthly calendar only uses already-authorized projections and explicit general DAS references.
// Unverified historical tax deadlines are not reconstructed. No inference of tax debt or settlement.
export const agendaCategories=Object.freeze({finance:'Honorários',tax:'Impostos e tributos',obligation:'Obrigações'})
export const agendaMonthLabel=month=>new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z'))
export function agendaCalendarDays(month){
 if(!validMonth(month))return []
 const first=new Date(month+'-01T12:00:00Z'),next=new Date(shiftMonth(month,1)+'-01T12:00:00Z')
 const offset=first.getUTCDay(),count=Math.round((next-first)/86400000)
 return Array.from({length:Math.ceil((offset+count)/7)*7},(_,i)=>i<offset||i>=offset+count?null:month+'-'+String(i-offset+1).padStart(2,'0'))
}
export function agendaMonthEvents(account={},month,today=portalToday()){
 if(account.permissions?.agenda!==true||!validMonth(month)||!validDay(today))return []
 const all=rows(account.agenda).filter(e=>e&&validDay(e.date)&&typeof e.title==='string'&&e.title.trim()&&!['cancelled','paid'].includes(e.status))
 const isFinance=e=>e.category==='Financeiro'||e.key==='finance'||String(e.id||'').startsWith('finance|')
 const events=[],seen=new Set()
 for(const e of all){
  if(!e.date.startsWith(month)||isFinance(e)&&account.permissions.finance!==true)continue
  const kind=isFinance(e)?'finance':dasTitle(e.title)||e.category==='Tributário'?'tax':'obligation'
  const id=String(e.id||kind+'|'+e.title+'|'+e.date)
  if(seen.has(id))continue;seen.add(id)
  const status=kind==='finance'&&e.status==='open'?(e.date<today?'Em atraso':e.date===today?'Vence hoje':'A vencer'):e.status==='completed'?(kind==='tax'?'Obrigação concluída · pagamento não informado':'Concluída'):kind==='tax'?'Prazo publicado · pagamento não informado':'Em acompanhamento'
  events.push({id,title:e.title,date:e.date,competence:validMonth(e.competence)||/^\d{4}$/.test(e.competence||'')?e.competence:'',kind,status,reference:'published',balance:kind==='finance'&&typeof e.balance==='number'&&Number.isFinite(e.balance)&&e.balance>0?e.balance:null})
 }
 const regime=taxRegime(account.client),competence=shiftMonth(month,-1)
 // Published records, even completed or moved to another month, override the general reference for their competence.
 const exists=all.some(e=>!isFinance(e)&&dasTitle(e.title)&&(e.competence===competence||!validMonth(e.competence)&&e.date.startsWith(month)))
 if(regime&&!exists&&(month>=today.slice(0,7)||verifiedDasDates[month])){
  const general=!!verifiedDasDates[month]
  events.push({id:'tax-reference|'+month,title:regime==='MEI'?'DAS-MEI':'DAS — Simples Nacional',date:regularDasDate(month),competence,kind:'tax',status:general?'Calendário geral · pagamento não informado':'Previsão · confirme a guia',reference:general?'general':'estimate',balance:null})
 }
 return events.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'pt-BR'))
}

export function serviceGroup(status){return status==='Concluído'?'completed':status==='Cancelado'?'cancelled':'active'}
export function portalServiceList(account={},filter='active'){
 if(account.permissions?.services!==true)return []
 return rows(account.services).filter(s=>s&&typeof s.title==='string'&&(filter==='all'||serviceGroup(s.status)===filter))
}

export const obligationDepartments=Object.freeze(['Contábil','Fiscal','Departamento Pessoal','Societário','Administrativo','Outros','Não informado'])
export const obligationCompetenceLabel=v=>validMonth(v)?v.split('-').reverse().join('/'):typeof v==='string'&&/^\d{4}$/.test(v)?'Ano '+v:'Não informada'
export function obligationTiming(o,today=portalToday()){
 if(o.status==='Concluída')return 'completed'
 if(o.status==='Situação não informada'||!['Pendente','Em andamento','Aguardando cliente'].includes(o.status))return 'unknown'
 if(!validDay(o.due)||!validDay(today))return 'undated'
 if(o.due<today)return 'overdue'
 return 'upcoming'
}
export function portalObligationList(account={},filters={},today=portalToday()){
 if(account.permissions?.agenda!==true)return []
 const seen=new Set()
 const data=rows(account.obligations).filter(o=>o&&typeof o.title==='string'&&o.title.trim()&&typeof o.id==='string'&&!seen.has(o.id)&&seen.add(o.id))
 return data.map(o=>({id:o.id,title:o.title,due:validDay(o.due)?o.due:'',competence:validMonth(o.competence)||/^\d{4}$/.test(o.competence||'')?o.competence:'',department:obligationDepartments.includes(o.department)?o.department:'Não informado',status:['Pendente','Em andamento','Aguardando cliente','Concluída'].includes(o.status)?o.status:'Situação não informada',timing:obligationTiming(o,today)})).filter(o=>{
  const {department='all',competence='all',status='all'}=filters
  return (department==='all'||o.department===department)&&(competence==='all'||(competence==='none'?!o.competence:o.competence===competence))&&(status==='all'||(status==='open'?o.timing!=='completed':o.timing===status))
 }).sort((a,b)=>(a.due||'9999-99-99').localeCompare(b.due||'9999-99-99')||a.title.localeCompare(b.title,'pt-BR'))
}
export function obligationStats(list){
 const r={open:0,overdue:0,completed:0,unknown:0}
 for(const o of rows(list)){if(o.timing==='completed')r.completed++;else{r.open++;if(o.timing==='overdue')r.overdue++;if(o.timing==='unknown')r.unknown++}}
 return r
}

export function sortedFinance(finance,status,period,today=portalToday()){
 const order={overdue:0,current:1,future:2,undated:3,settled:4}
 return visibleFinance(finance,status,period,today).slice().sort((a,b)=>order[financeTiming(a,today)]-order[financeTiming(b,today)]||(a.due||'9999-99-99').localeCompare(b.due||'9999-99-99')||String(a.id).localeCompare(String(b.id)))
}
export function financePaymentHistory(records,period='all',today=portalToday()){
 return rows(records).flatMap(charge=>rows(charge.payments).filter(p=>p&&cents(p.value)>0).map(payment=>({charge,payment,date:validDay(payment.date)&&payment.date<=today?payment.date:''}))).filter(p=>period==='all'||(period==='undated'?!p.date:p.date.slice(0,7)===period)).sort((a,b)=>b.date.localeCompare(a.date)||String(a.charge.id).localeCompare(String(b.charge.id)))
}
export function financeHistoryTotal(history){return rows(history).reduce((n,p)=>n+cents(p.payment.value),0)/100}

// The dashboard reorders existing authorized cards; it never adds financial or legal facts.
export function portalHomeLayout(account={},today=portalToday()){
 const c=account.client||{},p=account.permissions||{},isPF=c.type==='PF',mei=!isPF&&c.type==='PJ'&&c.regime==='MEI',simples=!isPF&&c.type==='PJ'&&c.regime==='Simples Nacional',avulso=c.relationship==='Avulso'
 const subtitle=isPF?'Acompanhe seu atendimento e as informações disponibilizadas pelo escritório.':mei?'Acompanhe os prazos do seu MEI e os serviços do escritório.':simples?'Acompanhe a rotina da sua empresa no Simples Nacional.':'Acompanhe as informações e os serviços disponibilizados para sua empresa.'
 const obligations=p.agenda===true?portalObligationList(account,{},today):[]
 const overdue=obligations.filter(o=>o.timing==='overdue').length
 const waiting=portalServiceList(account,'active').filter(s=>s.status==='Aguardando cliente').length
 const cards=portalHomeSummary(account,today).map(card=>{
  let priority=0,attention=''
  if(card.key==='finance'){
   priority=avulso?20:40
   if(card.overdue>0){priority=100;attention='Honorários em atraso'}
   else if(card.nextDue===today){priority=90;attention='Vencimento hoje'}
  }
  if(card.key==='agenda'){priority=mei||simples?35:20;if(card.value===today){priority=75;attention=card.reference==='published'?'Prazo de hoje':'Referência de hoje'}}
  if(card.key==='obligations'){priority=15;if(overdue){priority=95;attention=overdue===1?'1 prazo vencido':overdue+' prazos vencidos'}}
  if(card.key==='services'){priority=avulso?60:10;if(waiting){priority=85;attention=waiting===1?'1 serviço aguarda você':waiting+' serviços aguardam você'}}
  return {...card,priority,attention}
 }).sort((a,b)=>b.priority-a.priority)
 return {subtitle,cards,profile:isPF?'Pessoa física':mei?'MEI':simples?'Simples Nacional':'Empresa'}
}
const consultationFormatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Belem',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export function portalConsultationLabel(timestamp){
 if(typeof timestamp!=='number'||!Number.isFinite(timestamp)||timestamp<=0||!Number.isFinite(new Date(timestamp).getTime()))return ''
 return consultationFormatter.format(new Date(timestamp)).replace(',','')+' (horário de Belém)'
}

// Public office channels only. Never concatenate client data into a third-party URL.
// Site remains intentionally unconfigured until a public canonical URL is confirmed.
const officeChannels=Object.freeze([
 {key:'whatsapp',label:'WhatsApp',detail:'Fale diretamente com seu contador.',value:'(91) 98148-9401',url:'https://wa.me/5591981489401?text=Ol%C3%A1%2C%20Luid!%20Preciso%20de%20ajuda%20com%20o%20Portal%20do%20Cliente.'},
 {key:'website',label:'Site oficial',detail:'Conheça os serviços do escritório.',value:'Endereço a confirmar',url:''},
 {key:'instagram',label:'Instagram',detail:'Acompanhe dicas e orientações.',value:'@contadorluidgabriell',url:'https://www.instagram.com/contadorluidgabriell/'},
 {key:'email',label:'E-mail',detail:'Entre em contato com o escritório.',value:'contadorluidgabriel@gmail.com',url:'mailto:contadorluidgabriel@gmail.com'}
].map(Object.freeze))
export function portalContactChannels(){return officeChannels.map(c=>({...c}))}
export function portalSections(permissions={}){return [...portalNavigation(permissions),'help']}
const helpTopics=Object.freeze([
 {key:'company',question:'Como atualizo os dados da minha empresa?',answer:'Confira as informações na página inicial. Se algum dado estiver incorreto, entre em contato com o escritório para solicitar a correção.',module:'company'},
 {key:'finance',question:'Como pagar meus honorários?',answer:'Abra Financeiro e consulte a cobrança. Use o PIX somente quando os dados estiverem disponíveis. O escritório registra o pagamento no MED; o Portal não faz a baixa automaticamente.',module:'finance'},
 {key:'finance',question:'Onde encontro faturas e recibos?',answer:'Acesse Financeiro. As faturas e os recibos ficam disponíveis conforme a situação da cobrança e os registros de pagamento do escritório.',module:'finance'},
 {key:'documents',question:'Onde encontro os documentos da empresa?',answer:'Abra Documentos e escolha a pasta disponibilizada. Use a conta Google autorizada pelo escritório. Para enviar arquivos ou solicitar acesso, fale com seu contador.',module:'documents'},
 {key:'agenda',question:'Como consultar os próximos prazos?',answer:'Abra Agenda, selecione o mês e consulte os compromissos disponíveis. Referências gerais não confirmam débitos nem pagamentos de tributos.',module:'agenda'},
 {key:'services',question:'Como acompanho um serviço contratado?',answer:'Abra Serviços e Processos para acompanhar as etapas e o progresso dos serviços disponibilizados pelo escritório.',module:'services'},
 {key:'agenda',question:'Como acompanhar as obrigações?',answer:'Abra Obrigações e filtre por departamento, competência ou situação. A conclusão registrada não confirma pagamento de imposto.',module:'obligations'},
 {key:'notices',question:'Como confirmar a leitura de um comunicado?',answer:'Abra Comunicados e use Marcar como lido, quando disponível. O escritório recebe a confirmação.',module:'notices'},
 {key:'public',question:'Como recuperar minha senha?',answer:'Solicite um novo link de acesso ao escritório. Na tela de login, use Recuperar acesso para consultar as orientações. Nunca compartilhe sua senha ou seu código de acesso.'},
 {key:'public',question:'Como instalar o Portal no celular?',answer:'Abra o Portal no navegador do celular. No Android, procure Instalar aplicativo ou Adicionar à tela inicial. No iPhone, abra no Safari, toque em Compartilhar e escolha Adicionar à Tela de Início, quando disponível.'},
 {key:'public',question:'Por que uma informação não aparece?',answer:'O escritório define os módulos e informações disponíveis para cada cliente. Caso precise de um documento ou informação, fale com seu contador.'}
].map(Object.freeze))
export function portalHelpTopics(permissions={}){
 return helpTopics.filter(t=>t.key==='public'||t.key==='company'||permissions?.[t.key]===true).map(t=>({...t}))
}

// Authorized current alerts. No invented event history or automatic payment status.
export const portalUtilitySections=permissions=>[...portalSections(permissions),'notifications','account']
const civilDays=(a,b)=>validDay(a)&&validDay(b)?Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000):NaN
export function portalNotifications(account={},today=portalToday()){
 if(!validDay(today))return []
 const p=account.permissions||{},items=[],seen=new Set()
 const add=(id,module,title,detail,priority=0,date='')=>{if(!id||seen.has(id))return;seen.add(id);items.push({id,module,title,detail,priority,date})}
 const interval=days=>days===0?'hoje':days===1?'amanhã':'em '+days+' dias'
 const deadline=due=>{const days=civilDays(due,today);return days>=0&&days<=5?days:null}
 if(p.finance===true)for(const c of rows(account.finance)){
  if(!c?.id||c.officeReceiver!==true)continue
  const timing=financeTiming(c,today),days=deadline(c.due)
  if(timing!=='settled'&&timing!=='undated'&&days!==null)add('finance|'+c.id+'|'+c.due,'finance',c.description||'Cobrança de serviços','Vencimento '+interval(days)+'. Consulte a cobrança no Financeiro.',days===0?90:50,c.due)
  const dates=rows(c.payments).filter(x=>x&&cents(x.value)>0&&validDay(x.date)&&civilDays(today,x.date)>=0&&civilDays(today,x.date)<=7).map(x=>x.date).sort()
  if(c.status==='Quitado'&&dates.length&&rows(c.payments).every(x=>validDay(x?.date)&&x.date<=today))add('payment|'+c.id+'|'+dates.at(-1),'finance','Pagamento registrado pelo escritório','Cobrança quitada no MED. Consulte seu histórico.',35,dates.at(-1))
 }
 if(p.agenda===true){
  const month=today.slice(0,7)
  for(const m of [month,shiftMonth(month,1)])for(const event of agendaMonthEvents(account,m,today)){
   if(event.kind==='finance'||event.status.startsWith('Concluída')||event.status.startsWith('Obrigação concluída'))continue
   const days=deadline(event.date);if(days===null)continue
   const reference=event.reference==='estimate'?'Previsão de vencimento ':event.reference==='general'?'Calendário geral: vencimento ':'Prazo publicado: '
   add('agenda|'+event.id+'|'+event.date,'agenda',event.title,reference+interval(days)+'.'+(event.kind==='tax'?' Confirme a guia; pagamento não informado.':' Consulte a Agenda.'),days===0?95:60,event.date)
  }
 }
 if(p.notices===true)for(const n of rows(account.notices))if(n?.id&&n.canConfirm===true&&!n.readAt)add('notice|'+n.id,'notices',n.title||'Comunicado do escritório','Comunicado aguardando confirmação de leitura.',n.important?100:70,n.date||'')
 if(p.services===true)for(const item of portalServiceList(account,'active'))if(item.id&&item.status==='Aguardando cliente')add('service|'+item.id,'services',item.title,'O escritório aguarda informações suas. Consulte o serviço.',80)
 return items.sort((a,b)=>b.priority-a.priority||String(a.date).localeCompare(String(b.date))||a.id.localeCompare(b.id))
}


/** Device-only install guidance. No account data or credentials are required. */
export function portalInstallMode({userAgent='',platform='',maxTouchPoints=0,standalone=false,canPrompt=false}={}){
 if(standalone)return 'installed'
 if(canPrompt)return 'native'
 const ua=String(userAgent),os=String(platform)
 if(/iPhone|iPad|iPod/i.test(ua)||(/Mac/i.test(os)&&Number(maxTouchPoints)>1))return 'ios'
 if(/Android/i.test(ua))return 'android'
 return 'desktop'
}
export function portalInstallGuide(mode){
 switch(mode){
 case 'installed':return {title:'Portal instalado',description:'Você está usando o Portal em uma janela de aplicativo.',steps:[]}
 case 'native':return {title:'Instalar o Portal',description:'Abra pelo ícone na tela inicial, sem precisar digitar o endereço.',steps:[],native:true}
 case 'ios':return {title:'Instalar no iPhone ou iPad',description:'Abra o endereço oficial no Safari.',steps:['Toque em Compartilhar.','Selecione Adicionar à Tela de Início. Se disponível, ative Abrir como App.','Toque em Adicionar e abra o Portal pelo ícone.']}
 case 'android':return {title:'Instalar no Android',description:'Abra o endereço oficial no Chrome ou em outro navegador compatível.',steps:['Abra o menu do navegador (⋮).','Escolha Instalar aplicativo ou Adicionar à tela inicial, conforme o navegador.','Confirme e abra o Portal pelo ícone.']}
 default:return {title:'Instalar no computador',description:'Use o Chrome ou Edge, se oferecer a opção de instalação.',steps:['Procure o ícone de instalação na barra de endereço ou a opção Aplicativos no menu.','Selecione Instalar. Se a opção não aparecer, salve o endereço nos favoritos.']}
 }
}
