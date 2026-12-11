import {financeDisplayTotals,visibleFinance,serviceProgress} from './presentation.mjs'
const root=document.getElementById('portal')
const message=document.getElementById('message')
const logout=document.getElementById('logout')
const labels={finance:'Financeiro',services:'Serviços',agenda:'Agenda',notices:'Comunicados',documents:'Documentos',requests:'Solicitações'}
const categories=['Envio de documentos','Admissão','Demissão','Alteração cadastral','Outros serviços']
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})
const date=value=>value?value.slice(0,10).split('-').reverse().join('/'):'Sem data'
let account=null
let selected=null
let refreshId=0
let financeStatus='all',financePeriod='all',financeTab='charges'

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
function field(label,input) {
  const el=node('label',null,{className:'field'})
  input.setAttribute('aria-label',label)
  el.append(node('span',label),input)
  return el
}
const input=(name,type='text',props={})=>node('input',null,{name,type,required:true,...props})
function say(value='') { message.textContent=value }

async function api(route,body) {
  const response=await fetch('/api/portal/'+route,body===undefined?{cache:'no-store'}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',
  })
  if(!response.ok) {
    const error=await response.json()
    throw Object.assign(Error(error.error),{status:response.status})
  }
  return ['document','finance-document'].includes(route)?response.blob():response.json()
}

function signIn(mode='login',activationCode='') {
  account=null
  selected=null
  financeStatus='all'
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
      const values=Object.fromEntries(new FormData(form))
      if(mode==='activate' && values.password!==values.confirm){say('As senhas precisam ser iguais.');return}
      delete values.confirm
      submit.disabled=true
      say()
      try {await api(mode,values);form.reset();await refresh(true)}
      catch(error){say(error.message)}
      finally{submit.disabled=false}
    })
  }
  const nav=node('nav')
  for(const [key,label] of [['login','Entrar'],['activate','Primeiro acesso'],['recover','Recuperar acesso']]){
    if(key!==mode) nav.append(button(label,()=>{say();signIn(key);root.querySelector('h1').tabIndex=-1;root.querySelector('h1').focus()}))
  }
  form.append(nav)
  root.replaceChildren(form)
}
function article(title,...lines) {
  const el=node('article')
  el.append(node('h3',title),...lines.filter(Boolean).map(line=>node('p',line)))
  return el
}
async function download(id,control,type) {
  control.disabled=true
  try {
    const url=URL.createObjectURL(await api(type?'finance-document':'document',type?{id,type}:{id}))
    const link=node('a',null,{href:url,download:type==='receipt'?'recibo.pdf':type==='invoice'?'fatura.pdf':'documento.pdf'})
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  } catch(error) {
    say(error.message)
    if(error.status===401)signIn()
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
  const totals=financeDisplayTotals(records)
  panel.append(node('p','Resumo de todas as cobranças disponíveis',{className:'portal-muted'}))
  const metrics=node('div',null,{className:'portal-metrics'})
  for(const [label,value] of [['Saldo em aberto',totals.open],['Saldo vencido',totals.overdue],['Recebido',totals.received],['Cobranças não canceladas',totals.billed]]){
    const metric=node('div',null,{className:'portal-metric'})
    metric.append(node('span',label),node('strong',currency.format(value)))
    metrics.append(metric)
  }
  panel.append(metrics)
  const tabs=node('nav',null,{className:'finance-tabs'})
  tabs.setAttribute('aria-label','Seções financeiras')
  for(const [key,label] of [['charges','Cobranças'],['history','Histórico'],['contract','Serviços contratados']]){
    const control=button(label,()=>{financeTab=key;render();root.querySelector('.finance-tabs [aria-pressed=true]')?.focus()})
    control.setAttribute('aria-pressed',String(financeTab===key));tabs.append(control)
  }
  panel.append(tabs)
  if(financeTab!=='charges')return
  const filters=node('div',null,{className:'portal-filters'})
  const status=node('select')
  for(const [value,label] of [['all','Todas'],['open','Em aberto'],['overdue','Vencidas'],['Quitado','Pagas'],['Cancelado','Canceladas']])status.append(node('option',label,{value}))
  status.value=financeStatus
  const period=node('select')
  period.append(node('option','Todas',{value:'all'}))
  for(const value of [...new Set(records.map(c=>c.competence).filter(v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v)))].sort().reverse())period.append(node('option',value.split('-').reverse().join('/'),{value}))
  if(![...period.options].some(o=>o.value===financePeriod))financePeriod='all'
  period.value=financePeriod
  status.addEventListener('change',()=>{financeStatus=status.value;render();root.querySelector('.portal-filters select')?.focus()})
  period.addEventListener('change',()=>{financePeriod=period.value;render();root.querySelectorAll('.portal-filters select')[1]?.focus()})
  filters.append(field('Situação',status),field('Competência',period))
  panel.append(filters)
}
function financeStatusLabel(item){
  if(item.status==='Cancelado')return 'Cancelada'
  if(item.status==='Quitado')return 'Paga'
  if(item.status==='Parcial')return item.overdue?'Pagamento parcial · Em atraso':'Pagamento parcial'
  return item.overdue?'Em atraso':'Aguardando pagamento'
}
function financeCard(item){
  const entry=node('article',null,{className:'finance-charge'})
  const heading=node('div',null,{className:'finance-charge-heading'})
  const status=node('span',financeStatusLabel(item),{className:'finance-state '+(item.status==='Quitado'?'paid':item.status==='Cancelado'?'neutral':item.overdue?'late':'pending')})
  heading.append(node('h3',item.description),status)
  entry.append(heading,node('p',(item.competence?'Competência: '+item.competence.split('-').reverse().join('/')+' · ':'')+'Vencimento: '+date(item.due),{className:'portal-muted'}))
  const amount=node('div',null,{className:'finance-amount'})
  amount.append(node('span',item.status==='Quitado'?'Total pago':item.status==='Cancelado'?'Valor cancelado':'Saldo a pagar'),node('strong',currency.format(item.status==='Quitado'?item.cash:item.status==='Cancelado'?item.total:item.balance)))
  entry.append(amount)
  const details=node('details',null,{className:'portal-history'})
  details.append(node('summary','Detalhamento da cobrança'))
  for(const [label,value] of [['Valor original',item.total],['Recebido',item.cash],['Descontos',item.discounts],['Acréscimos',item.surcharges],['Saldo restante',item.balance]])if(typeof value==='number')details.append(node('p',label+': '+currency.format(value)))
  for(const payment of item.payments||[])details.append(node('p','Recebimento: '+date(payment.date)+' · '+currency.format(payment.value)))
  entry.append(details)
  const controls=node('div',null,{className:'finance-actions'})
  if(item.invoiceAvailable===true){const c=button('Baixar fatura',()=>download(item.id,c,'invoice'));controls.append(c)}
  if(item.receiptAvailable===true){const c=button('Baixar recibo',()=>download(item.id,c,'receipt'));controls.append(c)}
  if(controls.children.length)entry.append(controls)
  const pix=account.financePix
  if(item.balance>0&&item.status!=='Cancelado'&&item.status!=='Quitado'&&pix?.key){
    const pay=node('details',null,{className:'finance-pix'})
    pay.append(node('summary','Pagar via PIX'),node('p','Chave e-mail: '+pix.key),node('p','Beneficiário: '+pix.name),node('p','Instituição: '+pix.bank))
    const copy=button('Copiar chave PIX',async()=>{try{await navigator.clipboard.writeText(pix.key);say('Chave PIX copiada.')}catch{say('Não foi possível copiar. Selecione a chave PIX e copie manualmente.')}})
    copy.className='finance-copy'
    pay.append(copy,node('p','Confira o beneficiário antes de pagar. A baixa é realizada pelo escritório no MED.',{className:'portal-muted'}))
    entry.append(pay)
  }
  return entry
}
function financeExtras(panel,records){
  if(financeTab==='history'){
    const payments=records.flatMap(c=>(c.payments||[]).map(p=>({charge:c,payment:p}))).sort((a,b)=>String(b.payment.date).localeCompare(String(a.payment.date)))
    if(!payments.length)panel.append(node('p','Nenhum pagamento registrado.'))
    for(const {charge:c,payment:p} of payments){
      const entry=article(c.description,date(p.date)+' · '+currency.format(p.value),'Situação da cobrança: '+financeStatusLabel(c))
      if(c.receiptAvailable===true){const control=button('Baixar recibo da cobrança',()=>download(c.id,control,'receipt'));entry.append(control)}
      panel.append(entry)
    }
  }else if(financeTab==='contract'){
    const c=account.financeContract
    if(c)panel.append(article(c.description,c.periodicity+' · '+currency.format(c.value),'Conforme cadastro do escritório.'))
    else panel.append(node('p','Nenhum serviço recorrente informado no cadastro.'))
  }
}
function render() {
  logout.hidden=false
  const heading=node('h1',account.client.name)
  const modules=Object.keys(labels).filter(key=>account.permissions[key])
  if(!modules.includes(selected)) selected=modules[0]
  const intro=node('div',null,{className:'portal-account-heading'})
  intro.append(node('p','PORTAL DO CLIENTE',{className:'eyebrow'}),heading,node('p','Acompanhe as informações disponibilizadas pelo escritório.',{className:'portal-muted'}))
  root.replaceChildren(intro)
  if(!selected){root.append(node('p','Nenhum módulo disponível para este acesso.'));return}
  const nav=node('nav',null,{className:'portal-module-nav'})
  nav.setAttribute('aria-label','Módulos disponíveis')
  for(const key of modules){
    const control=button(labels[key],async()=>{selected=key;say();await refresh();root.querySelector('[aria-pressed=true]')?.focus()})
    control.setAttribute('aria-pressed',String(key===selected))
    nav.append(control)
  }
  const panel=node('section',null,{className:'portal-panel'})
  panel.append(node('h2',labels[selected]))
  const records=Array.isArray(account[selected])?account[selected]:[]
  if(selected==='finance')financeHeader(panel,records)
  const visible=selected==='finance'?(financeTab==='charges'?visibleFinance(records,financeStatus,financePeriod):[]):records
  if(selected==='finance'&&financeTab!=='charges')financeExtras(panel,records)
  for(const item of visible) {
    if(selected==='finance') {
      panel.append(financeCard(item))
    } else if(selected==='services'){
      const progress=serviceProgress(item.progress)
      const entry=article(item.title,item.status+(progress===null?'':' · '+progress+'%'),item.description)
      if(progress!==null){
        const bar=node('progress',null,{max:100,value:progress,className:'portal-service-progress'})
        bar.setAttribute('aria-label','Progresso de '+item.title)
        entry.append(bar)
      }
      panel.append(entry)
    } else if(selected==='agenda'){
      panel.append(article(item.title,date(item.date),item.category))
    } else if(selected==='documents'){
      const entry=article(item.title)
      const control=button('Baixar '+item.title,()=>download(item.id,control))
      entry.append(control)
      panel.append(entry)
    } else {
      panel.append(article(item.title,item.status?item.category+' · '+item.status:'',item.body))
    }
  }
  const folderLink=selected==='documents' && account.driveFolderUrl
  if(folderLink){
    const folderCard=node('div',null,{className:'portal-drive-card'})
    folderCard.append(node('h3','Sua pasta de documentos'),
      node('p','Use a conta Google que recebeu o compartilhamento do contador.'),
      node('a','Abrir minha pasta no Google Drive',{
        href:folderLink,target:'_blank',rel:'noopener noreferrer',className:'portal-drive-link',
      }),
      node('p','Se o Google solicitar acesso, confirme a conta utilizada e fale com seu contador.',{className:'portal-drive-help'}))
    panel.insertBefore(folderCard,panel.children[1]||null)
  }
  if(!visible.length && !folderLink && (selected!=='finance'||financeTab==='charges')) panel.append(node('p',selected==='documents'?'Nenhum documento ou pasta foi disponibilizado. Solicite orientação ao seu contador.':selected==='finance'&&records.length?'Nenhuma cobrança corresponde aos filtros.':'Nenhum registro disponível.'))
  if(selected==='notices' && account.reminders.length){
    panel.append(node('h2','Lembretes'))
    for(const item of account.reminders)panel.append(article(item.title,item.when+' · '+date(item.date),item.message))
  }
  if(selected==='requests') panel.append(requestForm())
  root.append(nav,panel)
}
async function refresh(focus=false) {
  const id=++refreshId
  try {
    const data=await api('overview')
    if(id!==refreshId)return
    account=data
    render()
    if(focus)root.focus()
  } catch(error) {
    if(id!==refreshId)return
    signIn()
    if(error.status!==401)say(error.message)
  } finally {
    if(id===refreshId) root.setAttribute('aria-busy','false')
  }
}
logout.addEventListener('click',async()=>{
  try {++refreshId;await api('logout',{});say();signIn();root.focus()}
  catch(error) {say(error.message)}
})
window.addEventListener('pageshow',event=>{if(event.persisted){root.replaceChildren();void refresh()}})
const fragment=new URLSearchParams(location.hash.slice(1))
const activationCode=fragment.get('primeiro-acesso')
if(fragment.has('primeiro-acesso')) history.replaceState(history.state,'',location.pathname+location.search)
if(/^[A-Za-z0-9_-]{43}$/.test(activationCode || '')) {
  signIn('activate',activationCode)
  root.setAttribute('aria-busy','false')
} else void refresh()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{})
