import {financeDisplayTotals,financeByDueMonth,financeTiming,portalToday,visibleFinance,serviceProgress,portalModules,portalNavigation,portalHomeSummary,shiftMonth,agendaCategories,agendaMonthLabel,agendaCalendarDays,agendaMonthEvents,serviceGroup,portalServiceList,obligationDepartments,obligationCompetenceLabel,portalObligationList,obligationStats,sortedFinance,financePaymentHistory,financeHistoryTotal,portalHomeLayout,portalConsultationLabel,portalSections,portalContactChannels,portalHelpTopics,portalUtilitySections,portalNotifications,portalInstallMode,portalInstallGuide} from './presentation.mjs'
const root=document.getElementById('portal')
const message=document.getElementById('message')
const logout=document.getElementById('logout')
const bell=document.getElementById('notifications-toggle'),profile=document.getElementById('account-toggle')
// Store only the non-sensitive display preference; never persist account information.
const themeButton=document.getElementById('theme-toggle')
const systemTheme=matchMedia('(prefers-color-scheme: dark)')
const THEME_KEY='med-portal-theme'
let themeChoice=''
try{const saved=localStorage.getItem(THEME_KEY);if(['light','dark'].includes(saved))themeChoice=saved}catch{}
function applyTheme(){
 const dark=(themeChoice|| (systemTheme.matches?'dark':'light'))==='dark'
 document.documentElement.dataset.theme=dark?'dark':'light'
 themeButton?.setAttribute('aria-pressed',String(dark))
 themeButton?.setAttribute('title',dark?'Alternar para modo claro':'Alternar para modo escuro')
 const path=themeButton?.querySelector('path')
 if(path)path.setAttribute('d',dark?'M12 4v2m0 12v2M4 12h2m12 0h2M6.3 6.3l1.4 1.4m8.6 8.6 1.4 1.4m0-11.4-1.4 1.4m-8.6 8.6-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z':'M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z')
}
applyTheme()
themeButton?.addEventListener('click',()=>{themeChoice=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem(THEME_KEY,themeChoice)}catch{}applyTheme()})
systemTheme.addEventListener?.('change',()=>{if(!themeChoice)applyTheme()})
window.addEventListener('storage',e=>{if(e.key===THEME_KEY||e.key===null){themeChoice=['light','dark'].includes(e.newValue)?e.newValue:'';applyTheme()}})
const labels=Object.freeze({...portalModules,help:'Ajuda e Contato',notifications:'Notificações',account:'Minha conta'})
const categories=['Envio de documentos','Admissão','Demissão','Alteração cadastral','Outros serviços']
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})
const date=value=>value?value.slice(0,10).split('-').reverse().join('/'):'Sem data'
let account=null
let lastConsultedAt=0
let selected=null
let moreOpen=false
let sessionGeneration=0,refreshId=0,refreshPending=null,refreshController=null,authorizedAt=0,accountSignature='',expiryTimer=null,loggingOut=false,recoveringSession=false
const AUTH_FRESH_MS=15000,AUTH_MAX_MS=30000,REQUEST_TIMEOUT_MS=10000
const monotonicNow=()=>performance.now()
function invalidateOverview(){if(bell){bell.hidden=true;bell.querySelector('span').textContent='';bell.setAttribute('aria-label','Notificações')}if(profile)profile.hidden=true;lastConsultedAt=0;++sessionGeneration;++refreshId;refreshController?.abort();refreshController=null;refreshPending=null;authorizedAt=0;accountSignature='';clearTimeout(expiryTimer);expiryTimer=null}
function authorizationExpired(){return !!account&&monotonicNow()-authorizedAt>=AUTH_MAX_MS}
function scheduleExpiry(){clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(authorizationExpired())suspendOverview('Confirmando sua sessão.',true)},AUTH_MAX_MS+20)}
let financeStatus='payable',financePeriod='all',financeTab='charges',financeLimit=25,historyPeriod='all',historyLimit=25
let renderedDay='',agendaMonth='',agendaCategory='all',agendaDay='',agendaLimit=30
const AGENDA_PAGE_SIZE=30
let serviceFilter='active',serviceLimit=20
const expandedServices=new Set()
let noticeFilter='all',noticeLimit=20
let obligationFilter='open',obligationDepartment='all',obligationCompetence='all',obligationLimit=25

function node(tag,text,props={}) {
  const element=document.createElement(tag)
  if(text) element.textContent=text
  return Object.assign(element,props)
}
function button(label,action) {
  const el=node('button',label,{type:'button'})
  el.addEventListener('click',action)
  return el
}
// Keep installation state in memory only. Never cache client content.
let installPrompt=null
let installPending=false
let installFeedback=''
const standaloneMedia=matchMedia('(display-mode: standalone)')
function currentInstallMode(){
 return portalInstallMode({
  userAgent:navigator.userAgent,platform:navigator.platform,maxTouchPoints:navigator.maxTouchPoints,
  standalone:standaloneMedia.matches||navigator.standalone===true,canPrompt:!!installPrompt
 })
}
function updateInstallCards(){
 for(const card of document.querySelectorAll('[data-portal-install-guide]'))fillInstallCard(card)
}
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();installPrompt=event;installFeedback='';updateInstallCards()
})
window.addEventListener('appinstalled',()=>{
 installPrompt=null;installFeedback='Instalação informada pelo navegador. Abra o Portal pelo novo ícone.';updateInstallCards()
})
standaloneMedia.addEventListener?.('change',updateInstallCards)
function fillInstallCard(card){
 const guide=portalInstallGuide(currentInstallMode())
 const heading=node('h3',guide.title),description=node('p',guide.description,{className:'portal-muted'})
 card.replaceChildren(heading,description)
 if(guide.steps.length){
  const steps=node('ol')
  for(const step of guide.steps)steps.append(node('li',step))
  card.append(steps)
 }
 if(guide.native){
  const action=button('Instalar aplicativo',async()=>{
   if(installPending||!installPrompt)return
   const event=installPrompt
   installPending=true;action.disabled=true;installPrompt=null
   try{
    await event.prompt()
    const result=await event.userChoice
    installFeedback=result?.outcome==='accepted'?'Solicitação de instalação aceita. Confira se o ícone apareceu.':'Instalação não concluída. Você pode tentar pelo menu do navegador.'
   }catch{installFeedback='Não foi possível abrir a instalação. Use o menu do navegador.'}
   finally{installPending=false;updateInstallCards()}
  })
  action.className='primary';action.disabled=installPending;card.append(action)
 }
 if(installFeedback){const feedback=node('p',installFeedback,{className:'portal-muted'});feedback.setAttribute('role','status');card.append(feedback)}
 card.append(node('small','O Portal precisa de internet. Nenhum documento ou dado da empresa é salvo para acesso offline.',{className:'portal-muted'}))
}
function installCard(){
 const card=node('section',null,{className:'portal-settings-card portal-install-guide'})
 card.dataset.portalInstallGuide=''
 fillInstallCard(card)
 return card
}
function field(label,input) {
  const el=node('label',null,{className:'field'})
  input.setAttribute('aria-label',label)
  el.append(node('span',label),input)
  return el
}
const input=(name,type='text',props={})=>node('input',null,{name,type,required:true,...props})
function say(value='') { message.textContent=value }

async function api(route,body,signal) {
  const response=await fetch('/api/portal/'+route,body===undefined?{cache:'no-store',signal}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal,
  })
  if(!response.ok) {
    const error=await response.json()
    throw Object.assign(Error(error.error),{status:response.status})
  }
  return ['document','finance-document'].includes(route)?response.blob():response.json()
}

function signIn(mode='login',activationCode='') {
  invalidateOverview()
  loggingOut=false
  recoveringSession=false
  account=null
  selected=null
  moreOpen=false
  document.body.classList.remove('portal-signed-in')
  financeStatus='payable';financeLimit=25;historyPeriod='all';historyLimit=25
  serviceFilter='active';serviceLimit=20;expandedServices.clear()
  noticeFilter='all';noticeLimit=20
  obligationFilter='open';obligationDepartment='all';obligationCompetence='all';obligationLimit=25
  agendaMonth='';agendaCategory='all';agendaDay='';agendaLimit=AGENDA_PAGE_SIZE
  renderedDay=''
  financePeriod='all'
  financeTab='charges'
  logout.hidden=true
  const form=node('form',null,{className:'login-card'})
  form.append(node('h1',mode==='login'?'Entrar no portal':mode==='activate'?'Definir senha':'Recuperar acesso'))
  if(mode==='recover') {
    form.append(node('p','Peça ao escritório um novo link para definir a senha. Se receber um código, escolha Primeiro acesso.'))
  } else {
    form.append(field('CPF ou CNPJ',input('document','text',{maxLength:32,autocomplete:'username'})))
    if(mode==='activate') {
      if(activationCode) form.append(input('claim','hidden',{value:activationCode}))
      else form.append(field('Código de uso único',input('claim','text',{maxLength:43,autocomplete:'one-time-code'})))
    }
    form.append(field(mode==='login'?'Senha':'Nova senha',input('password','password',{autocomplete:mode==='login'?'current-password':'new-password'})))
    if(mode==='activate'){
      form.append(field('Confirme a nova senha',input('confirm','password',{autocomplete:'new-password'})))
      form.append(node('p','Use pelo menos 8 caracteres.',{className:'hint'}))
    }
    const submit=node('button',mode==='login'?'Entrar':'Salvar senha',{type:'submit',className:'primary'})
    form.append(submit)
    form.addEventListener('submit',async event=>{
      event.preventDefault()
      if(submit.disabled||!root.contains(form))return
      const values=Object.fromEntries(new FormData(form))
      if(mode==='activate' && values.password!==values.confirm){say('As senhas precisam ser iguais.');return}
      delete values.confirm
      const generation=sessionGeneration
      submit.disabled=true
      for(const control of form.querySelectorAll('nav button'))control.disabled=true
      say()
      try {await api(mode,values);if(generation!==sessionGeneration||!root.contains(form))return;form.reset();await refresh(true)}
      catch(error){if(generation===sessionGeneration)say(error.message)}
      finally{submit.disabled=false;for(const control of form.querySelectorAll('nav button'))control.disabled=false}
    })
  }
  const nav=node('nav')
  for(const [key,label] of [['login','Entrar'],['activate','Primeiro acesso'],['recover','Recuperar acesso']]){
    if(key!==mode) nav.append(button(label,()=>{say();signIn(key);root.querySelector('h1').tabIndex=-1;root.querySelector('h1').focus()}))
  }
  form.append(nav)
  root.replaceChildren(form)
  if(mode==='login'&&currentInstallMode()!=='installed')root.append(installCard())
  root.setAttribute('aria-busy','false')
}
// A temporary transport failure is not a revoked session. Remove all private UI,
// then recover only through a fresh authenticated server response.
function suspendOverview(message='Não foi possível confirmar a conexão.', retry=false){
  if(loggingOut)return
  signIn()
  recoveringSession=true
  const card=node('section',null,{className:'login-card'})
  card.append(node('h1','Reconectar ao portal'),node('p',message),node('p','Os dados ficam protegidos até que o acesso seja confirmado novamente.'),button('Tentar novamente',()=>void refresh(true)),button('Entrar com outra conta',()=>{say();signIn()}))
  root.replaceChildren(card)
  root.setAttribute('aria-busy','false')
  say()
  if(retry&&!document.hidden&&navigator.onLine!==false)void refresh()
}
function article(title,...lines) {
  const el=node('article')
  el.append(node('h3',title),...lines.filter(Boolean).map(line=>node('p',line)))
  return el
}
async function download(id,control,type) {
  control.disabled=true
  const generation=sessionGeneration,signature=accountSignature
  try {
    const blob=await api(type?'finance-document':'document',type?{id,type}:{id})
    if(generation!==sessionGeneration||loggingOut||!account||signature!==accountSignature||authorizationExpired())return
    const url=URL.createObjectURL(blob)
    const link=node('a',null,{href:url,download:type==='receipt'?'recibo.pdf':type==='invoice'?'fatura.pdf':'documento.pdf'})
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  } catch(error) {
    if(generation!==sessionGeneration)return
    if(error.status===401)signIn()
    say(error.message)
  } finally {control.disabled=false}
}
function requestForm() {
  const form=node('form')
  const category=node('select',null,{name:'category',required:true})
  for (const value of categories) category.append(node('option',value))
  form.append(field('Categoria',category),field('Assunto',input('title','text',{maxLength:120})),
    field('Mensagem',node('textarea',null,{name:'body',required:true,maxLength:1500})))
  const submit=node('button','Enviar solicitação',{type:'submit'})
  form.append(submit)
  const id=crypto.randomUUID()
  form.addEventListener('submit',async event=>{
    event.preventDefault()
    submit.disabled=true
    try {
      await api('request',{...Object.fromEntries(new FormData(form)),id})
      form.reset()
      await refresh()
      say('Solicitação enviada.')
    } catch(error) {say(error.message);if(error.status===401)signIn()}
    finally{submit.disabled=false}
  })
  return form
}
function financeHeader(panel,records){
  const today=renderedDay||portalToday()
  const totals=financeByDueMonth(records,today)
  const month=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(today+'T12:00:00Z'))
  panel.append(node('p','Honorários e serviços contábeis · Pagamentos ao escritório',{className:'portal-finance-scope'}),node('p','Resumo financeiro · '+month,{className:'portal-muted'}))
  const metrics=node('div',null,{className:'portal-metrics'})
  for(const [label,value] of [['A pagar neste mês',totals.current],['Em atraso',totals.overdue],['Próximos meses',totals.future],...(totals.undated>0?[['Sem vencimento informado',totals.undated]]:[])]){
    const metric=node('div',null,{className:'portal-metric'})
    metric.append(node('span',label),node('strong',currency.format(value)))
    metrics.append(metric)
  }
  if(account.financeReviewCount>0)panel.append(node('p','Algumas cobranças precisam de conferência do escritório e não foram incluídas nos totais. Entre em contato para confirmar os valores.',{className:'finance-review-warning'}))
  panel.append(metrics,node('p','A pagar neste mês: apenas vencimentos ainda não vencidos. Os atrasos estão separados. Cobranças futuras não compõem o valor a pagar neste mês.',{className:'portal-muted'}))
  const tabs=node('nav',null,{className:'finance-tabs'})
  tabs.setAttribute('aria-label','Seções financeiras')
  for(const [key,label] of [['charges','Cobranças'],['history','Histórico'],['contract','Serviços contratados']]){
    const control=button(label,()=>{financeTab=key;financeLimit=25;historyLimit=25;render();root.querySelector('.finance-tabs [aria-pressed=true]')?.focus()})
    control.setAttribute('aria-pressed',String(financeTab===key));tabs.append(control)
  }
  panel.append(tabs)
  if(financeTab!=='charges')return
  const filters=node('div',null,{className:'portal-filters'})
  const status=node('select')
  for(const [value,label] of [['payable','Mês atual e atrasos'],['open','Todas em aberto'],['current','A pagar neste mês'],['overdue','Em atraso'],['future','Próximos meses'],['undated','Sem vencimento'],['Quitado','Pagas'],['Cancelado','Canceladas'],['all','Todas']])status.append(node('option',label,{value}))
  status.value=financeStatus
  const period=node('select')
  period.append(node('option','Todas',{value:'all'}))
  for(const value of [...new Set(records.map(c=>c.competence).filter(v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v)))].sort().reverse())period.append(node('option',value.split('-').reverse().join('/'),{value}))
  if(![...period.options].some(o=>o.value===financePeriod))financePeriod='all'
  period.value=financePeriod
  status.addEventListener('change',()=>{financeStatus=status.value;financeLimit=25;render();root.querySelector('.portal-filters select')?.focus()})
  period.addEventListener('change',()=>{financePeriod=period.value;financeLimit=25;render();root.querySelectorAll('.portal-filters select')[1]?.focus()})
  filters.append(field('Situação',status),field('Competência',period))
  panel.append(filters)
}
function financeStatusLabel(item){
  if(item.status==='Cancelado')return 'Cancelada'
  if(item.status==='Quitado')return 'Paga'
  if(item.balance===0)return 'Sem saldo a pagar'
  const timing=financeTiming(item,renderedDay||portalToday())
  if(timing==='current'&&item.due===(renderedDay||portalToday()))return item.status==='Parcial'?'Pagamento parcial · Vence hoje':'Vence hoje'
  if(timing==='future')return item.status==='Parcial'?'Pagamento parcial · Mês futuro':'Cobrança futura'
  if(timing==='undated')return 'Sem vencimento informado'
  if(item.status==='Parcial')return timing==='overdue'?'Pagamento parcial · Em atraso':'Pagamento parcial'
  return timing==='overdue'?'Em atraso':'Aguardando pagamento'
}
function financeCard(item){
  const entry=node('article',null,{className:'finance-charge'})
  const heading=node('div',null,{className:'finance-charge-heading'})
  const status=node('span',financeStatusLabel(item),{className:'finance-state '+(item.status==='Quitado'?'paid':item.status==='Cancelado'?'neutral':financeTiming(item,renderedDay||portalToday())==='overdue'?'late':'pending')})
  heading.append(node('h3',item.description),status)
  entry.append(heading,node('p',(item.competence?'Competência: '+item.competence.split('-').reverse().join('/')+' · ':'')+'Vencimento: '+date(item.due),{className:'portal-muted'}))
  const amount=node('div',null,{className:'finance-amount'})
  amount.append(node('span',item.status==='Quitado'?'Total pago':item.status==='Cancelado'?'Valor cancelado':financeTiming(item,renderedDay||portalToday())==='future'?'Saldo futuro':'Saldo a pagar'),node('strong',currency.format(item.status==='Quitado'?item.cash:item.status==='Cancelado'?item.total:item.balance)))
  entry.append(amount)
  const details=node('details',null,{className:'portal-history'})
  details.append(node('summary','Detalhamento da cobrança'))
  for(const [label,value] of [['Valor original',item.total],['Recebido',item.cash],['Descontos',item.discounts],['Acréscimos',item.surcharges],['Saldo restante',item.balance]])if(typeof value==='number')details.append(node('p',label+': '+currency.format(value)))
  for(const payment of item.payments||[])details.append(node('p','Recebimento: '+(payment.date?date(payment.date):'Data não informada')+' · '+currency.format(payment.value)))
  entry.append(details)
  const controls=node('div',null,{className:'finance-actions'})
  if(item.invoiceAvailable===true){const c=button('Baixar fatura',()=>download(item.id,c,'invoice'));controls.append(c)}
  if(item.receiptAvailable===true){const c=button('Baixar recibo',()=>download(item.id,c,'receipt'));controls.append(c)}
  if(controls.children.length)entry.append(controls)
  const pix=account.financePix
  if(item.balance>0&&item.status!=='Cancelado'&&item.status!=='Quitado'&&item.pixAvailable!==false&&pix?.key){
    const pay=node('details',null,{className:'finance-pix'})
    pay.append(node('summary',financeTiming(item,renderedDay||portalToday())==='future'?'Antecipar via PIX':'Pagar via PIX'),node('p','Chave e-mail: '+pix.key),node('p','Beneficiário: '+pix.name),node('p','Instituição: '+pix.bank))
    const copy=button('Copiar chave PIX',async()=>{try{await navigator.clipboard.writeText(pix.key);say('Chave PIX copiada.')}catch{say('Não foi possível copiar. Selecione a chave PIX e copie manualmente.')}})
    copy.className='finance-copy'
    pay.append(copy,node('p','Confira o beneficiário antes de pagar. A baixa é realizada pelo escritório no MED.',{className:'portal-muted'}))
    entry.append(pay)
  }else if(item.balance>0&&item.status!=='Cancelado'&&item.officeReceiver===false)entry.append(node('p','Confirme com o escritório os dados de pagamento desta cobrança.',{className:'portal-muted'}))
  return entry
}
function financeExtras(panel,records){
  if(financeTab==='history'){
    const all=financePaymentHistory(records,'all',renderedDay),period=node('select')
    period.append(node('option','Todos os períodos',{value:'all'}))
    for(const month of [...new Set(all.filter(x=>x.date).map(x=>x.date.slice(0,7)))].sort().reverse())period.append(node('option',month.split('-').reverse().join('/'),{value:month}))
    if(all.some(x=>!x.date))period.append(node('option','Data não informada',{value:'undated'}))
    if(![...period.options].some(o=>o.value===historyPeriod))historyPeriod='all'
    period.value=historyPeriod;period.addEventListener('change',()=>{historyPeriod=period.value;historyLimit=25;render();root.querySelector('.finance-history-filter select')?.focus()})
    const filters=node('div',null,{className:'finance-history-filter'});filters.append(field('Mês do pagamento',period));panel.append(filters)
    const payments=financePaymentHistory(records,historyPeriod,renderedDay)
    const summary=node('div',null,{className:'portal-metric finance-history-summary'});summary.append(node('span','Total de baixas registradas no filtro'),node('strong',currency.format(financeHistoryTotal(payments))));panel.append(summary)
    panel.append(node('p','Histórico conforme as baixas registradas no MED, inclusive cobranças posteriormente canceladas. Não representa extrato bancário.',{className:'portal-muted'}))
    if(!payments.length)panel.append(node('p','Nenhum pagamento registrado neste período.'))
    for(const {charge:c,payment:p,date:paidDate} of payments.slice(0,historyLimit)){
      const entry=article(c.description,(paidDate?date(paidDate):'Data não informada')+' · '+currency.format(p.value),'Situação da cobrança: '+financeStatusLabel(c),c.competence?'Competência: '+c.competence.split('-').reverse().join('/'):'')
      if(p.discount>0||p.surcharge>0)entry.append(node('p','Descontos: '+currency.format(p.discount||0)+' · Acréscimos: '+currency.format(p.surcharge||0)))
      if(c.receiptAvailable===true){const control=button('Baixar recibo da cobrança',()=>download(c.id,control,'receipt'));entry.append(control)}
      panel.append(entry)
    }
    if(payments.length>historyLimit)panel.append(button('Mostrar mais pagamentos ('+(payments.length-historyLimit)+')',()=>{historyLimit+=25;render()}))
  }else if(financeTab==='contract'){
    const c=account.financeContract
    if(c)panel.append(article(c.description,c.periodicity+' · '+currency.format(c.value),'Conforme cadastro do escritório.'))
    else panel.append(node('p','Nenhum serviço recorrente informado no cadastro.'))
  }
}
const iconPaths={help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4m0 3h.01',whatsapp:'M20.5 11.7a8.5 8.5 0 0 1-12.8 7.4L3 20l1.1-4.5A8.5 8.5 0 1 1 20.5 11.7ZM8 8c0 4 3 7 7 7l1-2-3-1-1 1-2-2 1-1-1-3-2 1Z',website:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2c-5 5-5 15 0 20m0-20c5 5 5 15 0 20',instagram:'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm5-9h.01',email:'M3 5h18v14H3ZM3 5l9 8 9-8',
 company:'M3 21h18M5 21V3h14v18M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M10 21v-3h4v3',
 documents:'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3zM3 10h18',
 agenda:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-11 4h2m2 0h2m-6 3h2',
 finance:'M3 6h17v14H3zM3 6l13-3v3m4 5h2v5h-6v-5z',
 notices:'M3 11v4h4l10 5V6L7 11zm4 4 2 5m11-8h2',
 services:'M3 4h6v6H3zm12 10h6v6h-6zM9 7h7a2 2 0 0 1 2 2v5M6 10v7h9',
 obligations:'M8 4h8v3H8zM8 5H5v16h14V5h-3m-8 9 2 2 4-5m-6 7h7',
 more:'M4 12h1m6 0h1m6 0h1',
 arrow:'m9 18 6-6-6-6',
 copy:'M8 8h12v12H8zM16 8V4H4v12h4'
}
function glyph(key){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false')
 path.setAttribute('d',iconPaths[key]||iconPaths.arrow);svg.append(path);return svg
}
async function navigate(key,filter){
 if(loggingOut||!account||!portalUtilitySections(account.permissions).includes(key))return
 if(authorizationExpired()){suspendOverview('Confirmando sua sessão.',true);return}
 if(key==='finance'&&filter){financeStatus=filter;financePeriod='all';financeTab='charges';financeLimit=25}
 if(key==='agenda'&&typeof filter==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(filter)){agendaMonth=filter.slice(0,7);agendaDay=filter;agendaCategory='all';agendaLimit=AGENDA_PAGE_SIZE}else if(key==='agenda'&&!agendaMonth)agendaMonth=portalToday().slice(0,7)
 selected=key;moreOpen=false;say();render()
 root.querySelector('.portal-panel h2, .company-title')?.focus({preventScroll:true})
 // Render the last authorized response now; a single background request renews authorization.
 if(monotonicNow()-authorizedAt>=AUTH_FRESH_MS)void refresh()
}
function portalNav(modules){
 const nav=node('nav',null,{className:'portal-module-nav'})
 nav.setAttribute('aria-label','Módulos disponíveis')
 const primary=['company','documents','agenda','finance'].filter(k=>modules.includes(k))
 const rest=modules.filter(k=>!primary.includes(k))
 const item=key=>{
  const control=button('',()=>navigate(key))
  control.append(glyph(key),node('span',labels[key]))
  control.dataset.module=key;control.setAttribute('aria-pressed',String(key===selected))
  control.setAttribute('aria-label',labels[key]);return control
 }
 for(const key of primary)nav.append(item(key))
 if(rest.length){
  const more=button('',()=>{moreOpen=!moreOpen;menu.classList.toggle('is-open',moreOpen);more.setAttribute('aria-expanded',String(moreOpen));if(moreOpen)menu.querySelector('button')?.focus()})
  more.className='portal-more-toggle';more.append(glyph('more'),node('span','Mais'))
  more.setAttribute('aria-expanded',String(moreOpen));more.setAttribute('aria-controls','portal-more-menu')
  const menu=node('div',null,{className:'portal-more-menu'+(moreOpen?' is-open':''),id:'portal-more-menu'})
  for(const key of rest)menu.append(item(key))
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){moreOpen=false;menu.classList.remove('is-open');more.setAttribute('aria-expanded','false');more.focus()}})
  nav.append(more,menu)
 }
 return nav
}
function infoRow(label,value){
 const row=node('div',null,{className:'company-info-row'})
 row.append(node('dt',label),node('dd',value||'Não informado'));return row
}
function companySection(title,fields){
 const card=node('section',null,{className:'company-card'})
 card.append(node('h3',title))
 const dl=node('dl');for(const [label,value] of fields)dl.append(infoRow(label,value))
 card.append(dl);return card
}
function updateConsultationLabel(){
 const el=root.querySelector('.company-consultation time')
 if(!el||!lastConsultedAt)return
 el.dateTime=new Date(lastConsultedAt).toISOString()
 el.textContent=portalConsultationLabel(lastConsultedAt)
}
function companyHome(){
 const c=account.client||{},isPF=c.type==='PF'
 const wrap=node('section',null,{className:'company-home'})
 const title=node('h2',isPF?'Meu cadastro':'Minha Empresa',{className:'company-title',tabIndex:-1})
 const today=renderedDay||portalToday(),layout=portalHomeLayout(account,today)
 wrap.append(title,node('p',layout.subtitle,{className:'company-subtitle'}))
 const hero=node('section',null,{className:'company-hero'})
 const top=node('div',null,{className:'company-hero-top'})
 const emblem=node('div',null,{className:'company-emblem'});emblem.append(glyph('company'))
 const identity=node('div',null,{className:'company-identity'})
 identity.append(node('span',isPF?'PESSOA FÍSICA':'IDENTIFICAÇÃO DA EMPRESA',{className:'company-kicker'}),node('h1',c.name||'Cliente'))
 if(c.tradeName&&c.tradeName!==c.name)identity.append(node('p',c.tradeName))
 top.append(emblem,identity);hero.append(top)
 const docs=node('div',null,{className:'company-document'})
 const doc=node('div');doc.append(node('span',isPF?'CPF (parcial)':'CNPJ'),node('strong',c.document||'Não informado'));docs.append(doc)
 if(!isPF&&c.document){
  const copy=button('',async()=>{try{await navigator.clipboard.writeText(c.document);say('CNPJ copiado.')}catch{say('Selecione o CNPJ para copiar manualmente.')}})
  copy.append(glyph('copy'),node('span','Copiar'));copy.setAttribute('aria-label','Copiar CNPJ');docs.append(copy)
 }
 hero.append(docs)
 const tags=node('div',null,{className:'company-tags'})
 if(c.officeStatus)tags.append(node('span','Cadastro no escritório: '+c.officeStatus,{className:'company-status'}))
 if(c.regime)tags.append(node('span',c.regime))
 hero.append(tags,node('p','Informações do cadastro do escritório, não consulta à Receita Federal.',{className:'company-disclaimer'}))
 wrap.append(hero)
 const consultation=node('div',null,{className:'company-consultation'})
 const stamp=node('time',portalConsultationLabel(lastConsultedAt),{dateTime:lastConsultedAt?new Date(lastConsultedAt).toISOString():''})
 consultation.append(node('span','Última consulta ao MED'),stamp,node('small','Indica a consulta dos dados, não a data de alteração do cadastro.'));wrap.append(consultation)
 if(account.permissions?.notices===true&&Array.isArray(account.notices)&&account.notices.length){
  const important=account.notices.find(n=>n.important===true&&!n.readAt),unread=account.notices.filter(n=>n.canConfirm&&!n.readAt).length
  const notice=button('',()=>navigate('notices'));notice.className='company-notice-link';notice.append(glyph('notices'),node('span',important?'Comunicado importante: '+important.title:unread?unread+' comunicado(s) aguardando leitura':account.notices.length===1?'1 comunicado disponível':account.notices.length+' comunicados disponíveis'),glyph('arrow'));wrap.append(notice)
 }
 const summary=layout.cards
 if(summary.length){
  const section=node('section',null,{className:'company-overview'})
  section.append(node('h3','Visão geral'))
  const cards=node('div',null,{className:'company-summary-grid'})
  for(const item of summary){
   const control=button('',()=>navigate(item.key,item.filter));control.className='company-summary-card'
   const top=node('div',null,{className:'company-summary-top'}),header=node('div',null,{className:'company-summary-title'})
   header.append(glyph(item.key),node('span',item.label));top.append(header,glyph('arrow'));control.append(top)
   if(item.kind==='finance'){
    control.classList.add('company-finance-summary');control.append(node('small','Pagamentos ao escritório'))
    const metrics=node('div',null,{className:'company-finance-metrics'})
    for(const [label,value,key] of [['A pagar neste mês',item.current,'current'],['Em atraso',item.overdue,'overdue']]){
     const metric=node('div',null,{className:'company-finance-metric'});metric.dataset.metric=key;metric.append(node('span',label),node('strong',currency.format(value)));metrics.append(metric)
    }
    control.append(metrics)
    if(item.undated>0)control.append(node('small','Sem vencimento informado: '+currency.format(item.undated)))
    if(account.financeReviewCount>0)control.append(node('small','Há cobranças que precisam de conferência do escritório.'))
    const next=node('div',null,{className:'company-finance-next'})
    next.append(node('span','Próximo vencimento'),node('strong',item.nextDue?date(item.nextDue):'Sem cobrança futura'))
    if(item.nextFuture)next.append(node('small','Cobrança de mês futuro'))
    control.append(next)
   }else if(item.key==='agenda'){
    control.classList.add('company-tax-summary')
    if(item.reference!=='none')control.append(node('small',item.reference==='published'?'Prazo publicado pelo escritório':item.reference==='general'?'Calendário geral · Receita Federal':'Previsão pela regra geral'))
    control.append(node('strong',item.value?date(item.value):'Sem prazo'),node('span',item.detail,{className:'company-summary-label'}))
    if(item.competence)control.append(node('small','Competência: '+item.competence.split('-').reverse().join('/')))
    if(item.reference==='general'||item.reference==='estimate')control.append(node('small','Confirme a guia, feriados e eventuais prorrogações. Não indica débito nem pagamento.'))
   }else control.append(node('strong',String(item.value)),node('small',item.detail))
   if(item.attention){control.classList.add('company-attention-card');control.append(node('span',item.attention,{className:'company-attention-label'}))}
   control.setAttribute('aria-label','Abrir '+labels[item.key]);cards.append(control)
  }
  section.append(cards);wrap.append(section)
 }
 const fields=node('div',null,{className:'company-data-grid'})
 const registration=isPF?[['Nome',c.name]]:[['Razão social',c.name],['Nome fantasia',c.tradeName],['Tributação',c.regime],['Atividade',c.activity]]
 fields.append(companySection('Dados cadastrais',registration),companySection('Endereço e contato',[['Endereço',c.address],['E-mail',c.email],['Telefone',c.phone]]),companySection('Relacionamento com o escritório',[['Escritório','Contador Luid Gabriel'],['Tipo de atendimento',c.relationship],['Cliente desde',c.since?date(c.since):'']]))
 wrap.append(fields,node('p','Os dados são mantidos pelo escritório. Caso identifique alguma divergência, fale com seu contador.',{className:'company-subtitle'}))
 const contact=node('section',null,{className:'company-help-card'})
 const contactText=node('div');contactText.append(node('strong','Precisa de ajuda?'),node('span','Fale com o escritório pelo WhatsApp.'))
 const whats=portalContactChannels().find(c=>c.key==='whatsapp')
 const direct=node('a',null,{href:whats.url,target:'_blank',rel:'noopener noreferrer',className:'company-whatsapp'});direct.append(glyph('whatsapp'),node('span','WhatsApp'))
 contact.append(contactText,direct);wrap.append(contact)
 return wrap
}
function renderAgenda(panel){
 const today=renderedDay||portalToday(),current=today.slice(0,7)
 if(!agendaMonth)agendaMonth=current
 const events=agendaMonthEvents(account,agendaMonth,today)
 const filtered=events.filter(e=>agendaCategory==='all'||e.kind===agendaCategory)
 const grouped=new Map()
 for(const e of filtered){if(!grouped.has(e.date))grouped.set(e.date,[]);grouped.get(e.date).push(e)}
 function changeMonth(month){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month<'1900-01'||month>'2199-12')return
  agendaMonth=month;agendaDay='';agendaLimit=AGENDA_PAGE_SIZE;render()
 }
 const wrapper=node('div',null,{className:'portal-agenda'})
 const head=node('div',null,{className:'agenda-toolbar'})
 const prev=button('‹',()=>changeMonth(shiftMonth(agendaMonth,-1))),next=button('›',()=>changeMonth(shiftMonth(agendaMonth,1)))
 prev.setAttribute('aria-label','Mês anterior da agenda');next.setAttribute('aria-label','Próximo mês da agenda')
 prev.disabled=agendaMonth==='1900-01';next.disabled=agendaMonth==='2199-12'
 const month=node('h3',agendaMonthLabel(agendaMonth),{className:'agenda-month'})
 const now=button('Mês atual',()=>changeMonth(current));now.className='agenda-today-button'
 head.append(prev,month,next,now);wrapper.append(head)
 const filters=node('div',null,{className:'agenda-category-filters'})
 filters.setAttribute('aria-label','Categorias da agenda')
 for(const [key,label] of [['all','Todos'],...Object.entries(agendaCategories).filter(([k])=>k!=='finance'||account.permissions.finance===true)]){
  const control=button(label,()=>{agendaCategory=key;agendaDay='';agendaLimit=AGENDA_PAGE_SIZE;render();root.querySelector('.agenda-category-filters [aria-pressed=true]')?.focus()})
  control.setAttribute('aria-pressed',String(agendaCategory===key));filters.append(control)
 }
 if(agendaCategory==='finance'&&account.permissions.finance!==true){agendaCategory='all';return renderAgenda(panel)}
 wrapper.append(filters)
 const calendar=node('div',null,{className:'agenda-calendar'})
 for(const name of ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'])calendar.append(node('span',name,{className:'agenda-weekday'}))
 for(const day of agendaCalendarDays(agendaMonth)){
  if(!day){calendar.append(node('div',null,{className:'agenda-empty-day'}));continue}
  const items=grouped.get(day)||[],control=button('',()=>{agendaDay=agendaDay===day?'':day;agendaLimit=AGENDA_PAGE_SIZE;render();root.querySelector('[data-agenda-day="'+day+'"]')?.focus({preventScroll:true})})
  control.className='agenda-day';control.dataset.agendaDay=day
  control.setAttribute('aria-label',date(day)+' · '+items.length+' compromisso(s)');control.setAttribute('aria-pressed',String(agendaDay===day))
  if(day===today)control.setAttribute('aria-current','date')
  control.append(node('span',String(Number(day.slice(-2)))))
  if(items.length){const dots=node('span',null,{className:'agenda-dots'});for(const kind of new Set(items.map(e=>e.kind)))dots.append(node('i',null,{className:'agenda-dot '+kind}));control.append(dots)}
  calendar.append(control)
 }
 wrapper.append(calendar)
 const legend=node('div',null,{className:'agenda-legend'})
 for(const [key,label] of Object.entries(agendaCategories).filter(([k])=>k!=='finance'||account.permissions.finance===true)){const item=node('span');item.append(node('i',null,{className:'agenda-dot '+key}),node('span',label));legend.append(item)}
 wrapper.append(legend)
 const list=agendaDay?filtered.filter(e=>e.date===agendaDay):filtered
 const listHeader=node('div',null,{className:'agenda-list-header'})
 listHeader.append(node('h3',agendaDay?'Compromissos de '+date(agendaDay):'Compromissos do mês'),node('span',list.length+' registro(s)',{className:'portal-muted'}))
 if(agendaDay)listHeader.append(button('Ver mês completo',()=>{agendaDay='';agendaLimit=AGENDA_PAGE_SIZE;render()}))
 wrapper.append(listHeader)
 if(!list.length)wrapper.append(node('p','Nenhum compromisso disponível para este período.',{className:'portal-muted'}))
 const rows=node('div',null,{className:'agenda-event-list'})
 for(const e of list.slice(0,agendaLimit)){
  const row=node('article',null,{className:'agenda-event '+e.kind})
  const day=node('div',null,{className:'agenda-event-date'});day.append(node('strong',e.date.slice(-2)),node('small',e.date.slice(5,7)+'/'+e.date.slice(0,4)))
  const content=node('div',null,{className:'agenda-event-content'});content.append(node('small',agendaCategories[e.kind]),node('h4',e.title),node('span',e.status))
  if(e.competence)content.append(node('small','Competência: '+e.competence.split('-').reverse().join('/')))
  if(e.balance!==null&&e.kind==='finance')content.append(node('strong',currency.format(e.balance)+' em aberto'))
  row.append(day,content);rows.append(row)
 }
 wrapper.append(rows)
 if(list.length>agendaLimit){const more=button('Mostrar mais ('+(list.length-agendaLimit)+')',()=>{agendaLimit+=AGENDA_PAGE_SIZE;render()});wrapper.append(more)}
 wrapper.append(node('p','Os honorários são cobranças do escritório. Prazos tributários de referência não confirmam débito, pagamento ou entrega. Confira as guias e eventuais prorrogações com o contador.',{className:'portal-muted agenda-footnote'}))
 panel.append(wrapper)
}
function renderServices(panel){
 const all=portalServiceList(account,'all'),active=portalServiceList(account,'active'),completed=portalServiceList(account,'completed'),cancelled=portalServiceList(account,'cancelled')
 const wrap=node('section',null,{className:'portal-services-center'})
 wrap.append(node('p','Acompanhe os serviços disponibilizados pelo escritório. As informações refletem o andamento registrado no MED.',{className:'portal-muted'}))
 const stats=node('div',null,{className:'service-stats'})
 for(const [label,count] of [['Em acompanhamento',active.length],['Concluídos',completed.length],['Cancelados',cancelled.length]]){
  const card=node('div',null,{className:'service-stat'});card.append(node('span',label),node('strong',String(count)));stats.append(card)
 }
 wrap.append(stats)
 const tabs=node('nav',null,{className:'service-tabs'});tabs.setAttribute('aria-label','Situação dos serviços')
 for(const [key,label] of [['active','Em andamento'],['completed','Concluídos'],['cancelled','Cancelados'],['all','Todos']]){
  const control=button(label,()=>{serviceFilter=key;serviceLimit=20;render();root.querySelector('.service-tabs [aria-pressed=true]')?.focus()});control.setAttribute('aria-pressed',String(serviceFilter===key));tabs.append(control)
 }
 wrap.append(tabs)
 const visible=portalServiceList(account,serviceFilter)
 if(!visible.length)wrap.append(node('p',all.length?'Nenhum serviço nesta situação.':'Nenhum serviço foi disponibilizado pelo escritório.',{className:'portal-muted'}))
 const list=node('div',null,{className:'service-list'})
 for(const [index,item] of visible.slice(0,serviceLimit).entries()){
  const id=String(item.id||'service-'+index),group=serviceGroup(item.status),progress=serviceProgress(item.progress)
  const entry=node('article',null,{className:'service-card '+group})
  const head=node('div',null,{className:'service-card-head'})
  head.append(node('h3',item.title),node('span',item.status||'Em acompanhamento',{className:'service-status '+group+(item.status==='Aguardando cliente'?' waiting':'')}));entry.append(head)
  if(item.description)entry.append(node('p',item.description,{className:'service-description'}))
  if(progress!==null){
   const metrics=node('div',null,{className:'service-progress-label'})
   metrics.append(node('span',Number.isInteger(item.done)&&Number.isInteger(item.total)?item.done+' de '+item.total+' etapas resolvidas':'Progresso'),node('strong',progress+'%'))
   const bar=node('progress',null,{max:100,value:progress,className:'portal-service-progress'});bar.setAttribute('aria-label','Progresso de '+item.title)
   entry.append(metrics,bar)
  }else entry.append(node('p','Progresso não informado.',{className:'portal-muted'}))
  if(group==='active'&&Number.isInteger(item.currentStep)&&item.currentStep>0)entry.append(node('p','Etapa atual: '+item.currentStep+' de '+item.total,{className:'service-current'}))
  if(item.next)entry.append(node('p',item.next,{className:'service-next'}))
  const steps=Array.isArray(item.steps)?item.steps:[]
  if(steps.length){
   const details=node('details',null,{className:'service-timeline',open:expandedServices.has(id)})
   details.append(node('summary','Acompanhar etapas'))
   details.addEventListener('toggle',()=>{if(details.open)expandedServices.add(id);else expandedServices.delete(id)})
   const timeline=node('ol')
   for(const step of steps){
    const row=node('li',null,{className:'service-step'+(step.current===true?' current':'')+(step.status==='Concluída'||step.status==='Não se aplica'?' settled':'')})
    row.append(node('span','Etapa '+step.number),node('small',step.status));timeline.append(row)
   }
   details.append(timeline)
   if(item.total>steps.length)details.append(node('p','Exibindo '+steps.length+' de '+item.total+' etapas.',{className:'portal-muted'}))
   details.append(node('p','As etapas são numeradas para preservar as rotinas internas do escritório.',{className:'portal-muted'}))
   entry.append(details)
  }
  list.append(entry)
 }
 wrap.append(list)
 if(visible.length>serviceLimit)wrap.append(button('Mostrar mais ('+(visible.length-serviceLimit)+')',()=>{serviceLimit+=20;render()}))
 panel.append(wrap)
}
function renderObligations(panel){
 const today=renderedDay||portalToday(),all=portalObligationList(account,{},today)
 const depts=obligationDepartments.filter(d=>all.some(o=>o.department===d)),competences=[...new Set(all.map(o=>o.competence).filter(Boolean))].sort().reverse()
 if(obligationDepartment!=='all'&&!depts.includes(obligationDepartment))obligationDepartment='all'
 if(obligationCompetence!=='all'&&obligationCompetence!=='none'&&!competences.includes(obligationCompetence))obligationCompetence='all'
 const scope={department:obligationDepartment,competence:obligationCompetence},stats=obligationStats(portalObligationList(account,scope,today))
 const visible=portalObligationList(account,{...scope,status:obligationFilter},today)
 const wrap=node('section',null,{className:'portal-obligations-center'})
 wrap.append(node('p','Acompanhe as obrigações publicadas pelo escritório, por departamento e competência.',{className:'portal-muted'}))
 const metrics=node('div',null,{className:'obligation-stats'})
 for(const [key,label,count] of [['open','Em acompanhamento',stats.open],['overdue','Prazo vencido',stats.overdue],['completed','Concluídas',stats.completed]]){
  const card=button('',()=>{obligationFilter=key;obligationLimit=25;render();root.querySelector('.obligation-tabs [aria-pressed=true]')?.focus()})
  card.className='obligation-stat '+key;card.append(node('span',label),node('strong',String(count)));metrics.append(card)
 }
 wrap.append(metrics)
 const filters=node('div',null,{className:'obligation-filters'})
 const department=node('select');department.append(node('option','Todos',{value:'all'}));for(const d of depts)department.append(node('option',d,{value:d}));department.value=obligationDepartment
 department.addEventListener('change',()=>{obligationDepartment=department.value;obligationLimit=25;render();root.querySelector('.obligation-filters select')?.focus()})
 const competence=node('select');competence.append(node('option','Todas',{value:'all'}));for(const c of competences)competence.append(node('option',obligationCompetenceLabel(c),{value:c}));if(all.some(o=>!o.competence))competence.append(node('option','Não informada',{value:'none'}));competence.value=obligationCompetence
 competence.addEventListener('change',()=>{obligationCompetence=competence.value;obligationLimit=25;render();root.querySelectorAll('.obligation-filters select')[1]?.focus()})
 filters.append(field('Departamento',department),field('Competência',competence));wrap.append(filters)
 const tabs=node('nav',null,{className:'obligation-tabs'});tabs.setAttribute('aria-label','Situação das obrigações')
 for(const [key,label] of [['open','Em acompanhamento'],['overdue','Prazo vencido'],['upcoming','A vencer'],['completed','Concluídas'],['undated','Sem prazo'],['unknown','Situação não informada'],['all','Todas']]){
  const control=button(label,()=>{obligationFilter=key;obligationLimit=25;render();root.querySelector('.obligation-tabs [aria-pressed=true]')?.focus()});control.setAttribute('aria-pressed',String(obligationFilter===key));tabs.append(control)
 }
 wrap.append(tabs,node('p',visible.length+' obrigação(ões) neste filtro',{className:'portal-muted'}))
 if(!visible.length)wrap.append(node('p',all.length?'Nenhuma obrigação corresponde aos filtros.':'Nenhuma obrigação foi disponibilizada pelo escritório.',{className:'portal-muted'}))
 const list=node('div',null,{className:'obligation-list'})
 for(const item of visible.slice(0,obligationLimit)){
  const entry=node('article',null,{className:'obligation-card '+item.timing}),head=node('div',null,{className:'obligation-card-head'})
  head.append(node('span',item.department,{className:'obligation-department'}),node('span',item.status,{className:'obligation-status'}))
  entry.append(head,node('h3',item.title))
  const details=node('div',null,{className:'obligation-details'})
  for(const [label,value] of [['Competência',obligationCompetenceLabel(item.competence)],['Prazo',item.due?date(item.due):'Não informado']]){
   const cell=node('div');cell.append(node('small',label),node('strong',value));details.append(cell)
  }
  entry.append(details)
  if(item.timing==='overdue')entry.append(node('p','Prazo vencido · conclusão não registrada',{className:'obligation-deadline'}))
  if(item.timing==='upcoming')entry.append(node('p',item.due===today?'Prazo de hoje':'Prazo a vencer',{className:'portal-muted'}))
  if(item.due&&Array.isArray(account.agenda)&&account.agenda.some(e=>e.id==='obligation|'+item.id+'|'+item.due)){
   const control=button('Ver na Agenda',()=>{agendaMonth=item.due.slice(0,7);agendaDay=item.due;agendaCategory='all';agendaLimit=AGENDA_PAGE_SIZE;void navigate('agenda')});control.className='obligation-agenda-link';entry.append(control)
  }
  list.append(entry)
 }
 wrap.append(list)
 if(visible.length>obligationLimit)wrap.append(button('Mostrar mais ('+(visible.length-obligationLimit)+')',()=>{obligationLimit+=25;render()}))
 wrap.append(node('p','A situação reflete o registro do escritório. A conclusão de uma obrigação não confirma pagamento de tributos nem regularidade fiscal.',{className:'portal-muted'}))
 panel.append(wrap)
}
function renderNotices(panel){
 const list=Array.isArray(account.notices)?account.notices:[]
 const wrap=node('section',null,{className:'portal-notices-center'})
 wrap.append(node('p','Informações e orientações do escritório.',{className:'portal-muted'}))
 const tabs=node('div',null,{className:'notice-tabs'})
 for(const [key,label] of [['all','Todos'],['unread','Não confirmados'],['read','Lidos']]){
  const control=button(label,()=>{noticeFilter=key;noticeLimit=20;render()});control.setAttribute('aria-pressed',String(noticeFilter===key));tabs.append(control)
 }
 wrap.append(tabs)
 const visible=list.filter(n=>noticeFilter==='all'||noticeFilter==='unread'&&n.canConfirm&&!n.readAt||noticeFilter==='read'&&n.readAt)
 if(!visible.length)wrap.append(node('p','Nenhum comunicado disponível neste filtro.',{className:'portal-muted'}))
 for(const item of visible.slice(0,noticeLimit)){
  const card=node('article',null,{className:'portal-notice-card'+(item.important?' important':'')})
  const top=node('div',null,{className:'notice-head'})
  top.append(node('span',item.pinned?'Fixado · '+(item.department||'Geral'):item.department||'Geral'),node('small',item.date?date(item.date):'Publicação anterior'))
  card.append(top)
  if(item.important)card.append(node('strong','Importante',{className:'notice-important'}))
  card.append(node('h3',item.title),node('p',item.body,{className:'notice-body'}))
  if(item.canConfirm){
   if(item.readAt)card.append(node('small','Leitura confirmada',{className:'portal-muted'}))
   else{
    const control=button('Marcar como lido',async()=>{
     control.disabled=true;const before=account,generation=sessionGeneration
     try{const result=await api('notice-read',{id:item.id});if(generation!==sessionGeneration||loggingOut||!account)return;if(account===before&&result.readAt){item.readAt=result.readAt;accountSignature=JSON.stringify(account);render()}else void refresh()}
     catch(e){if(generation!==sessionGeneration)return;if(e.status===401)signIn();say(e.message)}finally{control.disabled=false}
    });card.append(control)
   }
  }
  if(item.action&&portalNavigation(account.permissions).includes(item.action))card.append(button('Abrir '+labels[item.action],()=>navigate(item.action)))
  wrap.append(card)
 }
 if(visible.length>noticeLimit)wrap.append(button('Mostrar mais ('+(visible.length-noticeLimit)+')',()=>{noticeLimit+=20;render()}))
 if(Array.isArray(account.reminders)&&account.reminders.length){wrap.append(node('h3','Lembretes de prazos'));for(const item of account.reminders.slice(0,30))wrap.append(article(item.title,item.when+' · '+date(item.date),item.message))}
 panel.append(wrap)
}
function updateAttentionHeader(){
 if(!account||!bell||!profile)return
 const count=portalNotifications(account,renderedDay||portalToday()).length
 bell.hidden=false;profile.hidden=false
 bell.querySelector('span').textContent=count>99?'99+':count?String(count):''
 bell.setAttribute('aria-label',count?'Notificações: '+count+' avisos atuais':'Notificações')
}
bell?.addEventListener('click',()=>navigate('notifications'))
profile?.addEventListener('click',()=>navigate('account'))
function renderNotifications(panel){
 const wrap=node('section',null,{className:'portal-attention-center'}),items=portalNotifications(account,renderedDay||portalToday())
 wrap.append(node('p','Avisos atuais dos módulos habilitados. Lembretes aparecem nos cinco dias anteriores e no dia do vencimento. Novos comunicados podem gerar push quando habilitado; os lembretes de prazos ficam nesta central.',{className:'portal-muted'}))
 if(!items.length)wrap.append(node('p','Nenhum aviso atual.',{className:'portal-muted'}))
 for(const item of items.slice(0,100)){
  const card=node('article',null,{className:'portal-attention-item'}),icon=node('div',null,{className:'portal-attention-icon'});icon.append(glyph(item.module))
  const content=node('div',null,{className:'portal-attention-copy'});content.append(node('h3',item.title),node('p',item.detail))
  if(item.date)content.append(node('small',date(item.date),{className:'portal-muted'}))
  const action=button('Abrir '+labels[item.module],()=>{
   if(item.module==='notices'){noticeFilter='unread';noticeLimit=20}
   if(item.module==='finance'&&item.id.startsWith('payment|')){financeTab='history';historyPeriod='all';historyLimit=25;navigate('finance');return}
   navigate(item.module,item.module==='agenda'?item.date:item.module==='finance'?'open':undefined)
  });action.className='portal-attention-action'
  content.append(action);card.append(icon,content);wrap.append(card)
 }
 if(items.length>100)wrap.append(node('p','Mostrando os 100 avisos prioritários. Consulte os módulos para os demais registros.',{className:'portal-muted'}))
 panel.append(wrap)
}
let pushReconciliation=null
const keyBytes=value=>Uint8Array.from(atob((value+'='.repeat((4-value.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
function pushKeyMatches(sub,publicKey){
 const currentKey=sub?.options?.applicationServerKey
 return !currentKey||String(new Uint8Array(currentKey))===String(keyBytes(publicKey))
}
function pushDeviceCard(){
 const card=node('section',null,{className:'portal-settings-card'})
 card.append(node('h3','Notificações no celular'),node('p','Receba alertas de novos comunicados neste dispositivo. O aviso não contém dados da empresa. A assinatura deve ser renovada após 90 dias.',{className:'portal-muted'}))
 const status=node('p','Ative somente em um dispositivo pessoal.',{className:'portal-muted'})
 status.setAttribute('role','status')
 const supported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window
 if(!supported){
  card.append(status,node('p','Notificações indisponíveis neste navegador. No iPhone, instale o Portal pela tela inicial antes de tentar.',{className:'portal-muted'}));return card
 }
 const registration=()=>navigator.serviceWorker.getRegistration(location.href)

 const generation=sessionGeneration
 let busy=false
 const run=async mode=>{
  if(busy||generation!==sessionGeneration||!account||loggingOut)return
  busy=true;enable.disabled=true;disable.disabled=true;check.disabled=true
  let sub=null,created=false
  try{
   if(mode==='enable'&&Notification.permission!=='granted'){
    if(await Notification.requestPermission()!=='granted')throw Error('Permissão de notificações não concedida.')
   }
   await pushReconciliation
   if(generation!==sessionGeneration||!account||loggingOut)return
   const reg=await registration()
   if(!reg?.active)throw Error('Abra novamente o Portal após a instalação para ativar notificações.')
   sub=await reg.pushManager.getSubscription()
   if(generation!==sessionGeneration||!account||loggingOut)return
   if(mode==='disable'){
    if(sub){try{await api('push-disable',{endpoint:sub.endpoint})}finally{await sub.unsubscribe()}}
    status.textContent='Notificações desativadas neste dispositivo.';return
   }
   const config=await api('push-config',{endpoint:sub?.endpoint||''})
   if(!config.available)throw Error('O escritório ainda não habilitou notificações push para este acesso.')
   if(generation!==sessionGeneration||!account||loggingOut)return
   if(mode==='check'){status.textContent=sub&&config.enabled&&pushKeyMatches(sub,config.publicKey)?'Notificações ativas neste dispositivo.':'Notificações ainda não ativadas.';return}
   const desiredKey=keyBytes(config.publicKey)
   if(sub&&(!config.enabled||!pushKeyMatches(sub,config.publicKey))){
    try{await api('push-disable',{endpoint:sub.endpoint})}finally{await sub.unsubscribe()}
    sub=null
   }
   if(generation!==sessionGeneration||!account||loggingOut)return
   if(!sub){sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:desiredKey});created=true}
   if(generation!==sessionGeneration||!account||loggingOut){if(created)await sub.unsubscribe();return}
   const result=await api('push-enable',{endpoint:sub.endpoint})
   if(generation!==sessionGeneration||!account||loggingOut){if(created)await sub.unsubscribe();return}
   if(!result.enabled)throw Error('Não foi possível confirmar a ativação.')
   status.textContent='Notificações ativadas neste dispositivo.'
  }catch(e){if(created&&sub)await sub.unsubscribe().catch(()=>{});status.textContent=e.message||'Não foi possível atualizar as notificações.'}
  finally{busy=false;enable.disabled=false;disable.disabled=false;check.disabled=false}
 }
 const enable=button('Ativar notificações',()=>void run('enable')),disable=button('Desativar neste dispositivo',()=>void run('disable')),check=button('Verificar situação',()=>void run('check'))
 enable.className='primary'
 card.append(status,enable,disable,check)
 return card
}
async function logoutPushDevice(){
 try{if(!('serviceWorker' in navigator))return null
 const reg=await navigator.serviceWorker.getRegistration(location.href)
 return await reg?.pushManager?.getSubscription()||null
 }catch{return null}
}
// A renewed or different account must not inherit a subscription from the previous user.
async function reconcilePushDevice(data,generation){
 const sub=await logoutPushDevice()
 if(!sub||generation!==sessionGeneration||!account||loggingOut)return
 try{
  if(data.pushAvailable!==true||data.permissions?.notices!==true){
   await sub.unsubscribe();return
  }
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),3500)
  let result
  try{result=await api('push-config',{endpoint:sub.endpoint},controller.signal)}
  finally{clearTimeout(timeout)}
  if(generation!==sessionGeneration||!account||loggingOut)return
  if(result.available!==true||result.enabled!==true||!pushKeyMatches(sub,result.publicKey))await sub.unsubscribe()
 }catch{/* A transient network failure must not silently revoke a valid opt-in. */}
}
function renderAccount(panel){
 const wrap=node('section',null,{className:'portal-account-settings'})
 wrap.append(node('p','Aparência e segurança do seu acesso.',{className:'portal-muted'}))
 const appearance=node('section',null,{className:'portal-settings-card'});appearance.append(node('h3','Aparência'))
 const select=node('select')
 for(const [value,label] of [['','Seguir o dispositivo'],['light','Modo claro'],['dark','Modo escuro']])select.append(node('option',label,{value}))
 select.value=themeChoice
 select.addEventListener('change',()=>{themeChoice=select.value;try{if(themeChoice)localStorage.setItem(THEME_KEY,themeChoice);else localStorage.removeItem(THEME_KEY)}catch{}applyTheme()})
 appearance.append(field('Tema do Portal',select))
 const security=node('section',null,{className:'portal-settings-card'});security.append(node('h3','Segurança'),node('p','Para redefinir a senha ou revogar outros acessos, solicite ao escritório. Não envie senhas ou códigos por mensagem.',{className:'portal-muted'}),button('Solicitar orientação de acesso',()=>navigate('help')))
 const session=node('section',null,{className:'portal-settings-card'});session.append(node('h3','Sessão atual'),node('p','Encerre o acesso neste dispositivo.',{className:'portal-muted'}),button('Encerrar minha sessão',()=>logout.click()))
 wrap.append(appearance,installCard());if(account.pushAvailable===true&&account.permissions?.notices===true)wrap.append(pushDeviceCard());wrap.append(security,session);panel.append(wrap)
}
function renderHelp(panel){
 const wrap=node('section',null,{className:'portal-help-center'})
 wrap.append(node('p','Encontre orientações sobre o Portal e os canais oficiais do escritório.',{className:'portal-muted'}))
 const channels=node('section',null,{className:'portal-contact-section'})
 channels.append(node('h3','Canais do Escritório'))
 for(const c of portalContactChannels()){
  const external=c.url.startsWith('https://'),isLink=Boolean(c.url)
  const entry=node(isLink?'a':'div',null,{className:'portal-contact-card contact-'+c.key+(isLink?'':' unavailable'),...(isLink?{href:c.url,...(external?{target:'_blank',rel:'noopener noreferrer'}:{})}:{})})
  const icon=node('span',null,{className:'portal-contact-icon'});icon.append(glyph(c.key))
  const body=node('div',null,{className:'portal-contact-info'});body.append(node('strong',c.label),node('span',c.detail),node('small',c.value))
  entry.append(icon,body)
  if(isLink)entry.append(glyph('arrow'))
  channels.append(entry)
 }
 wrap.append(channels,installCard())
 const topics=node('section',null,{className:'portal-faq'})
 topics.append(node('h3','Perguntas frequentes'))
 for(const t of portalHelpTopics(account.permissions)){
  const details=node('details',null,{className:'portal-faq-item'});details.append(node('summary',t.question),node('p',t.answer))
  if(t.module&&portalNavigation(account.permissions).includes(t.module)){const open=button('Abrir '+labels[t.module],()=>navigate(t.module));open.className='portal-faq-action';details.append(open)}
  topics.append(details)
 }
 wrap.append(topics,node('p','Os canais externos abrem fora do Portal. Nenhum dado da sua empresa é enviado automaticamente. Nunca informe senhas ou códigos de acesso.',{className:'portal-muted'}))
 panel.append(wrap)
}
function render() {
  logout.hidden=false
  renderedDay=portalToday()
  document.body.classList.add('portal-signed-in')
  const modules=portalSections(account.permissions)
  if(!portalUtilitySections(account.permissions).includes(selected))selected='company'
  updateAttentionHeader()
  const shell=node('div',null,{className:'portal-shell'})
  const nav=portalNav(modules)
  shell.append(nav)
  const panel=node('section',null,{className:selected==='company'?'portal-main':'portal-panel portal-main'})
  if(selected==='company'){panel.append(companyHome());shell.append(panel);root.replaceChildren(shell);return}
  const intro=node('div',null,{className:'portal-page-intro'})
  intro.append(node('span',account.client.name,{className:'portal-muted'}),node('h2',labels[selected],{tabIndex:-1}))
  panel.append(intro)
  if(selected==='agenda'){renderAgenda(panel);shell.append(panel);root.replaceChildren(shell);return}
  if(selected==='services'){renderServices(panel);shell.append(panel);root.replaceChildren(shell);return}
  if(selected==='obligations'){renderObligations(panel);shell.append(panel);root.replaceChildren(shell);return}
  if(selected==='notices'){renderNotices(panel);shell.append(panel);root.replaceChildren(shell);return}
  if(selected==='help'){renderHelp(panel);shell.append(panel);root.replaceChildren(shell);return}
  if(selected==='notifications'){renderNotifications(panel);shell.append(panel);root.replaceChildren(shell);return}
  if(selected==='account'){renderAccount(panel);shell.append(panel);root.replaceChildren(shell);return}
  const records=Array.isArray(account[selected])?account[selected]:[]
  if(selected==='finance')financeHeader(panel,records)
  const visible=selected==='finance'?(financeTab==='charges'?sortedFinance(records,financeStatus,financePeriod,renderedDay):[]):records
  if(selected==='finance'&&financeTab!=='charges')financeExtras(panel,records)
  for(const item of selected==='finance'?visible.slice(0,financeLimit):visible) {
    if(selected==='finance') {
      panel.append(financeCard(item))
    } else if(selected==='documents'){
      const entry=article(item.title)
      const control=button('Baixar '+item.title,()=>download(item.id,control))
      entry.append(control)
      panel.append(entry)
    } else {
      panel.append(article(item.title,item.status?item.category+' · '+item.status:'',item.body))
    }
  }
  if(selected==='finance'&&financeTab==='charges'&&visible.length>financeLimit)panel.append(button('Mostrar mais cobranças ('+(visible.length-financeLimit)+')',()=>{financeLimit+=25;render()}))
  const folderLink=selected==='documents'&&account.driveFolderUrl
  const folders=selected==='documents'&&Array.isArray(account.driveDepartments)?account.driveDepartments.filter(d=>d&&typeof d.url==='string'&&/^https:\/\/drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]{10,128}$/.test(d.url)&&['societario','fiscal','pessoal','contabil','administrativo'].includes(d.key)):[]
  if(selected==='documents'&&(folderLink||folders.length)){
    const section=node('section',null,{className:'portal-documents-center'})
    section.append(node('p','Acesse os documentos da sua empresa por departamento. Use a conta Google autorizada pelo escritório.',{className:'portal-muted'}))
    const grid=node('div',null,{className:'portal-documents-grid'})
    const icons={societario:'company',fiscal:'documents',pessoal:'services',contabil:'finance',administrativo:'documents'}
    for(const d of folders){
      const card=node('a',null,{href:d.url,target:'_blank',rel:'noopener noreferrer',className:'portal-department-card'})
      const head=node('div',null,{className:'portal-department-icon'});head.append(glyph(icons[d.key]))
      card.append(head,node('strong',d.label),node('span',d.description),node('small','Abrir pasta no Google Drive'));card.setAttribute('aria-label','Abrir pasta '+d.label);grid.append(card)
    }
    if(folders.length)section.append(grid)
    if(folderLink&&/^https:\/\/drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]{10,128}$/.test(folderLink)){
      const rootLink=node('a',null,{href:folderLink,target:'_blank',rel:'noopener noreferrer',className:'portal-documents-root'})
      rootLink.append(glyph('documents'),node('span','Abrir minha pasta no Google Drive'),glyph('arrow'));section.append(rootLink)
    }
    section.append(node('p','O Google Drive controla o acesso aos arquivos. Caso precise de permissão, confirme sua conta Google e fale com o escritório.',{className:'portal-drive-help'}))
    panel.insertBefore(section,panel.children[1]||null)
  }
  if(!visible.length&&!folderLink&&!folders.length&&(selected!=='finance'||financeTab==='charges'))panel.append(node('p',selected==='documents'?'Nenhum documento ou pasta foi disponibilizado. Solicite orientação ao seu contador.':selected==='finance'&&records.length?'Nenhuma cobrança corresponde aos filtros.':'Nenhum registro disponível.'))
  if(selected==='notices' && account.reminders.length){
    panel.append(node('h2','Lembretes'))
    for(const item of account.reminders)panel.append(article(item.title,item.when+' · '+date(item.date),item.message))
  }
  // Legacy requests remain stored; the customer navigation uses the seven approved modules.
  shell.append(panel)
  root.replaceChildren(shell)
}
function refresh(focus=false) {
  if(loggingOut)return Promise.resolve()
  if(refreshPending)return refreshPending
  const id=++refreshId,controller=new AbortController()
  refreshController=controller
  const timeout=setTimeout(()=>controller.abort(),REQUEST_TIMEOUT_MS)
  refreshPending=(async()=>{
    try {
      const data=await api('overview',undefined,controller.signal)
      if(id!==refreshId||loggingOut)return
      if(!data?.client||!data?.permissions||typeof data.permissions!=='object')throw Error('Resposta de sessão inválida.')
      const signature=JSON.stringify(data)
      const changed=!account||signature!==accountSignature||renderedDay!==portalToday()
      const recheckDevice=!account||account.pushAvailable!==data.pushAvailable||account.permissions?.notices!==data.permissions?.notices
      recoveringSession=false;account=data;accountSignature=signature;lastConsultedAt=Date.now();authorizedAt=monotonicNow();scheduleExpiry()
      if(recheckDevice)pushReconciliation=reconcilePushDevice(data,sessionGeneration)
      // Do not rebuild unchanged DOM or interrupt an open PIX/details section.
      if(changed)render()
      else {updateConsultationLabel();updateAttentionHeader()}
      if(focus)root.focus()
    } catch(error) {
      if(id!==refreshId||loggingOut)return
      if(error.status===401||error.status===403){signIn();say('Sessão encerrada ou acesso indisponível. Entre novamente.')}
      else suspendOverview('Conexão temporariamente indisponível. O Portal tentará reconectar automaticamente.')
    } finally {
      clearTimeout(timeout)
      if(id===refreshId){refreshPending=null;refreshController=null;root.setAttribute('aria-busy','false')}
    }
  })()
  return refreshPending
}
logout.addEventListener('click',async()=>{
  if(loggingOut)return
  loggingOut=true;invalidateOverview();account=null
  root.replaceChildren(node('p','Encerrando sessão…'));logout.disabled=true
  const pushDevice=await logoutPushDevice()
  let logoutError=''
  try {await api('logout',{endpoint:pushDevice?.endpoint||''})}
  catch(error) {logoutError='Não foi possível confirmar a saída no servidor. '+error.message}
  finally {
    // Do not expose the login form until local device cleanup completes.
    if(pushDevice)await pushDevice.unsubscribe().catch(()=>{})
    logout.disabled=false
    signIn();say(logoutError);root.focus()
  }
})
// A restored page or returning to the app must revalidate before exposing private data.
function resumeSession(){
  if(loggingOut||document.hidden||navigator.onLine===false)return
  if(recoveringSession){void refresh();return}
  if(!account)return
  if(authorizationExpired()){suspendOverview('Confirmando sua sessão.',true);return}
  if(renderedDay!==portalToday()||monotonicNow()-authorizedAt>=AUTH_FRESH_MS)void refresh()
}
window.addEventListener('pagehide',event=>{if(event.persisted){invalidateOverview();account=null;root.replaceChildren();logout.hidden=true}})
window.addEventListener('pageshow',event=>{if(event.persisted){signIn();void refresh()}})
window.addEventListener('offline',()=>{if(account||recoveringSession)suspendOverview('Sem conexão. O Portal reconectará quando a internet voltar.')})
window.addEventListener('online',resumeSession)
window.addEventListener('focus',resumeSession)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(account||recoveringSession)){if(authorizationExpired())suspendOverview('Confirmando sua sessão.',true);else void refresh()}})
setInterval(resumeSession,5000)
const fragment=new URLSearchParams(location.hash.slice(1))
const activationCode=fragment.get('primeiro-acesso')
if(fragment.has('primeiro-acesso')) history.replaceState(history.state,'',location.pathname+location.search)
if(/^[A-Za-z0-9_-]{43}$/.test(activationCode || '')) {
  signIn('activate',activationCode)
  root.setAttribute('aria-busy','false')
} else void refresh()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{})
