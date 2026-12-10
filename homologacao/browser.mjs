import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import pg from 'pg'
import {readConfig} from './config.mjs'

const config=readConfig()
const db=new pg.Client({connectionString:config.db})
await db.connect()
try {await db.query('delete from med_security.portal_v16_attempts')}
finally {await db.end()}
const browser=await chromium.launch({executablePath:process.env.MED_CHROMIUM || '/usr/bin/chromium',headless:true})
const med=await browser.newPage({viewport:{width:1000,height:850}})
const portal=await browser.newPage({viewport:{width:390,height:844}})
const problems=[]
for(const page of [med,portal]){
  page.setDefaultTimeout(8000)
  page.on('pageerror',error=>problems.push(error.message))
}
const sameOrigin=route=>route.url().startsWith(config.origin+'/')
const portalPath=config.origin+'/homologacao/portal/'
const adminPath=config.origin+'/homologacao/med.html'
const wait=options=>({...options,timeout:8000})
const fills=async(page,pairs)=>{for(const [label,value] of pairs)await page.getByLabel(label,{exact:true}).fill(value)}
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
const notice=(page,text)=>page.getByText(text,{exact:true}).waitFor(wait({}))
const portalTab=()=>click(med,'Portal do Cliente')
const password='Senha de navegador sintética V16!'
async function ownerSignIn(user) {
  await med.goto(adminPath)
  await fills(med,[['E-mail sintético',user.email],['Senha',user.password]])
  await click(med,'Entrar')
  await click(med,config.clients[0].nome)
}
async function activate(claim,secret) {
  await portal.goto(portalPath)
  await click(portal,'Primeiro acesso')
  await fills(portal,[['CPF ou CNPJ',config.clients[0].documento],['Código de uso único',claim],['Nova senha',secret],['Confirme a nova senha',secret]])
  await click(portal,'Salvar senha')
  await portal.getByRole('heading',{name:config.clients[0].nome}).waitFor(wait({}))
}
try {
  await ownerSignIn(config.users.other)
  await med.getByRole('heading',{name:config.clients[0].nome}).waitFor(wait({}))
  assert.equal(await med.getByRole('button',{name:'Portal do Cliente',exact:true}).count(),0)
  await click(med,'Sair do MED')
  await ownerSignIn(config.users.owner)
  await portalTab()
  const revoke=med.getByRole('button',{name:'Revogar acesso',exact:true})
  const issue=med.getByRole('button',{name:'Emitir primeiro acesso',exact:true})
  await med.getByRole('heading',{name:'Portal do Cliente',exact:true}).waitFor(wait({}))
  await Promise.race([revoke.waitFor(wait({})),issue.waitFor(wait({}))])
  if(await revoke.count()) {await revoke.click();await notice(med,'Alteração registrada.')}
  const finance=med.getByRole('checkbox',{name:'Financeiro',exact:true})
  const requests=med.getByRole('checkbox',{name:'Solicitações',exact:true})
  await finance.check()
  await requests.check()
  await issue.click()
  const code=med.getByLabel('Código de uso único · válido por 30 minutos',{exact:true})
  await code.waitFor(wait({}))
  const claim=await code.inputValue()
  assert.match(claim,/^[A-Za-z0-9_-]{43}$/)
  await click(med,'Ocultar código')
  assert.equal(await code.count(),0)
  const external=[]
  portal.on('request',req=>{if(!sameOrigin(req))external.push(new URL(req.url()).origin)})
  await activate(claim,password)
  await portal.getByText(/Saldo.*670,00/).waitFor(wait({}))
  for(const width of [320,390,768,1440]){
    await portal.setViewportSize({width,height:844})
    assert.ok(await portal.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await click(portal,'Solicitações')
  await fills(portal,[['Assunto','Navegador homologação'],['Mensagem','Solicitação sintética do teste de navegador.']])
  await click(portal,'Enviar solicitação')
  await notice(portal,'Solicitação enviada.')
  await click(portal,'Sair')
  await portal.getByRole('heading',{name:'Entrar no portal'}).waitFor(wait({}))
  await fills(portal,[['CPF ou CNPJ',config.clients[0].documento],['Senha',password]])
  await click(portal,'Entrar')
  await portal.getByRole('heading',{name:config.clients[0].nome}).waitFor(wait({}))
  const cookies=await portal.context().cookies()
  assert.ok(cookies.some(item=>item.name==='__Host-med_portal'&&item.secure&&item.httpOnly&&item.sameSite==='Strict'))
  await med.reload()
  await ownerSignIn(config.users.owner)
  await portalTab()
  await click(med,'Recuperar acesso')
  await code.waitFor(wait({}))
  const recovery=await code.inputValue()
  await portal.reload()
  await portal.getByRole('heading',{name:'Entrar no portal'}).waitFor(wait({}))
  await click(portal,'Recuperar acesso')
  await portal.getByRole('heading',{name:'Recuperar acesso'}).waitFor(wait({}))
  await activate(recovery,'Senha sintética de recuperação V16!')
  await revoke.click()
  await notice(med,'Alteração registrada.')
  await portal.reload()
  await portal.getByRole('heading',{name:'Entrar no portal'}).waitFor(wait({}))
  assert.deepEqual(external,[])
  assert.deepEqual(problems,[])
  console.log('Chromium: ficha e portal, primeiro acesso, autorização, recuperação, logout, revogação e 4 larguras aprovados.')
} finally {await browser.close()}
