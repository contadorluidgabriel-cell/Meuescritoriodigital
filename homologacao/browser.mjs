import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import pg from 'pg'
import {readConfig} from './config.mjs'
import {authClient,bucket} from './backend.mjs'
import {clientDriveLink} from './drive-documents.mjs'
import {PORTAL_WORKSPACE_ID as office} from '../src/lib/portalScope.js'
import {randomUUID} from 'node:crypto'

const config=readConfig()
const db=new pg.Client({connectionString:config.db})
await db.connect()
let expectedDriveLink
try {
  await db.query('delete from med_security.portal_v16_attempts')
  const result=await db.query('select payload from public.office_workspace_snapshots where workspace_id=$1',[office])
  const payload=result.rows[0].payload
  expectedDriveLink=clientDriveLink({payload,client:payload.med_clientes.find(c=>c.id===config.clients[0].id)})
}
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
const password='T7m4F2x!'
async function ownerSignIn(user) {
  await med.goto(adminPath)
  await fills(med,[['E-mail sintético',user.email],['Senha',user.password]])
  await click(med,'Entrar')
  await click(med,config.clients[0].nome)
}
async function activate(claim,secret,link) {
  await portal.goto(link || portalPath)
  if(link){
    await portal.getByRole('heading',{name:'Definir senha'}).waitFor(wait({}))
    assert.equal(await portal.getByLabel('Código de uso único',{exact:true}).count(),0)
    assert.equal(await portal.locator('input[type=hidden][name=claim]').inputValue(),claim)
    assert.equal(portal.url(),portalPath)
  } else {
    await click(portal,'Primeiro acesso')
    await fills(portal,[['Código de uso único',claim]])
  }
  await notice(portal,'Use pelo menos 8 caracteres.')
  await fills(portal,[['CPF ou CNPJ',config.clients[0].documento],['Nova senha',secret],['Confirme a nova senha',secret]])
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
  await notice(med,'Documentos no Google Drive: compartilhamento e revogação')
  await med.getByText('Documentos no Google Drive: compartilhamento e revogação',{exact:true}).click()
  await med.getByText(/O compartilhamento do Drive não é revogado automaticamente/).waitFor(wait({}))
  await med.getByText('Documentos no Google Drive: compartilhamento e revogação',{exact:true}).click()
  const revoke=med.getByRole('button',{name:'Revogar acesso',exact:true})
  const issue=med.getByRole('button',{name:'Emitir primeiro acesso',exact:true})
  await med.getByRole('heading',{name:'Portal do Cliente',exact:true}).waitFor(wait({}))
  await Promise.race([revoke.waitFor(wait({})),issue.waitFor(wait({}))])
  if(await revoke.count()) {await revoke.click();await notice(med,'Alteração registrada.')}
  const finance=med.getByRole('checkbox',{name:'Financeiro',exact:true})
  const requests=med.getByRole('checkbox',{name:'Solicitações',exact:true})
  await finance.check()
  await requests.check()
  await med.getByRole('checkbox',{name:'Documentos',exact:true}).check()
  await issue.click()
  await med.context().grantPermissions(['clipboard-read','clipboard-write'])
  await click(med,'Copiar mensagem para o cliente')
  await notice(med,'Mensagem copiada. Envie pelo canal que você já usa com o cliente.')
  await med.getByText('Ver mensagem',{exact:true}).click()
  const invitation=await med.getByLabel('Mensagem de primeiro acesso',{exact:true}).inputValue()
  assert.equal(await med.evaluate(()=>navigator.clipboard.readText()),invitation)
  assert.match(invitation,/CPF ou CNPJ cadastrado/)
  assert.match(invitation,/8 caracteres/)
  assert.equal(invitation.includes(config.clients[0].documento),false)
  const code=med.getByLabel('Código de uso único · válido por 30 minutos',{exact:true})
  await code.waitFor(wait({}))
  const claim=await code.inputValue()
  assert.match(claim,/^[A-Za-z0-9_-]{43}$/)
  const activationLink=invitation.split('\n').find(line=>line.startsWith(portalPath+'#'))
  assert.equal(activationLink,portalPath+'#primeiro-acesso='+claim)
  await click(med,'Ocultar mensagem')
  assert.equal(await code.count(),0)
  const external=[]
  portal.on('request',req=>{if(!sameOrigin(req))external.push(new URL(req.url()).origin)})
  await activate(claim,password,activationLink)
  await portal.locator('.portal-panel article').getByText(/Saldo.*670,00/).waitFor(wait({}))
  for(const width of [320,390,768,1440]){
    await portal.setViewportSize({width,height:844})
    assert.ok(await portal.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  const pdf=await authClient(config,config.service).storage.from(bucket).download(office+'/cliente-a/comprovante.pdf')
  assert.ok(pdf.data)
  const unique=randomUUID().slice(0,8)
  const title='Comprovante navegador '+unique
  await med.getByLabel('Adicionar PDF privado (até 5 MB)').setInputFiles({
    name:'Comprovante '+unique+'.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.data.arrayBuffer()),
  })
  await click(med,'Guardar PDF')
  await notice(med,'Arquivo guardado. Revise o título e publique para compartilhar com o cliente.')
  await click(portal,'Documentos')
  await portal.getByRole('heading',{name:'Documentos',exact:true}).waitFor(wait({}))
  const link=portal.getByRole('link',{name:'Abrir minha pasta no Google Drive',exact:true})
  if(expectedDriveLink) {
    assert.equal(await link.getAttribute('href'),expectedDriveLink)
    await portal.getByRole('heading',{name:'Sua pasta de documentos',exact:true}).waitFor(wait({}))
    await notice(portal,'Use a conta Google que recebeu o compartilhamento do contador.')
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer')
  } else assert.equal(await link.count(),0)
  assert.equal(await portal.getByRole('heading',{name:title,exact:true}).count(),0)
  await fills(med,[['Título para o cliente',title]])
  await click(med,'Publicar')
  await notice(med,'Alteração registrada.')
  await portal.reload()
  await click(portal,'Documentos')
  const download=portal.waitForEvent('download')
  await click(portal,'Baixar '+title)
  assert.equal((await download).suggestedFilename(),'documento.pdf')
  const newPublication=med.getByRole('listitem').filter({hasText:title})
  await newPublication.getByRole('button',{name:'Retirar publicação'}).click()
  await notice(med,'Alteração registrada.')
  await portal.reload()
  await click(portal,'Documentos')
  await portal.getByRole('heading',{name:'Documentos',exact:true}).waitFor(wait({}))
  assert.equal(await portal.getByRole('heading',{name:title,exact:true}).count(),0)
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
  await med.getByText('Ver mensagem',{exact:true}).click()
  await code.waitFor(wait({}))
  const recovery=await code.inputValue()
  await portal.reload()
  await portal.getByRole('heading',{name:'Entrar no portal'}).waitFor(wait({}))
  await click(portal,'Recuperar acesso')
  await portal.getByRole('heading',{name:'Recuperar acesso'}).waitFor(wait({}))
  const recoveredPassword='K4s8P5z?'
  await activate(recovery,recoveredPassword)
  await click(portal,'Sair')
  await fills(portal,[['CPF ou CNPJ',config.clients[0].documento],['Senha',recoveredPassword]])
  await click(portal,'Entrar')
  await portal.getByRole('heading',{name:config.clients[0].nome}).waitFor(wait({}))
  await revoke.click()
  await notice(med,'Alteração registrada.')
  await portal.reload()
  await portal.getByRole('heading',{name:'Entrar no portal'}).waitFor(wait({}))
  assert.deepEqual(external,[])
  assert.deepEqual(problems,[])
  console.log('Chromium: ficha e portal, primeiro acesso, autorização, recuperação, logout, revogação e 4 larguras aprovados.')
} finally {await browser.close()}
