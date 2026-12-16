import {chromium} from '../homologacao/node_modules/playwright/index.mjs'
import {mkdir} from 'node:fs/promises'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--no-proxy-server']})
await mkdir('audit-screenshots',{recursive:true})
const failures=[],results=[]
async function check(name,fn){try{await fn();results.push({name,ok:true});console.log('VISUAL PASS '+name)}catch(e){failures.push(name);results.push({name,ok:false,error:e.message});console.log('VISUAL FAIL '+name+': '+e.message)}}
const assert=(v,msg)=>{if(!v)throw Error(msg)}
for(const width of [1440,768,390,320]){
 const page=await browser.newPage({viewport:{width,height:900},timezoneId:'America/Belem'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4179/audit.html');await page.getByRole('button',{name:'partners',exact:true}).waitFor()
 for(const view of ['partners','planning','tasks','obligations','calendar','obligation-workspace','process-workspace','process-quick','clients','dashboard']){
  await check(view+' '+width+'px layout',async()=>{await page.getByRole('button',{name:view,exact:true}).click();await page.waitForTimeout(150);await page.screenshot({path:'audit-screenshots/'+view+'-'+width+'.png',fullPage:true});const s=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth}));assert(s.scroll<=width+2,'horizontal page overflow '+JSON.stringify(s));assert(!errors.length,'runtime: '+errors.join('; '))})
 }
 await page.close()
}
const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Belem'})
await page.goto('http://127.0.0.1:4179/audit.html')
await check('partner modal 390px opens and submits partial batch',async()=>{await page.getByRole('button',{name:'Registrar repasse',exact:true}).first().click();const d=page.getByRole('dialog');await d.waitFor();await page.screenshot({path:'audit-screenshots/partner-modal-390.png'});const rect=await d.locator('form').boundingBox();assert(rect.x>=-1&&rect.x+rect.width<=391,'modal extends beyond viewport');await d.locator('input[type=number]').fill('25');await d.getByRole('button',{name:'Confirmar acerto'}).click();await page.getByText('Acerto registrado. Caixa e pendências atualizados.').waitFor();assert(await page.getByRole('dialog').count()===0,'dialog remained open')})
await check('partner modal Escape closes dialog',async()=>{await page.getByRole('button',{name:'Registrar repasse',exact:true}).first().click();await page.getByRole('dialog').waitFor();await page.keyboard.press('Escape');await page.waitForTimeout(150);assert(await page.getByRole('dialog').count()===0,'Escape did not close modal');})
await page.close()
const p=await browser.newPage({viewport:{width:390,height:844}})
await p.goto('http://127.0.0.1:4179/audit.html')
await check('task complete blocked then succeeds after checklist and progress',async()=>{await p.getByRole('button',{name:'tasks',exact:true}).click();const finish=p.getByRole('button',{name:'Concluir',exact:true});assert(await finish.isDisabled(),'completion should be disabled');await p.getByRole('button',{name:'+10',exact:true}).click();await p.getByRole('button',{name:/Etapas/}).click();await p.getByRole('checkbox').check();await finish.click();await p.getByText('Concluída',{exact:true}).waitFor()})

await check('month navigation crosses year, preserves month on year change and restores view',async()=>{
 await p.getByRole('button',{name:'calendar',exact:true}).click()
 const group=p.getByRole('group',{name:'Mês do calendário',exact:true})
 await group.getByLabel('Mês do calendário · Ano',{exact:true}).selectOption('2026')
 await group.getByLabel('Mês do calendário · Mês',{exact:true}).selectOption('12')
 await group.getByRole('button',{name:'Mês do calendário · Próximo mês'}).click()
 assert(await group.getByLabel('Mês do calendário · Ano',{exact:true}).inputValue()==='2027','year did not advance')
 assert(await group.getByLabel('Mês do calendário · Mês',{exact:true}).inputValue()==='01','month did not advance')
 await group.getByLabel('Mês do calendário · Ano',{exact:true}).selectOption('2028')
 await group.getByLabel('Mês do calendário · Mês',{exact:true}).selectOption('02')
 assert(await p.locator('.calendar-day:not(.empty)').count()===29,'February must contain 29 days')
 await p.getByRole('button',{name:'planning',exact:true}).click()
 await p.getByRole('button',{name:'calendar',exact:true}).click()
 assert(await group.getByLabel('Mês do calendário · Ano',{exact:true}).inputValue()==='2028','year did not persist')
 assert(await group.getByLabel('Mês do calendário · Mês',{exact:true}).inputValue()==='02','month did not persist')
 await group.getByRole('button',{name:'Mês atual',exact:true}).click()
 assert(await group.getByRole('button',{name:'Mês atual',exact:true}).isDisabled(),'current month not restored')
})
await check('planning month is preserved on year change and month arrows advance',async()=>{
 await p.getByRole('button',{name:'planning',exact:true}).click()
 const group=p.getByRole('group',{name:'Período do planejamento',exact:true})
 await group.getByLabel('Período do planejamento · Ano',{exact:true}).selectOption('2026')
 await group.getByLabel('Período do planejamento · Mês',{exact:true}).selectOption('12')
 await group.getByRole('button',{name:'Período do planejamento · Próximo mês'}).click()
 assert(await group.getByLabel('Período do planejamento · Ano',{exact:true}).inputValue()==='2027','planning year not advanced')
 await group.getByLabel('Período do planejamento · Ano',{exact:true}).selectOption('2028')
 assert(await group.getByLabel('Período do planejamento · Mês',{exact:true}).inputValue()==='01','year selection reset month')
 await p.getByRole('button',{name:'partners',exact:true}).click()
 await p.getByRole('button',{name:'planning',exact:true}).click()
 assert(await group.getByLabel('Período do planejamento · Ano',{exact:true}).inputValue()==='2028','planning year not preserved')
})


const ob=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Belem'})
ob.setDefaultTimeout(3500)
await ob.goto('http://127.0.0.1:4179/audit.html')
await ob.getByRole('button',{name:'obligation-workspace',exact:true}).click()
async function openDetails(tab){
 await ob.getByRole('tab',{name:new RegExp(tab)}).click()
 await ob.locator('.obligation-accordion-main').first().click()
 await ob.locator('.obligation-accordion-company-row button').first().click()
 await ob.locator('.obligation-v2-details').waitFor()
}
await check('obligations mobile detail layout and partial production save',async()=>{
 await openDetails('Em andamento')
 const form=ob.locator('.obligation-v2-details')
 await ob.screenshot({path:'audit-screenshots/obligation-detail-390.png'})
 const rect=await form.boundingBox()
 assert(rect.x>=-1&&rect.x+rect.width<=391,'details form exceeds mobile viewport')
 await form.locator('input[type=number]').nth(1).fill('75')
 await form.locator('input[type=number]').nth(2).fill('10')
 await form.getByRole('button',{name:'Salvar alterações'}).click()
 await ob.getByText('75 de 100 pessoas',{exact:true}).waitFor()
})
await check('obligations detail closes at total and allows correction from 100 to 90',async()=>{
 // Start from the current row; expand if not already expanded.
 await ob.getByRole('tab',{name:/Em andamento/}).click()
 if(await ob.locator('.obligation-accordion-company-row button').count()===0)await ob.locator('.obligation-accordion-main').first().click()
 await ob.locator('.obligation-accordion-company-row button').first().click()
 let form=ob.locator('.obligation-v2-details')
 await form.locator('input[type=number]').nth(1).fill('100')
 await form.getByRole('button',{name:'Salvar alterações'}).click()
 await ob.getByRole('tab',{name:/Concluídas/}).click()
 await ob.getByText('100 de 100 pessoas',{exact:true}).waitFor()
 if(await ob.locator('.obligation-accordion-company-row button').count()===0)await ob.locator('.obligation-accordion-main').first().click()
 await ob.locator('.obligation-accordion-company-row button').first().click()
 form=ob.locator('.obligation-v2-details')
 await form.locator('input[type=number]').nth(1).fill('90')
 await form.getByRole('button',{name:'Salvar alterações'}).click()
 await ob.getByRole('tab',{name:/Em andamento/}).click()
 await ob.getByText('90 de 100 pessoas',{exact:true}).waitFor()
})
await ob.close()


const pr=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Belem'})
pr.setDefaultTimeout(4500)
await pr.goto('http://127.0.0.1:4179/audit.html')
await check('process quick status updates external waiting and allows clearing destination',async()=>{
 await pr.getByRole('button',{name:'process-quick',exact:true}).click()
 const status=pr.getByRole('combobox',{name:/Status da etapa Conferir documentos/})
 await status.selectOption('Aguardando órgão')
 const field=pr.getByRole('textbox',{name:/Aguardando em ou por/})
 await field.fill('Órgão fictício');await field.blur()
 await field.fill('');await field.blur()
 await pr.getByRole('button',{name:'partners',exact:true}).click()
 await pr.getByRole('button',{name:'process-quick',exact:true}).click()
 assert(await pr.getByRole('textbox',{name:/Aguardando em ou por/}).inputValue()==='','waiting target was restored after remount')
})
await check('process module mobile editor opens without viewport overflow',async()=>{
 await pr.getByRole('button',{name:'process-workspace',exact:true}).click()
 await pr.getByRole('button',{name:/Novo processo/}).click()
 const modal=pr.getByRole('dialog').first()
 await modal.waitFor()
 await pr.screenshot({path:'audit-screenshots/process-editor-390.png'})
 const rect=await modal.boundingBox()
 assert(rect.x>=-1&&rect.x+rect.width<=391,'process editor extends outside mobile viewport')
})
await check('process history is recorded after quick status and visible in details',async()=>{
 const editor=pr.getByRole('dialog').first()
 if(await editor.count()) {const close=editor.getByRole('button',{name:/Fechar|Cancelar/i}).first();if(await close.count())await close.click();else await pr.keyboard.press('Escape')}
 await pr.getByRole('button',{name:'process-quick',exact:true}).click()
 await pr.getByRole('combobox',{name:/Status da etapa Conferir documentos/}).selectOption('Em andamento')
 await pr.getByRole('button',{name:'process-workspace',exact:true}).click()
 // Explicitly select the dependency view: a step can be in execution at an external agency.
 if(await pr.locator('.process-next-card').count()===0)await pr.getByRole('tab',{name:/Aguardando terceiros/}).click()
 await pr.locator('.process-next-card').first().waitFor()
 await pr.getByRole('button',{name:'Abrir',exact:true}).first().click()
 await pr.locator('.process-timeline summary').click()
 assert(await pr.locator('.process-timeline').innerText().then(t=>t.includes('Usuário de teste')&&t.includes('Em andamento')),'history missing after status change')
 await pr.screenshot({path:'audit-screenshots/process-history-390.png'})
})
await pr.close()

const cl=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Belem'})
cl.setDefaultTimeout(4500)
let portalDraftFixture=null,portalDraftCalls=[]
await cl.route('**/rest/v1/rpc/med_portal_v156',async route=>{
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'}
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers,body:''})
 const b=route.request().postDataJSON();portalDraftCalls.push(b)
 if(b.p_workspace!=='119182a3-b58f-4088-ae9e-27e4fa1b1022'||(b.p_action!=='list'&&b.p_client!=='audit-client'))return route.fulfill({status:403,headers,contentType:'application/json',body:'{"message":"Denied"}'})
 if(b.p_action==='prepare')portalDraftFixture={document:'00000000000000',status:'prepared',permissions:b.p_permissions}
 if(b.p_action==='revoke')portalDraftFixture={...portalDraftFixture,status:'revoked',permissions:{finance:false,services:false,documents:false,notices:false}}
 const result={account:portalDraftFixture,document:'00000000000000',scope:portalDraftFixture?'00000000-0000-4000-8000-000000000001':null,eligible:true,authEnabled:false,dataEnabled:false,preview:b.p_action==='preview'?{client:{id:'audit-client',razao:'Cliente sintético da auditoria'},grant:{permissions:portalDraftFixture.permissions},charges:[{id:'charge',clienteId:'audit-client',valor:400,pagamentos:[{valorRecebido:100}]}],processes:[],publications:[]}:null}
 if(b.p_action==='list')result.accounts=portalDraftFixture?[{clientId:'audit-client',status:portalDraftFixture.status}]:[]
 return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)})
})

await cl.goto('http://127.0.0.1:4179/audit.html')
async function openClient(){await cl.getByRole('button',{name:'clients',exact:true}).click();await cl.getByRole('button',{name:'Abrir',exact:true}).first().click();await cl.getByRole('region',{name:'Central do Cliente'}).waitFor()}
async function closeClient(){await cl.getByRole('button',{name:'Voltar à lista de clientes'}).click()}
await check('client detail: partial payment and canceled cash are included, canceled balance excluded',async()=>{
 await openClient()
 await cl.getByRole('region',{name:'Central do Cliente'}).getByRole('button',{name:'Financeiro',exact:true}).click()
 const values=await cl.locator('.overview-grid article').allTextContents()
 const norm=v=>v.replace(/\s/g,'')
 assert(values.some(v=>norm(v).includes('RecebidoR$150,00')),'received must include partial and canceled cash: '+JSON.stringify(values))
 assert(values.some(v=>norm(v).includes('AreceberR$300,00')),'pending balance must exclude canceled charge')
})
await check('client detail: canceled process not included in active count',async()=>{
 await cl.getByRole('region',{name:'Central do Cliente'}).getByRole('button',{name:'Visão geral',exact:true}).click()
 const values=await cl.locator('.overview-grid article').allTextContents()
 assert(values.some(v=>v.replace(/\s/g,'').includes('Processosativos1')),'expected 1 active process: '+JSON.stringify(values))
})
await check('client detail: obligation entity type isolates linked company with same ID',async()=>{
 await cl.getByRole('region',{name:'Central do Cliente'}).getByRole('button',{name:'Obrigações',exact:true}).click()
 assert(await cl.getByText('Obrigação direta sintética',{exact:true}).count()===1,'direct obligation missing')
 assert(await cl.getByText('Obrigação terceirizada sintética',{exact:true}).count()===0,'linked company obligation leaked into direct client')
})
await check('client center mobile page fits viewport',async()=>{
 const dialog=cl.locator('.cc-page').first()
 const rect=await dialog.boundingBox()
 assert(rect&&rect.x>=-1&&rect.x+rect.width<=391,'client detail overflows viewport')
 await cl.screenshot({path:'audit-screenshots/client-details-390.png'})
})
await check('client history registers and retains a note across reopening',async()=>{
 await cl.getByRole('region',{name:'Central do Cliente'}).getByRole('button',{name:'Histórico',exact:true}).click()
 await cl.getByLabel('Registrar atendimento').fill('Atendimento sintético de teste')
 await cl.getByRole('button',{name:'Registrar atendimento',exact:true}).click()
 await cl.getByText('Atendimento sintético de teste',{exact:true}).waitFor()
 await closeClient();await openClient()
 await cl.getByRole('region',{name:'Central do Cliente'}).getByRole('button',{name:'Histórico',exact:true}).click()
 await cl.getByText('Atendimento sintético de teste',{exact:true}).waitFor()
})
await check('client mobile form creates a PF and finds it by normalized search',async()=>{
 await closeClient()
 await cl.getByRole('tab',{name:/Pessoa Física/}).click()
 await cl.getByRole('button',{name:/Novo cliente/}).click()
 const dlg=cl.getByRole('dialog')
 await dlg.getByLabel('CPF *',{exact:true}).fill('52998224725')
 await dlg.getByLabel('Nome completo *',{exact:true}).fill('Pessoa Sintética')
 await dlg.getByRole('button',{name:'Salvar cliente',exact:true}).click()
 await cl.getByText('Pessoa Sintética',{exact:true}).waitFor()
 await cl.getByPlaceholder(/Buscar nesta visão/).fill('52998224725')
 await cl.getByText('Pessoa Sintética',{exact:true}).waitFor()
 await cl.getByPlaceholder(/Buscar nesta visão/).fill('não localizado')
 await cl.getByText('Nenhum cliente encontrado.',{exact:true}).waitFor()
})
await check('client center preserves selection and filters finance by competence',async()=>{
 await cl.getByRole('tab',{name:/Recorrentes/}).click()
 await openClient()
 const center=cl.getByRole('region',{name:'Central do Cliente'})
 await center.getByRole('button',{name:'Financeiro',exact:true}).click()
 const group=center.getByRole('group',{name:'Competência das cobranças'})
 await group.getByRole('button',{name:'Mês atual',exact:true}).click()
 const values=await center.locator('.overview-grid article').allTextContents()
 assert(values.some(v=>v.replace(/\s/g,'').includes('RecebidoR$100,00')),'competence must exclude undated canceled charge')
 await center.getByRole('button',{name:'Dados cadastrais',exact:true}).click()
 await center.getByRole('button',{name:'Editar cadastro',exact:true}).first().click()
 await cl.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click()
 assert(await center.count()===1,'editing must not close client center')
 await closeClient()
})
await check('client center layouts at 320, 768 and 1440 pixels',async()=>{
 await openClient()
 for(const w of [320,768,1440]){
  await cl.setViewportSize({width:w,height:900})
  const width=await cl.evaluate(()=>document.documentElement.scrollWidth)
  assert(width<=w+1,'client center overflows '+w+': '+width)
  await cl.screenshot({path:'audit-screenshots/client-center-'+w+'.png'})
 }
 await closeClient()
})
await check('client portal cannot prepare account without owner authority',async()=>{
 await openClient()
 const center=cl.getByRole('region',{name:'Central do Cliente'})
 assert(await center.getByRole('button',{name:'Portal do Cliente',exact:true}).count()===0,'non-owner portal tab exposed')
 assert(await center.getByRole('button',{name:'Preparar acesso',exact:true}).count()===0,'non-owner cannot configure portal')
 await closeClient()
})
await check('foreign office owner cannot manage the portal',async()=>{
 await cl.getByRole('button',{name:'portal-foreign',exact:true}).click()
 assert(await cl.getByRole('button',{name:'Gerenciar acessos',exact:true}).count()===0,'foreign office directory exposed')
 await cl.getByRole('button',{name:'Abrir',exact:true}).first().click()
 const center=cl.getByRole('region',{name:'Central do Cliente'})
 assert(await center.getByRole('button',{name:'Portal do Cliente',exact:true}).count()===0,'foreign office tab exposed')
 await closeClient()
})
await check('owner prepares document access, previews filtered finance and revokes',async()=>{
 await cl.getByRole('button',{name:'portal-admin',exact:true}).click()
 await cl.getByRole('button',{name:'Abrir',exact:true}).first().click()
 const center=cl.getByRole('region',{name:'Central do Cliente'})
 await center.getByRole('button',{name:'Portal do Cliente',exact:true}).click()
 await center.getByLabel('Financeiro e cobranças').check()
 assert(await center.getByLabel('CPF/CNPJ de acesso').inputValue()==='00000000000000','login not bound to registered document')
 await center.getByRole('button',{name:'Preparar acesso',exact:true}).click()
 await center.getByText('Vínculo preparado. Nenhuma conta externa foi criada.',{exact:true}).waitFor()
 await center.getByRole('button',{name:'Visão do cliente',exact:true}).click()
 const preview=center.getByRole('region',{name:'Visão do cliente'})
 await preview.getByText('Saldo em aberto',{exact:true}).waitFor()
 assert(await preview.getByText('R$ 300,00',{exact:true}).count()===1,'preview balance incorrect')
 assert(await preview.getByRole('button',{name:'Serviços',exact:true}).count()===0,'unauthorized services exposed')
 await preview.getByRole('button',{name:'Financeiro',exact:true}).click()
 await preview.getByRole('button',{name:'Canceladas',exact:true}).click()
 assert(await preview.locator('.med-portal-records article').count()===1,'canceled filter missing')
 await preview.getByText('Histórico de pagamentos (1)',{exact:true}).click()
 assert(await preview.locator('details[open]').count()===1,'history did not open')
 await preview.getByRole('button',{name:'Em aberto',exact:true}).click()
 assert(await preview.locator('.med-portal-records article').count()===1,'open filter missing')
 await preview.getByRole('button',{name:'Fechar visão'}).click()
 await center.getByLabel('Serviços autorizados').check()
 await center.getByRole('button',{name:'Atualizar permissões',exact:true}).click()
 await center.getByText('Vínculo preparado. Nenhuma conta externa foi criada.',{exact:true}).waitFor()
 await center.getByRole('button',{name:'Visão do cliente',exact:true}).click()
 await preview.getByRole('button',{name:'Serviços',exact:true}).click()
 await preview.getByLabel('Processo para simulação').selectOption('audit-active-process')
 await preview.getByLabel('Título para o cliente').fill('Serviço revisado de teste')
 await preview.getByRole('button',{name:'Adicionar à simulação',exact:true}).click()
 await preview.getByText('Serviço revisado de teste',{exact:true}).waitFor()
 assert(await preview.getByText('Simulação administrativa · não publicado',{exact:true}).count()===1,'simulation marker missing')
 assert(await preview.getByRole('progressbar').count()===1,'service progress missing')
 await preview.getByRole('button',{name:'Remover da simulação',exact:true}).click()
 assert(await preview.getByText('Serviço revisado de teste',{exact:true}).count()===0,'simulation removal failed')
 await preview.getByRole('button',{name:'Agenda (interna)',exact:true}).click()
 await preview.getByLabel('Obrigação registrada no MED').selectOption('audit-direct')
 await preview.getByLabel('Título para o cliente',{exact:true}).fill('Entrega de exemplo')
 await preview.getByRole('button',{name:'Salvar rascunho',exact:true}).click()
 await preview.getByText('Entrega de exemplo',{exact:true}).first().waitFor()
 await preview.getByRole('button',{name:'Pendências (internas)',exact:true}).click()
 await preview.getByLabel('Título para o cliente',{exact:true}).fill('Enviar documentação de exemplo')
 await preview.getByLabel('Categoria',{exact:true}).selectOption('Envio de documentos')
 await preview.getByRole('button',{name:'Salvar rascunho',exact:true}).click()
 await preview.getByText('Enviar documentação de exemplo',{exact:true}).waitFor()
 await preview.getByRole('button',{name:'Lembretes (simulação)',exact:true}).click()
 await preview.getByRole('heading',{name:'Simular lembretes',exact:true}).waitFor()
 await preview.getByRole('button',{name:'Fechar visão'}).click()
 await center.getByLabel('Documentos publicados',{exact:true}).check()
 await center.getByLabel('Comunicados',{exact:true}).check()
 await center.getByRole('button',{name:'Atualizar permissões',exact:true}).click()
 await center.getByText('Vínculo preparado. Nenhuma conta externa foi criada.',{exact:true}).waitFor()
 await center.getByRole('button',{name:'Visão do cliente',exact:true}).click()
 await preview.getByRole('button',{name:'Documentos',exact:true}).click()
 await preview.getByLabel('Título para o cliente',{exact:true}).fill('Guia fictícia')
 await preview.getByLabel('Categoria',{exact:true}).selectOption('Guias e impostos')
 await preview.getByRole('button',{name:'Salvar rascunho',exact:true}).click()
 await preview.getByText('Guia fictícia',{exact:true}).waitFor()
 await preview.getByRole('button',{name:'Comunicados',exact:true}).click()
 await preview.getByLabel('Título para o cliente',{exact:true}).fill('Aviso fictício')
 await preview.getByRole('button',{name:'Salvar rascunho',exact:true}).click()
 await preview.getByText('Aviso fictício',{exact:true}).waitFor()
 await preview.getByRole('button',{name:'Pendências (internas)',exact:true}).click()
 await preview.getByText('Enviar documentação de exemplo',{exact:true}).waitFor()
 await preview.getByRole('button',{name:'Remover rascunho',exact:true}).click()
 assert(await preview.getByText('Enviar documentação de exemplo',{exact:true}).count()===0,'draft removal failed')
 await preview.getByRole('button',{name:'Fechar visão'}).click()
 await closeClient()
 await cl.getByRole('button',{name:'Gerenciar acessos',exact:true}).click()
 await cl.getByRole('button',{name:'Abrir ficha',exact:true}).click()
 await center.getByRole('button',{name:'Portal do Cliente',exact:true}).click()
 await center.getByText('Vínculo preparado',{exact:true}).waitFor()
 assert(await center.getByLabel('Financeiro e cobranças').isChecked(),'permissions not restored')
 cl.once('dialog',d=>d.accept())
 await center.getByRole('button',{name:'Cancelar vínculo',exact:true}).click()
 await center.getByText('Vínculo cancelado. Nenhum acesso foi liberado.',{exact:true}).waitFor()
 assert(portalDraftCalls.some(b=>b.p_action==='revoke'),'secure RPC revocation missing')
 assert(!(await center.getByLabel('Financeiro e cobranças').isChecked()),'permissions must be cleared')
 await closeClient()
})
await cl.close()
const portal=await browser.newPage({viewport:{width:390,height:844}})
await check('standalone portal demo: navigation and mobile agenda isolation',async()=>{
 const external=[];portal.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4179/'))external.push(r.url())})
 await portal.goto('http://127.0.0.1:4179/portal/index.html')
 await portal.getByRole('heading',{name:'Alfa Empresarial LTDA',exact:true}).waitFor()
 await portal.getByRole('link',{name:'Consultar financeiro',exact:true}).click()
 await portal.getByText('R$ 150,00',{exact:true}).first().waitFor()
 await portal.locator('#navigation').getByRole('link',{name:'Meus serviços',exact:true}).click()
 assert(await portal.getByRole('progressbar').getAttribute('aria-valuenow')==='60','demo progress missing')
 await portal.locator('#navigation').getByRole('link',{name:'Documentos',exact:true}).click()
 await portal.getByText('Nenhum arquivo disponível na demonstração.',{exact:true}).waitFor()
 await portal.locator('#navigation').getByRole('link',{name:'Agenda',exact:true}).click()
 await portal.getByRole('heading',{name:'Agenda e notificações',exact:true}).waitFor()
 await portal.getByLabel('Perfil da empresa demonstrativa').selectOption('mei')
 await portal.getByLabel('Possui funcionários').uncheck()
 await portal.getByText('DAS-MEI',{exact:true}).waitFor()
 assert(await portal.getByText('DAE eSocial — MEI empregador',{exact:true}).count()===0,'employee event exposed')
 await portal.getByRole('button',{name:'Próximo mês',exact:true}).click()
 await portal.getByRole('button',{name:'Mês atual',exact:true}).click()
 await portal.locator('#notification-bell').click()
 await portal.getByRole('heading',{name:'Central de notificações',exact:true}).waitFor()
 await portal.getByRole('link',{name:'Comunicados do escritório',exact:true}).click()
 await portal.getByText('Documentação mensal',{exact:true}).waitFor()
 for(const w of [320,390,768,1440]){
  await portal.setViewportSize({width:w,height:900})
  await portal.locator('#navigation').getByRole('link',{name:'Agenda',exact:true}).click()
  assert(await portal.evaluate(()=>document.documentElement.scrollWidth)<=w+1,'portal overflow '+w)
  await portal.screenshot({path:'audit-screenshots/portal-agenda-'+w+'.png',fullPage:true})
 }
 assert(external.length===0,'demo made external requests')
})
await check('portal V15.7 dashboard, finance filters, company and navigation at all widths',async()=>{
 await portal.setViewportSize({width:390,height:844})
 await portal.locator('#navigation').getByRole('link',{name:'Início',exact:true}).click()
 await portal.getByRole('heading',{name:'Alfa Empresarial LTDA',exact:true}).waitFor()
 assert(await portal.getByText('HONORÁRIOS EM ABERTO',{exact:true}).count()===1,'home summary absent')
 await portal.locator('#navigation').getByRole('link',{name:'Financeiro',exact:true}).click()
 await portal.getByRole('button',{name:'Quitadas',exact:true}).click()
 assert(await portal.getByText('Quitado',{exact:true}).count()===1,'paid filter missing')
 assert(await portal.getByText('Parcial',{exact:true}).count()===0,'paid filter includes open')
 await portal.getByText('Histórico de pagamentos',{exact:true}).click()
 assert(await portal.locator('details[open]').count()===1,'payment history did not expand')
 await portal.getByRole('button',{name:'Em aberto',exact:true}).click()
 assert(await portal.getByText('Parcial',{exact:true}).count()===1,'open filter missing')
 assert(await portal.getByText('Quitado',{exact:true}).count()===0,'open filter includes paid')
 await portal.getByRole('link',{name:'Mais opções',exact:true}).click()
 await portal.getByRole('link',{name:'Minha empresa Dados cadastrais'}).click()
 await portal.getByRole('heading',{name:'Minha empresa',exact:true}).waitFor()
 assert(await portal.getByText('Cadastro fictício, somente leitura.',{exact:false}).count()===1,'company scope missing')
 for(const w of [320,390,768,1440]){
  await portal.setViewportSize({width:w,height:900})
  for(const id of ['home','finance','company','requests','notices','documents','services']){
   await portal.evaluate(id=>location.hash=id,id)
   await portal.waitForTimeout(60)
   assert(await portal.evaluate(()=>document.documentElement.scrollWidth)<=w+1,'overflow '+id+' '+w)
  }
  await portal.evaluate(()=>location.hash='home');await portal.waitForTimeout(80)
  await portal.screenshot({path:'audit-screenshots/portal-home-v157-'+w+'.png',fullPage:true})
 }
})
await check('portal V15.7.1 refined visual hierarchy and responsive controls',async()=>{
 for(const w of [320,390,768,1440]){
  await portal.setViewportSize({width:w,height:844})
  await portal.evaluate(()=>location.hash='home')
  await portal.getByRole('heading',{name:'Alfa Empresarial LTDA',exact:true}).waitFor()
  assert(await portal.locator('.demo-notice').isVisible(),'demo marker missing')
  assert(await portal.locator('.home-metrics .summary-tile').count()===2,'summary actions missing')
  assert(await portal.locator('.shortcuts .shortcut').count()===4,'shortcuts missing')
  assert(await portal.evaluate(()=>document.documentElement.scrollWidth)<=w+1,'refined home overflow '+w)
  const nav=portal.locator('#navigation')
  if(w<768){assert(await portal.getByRole('link',{name:'Mais opções',exact:true}).isVisible(),'mobile menu missing');assert(await nav.locator('.nav-item:visible').count()===5,'mobile navigation count')}
  else{assert(await nav.locator('.nav-item:visible').count()===8,'desktop navigation count');assert(await portal.locator('.nav-group-label').isVisible(),'desktop group missing')}
  await portal.screenshot({path:'audit-screenshots/portal-refined-'+w+'.png',fullPage:true})
  await nav.getByRole('link',{name:'Financeiro',exact:true}).click()
  await portal.getByRole('heading',{name:'Financeiro',exact:true}).waitFor()
  assert(await portal.locator('.charge-card').count()>0,'charge layout missing')
  assert(await portal.evaluate(()=>document.documentElement.scrollWidth)<=w+1,'refined finance overflow '+w)
 }
})
await check('portal V15.7.2 modern layout, financial summary and document states',async()=>{
 for(const w of [320,390,768,1024,1440]){
  await portal.setViewportSize({width:w,height:844});await portal.evaluate(()=>location.hash='home')
  await portal.getByRole('heading',{name:'Alfa Empresarial LTDA',exact:true}).waitFor()
  assert(await portal.locator('.hero-breakdown').getByText('R$ 650,00',{exact:true}).count()===1,'paid total wrong')
  assert(await portal.locator('.hero-breakdown').getByText('R$ 800,00',{exact:true}).count()===1,'charge total wrong')
  assert(await portal.locator('.quick-panel .shortcut').count()===4,'quick links missing')
  assert(await portal.evaluate(()=>document.documentElement.scrollWidth)<=w+1,'modern home overflow '+w)
  await portal.screenshot({path:'audit-screenshots/portal-modern-'+w+'.png',fullPage:true})
  await portal.locator('#navigation').getByRole('link',{name:'Documentos',exact:true}).click()
  await portal.getByText('Nenhum arquivo disponível na demonstração.',{exact:true}).waitFor()
  assert(await portal.locator('.document-row').count()===1,'document row missing')
  assert(await portal.evaluate(()=>document.documentElement.scrollWidth)<=w+1,'document overflow '+w)
  await portal.locator('#navigation').getByRole('link',{name:'Financeiro',exact:true}).click()
  await portal.getByRole('heading',{name:'Financeiro',exact:true}).waitFor()
  assert(await portal.evaluate(()=>document.documentElement.scrollWidth)<=w+1,'finance overflow '+w)
 }
})
await check('portal authentication preview never accepts credentials or calls external services',async()=>{
 const calls=[];const page=await browser.newPage({viewport:{width:320,height:720}})
 page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4179/'))calls.push(r.url())})
 await page.goto('http://127.0.0.1:4179/portal/auth-preview.html')
 await page.getByRole('heading',{name:'Entrar com CPF/CNPJ'}).waitFor()
 assert(await page.getByLabel('CPF ou CNPJ',{exact:true}).isDisabled(),'real document collection enabled')
 assert(await page.getByLabel('Senha',{exact:true}).isDisabled(),'real password collection enabled')
 await page.getByRole('button',{name:'Primeiro acesso',exact:true}).click()
 assert(await page.getByLabel('Nova senha',{exact:true}).isDisabled(),'real password change enabled')
 await page.getByRole('button',{name:'Esqueci a senha',exact:true}).click()
 await page.getByRole('heading',{name:'Recuperar acesso'}).waitFor()
 assert((await page.evaluate(()=>document.documentElement.scrollWidth))<=321,'authentication preview overflows mobile')
 assert(calls.length===0,'authentication preview called external endpoint')
 await page.screenshot({path:'audit-screenshots/portal-auth-preview.png'})
 await page.close()
})
await portal.close()

const dashboardPage=await browser.newPage({viewport:{width:1280,height:900}})
await dashboardPage.goto('http://127.0.0.1:4179/audit.html')
await check('dashboard with expedition history renders management metrics',async()=>{
 await dashboardPage.getByRole('button',{name:'dashboard',exact:true}).click()
 await dashboardPage.getByRole('heading',{name:'Painel do Escritório',exact:true}).waitFor()
 await dashboardPage.getByRole('heading',{name:'Histórico de expedientes',exact:true}).waitFor()
 await dashboardPage.getByText('Receita recorrente',{exact:true}).waitFor()
 assert(await dashboardPage.getByRole('alert').count()===0,'unexpected dashboard recovery')
})
await check('dashboard render failure does not remove expedition history or navigation',async()=>{
 await dashboardPage.getByRole('button',{name:'dashboard-fault',exact:true}).click()
 await dashboardPage.getByRole('heading',{name:'Painel do Escritório indisponível'}).waitFor()
 await dashboardPage.getByRole('heading',{name:'Histórico de expedientes',exact:true}).waitFor()
 await dashboardPage.getByRole('button',{name:'Voltar ao Meu Dia',exact:true}).click()
 await dashboardPage.getByRole('button',{name:'Registrar repasse',exact:true}).first().waitFor()
})
await dashboardPage.close()
await check('V16 client portal presentation: authorized synthetic overview at four widths',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 page.setDefaultTimeout(8000)
 const errors=[],external=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4179/'))external.push(r.url())})
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 const overview={client:{name:'Cliente sintético',type:'PJ',document:'12.345.678/0001-90',tradeName:'Empresa de exemplo',regime:'MEI',activity:'Comércio',officeStatus:'Ativo',since:'2026-01-01'},permissions:{finance:true,services:true,documents:true,agenda:false,notices:false,requests:false},finance:[
  {description:'Honorários contábeis',competence:'2026-12',due:'2026-12-20',total:800,cash:130,balance:670,status:'Parcial',overdue:true,id:'f1',invoiceAvailable:true,payments:[{date:'2026-12-03',value:130}]},
  {description:'Serviço avulso',competence:'2026-11',due:'2026-11-20',total:150,cash:150,balance:0,status:'Quitado',overdue:false,id:'f2',receiptAvailable:true,payments:[{date:'2026-11-20',value:150}]},
  {description:'Cobrança janeiro',competence:'2026-12',due:'2027-01-15',total:250,cash:0,balance:250,status:'Pendente',overdue:false,id:'f3',invoiceAvailable:true,payments:[]}
 ],financePix:{key:'pix@exemplo.invalid',name:'Beneficiário fictício',bank:'Banco fictício'},financeContract:{description:'Honorários contábeis',periodicity:'Mensal',value:250},services:[{title:'Serviço de exemplo',status:'Em andamento',description:'Acompanhamento de exemplo',progress:50}],documents:[],driveFolderUrl:'https://drive.google.com/drive/folders/pasta-sintetica',driveDepartments:[{key:'contabil',label:'Contábil',description:'Balanços',url:'https://drive.google.com/drive/folders/pasta-sintetica-ctb'},{key:'fiscal',label:'Fiscal',description:'Guias',url:'https://drive.google.com/drive/folders/pasta-sintetica-fiscal'},{key:'pessoal',label:'Departamento Pessoal',description:'Folha',url:'https://drive.google.com/drive/folders/pasta-sintetica-dp'},{key:'societario',label:'Societário',description:'Cadastro e certidões',url:'https://drive.google.com/drive/folders/pasta-sintetica-soc'},{key:'administrativo',label:'Administrativo',description:'Contratos',url:'https://example.invalid/pasta'}],agenda:[],notices:[],requests:[],reminders:[]}
 await page.route('**/api/portal/overview',route=>route.fulfill({json:overview}))
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html')
  await page.getByRole('heading',{name:'Cliente sintético',exact:true}).waitFor()
  assert(await page.getByRole('button',{name:'Agenda',exact:true}).count()===0,'unauthorized module shown')
  assert(await page.getByRole('heading',{name:'Minha Empresa',exact:true}).isVisible(),'home not default')
  assert(await page.getByText('12.345.678/0001-90',{exact:true}).isVisible(),'CNPJ missing')
  assert((await page.locator('.company-finance-metric[data-metric=current]').innerText()).includes('670,00'),'home includes future debt')
  assert((await page.locator('.company-finance-metric[data-metric=overdue]').innerText()).includes('0,00'),'home overdue wrong')
  assert(await page.getByRole('button',{name:'Obrigações',exact:true}).count()===0,'obligations without agenda permission')
  assert(await page.locator('.company-summary-card').count()===2,'redundant shortcuts or finance cards')
  assert(await page.getByText('Pagamentos ao escritório',{exact:true}).isVisible(),'finance scope missing')
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'V16 company overflow '+width)
   await page.screenshot({path:'audit-screenshots/v1652-company-'+width+'.png',fullPage:true})
  }
  await page.getByRole('button',{name:'Financeiro',exact:true}).click()
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'V16 finance overflow '+width)
   await page.screenshot({path:'audit-screenshots/v16-portal-finance-'+width+'.png',fullPage:true})
  }
  assert(await page.getByRole('heading',{name:'Cobrança janeiro',exact:true}).count()===0,'future charge in current list')
  const monthMetric=page.locator('.portal-metric').filter({hasText:'A pagar neste mês'})
  assert((await monthMetric.innerText()).includes('670,00'),'finance current total includes future debt')
  await page.getByLabel('Situação',{exact:true}).selectOption('future')
  await page.getByRole('heading',{name:'Cobrança janeiro',exact:true}).waitFor()
  assert(await page.getByText('Cobrança futura',{exact:true}).count()===1,'future label absent')
  await page.getByLabel('Situação',{exact:true}).selectOption('payable')
  await page.getByText('Pagar via PIX',{exact:true}).click()
  await page.getByRole('button',{name:'Copiar chave PIX'}).waitFor()
  await page.getByRole('button',{name:'Histórico',exact:true}).click()
  await page.getByText('20/11/2026 · R$ 150,00',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Serviços contratados',exact:true}).click()
  await page.getByText('Mensal · R$ 250,00',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Cobranças',exact:true}).click()
  await page.getByLabel('Situação',{exact:true}).selectOption('Quitado')
  assert(await page.getByText('Pagar via PIX',{exact:true}).count()===0,'PIX shown on paid charge')
  await page.getByRole('button',{name:'Baixar recibo',exact:true}).waitFor()
  await page.getByRole('heading',{name:'Serviço avulso',exact:true}).waitFor()
  assert(await page.getByRole('heading',{name:'Honorários contábeis',exact:true}).count()===0,'status filter not applied')
  await page.getByLabel('Competência',{exact:true}).selectOption('2026-12')
  await page.getByText('Nenhuma cobrança corresponde aos filtros.',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Serviços e Processos',exact:true}).click()
  await page.getByRole('progressbar',{name:'Progresso de Serviço de exemplo'}).waitFor()
  await page.getByRole('button',{name:'Documentos',exact:true}).click()
  await page.getByRole('link',{name:'Abrir minha pasta no Google Drive',exact:true}).waitFor()
  assert(await page.getByRole('link',{name:'Abrir minha pasta no Google Drive',exact:true}).getAttribute('rel')==='noopener noreferrer','unsafe external navigation')
  assert(await page.locator('.portal-department-card').count()===4,'department links missing or unsafe')
  assert(JSON.stringify(await page.locator('.portal-department-card strong').allTextContents())===JSON.stringify(['Contábil','Fiscal','Departamento Pessoal','Societário']),'portal department order wrong')
  assert(await page.getByRole('link',{name:'Abrir pasta Societário',exact:true}).getAttribute('href')==='https://drive.google.com/drive/folders/pasta-sintetica-soc','wrong department link')
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'department overflow '+width)}
  await page.setViewportSize({width:320,height:844})
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'V16 documents overflow')
  await page.getByRole('button',{name:'Mais',exact:true}).click()
  await page.getByRole('button',{name:'Serviços e Processos',exact:true}).click()
  await page.getByRole('progressbar',{name:'Progresso de Serviço de exemplo'}).waitFor()
  await page.getByRole('button',{name:'Minha Empresa',exact:true}).click()
  await page.getByRole('heading',{name:'Minha Empresa',exact:true}).waitFor()
  await page.clock.setFixedTime(new Date('2027-01-01T03:00:00Z'))
  await page.reload();await page.getByRole('heading',{name:'Minha Empresa',exact:true}).waitFor()
  assert((await page.locator('.company-finance-metric[data-metric=current]').innerText()).includes('250,00'),'January rollover wrong')
  assert((await page.locator('.company-finance-metric[data-metric=overdue]').innerText()).includes('670,00'),'December overdue missing')
  overview.permissions={agenda:true,finance:true,services:true,documents:true,notices:true};overview.client.regime='Simples Nacional';overview.notices=[];
  overview.agenda=[{title:'Honorários contábeis',date:'2027-01-15',category:'Financeiro',status:'open'}];
  await page.reload();await page.getByRole('heading',{name:'Visão geral',exact:true}).waitFor();
  assert(await page.locator('.company-summary-card').count()===4,'home must have exactly four main blocks');
  assert((await page.locator('.company-tax-summary').innerText()).includes('20/01/2027'),'DAS confused with office fees');
  assert((await page.locator('.company-tax-summary').innerText()).includes('Previsão'),'unverified calendar treated as confirmed');
  assert(await page.locator('.company-notice-link').count()===0,'empty notices shortcut');
  overview.permissions={agenda:true};overview.obligations=[{id:'ob',title:'Obrigação de exemplo',status:'Pendente',due:'2026-12-20',competence:'2026-12'}];overview.agenda=[{title:'Obrigação de exemplo',category:'Obrigação',date:'2026-12-20',status:'unknown'}]
  await page.reload();await page.getByRole('heading',{name:'Minha Empresa',exact:true}).waitFor()
  assert(await page.getByRole('button',{name:'Financeiro',exact:true}).count()===0,'revoked finance nav shown')
  assert(await page.getByRole('button',{name:/^Abrir Financeiro/}).count()===0,'revoked finance summary shown')
  await page.getByRole('button',{name:'Mais',exact:true}).click()
  await page.locator('.portal-module-nav [data-module="obligations"]').click()
  await page.getByRole('heading',{name:'Obrigação de exemplo',exact:true}).waitFor()
  assert(!errors.length,'page errors '+errors.join('; '))
  assert(!external.length,'external requests '+external.join('; '))
 }finally{await page.close()}
})
await check('MED V16.5.3 department folder editor saves, validates, clears and retains on reopening',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 try{
  await page.goto('http://127.0.0.1:4179/audit.html')
  await page.getByRole('button',{name:'drive-folders',exact:true}).click()
  assert(JSON.stringify(await page.locator('.med-drive-grid input').evaluateAll(els=>els.map(e=>e.getAttribute('aria-label'))))===JSON.stringify(['Pasta Contábil','Pasta Fiscal','Pasta Departamento Pessoal','Pasta Societário','Pasta Administrativo']),'MED department order wrong')
  const fiscal=page.getByLabel('Pasta Fiscal',{exact:true})
  const soc=page.getByLabel('Pasta Societário',{exact:true})
  const save=page.getByRole('button',{name:'Salvar links das pastas'})
  const url='https://drive.google.com/drive/folders/pasta-sintetica-fiscal'
  await fiscal.fill('https://example.invalid/pasta');await save.click()
  await page.getByText('Fiscal: informe um link de pasta do Google Drive.',{exact:true}).waitFor()
  await fiscal.fill(url+'?usp=sharing');await soc.fill(url);await save.click()
  await page.getByText('Societário: esta pasta já está vinculada a outro campo deste cliente.',{exact:true}).waitFor()
  await soc.fill('');await save.click()
  await page.getByText('Links registrados no MED. Aguarde a indicação de sincronização da nuvem.',{exact:true}).waitFor()
  assert(await fiscal.inputValue()===url,'canonical value not stored')
  await page.getByRole('button',{name:'partners',exact:true}).click()
  await page.getByRole('button',{name:'drive-folders',exact:true}).click()
  assert(await fiscal.inputValue()===url,'folder lost on reopening')
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'MED folder editor overflow '+width)}
  await fiscal.fill('');await save.click();await page.getByText('0 de 5 configuradas',{exact:true}).waitFor()
 }finally{await page.close()}
})
await check('Portal navigation stays responsive on slow network and authorization is revalidated',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 let requests=0,hold=false,release=null,revoked=false
 const overview={client:{name:'Cliente teste desempenho',type:'PJ'},permissions:{documents:true,finance:true},finance:[],services:[],documents:[],driveFolderUrl:'https://drive.google.com/drive/folders/pasta-sintetica-portal',driveDepartments:[],agenda:[],notices:[],reminders:[]}
 await page.clock.install({time:new Date('2026-12-11T12:00:00Z')})
 await page.route('**/api/portal/overview',async route=>{
  requests++;if(hold)await new Promise(resolve=>{release=resolve})
  await route.fulfill(revoked?{status:401,json:{error:'Credenciais inválidas'}}:{json:overview})
 })
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html')
  await page.getByRole('heading',{name:'Cliente teste desempenho'}).waitFor()
  assert(requests===1,'unexpected initial requests')
  await page.getByRole('button',{name:'Documentos',exact:true}).click()
  await page.getByRole('heading',{name:'Documentos',exact:true}).waitFor()
  await page.getByRole('button',{name:'Financeiro',exact:true}).click()
  await page.getByRole('heading',{name:'Financeiro',exact:true}).waitFor()
  assert(requests===1,'navigation must not block on redundant overview')
  hold=true
  await page.clock.fastForward(16000)
  await page.waitForFunction(()=>true)
  // The network request stays deliberately unresolved while the next screens render.
  await page.getByRole('button',{name:'Documentos',exact:true}).click()
  await page.getByRole('heading',{name:'Documentos',exact:true}).waitFor()
  await page.getByRole('button',{name:'Minha Empresa',exact:true}).click()
  await page.getByRole('heading',{name:'Minha Empresa',exact:true}).waitFor()
  assert(requests===2,'background requests were not coalesced')
  revoked=true;hold=false;release?.()
  await page.getByRole('heading',{name:'Entrar no portal',exact:true}).waitFor()
  assert(await page.getByRole('link',{name:'Abrir minha pasta no Google Drive',exact:true}).count()===0,'private link survived revocation')
  assert(!errors.length,'runtime errors '+errors.join('; '))
 }finally{hold=false;release?.();await page.close()}
})
await check('V16.8.6 Portal recovers valid session after temporary overview error, but not revocation',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 let status=200,requests=0,logins=0
 const overview={client:{name:'Cliente recuperação sintético',type:'PJ'},permissions:{finance:true},finance:[],services:[],documents:[],agenda:[],notices:[],reminders:[]}
 await page.clock.install({time:new Date('2026-12-13T12:00:00Z')})
 await page.route('**/api/portal/login',r=>{logins++;return r.fulfill({status:401,json:{error:'Login inesperado'}})})
 await page.route('**/api/portal/overview',r=>{requests++;return r.fulfill(status===200?{json:overview}:{status,json:{error:'Indisponível'}})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html')
  await page.getByRole('heading',{name:'Cliente recuperação sintético'}).waitFor()
  status=503;await page.clock.fastForward(16000)
  await page.getByRole('heading',{name:'Reconectar ao portal'}).waitFor()
  assert(await page.getByText('Cliente recuperação sintético',{exact:true}).count()===0,'private data survived failed authorization')
  status=200;await page.clock.fastForward(6000)
  await page.getByRole('heading',{name:'Cliente recuperação sintético'}).waitFor()
  assert(logins===0,'recovery requested credentials unnecessarily')
  status=401;await page.clock.fastForward(16000)
  await page.getByRole('heading',{name:'Entrar no portal'}).waitFor()
  const count=requests;await page.clock.fastForward(20000)
  assert(requests===count,'revoked session retried automatically')
  assert(!errors.length,'runtime errors '+errors.join('; '))
 }finally{await page.close()}
})
await check('V16.5.4 agenda month navigation, permissions, categories and bounded large list',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 let requests=0
 const overview={client:{name:'Cliente agenda sintético',type:'PJ',regime:'Simples Nacional'},permissions:{agenda:true,finance:true},finance:[],services:[],documents:[],agenda:[{id:'fee',key:'finance',category:'Financeiro',title:'Honorários exemplo',date:'2026-12-10',status:'open',balance:120},{id:'next',category:'Financeiro',title:'Honorários janeiro',date:'2027-01-10',status:'open',balance:150},...Array.from({length:250},(_,i)=>({id:'ob'+i,category:'Obrigação',title:'Obrigação '+i,date:'2026-12-18',status:'unknown'}))],notices:[],reminders:[],obligations:[]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',route=>{requests++;return route.fulfill({json:overview})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html')
  await page.getByRole('heading',{name:'Cliente agenda sintético'}).waitFor()
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  assert(await page.locator('.agenda-event').count()===30,'large event list must be bounded')
  assert(await page.locator('.agenda-month').textContent()==='dezembro de 2026','wrong initial month')
  await page.getByRole('button',{name:'Impostos e tributos',exact:true}).click()
  assert(await page.locator('.agenda-event').count()===1,'tax filter')
  assert((await page.locator('.agenda-event').innerText()).includes('pagamento não informado'),'tax reference status')
  await page.getByRole('button',{name:'Todos',exact:true}).click()
  await page.locator('[data-agenda-day="2026-12-18"]').click()
  assert(await page.locator('.agenda-event').count()===30,'day filter and pagination')
  await page.getByRole('button',{name:/Mostrar mais/}).click();assert(await page.locator('.agenda-event').count()===60,'pagination')
  await page.getByRole('button',{name:'Ver mês completo'}).click()
  await page.getByRole('button',{name:'Próximo mês da agenda'}).click()
  assert(await page.locator('.agenda-month').textContent()==='janeiro de 2027','year transition')
  assert(await page.getByRole('heading',{name:'Honorários janeiro',exact:true}).count()===1,'future monthly event')
  assert((await page.locator('.agenda-event.tax').innerText()).includes('Previsão'),'future DAS falsely confirmed')
  await page.getByRole('button',{name:'Mês atual',exact:true}).click()
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'agenda overflow '+width);await page.screenshot({path:'audit-screenshots/agenda-v1654-'+width+'.png',fullPage:true})}
  const sample=await page.evaluate(async()=>{const times=[];for(let i=0;i<10;i++){const start=performance.now();document.querySelector('[aria-label="Próximo mês da agenda"]').click();document.querySelector('[aria-label="Mês anterior da agenda"]').click();await new Promise(requestAnimationFrame);times.push(performance.now()-start)}return {times:times.sort((a,b)=>a-b),nodes:document.querySelectorAll('.agenda-event').length}})
  console.log('AGENDA PERF '+JSON.stringify({records:overview.agenda.length,overviewBytes:Buffer.byteLength(JSON.stringify(overview)),monthSwitchPairMsMedian:sample.times[5],renderedRows:sample.nodes,requests}))
  assert(sample.nodes===30,'unbounded rendering');assert(requests===1,'month navigation triggered extra network requests')
  overview.permissions={agenda:true,finance:false};await page.reload();await page.getByRole('button',{name:'Agenda',exact:true}).click()
  assert(await page.getByRole('button',{name:'Honorários',exact:true}).count()===0,'finance filter exposed without permission')
  assert(await page.locator('.agenda-event.finance').count()===0,'finance data exposed without permission')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await page.close()}
})
await check('V16.5.5 service tracking, timeline, history and permission gate',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 let requests=0;const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const overview={client:{name:'Cliente serviços sintético',type:'PJ'},permissions:{services:true},finance:[],agenda:[],documents:[],notices:[],reminders:[],services:[{id:'p1',title:'Regularização de exemplo',description:'Mensagem pública',status:'Aguardando cliente',progress:50,done:1,total:2,currentStep:2,next:'Entre em contato com o escritório para verificar a pendência.',steps:[{number:1,status:'Concluída',current:false},{number:2,status:'Aguardando cliente',current:true}]},{id:'p2',title:'Serviço finalizado',status:'Concluído',progress:100,done:2,total:2,steps:[]},{id:'p3',title:'Serviço cancelado',status:'Cancelado',progress:25,steps:[]}]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',route=>{requests++;return route.fulfill({json:overview})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Cliente serviços sintético'}).waitFor()
  await page.getByRole('button',{name:'Mais',exact:true}).click();await page.getByRole('button',{name:'Serviços e Processos',exact:true}).click()
  assert(await page.locator('.service-card').count()===1,'default active filter')
  assert(await page.getByText('Etapa atual: 2 de 2',{exact:true}).isVisible(),'current stage missing')
  await page.getByText('Acompanhar etapas',{exact:true}).click();assert(await page.locator('.service-step.current').isVisible(),'timeline missing')
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'services overflow '+width);await page.screenshot({path:'audit-screenshots/services-v1655-'+width+'.png',fullPage:true})}
  await page.getByRole('button',{name:'Concluídos',exact:true}).click();await page.getByRole('heading',{name:'Serviço finalizado',exact:true}).waitFor()
  await page.getByRole('button',{name:'Cancelados',exact:true}).click();await page.getByRole('heading',{name:'Serviço cancelado',exact:true}).waitFor()
  await page.getByRole('button',{name:'Todos',exact:true}).click();assert(await page.locator('.service-card').count()===3,'missing history')
  assert(requests===1,'local service filters triggered network')
  overview.permissions={};await page.reload();await page.getByRole('heading',{name:'Minha Empresa',exact:true}).waitFor();assert(await page.getByRole('button',{name:'Serviços e Processos',exact:true}).count()===0,'revoked service navigation')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await page.close()}
})
await check('V16.5.6 obligations filters, annual competence, agenda link and private scope',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 let requests=0;const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const overview={client:{name:'Cliente obrigações sintético',type:'PJ'},permissions:{agenda:true},finance:[],services:[],documents:[],notices:[],reminders:[],obligations:[{id:'f',title:'Apuração de exemplo',department:'Fiscal',competence:'2026-11',due:'2026-12-10',status:'Pendente'},{id:'d',title:'Folha de exemplo',department:'Departamento Pessoal',competence:'2026-12',due:'2026-12-20',status:'Aguardando cliente'},{id:'a',title:'Declaração anual de exemplo',department:'Contábil',competence:'2026',due:'2026-12-01',status:'Concluída'},...Array.from({length:60},(_,i)=>({id:'o'+i,title:'Obrigação futura '+i,department:'Fiscal',competence:'2027-01',due:'2027-02-20',status:'Pendente'}))],agenda:[{id:'obligation|f|2026-12-10',title:'Apuração de exemplo',date:'2026-12-10',category:'Obrigação',status:'unknown',competence:'2026-11'}]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',route=>{requests++;return route.fulfill({json:overview})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Cliente obrigações sintético'}).waitFor()
  await page.getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.portal-module-nav [data-module="obligations"]').click()
  assert(await page.locator('.obligation-card').count()===25,'unbounded initial list')
  await page.getByLabel('Departamento',{exact:true}).selectOption('Fiscal')
  await page.getByLabel('Competência',{exact:true}).selectOption('2026-11')
  assert(await page.locator('.obligation-card').count()===1,'competence and department filter')
  assert(await page.getByText('Prazo vencido · conclusão não registrada',{exact:true}).isVisible(),'deadline status')
  await page.getByRole('button',{name:'Ver na Agenda',exact:true}).click()
  assert(await page.getByRole('heading',{name:'Compromissos de 10/12/2026'}).isVisible(),'agenda day link')
  await page.getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.portal-module-nav [data-module="obligations"]').click()
  await page.getByLabel('Departamento',{exact:true}).selectOption('all');await page.getByLabel('Competência',{exact:true}).selectOption('2026')
  await page.locator('.obligation-tabs').getByRole('button',{name:'Concluídas',exact:true}).click()
  await page.getByRole('heading',{name:'Declaração anual de exemplo'}).waitFor()
  assert(await page.getByText('Ano 2026',{exact:true}).last().isVisible(),'annual competence')
  await page.getByLabel('Competência',{exact:true}).selectOption('2027-01')
  await page.locator('.obligation-tabs').getByRole('button',{name:'A vencer',exact:true}).click()
  assert(await page.locator('.obligation-card').count()===25,'future filter')
  await page.getByRole('button',{name:/Mostrar mais/}).click();assert(await page.locator('.obligation-card').count()===50,'pagination')
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'obligation overflow '+width)}
  assert(requests===1,'obligation navigation caused new requests')
  overview.permissions={};await page.reload();await page.getByRole('heading',{name:'Minha Empresa',exact:true}).waitFor();assert(await page.getByRole('button',{name:'Obrigações',exact:true}).count()===0,'revoked permission')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await page.close()}
})
await check('V16.5.7 notice home, read confirmation, permitted action and mobile',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 let reads=0,requests=0;const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const overview={client:{name:'Cliente comunicados sintético',type:'PJ'},permissions:{notices:true,documents:true},finance:[],services:[],documents:[],agenda:[],reminders:[],obligations:[],notices:[{id:'notice-a',title:'Envio de documentos',body:'Mensagem pública',department:'Contábil',important:true,pinned:true,date:'2026-12-11',action:'documents',canConfirm:true,readAt:''},{id:'notice-b',title:'Aviso anterior',body:'Mensagem antiga',canConfirm:false}]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',route=>{requests++;return route.fulfill({json:overview})})
 await page.route('**/api/portal/notice-read',route=>{reads++;const body=route.request().postDataJSON();assert(body.id==='notice-a','wrong notice read');overview.notices[0].readAt='2026-12-11T15:00:00.000Z';return route.fulfill({json:{readAt:overview.notices[0].readAt}})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Cliente comunicados sintético'}).waitFor()
  await page.locator('.company-notice-link').click();await page.getByRole('heading',{name:'Envio de documentos',exact:true}).waitFor()
  assert(await page.locator('.portal-notice-card').count()===2,'notice list')
  await page.getByRole('button',{name:'Marcar como lido',exact:true}).click();await page.getByText('Leitura confirmada',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Lidos',exact:true}).click();assert(await page.locator('.portal-notice-card').count()===1,'read filter')
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'notices overflow '+width)}
  await page.getByRole('button',{name:'Abrir Documentos',exact:true}).click();await page.getByRole('heading',{name:'Documentos',exact:true}).waitFor()
  assert(reads===1&&requests===1,'notice actions should not repeat overview')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await page.close()}
})
await check('MED notice center models, segmentation, draft publication and archive',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 try{
  await page.goto('http://127.0.0.1:4179/audit.html');await page.getByRole('button',{name:'notice-center',exact:true}).click()
  await page.getByRole('button',{name:'Abrir central',exact:true}).click()
  await page.getByLabel('Modelo de comunicado').selectOption('0')
  assert(await page.getByLabel('Título',{exact:true}).inputValue()==='Envio de documentos mensais','model not applied')
  await page.getByLabel('Destinatários',{exact:true}).selectOption('MEI')
  assert(await page.getByText('1 destinatário(s) selecionado(s)',{exact:true}).isVisible(),'regime filter')
  await page.getByRole('button',{name:'Salvar rascunho',exact:true}).click()
  await page.getByText('Rascunho · Contábil · 1 destinatário(s) · 0 confirmaram leitura',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Liberar rascunho',exact:true}).click()
  await page.getByText('Publicado · Contábil · 1 destinatário(s) · 0 confirmaram leitura',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Arquivar',exact:true}).click()
  await page.getByText('Arquivado · Contábil · 1 destinatário(s) · 0 confirmaram leitura',{exact:true}).waitFor()
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'MED notice center overflow '+width)}
 }finally{await page.close()}
})
await check('V16.5.8 finance payment month, list limits and partner payment safety',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 const base={description:'Cobrança de exemplo',status:'Pendente',balance:100,total:100,due:'2026-12-20',competence:'2026-11',payments:[],invoiceAvailable:true,pixAvailable:true}
 const overview={client:{name:'Cliente financeiro sintético',type:'PJ'},permissions:{finance:true},finance:[{...base,id:'partner',description:'Cobrança compartilhada',officeReceiver:false,pixAvailable:false,invoiceAvailable:false},...Array.from({length:30},(_,i)=>({...base,id:'f'+i})),{...base,id:'p',description:'Cobrança quitada',status:'Quitado',balance:0,cash:100,payments:[{date:'2026-12-03',value:100}],receiptAvailable:true,pixAvailable:false},{...base,id:'u',description:'Baixa antiga',status:'Quitado',balance:0,cash:100,payments:[{date:'',value:100}],pixAvailable:false}],financePix:{key:'pix@exemplo.invalid',name:'Beneficiário',bank:'Banco'},agenda:[],services:[],notices:[],documents:[],reminders:[]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',route=>route.fulfill({json:overview}))
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Cliente financeiro sintético'}).waitFor()
  await page.getByRole('button',{name:'Financeiro',exact:true}).click()
  assert(await page.locator('.finance-charge').count()===25,'bounded finance list')
  await page.getByRole('button',{name:/Mostrar mais cobranças/}).click()
  const partner=page.locator('.finance-charge').filter({has:page.getByRole('heading',{name:'Cobrança compartilhada',exact:true})})
  assert(await partner.getByText('Confirme com o escritório os dados de pagamento desta cobrança.').isVisible(),'unsafe PIX destination')
  assert(await partner.locator('.finance-pix').count()===0,'partner PIX displayed')
  await page.getByRole('button',{name:'Histórico',exact:true}).click()
  await page.getByLabel('Mês do pagamento',{exact:true}).selectOption('2026-12')
  assert(await page.getByRole('heading',{name:'Baixa antiga'}).count()===0,'undated payment in month')
  await page.getByLabel('Mês do pagamento',{exact:true}).selectOption('undated')
  await page.getByRole('heading',{name:'Baixa antiga'}).waitFor()
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'finance history overflow '+width)}
 }finally{await page.close()}
})
await check('V16.6.0 delayed finance download is discarded after logout and offline clears private data',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true})
 let resolveDownload,started=false,downloads=0,loggedOut=false
 const overview={client:{name:'Cliente auditoria sintético',type:'PJ'},permissions:{finance:true},finance:[{id:'test-charge',description:'Cobrança sintética',status:'Pendente',balance:100,total:100,due:'2026-12-20',invoiceAvailable:true,payments:[]}],notices:[],agenda:[],documents:[],services:[],reminders:[]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 page.on('download',()=>downloads++)
 await page.route('**/api/portal/overview',r=>loggedOut?r.fulfill({status:401,json:{error:'Credenciais'}}):r.fulfill({json:overview}))
 await page.route('**/api/portal/logout',r=>{loggedOut=true;return r.fulfill({json:{}})})
 await page.route('**/api/portal/finance-document',async r=>{started=true;await new Promise(resolve=>resolveDownload=resolve);await r.fulfill({contentType:'application/pdf',body:'%PDF-1.4 sintético'})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html')
  await page.getByRole('heading',{name:'Cliente auditoria sintético'}).waitFor()
  await page.getByRole('button',{name:'Financeiro',exact:true}).click()
  await page.getByRole('button',{name:'Baixar fatura',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.finance-actions button')?.disabled===true)
  for(let i=0;!started&&i<50;i++)await new Promise(r=>setTimeout(r,20))
  assert(started,'download request missing')
  await page.getByRole('button',{name:'Sair',exact:true}).click()
  await page.getByRole('heading',{name:'Entrar no portal'}).waitFor()
  resolveDownload();await page.waitForTimeout(250)
  assert(downloads===0,'private PDF downloaded after logout')
  assert(await page.getByText('Cobrança sintética',{exact:true}).count()===0,'stale private DOM')
  loggedOut=false;await page.reload();await page.getByRole('heading',{name:'Cliente auditoria sintético'}).waitFor()
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')))
  await page.getByRole('heading',{name:'Reconectar ao portal'}).waitFor()
  assert(await page.getByText('Cliente auditoria sintético',{exact:true}).count()===0,'offline retained private DOM')
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await page.getByRole('heading',{name:'Cliente auditoria sintético'}).waitFor()
 }finally{resolveDownload?.();await page.close()}
})
await check('V16.6.0 PWA registers worker and offline navigation renders no customer data',async()=>{
 const files={'/':['homologacao/portal/index.html','text/html'],'/sw.js':['homologacao/portal/sw.js','application/javascript'],'/portal/sw.js':['portal/sw.js','application/javascript'],'/homologacao.js':['homologacao/portal/homologacao.js','application/javascript'],'/presentation.mjs':['homologacao/portal/presentation.mjs','application/javascript'],'/homologacao.css':['homologacao/portal/homologacao.css','text/css'],'/portal/auth-preview.css':['portal/auth-preview.css','text/css'],'/manifest.webmanifest':['homologacao/portal/manifest.webmanifest','application/manifest+json'],'/portal/icon-192.png':['portal/icon-192.png','image/png'],'/portal/icon-512.png':['portal/icon-512.png','image/png']}
 const server=createServer((req,res)=>{
  const path=req.url.split('?')[0]
  if(path==='/offline-test'){req.socket.destroy();return}
  res.setHeader('Cache-Control','no-store')
  if(path==='/api/portal/overview'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({client:{name:'Cliente PWA sintético',type:'PJ'},permissions:{},finance:[],services:[],agenda:[],documents:[],notices:[],reminders:[]}));return}
  if(!files[path]){res.writeHead(404);res.end();return}
  const [file,type]=files[path];res.setHeader('Content-Type',type);res.end(readFileSync(file))
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'})
 try{
  const page=await context.newPage(),origin='http://127.0.0.1:'+server.address().port
  await page.goto(origin+'/');await page.getByRole('heading',{name:'Cliente PWA sintético'}).waitFor()
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:15000})
  const manifest=await page.evaluate(async()=>await (await fetch('./manifest.webmanifest')).json())
  assert(manifest.display==='standalone'&&manifest.icons.some(i=>i.sizes==='192x192')&&manifest.icons.some(i=>i.sizes==='512x512'),'install manifest incomplete')
  assert(await page.evaluate(async()=>!(await caches.keys()).length),'unexpected private cache')
  const result=await page.goto(origin+'/offline-test',{waitUntil:'domcontentloaded'})
  assert(result.status()===503,'worker did not deliver fallback')
  await page.getByRole('heading',{name:'Sem conexão',exact:true}).waitFor({timeout:10000})
  assert(await page.getByText('Cliente PWA sintético',{exact:true}).count()===0,'offline page leaked name')
 }finally{await context.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
})
await check('V16.6.1 theme preference, all modules, reduced motion and responsive layout',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'})
 const page=await context.newPage();let authenticated=true,requests=0;const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const data={client:{name:'Empresa visual sintética',type:'PJ',regime:'Simples Nacional'},permissions:{finance:true,agenda:true,documents:true,services:true,notices:true},finance:[{id:'fee',description:'Honorários exemplo',balance:250,total:250,status:'Pendente',due:'2026-12-20',payments:[]}],agenda:[{id:'a',title:'Obrigações de exemplo',date:'2026-12-20',category:'Obrigação'}],services:[{id:'p',title:'Serviço exemplo',status:'Em andamento',progress:50,steps:[]}],notices:[{id:'n',title:'Aviso exemplo',body:'Mensagem de exemplo',important:true}],documents:[],driveDepartments:[{key:'fiscal',label:'Fiscal',description:'Documentos fiscais',url:'https://drive.google.com/drive/folders/EXAMPLE12345'}],obligations:[{id:'ob',title:'Obrigação exemplo',due:'2026-12-20',status:'Pendente',department:'Fiscal'}],reminders:[]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',r=>{requests++;return authenticated?r.fulfill({json:data}):r.fulfill({status:401,json:{error:'Credenciais'}})})
 await page.route('**/api/portal/logout',r=>{authenticated=false;return r.fulfill({json:{}})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Empresa visual sintética'}).waitFor()
  const toggle=page.getByRole('button',{name:'Modo escuro',exact:true})
  assert(await toggle.getAttribute('aria-pressed')==='true','system dark preference not applied')
  const theme=()=>page.locator('html').getAttribute('data-theme')
  assert(await theme()==='dark','dark theme missing')
  const colors=await page.evaluate(()=>({bg:getComputedStyle(document.body).backgroundColor,ink:getComputedStyle(document.body).color,animation:getComputedStyle(document.querySelector('.company-home')).animationName}))
  assert(colors.bg==='rgb(16, 24, 39)'&&colors.ink==='rgb(238, 243, 250)','theme tokens not applied');assert(colors.animation==='none','reduced motion ignored')
  for(const mode of ['dark','light']){
   if(await theme()!==mode)await toggle.click()
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:844})
    for(const key of ['company','documents','agenda','finance','services','obligations','notices']){
     const target=page.locator('.portal-module-nav [data-module="'+key+'"]')
     if(!(await target.isVisible()))await page.getByRole('button',{name:'Mais',exact:true}).click()
     await target.click()
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+mode+' '+width+' '+key)
     assert(await page.evaluate(()=>{const el=document.querySelector('.portal-panel')||document.querySelector('.company-card');return getComputedStyle(el).backgroundColor===getComputedStyle(document.documentElement).getPropertyValue('--surface').trim().replace('#fff','rgb(255, 255, 255)')||getComputedStyle(el).backgroundColor===(document.documentElement.dataset.theme==='dark'?'rgb(24, 35, 53)':'rgb(255, 255, 255)')}),'panel background '+mode+' '+key)
     if(width===390||width===1440)await page.screenshot({path:'audit-screenshots/portal-v1661-'+mode+'-'+width+'-'+key+'.png',fullPage:true,animations:'disabled'})
    }
   }
  }
  assert(requests===1,'theme/navigation requested private overview')
  await page.reload();await page.getByRole('heading',{name:'Empresa visual sintética'}).waitFor();assert(await theme()==='light','theme not persisted')
  await page.getByRole('button',{name:'Sair',exact:true}).click();await page.getByRole('heading',{name:'Entrar no portal'}).waitFor()
  await toggle.click();assert(await theme()==='dark','login theme unavailable')
  assert(await page.evaluate(()=>Object.keys(localStorage).every(k=>k==='med-portal-theme')),'private persistence introduced')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await context.close()}
})
await check('V16.6.2 personalized home priority, consultation freshness and no private persistence',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 let requests=0,denied=false
 const overview={client:{name:'Empresa MEI sintética',type:'PJ',regime:'MEI'},permissions:{finance:true,agenda:true,services:true,notices:true},finance:[{id:'fee',description:'Honorários exemplo',balance:250,status:'Pendente',due:'2026-12-10',payments:[]}],agenda:[],obligations:[{id:'o',title:'Obrigação exemplo',status:'Pendente',due:'2026-12-10'}],services:[{id:'s',title:'Serviço exemplo',status:'Aguardando cliente'}],notices:[{id:'n',title:'Aviso prioritário',body:'Teste',important:true,canConfirm:true}],documents:[],reminders:[]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',r=>{requests++;return denied?r.fulfill({status:401,json:{error:'Credenciais'}}):r.fulfill({json:overview})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Empresa MEI sintética'}).waitFor()
  assert(await page.locator('.company-summary-card').count()===4,'home added redundant cards')
  assert(await page.locator('.company-attention-label').first().textContent()==='Honorários em atraso','priority order')
  assert(await page.locator('.company-consultation time').textContent()==='11/12/2026 09:00 (horário de Belém)','initial consultation')
  assert(await page.locator('.company-notice-link').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.company-overview'))&Node.DOCUMENT_POSITION_FOLLOWING)),'notice not promoted')
  await page.locator('.company-summary-card').first().click();await page.getByRole('heading',{name:'Financeiro',exact:true}).waitFor()
  await page.locator('.portal-module-nav [data-module=company]').click()
  assert(requests===1,'navigation triggered overview')
  const first=await page.locator('.company-consultation time').getAttribute('datetime')
  await page.clock.setFixedTime(new Date('2026-12-11T12:01:00Z'))
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForFunction(old=>document.querySelector('.company-consultation time')?.dateTime!==old,first)
  assert(await page.locator('.company-consultation time').textContent()==='11/12/2026 09:01 (horário de Belém)','unchanged data did not refresh timestamp')
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'home overflow '+width)}
  denied=true;await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.getByRole('heading',{name:'Entrar no portal'}).waitFor()
  assert(await page.locator('.company-consultation').count()===0,'stale timestamp after denial')
  assert(await page.evaluate(()=>Object.keys(localStorage).every(k=>k==='med-portal-theme')),'private persistence')
 }finally{await page.close()}
})
await check('V16.6.3 help, safe contact links, scoped FAQ and mobile layout',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
 const page=await context.newPage();let requests=0,errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const data={client:{name:'Cliente ajuda sintético',type:'PJ',document:'12.345.678/0001-90'},permissions:{finance:true},finance:[],agenda:[],documents:[],services:[],notices:[],reminders:[],obligations:[]}
 await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
 await page.route('**/api/portal/overview',r=>{requests++;return r.fulfill({json:data})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Cliente ajuda sintético'}).waitFor()
  const quick=page.locator('.company-whatsapp')
  assert((await quick.getAttribute('href')).startsWith('https://wa.me/5591981489401?'),'home WhatsApp')
  if(!(await page.getByRole('button',{name:'Ajuda e Contato',exact:true}).isVisible()))await page.getByRole('button',{name:'Mais',exact:true}).click();await page.getByRole('button',{name:'Ajuda e Contato',exact:true}).click()
  assert(await page.getByRole('heading',{name:'Ajuda e Contato',exact:true}).isVisible(),'help missing')
  assert(await page.locator('.portal-contact-card[href]').count()===3,'expected confirmed channels')
  assert(await page.locator('.contact-website').getAttribute('href')===null,'unverified website link')
  for(const link of await page.locator('.portal-contact-card[href]').all()){const href=await link.getAttribute('href');assert(!decodeURIComponent(href).includes(data.client.document)&&!decodeURIComponent(href).includes(data.client.name)&&!decodeURIComponent(href).includes('12345678000190'),'private info in link');if(href.startsWith('https:'))assert((await link.getAttribute('rel')).includes('noreferrer'),'external link referrer')}
  await page.getByText('Como pagar meus honorários?',{exact:true}).click()
  assert(await page.getByRole('button',{name:'Abrir Financeiro',exact:true}).isVisible(),'FAQ action')
  assert(await page.getByText('Onde encontro os documentos da empresa?',{exact:true}).count()===0,'unauthorized FAQ')
  for(const theme of ['light','dark']){await page.emulateMedia({colorScheme:theme});for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'help overflow '+theme+' '+width)}}
  await page.getByRole('button',{name:'Abrir Financeiro',exact:true}).click();await page.getByRole('heading',{name:'Financeiro',exact:true}).waitFor()
  assert(requests===1,'help navigation triggered requests')
  data.permissions={};await page.reload();await page.getByRole('heading',{name:'Cliente ajuda sintético'}).waitFor()
  if(!(await page.getByRole('button',{name:'Ajuda e Contato',exact:true}).isVisible()))await page.getByRole('button',{name:'Mais',exact:true}).click();await page.getByRole('button',{name:'Ajuda e Contato',exact:true}).click()
  assert(await page.getByText('Como recuperar minha senha?',{exact:true}).isVisible(),'help unavailable with empty permissions')
  assert(await page.getByText('Como pagar meus honorários?',{exact:true}).count()===0,'revoked FAQ')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await context.close()}
})
await check('V16.6.4 notification center, profile and scoped deadlines',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
 const page=await context.newPage();let denied=false,requests=0,errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const data={client:{name:'Empresa avisos sintética',type:'PJ',regime:'MEI'},permissions:{finance:true,agenda:true,notices:true,services:true},finance:[{id:'f',description:'Honorários teste',balance:250,total:250,status:'Pendente',officeReceiver:true,due:'2026-12-17',payments:[]}],agenda:[],notices:[{id:'n',title:'Documento disponível',body:'Confira a pasta fiscal.',canConfirm:true,date:'2026-12-16'}],services:[{id:'s',title:'Serviço pendente',status:'Aguardando cliente',steps:[]}],documents:[],obligations:[],reminders:[]}
 await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'))
 await page.route('**/api/portal/overview',r=>{requests++;return denied?r.fulfill({status:401,json:{error:'Credenciais'}}):r.fulfill({json:data})})
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html');await page.getByRole('heading',{name:'Empresa avisos sintética'}).waitFor()
  const bell=page.locator('#notifications-toggle'),profile=page.locator('#account-toggle')
  assert(await bell.getAttribute('aria-label')==='Notificações: 4 avisos atuais','attention count')
  await bell.click();await page.getByRole('heading',{name:'Notificações',exact:true}).waitFor()
  assert(await page.locator('.portal-attention-item').count()===4,'alert count')
  assert(await page.getByText('Calendário geral: vencimento em 5 dias. Confirme a guia; pagamento não informado.',{exact:true}).isVisible(),'tax reference not qualified')
  for(const mode of ['light','dark']){await page.emulateMedia({colorScheme:mode});for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'attention overflow '+width+' '+mode)}}
  await page.getByRole('button',{name:'Abrir Agenda',exact:true}).click();await page.getByRole('heading',{name:'Agenda',exact:true}).waitFor()
  await profile.click();await page.getByRole('heading',{name:'Minha conta',exact:true}).waitFor()
  await page.getByLabel('Tema do Portal').selectOption('dark');assert(await page.locator('html').getAttribute('data-theme')==='dark','account theme')
  assert(requests===1,'local utilities caused overview requests')
  data.permissions={};await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForFunction(()=>document.querySelector('#notifications-toggle').getAttribute('aria-label')==='Notificações')
  await bell.click();assert(await page.getByText('Nenhum aviso atual.',{exact:true}).isVisible(),'revoked alert remains')
  denied=true;await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.getByRole('heading',{name:'Entrar no portal'}).waitFor()
  assert(!(await bell.isVisible())&&!(await profile.isVisible()),'private controls visible after denial')
  assert(await page.evaluate(()=>Object.keys(localStorage).every(k=>k==='med-portal-theme')),'private persistence')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await context.close()}
})
await check('V16.8.1 compact communication, custom models, variables and confirmation',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 try{
  await page.goto('http://127.0.0.1:4179/audit.html')
  await page.getByRole('button',{name:'communication',exact:true}).click()
  const panel=page.getByRole('region',{name:'Modelos de mensagens'})
  await panel.locator('summary').click()
  await panel.getByRole('button',{name:'+ Novo modelo',exact:true}).click()
  await panel.getByLabel('Nome do modelo').fill('Aviso sintético personalizado')
  await panel.getByLabel('Título do aviso').fill('Apuração {competencia}')
  await panel.getByLabel('Mensagem',{exact:true}).fill('Olá {cliente}! {tarefa} concluída. Prazo {vencimento}.')
  await panel.getByLabel('Abrir no Portal').selectOption('documents')
  await panel.getByRole('button',{name:'Salvar modelo'}).click()
  const custom=panel.locator('article').filter({hasText:'Aviso sintético personalizado'})
  await custom.getByRole('button',{name:'Favoritar'}).click()
  await panel.locator('summary').click()
  await page.locator('.med-contact-menu summary').click()
  assert(await page.getByRole('link',{name:'Falar com o cliente',exact:true}).getAttribute('href')==='https://wa.me/5591999999999','wrong recipient')
  await page.getByRole('button',{name:'Concluir e preparar aviso',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Comunicação com cliente'})
  await dialog.waitFor()
  assert(await page.getByTestId('published-count').textContent()==='0','completion sent a notice automatically')
  const submit=dialog.getByRole('button',{name:'Notificar pelo Portal'})
  assert(await submit.isDisabled(),'explicit confirmation required')
  assert((await dialog.getByLabel('Mensagem para o cliente').inputValue()).includes('Cliente comunicação sintético! Tarefa interna de teste concluída. Prazo 20/12/2026.'),'favorite variables not expanded')
  await dialog.getByLabel('Mensagem para o cliente').fill('Olá {cliente}')
  await dialog.getByRole('checkbox').check()
  assert(await submit.isDisabled(),'unresolved variable sent')
  assert(await dialog.getByRole('link',{name:'Abrir WhatsApp'}).count()===0,'unresolved variable on WhatsApp')
  await dialog.getByLabel('Modelo').selectOption('standard-1')
  await dialog.getByLabel('Mensagem para o cliente').fill('Guia disponível na pasta Fiscal.')
  const wa=await dialog.getByRole('link',{name:'Abrir WhatsApp'}).getAttribute('href')
  assert(wa.includes(encodeURIComponent('Guia disponível na pasta Fiscal.'))&&!wa.includes('OBSERVACAO'),'wrong WhatsApp message')
  await dialog.getByRole('checkbox').check();await submit.click()
  await dialog.getByText('Aviso publicado no Portal do Cliente.').waitFor()
  const payload=JSON.parse(await page.getByTestId('published-payload').textContent())
  assert(payload.recipients.join(',')==='communication-client'&&payload.completion.kind==='task'&&payload.completion.id==='communication-task'&&payload.notice.action==='documents'&&!JSON.stringify(payload).includes('OBSERVACAO PRIVADA'),'incorrect publication payload')
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>{const r=document.querySelector('.med-communication-dialog').getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1}),'composer overflows '+width)}
  await dialog.getByRole('button',{name:'Fechar',exact:true}).click()
  await page.locator('.med-contact-menu summary').click()
  await page.getByRole('button',{name:'Notificar cliente',exact:true}).click()
  await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Notificar pelo Portal'}).click()
  await dialog.getByText('Aviso já registrado para esta conclusão.').waitFor()
  assert(await page.getByTestId('published-count').textContent()==='1','duplicate notification')
 }finally{await page.close()}
})

await check('V16.8.2 models are reachable from desktop, mobile and settings only for owner',async()=>{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 try{
  await page.goto('http://127.0.0.1:4179/audit.html')
  await page.getByRole('button',{name:'models-nav-owner',exact:true}).click()
  const desktop=page.locator('.app-sidebar-desktop')
  const modelRoutes='button[data-view="modelos"],button[data-view="modelos-mensagens"]'
  const mobile=page.locator('.app-mobile-more-panel')
  const workspace=page.locator('.react-workspace')
  const checkRoutineLinks=async owner=>{
   for(const name of ['Tarefas','Processos']){
    await desktop.getByRole('button',{name,exact:true}).click()
    await workspace.getByRole('heading',{name,exact:true}).waitFor()
    const link=workspace.getByRole('button',{name:'Modelos',exact:true})
    if(owner){
     await link.click()
     await workspace.getByRole('tablist',{name:'Tipos de modelos'}).waitFor()
     assert(await panel.count()===0,'routine link opened message models')
    }else assert(await link.count()===0,name+' exposed models to collaborator')
   }
  }
  const panel=page.getByRole('region',{name:'Modelos de mensagens'})
  await desktop.locator('button[data-view="modelos-mensagens"]').waitFor()
  assert(await desktop.locator(modelRoutes).count()===1,'duplicate owner models routes')
  await checkRoutineLinks(true)
  await desktop.getByRole('button',{name:'Modelos',exact:true}).click()
  await panel.getByRole('button',{name:'+ Novo modelo',exact:true}).waitFor()
  await desktop.getByRole('button',{name:'Configurações',exact:true}).click()
  await page.locator('.med-native-settings').getByRole('button',{name:'Modelos',exact:true}).click()
  await page.getByRole('button',{name:'Abrir modelos de mensagens',exact:true}).click()
  await panel.getByRole('button',{name:'+ Novo modelo',exact:true}).waitFor()
  await desktop.getByRole('button',{name:'Meu Dia',exact:true}).click()
  await workspace.getByRole('heading',{name:'Meu Dia',exact:true}).waitFor()
  await page.setViewportSize({width:390,height:844})
  await page.locator('.app-mobile-nav').getByRole('button',{name:'Mais',exact:true}).click()
  await mobile.locator('button[data-view="modelos-mensagens"]').waitFor()
  assert(await mobile.locator(modelRoutes).count()===1,'duplicate mobile models routes')
  await page.locator('.app-mobile-more-panel').getByRole('button',{name:/^Modelos/}).click()
  await panel.getByRole('button',{name:'+ Novo modelo',exact:true}).waitFor()
  await page.setViewportSize({width:1440,height:900})
  // Start the collaborator scenario from a clean fixture, not the owner sidebar.
  await page.goto('http://127.0.0.1:4179/audit.html')
  await page.getByRole('button',{name:'models-nav-collaborator',exact:true}).click()
  await desktop.locator('.saas-profile small').filter({hasText:/colaborador/i}).waitFor({timeout:5000})
  console.log('MODELS COLLABORATOR NAV '+JSON.stringify(await desktop.locator('button[title]').evaluateAll(nodes=>nodes.map(n=>n.title))))
  await page.getByRole('heading',{name:'Meu Dia',exact:true}).waitFor()
  await desktop.locator('button[title="Modelos"]').waitFor({state:'detached',timeout:5000})
  assert(await desktop.locator('button[title="Modelos"]').count()===0,'models route leaked to collaborator')
  assert(await desktop.locator(modelRoutes).count()===0,'collaborator has a desktop models route')
  await checkRoutineLinks(false)
  await page.setViewportSize({width:390,height:844})
  await page.locator('.app-mobile-nav').getByRole('button',{name:'Mais',exact:true}).click()
  await mobile.waitFor()
  assert(await mobile.locator(modelRoutes).count()===0,'collaborator has a mobile models route')
  assert(await page.locator('.app-mobile-more-panel').getByRole('button',{name:/^Modelos/}).count()===0,'mobile models route leaked to collaborator')
  await page.locator('.app-mobile-more-panel').getByRole('button',{name:'Fechar',exact:true}).click()
  await page.setViewportSize({width:1440,height:900})
  await desktop.getByRole('button',{name:'Configurações',exact:true}).click()
  await page.locator('.med-native-settings').getByRole('button',{name:'Modelos',exact:true}).click()
  await workspace.getByText('Disponível para o proprietário do escritório.',{exact:true}).waitFor()
  assert(await panel.count()===0,'collaborator sees message models')
  assert(await page.getByRole('button',{name:'Abrir modelos de mensagens',exact:true}).count()===0,'settings exposed models to collaborator')
 }finally{await page.close()}
})

await check('V16.8.3 task templates update linked open tasks and preserve progress',async()=>{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 try{
  await page.goto('http://127.0.0.1:4179/audit.html')
  const button=(root,name)=>root.getByRole('button',{name,exact:true})
  const dialog=page.getByRole('dialog')
  const workspace=page.locator('.react-workspace')
  const tasks=button(page.locator('.app-sidebar-desktop'),'Tarefas')
  const modelSelect=dialog.getByLabel(/Usar modelo de tarefa/)
  const row=workspace.locator('.task-row:not(.task-head)')
  await button(page,'models-nav-owner').click()
  await tasks.click()
  await button(workspace,'Modelos').click()
  await button(workspace,'+ Novo modelo').click()
  await dialog.getByLabel('Título *').fill('Apuração antiga')
  await dialog.getByLabel(/Subtarefas/).fill('Revisar')
  await button(dialog,'Salvar modelo').click()
  await tasks.click()
  await button(workspace,'+ Nova tarefa').click()
  await modelSelect.selectOption({label:'Apuração antiga'})
  await dialog.getByRole('combobox',{name:'Status',exact:true}).selectOption('Em andamento')
  await dialog.getByRole('combobox',{name:'Prioridade',exact:true}).selectOption('Alta')
  await button(dialog,'Salvar tarefa').click()
  await row.getByLabel('Revisar').check()
  await button(row,'Editar').click()
  const id=await modelSelect.inputValue()
  assert(id,'manual task lost its template link')
  await button(dialog,'Salvar tarefa').click()
  await page.setViewportSize({width:390,height:844})
  await button(workspace,'Modelos').click()
  await button(workspace,'Editar').click()
  const linked=dialog.getByRole('checkbox',{name:'Atualizar tarefas abertas vinculadas (1)'})
  assert(await linked.isChecked(),'update linked tasks must be on by default')
  await dialog.getByLabel('Título *').fill('Apuração mensal')
  await dialog.getByRole('combobox',{name:'Prioridade',exact:true}).selectOption('Urgente')
  await dialog.getByLabel(/Subtarefas/).fill('Revisar\nTransmitir')
  await button(dialog,'Salvar modelo').click()
  await dialog.waitFor({state:'detached'})
  await page.setViewportSize({width:1440,height:900})
  await tasks.click()
  await row.getByText('Apuração mensal',{exact:true}).waitFor()
  await row.getByText('Alta',{exact:true}).waitFor()
  await row.getByText('Em andamento',{exact:true}).waitFor()
  assert(await row.getByLabel('Revisar').isChecked(),'completed step was reset')
  assert(!await row.getByLabel('Transmitir').isChecked(),'new step was completed automatically')
  await button(row,'Editar').click()
  await modelSelect.selectOption('')
  await button(dialog,'Salvar tarefa').click()
  await button(workspace,'Modelos').click()
  await button(workspace,'Editar').click()
  await dialog.getByText(/Atualizar tarefas abertas vinculadas \(0\)/).waitFor()
  await dialog.getByLabel('Título *').fill('Novo padrão')
  await button(dialog,'Salvar modelo').click()
  await tasks.click()
  await row.getByText('Apuração mensal',{exact:true}).waitFor()
  await button(row,'Editar').click()
  await modelSelect.selectOption(id)
  assert(await dialog.getByLabel('Título *').inputValue()==='Apuração mensal','link overwrote individual fields')
  await button(dialog,'Aplicar conteúdo do modelo').click()
  await button(dialog,'Salvar tarefa').click()
  await row.getByText('Novo padrão',{exact:true}).waitFor()
  assert(await row.getByLabel('Revisar').isChecked(),'relink lost progress')
  assert(!errors.length,errors.join(' / '))
 }finally{await page.close()}
})

await check('V16.6.5 installation guide: Android, iOS, native prompt and no customer data',async()=>{
 for(const [userAgent,title] of [['Mozilla/5.0 (Linux; Android 13) Chrome/130.0.0.0','Instalar no Android'],['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/605.1.15','Instalar no iPhone ou iPad']]){
  const context=await browser.newContext({viewport:{width:390,height:844},userAgent,serviceWorkers:'block'})
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/api/portal/overview',r=>r.fulfill({status:401,json:{error:'Credenciais'}}))
  try{
   await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html')
   await page.getByRole('heading',{name:'Entrar no portal'}).waitFor()
   await page.getByRole('heading',{name:title,exact:true}).waitFor()
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:844})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'installation overflow '+width)
   }
   await page.evaluate(()=>{
    window.__testInstallCalls=0
    const event=new Event('beforeinstallprompt',{cancelable:true})
    Object.defineProperty(event,'prompt',{value:async()=>{window.__testInstallCalls++}})
    Object.defineProperty(event,'userChoice',{value:Promise.resolve({outcome:'accepted'})})
    window.dispatchEvent(event)
   })
   await page.getByRole('button',{name:'Instalar aplicativo',exact:true}).click()
   assert(await page.evaluate(()=>window.__testInstallCalls)===1,'native prompt not invoked once')
   await page.getByText('Solicitação de instalação aceita. Confira se o ícone apareceu.',{exact:true}).waitFor()
   assert(await page.evaluate(()=>Object.keys(localStorage).every(k=>k==='med-portal-theme')),'install persisted private data')
   assert(!errors.length,'runtime '+errors.join('; '))
  }finally{await context.close()}
 }
})


await check('V16.7.1 client push device opt-in, disable, logout and permission isolation',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
 const endpoint='https://fcm.googleapis.com/fcm/send/synthetic-browser-device'
 await context.addInitScript(({endpoint})=>{
  Object.defineProperty(window,'PushManager',{value:function(){},configurable:true})
  Object.defineProperty(window,'Notification',{value:{permission:'granted',requestPermission:async()=> 'granted'},configurable:true})
  let subscription=location.search.includes('old-device')?{endpoint,unsubscribe:async()=>{subscription=null;return true}}:null
  const manager={getSubscription:async()=>subscription,subscribe:async({applicationServerKey})=>{
   subscription={endpoint,options:{applicationServerKey:applicationServerKey.buffer},unsubscribe:async()=>{await new Promise(resolve=>setTimeout(resolve,250));subscription=null;return true}}
   return subscription
  }}
  Object.defineProperty(navigator.serviceWorker,'getRegistration',{value:async()=>({active:true,pushManager:manager}),configurable:true})
 },{endpoint})
 const page=await context.newPage(),errors=[],requests=[]
 page.on('pageerror',e=>errors.push(e.message))
 let allowed=true,signedIn=true,enabled=false,publicKey='B'+'A'.repeat(86)
 const payload={client:{name:'Cliente push sintético',type:'PJ'},permissions:{notices:true},finance:[],services:[],agenda:[],documents:[],notices:[],reminders:[],obligations:[],pushAvailable:true}
 await page.route('**/api/portal/overview',r=>signedIn?r.fulfill({json:{...payload,pushAvailable:allowed,permissions:{notices:allowed}}}):r.fulfill({status:401,json:{error:'Credenciais'}}))
 for(const route of ['push-config','push-enable','push-disable','logout'])await page.route('**/api/portal/'+route,r=>{
  const body=r.request().postDataJSON();requests.push([route,body.endpoint])
  if(route==='push-enable')enabled=true
  if(route==='push-disable')enabled=false
  if(route==='logout'){signedIn=false;enabled=false}
  return r.fulfill({json:{available:true,publicKey,enabled}})
 })
 try{
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html')
  await page.getByRole('heading',{name:'Cliente push sintético'}).waitFor()
  await page.locator('#account-toggle').click()
  await page.getByRole('heading',{name:'Notificações no celular'}).waitFor()
  await page.getByRole('button',{name:'Ativar notificações',exact:true}).click()
  await page.getByText('Notificações ativadas neste dispositivo.',{exact:true}).waitFor()
  assert(requests.some(([r,e])=>r==='push-enable'&&e===endpoint),'activation not registered')
  await page.getByRole('button',{name:'Verificar situação',exact:true}).click()
  await page.getByText('Notificações ativas neste dispositivo.',{exact:true}).waitFor()
  publicKey='B'+'C'.repeat(86)
  await page.getByRole('button',{name:'Verificar situação',exact:true}).click()
  await page.getByText('Notificações ainda não ativadas.',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Ativar notificações',exact:true}).click()
  await page.getByText('Notificações ativadas neste dispositivo.',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Verificar situação',exact:true}).click()
  await page.getByText('Notificações ativas neste dispositivo.',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Desativar neste dispositivo',exact:true}).click()
  await page.getByText('Notificações desativadas neste dispositivo.',{exact:true}).waitFor()
  assert(!enabled,'disable not registered')
  await page.getByRole('button',{name:'Ativar notificações',exact:true}).click()
  await page.getByText('Notificações ativadas neste dispositivo.',{exact:true}).waitFor()
  assert(await page.evaluate(()=>Object.keys(localStorage).every(k=>k==='med-portal-theme')),'unexpected private persistence')
  await page.getByRole('button',{name:'Encerrar minha sessão',exact:true}).click()
  await page.getByRole('heading',{name:'Entrar no portal'}).waitFor()
  assert(requests.some(([r,e])=>r==='logout'&&e===endpoint),'logout did not remove device')
  assert(await page.evaluate(async()=>!(await (await navigator.serviceWorker.getRegistration()).pushManager.getSubscription())),'device remained subscribed')
  signedIn=true;allowed=true;enabled=false
  const beforeSwitch=requests.filter(([r])=>r==='push-enable').length
  await page.goto('http://127.0.0.1:4179/homologacao/portal/index.html?old-device')
  await page.getByRole('heading',{name:'Cliente push sintético'}).waitFor()
  await page.waitForFunction(async()=>!(await (await navigator.serviceWorker.getRegistration()).pushManager.getSubscription()))
  assert(requests.filter(([r])=>r==='push-enable').length===beforeSwitch,'previous account device was silently rebound')
  allowed=false
  await page.reload();await page.getByRole('heading',{name:'Cliente push sintético'}).waitFor()
  await page.waitForFunction(async()=>!(await (await navigator.serviceWorker.getRegistration()).pushManager.getSubscription()))
  await page.locator('#account-toggle').click()
  assert(await page.getByRole('heading',{name:'Notificações no celular'}).count()===0,'push visible without permission')
  assert(!errors.length,'runtime '+errors.join('; '))
 }finally{await context.close()}
})

await check('V16.8.7 production bundle loads sign-in without downloading deferred office modules',async()=>{
 const {resolve,extname,sep}=await import('node:path')
 const base=resolve('dist'),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2'}
 const server=createServer((req,res)=>{
  try{
   const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
   const file=resolve(base,'.'+(pathname==='/'?'/index.html':pathname))
   if(!file.startsWith(base+sep)){res.writeHead(403);res.end();return}
   const bytes=readFileSync(file)
   res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'})
   res.end(bytes)
  }catch{res.writeHead(404);res.end()}
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
 const page=await context.newPage(),errors=[],scripts=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(r.url().startsWith(origin+'/assets/')&&r.resourceType()==='script')scripts.push(r.url())})
 await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort())
 try{
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'})
  await page.locator('input[type=email]').waitFor()
  await page.locator('input[type=password]').waitFor()
  assert(scripts.length>0,'compiled entry not observed')
  assert(!scripts.some(url=>/\/(ClientsReact|TasksReact|CalendarReact|ObligationsWorkspaceEntry|LegacyModule|NativeSettings|TeamManagement|PartnerFinanceView|FinanceReact|ProcessesReact)-/.test(url)),'deferred module loaded before authentication')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'compiled login overflows')
  assert(!errors.length,'compiled runtime '+errors.join('; '))
  console.log('PRODUCTION_ENTRY_OK '+JSON.stringify({scripts:scripts.length}))
 }finally{await context.close();await new Promise(resolve=>server.close(resolve))}
})

await check('V16.8.0 settings owner downloads current MED JSON, collaborator denied',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true})
 try{
  await page.goto('http://127.0.0.1:4179/audit.html')
  await page.getByRole('button',{name:'settings-owner',exact:true}).click()
  await page.getByRole('button',{name:'Dados e backup',exact:true}).click()
  await page.getByText('Cópia semanal dos dados pendente',{exact:true}).waitFor()
  const downloadPromise=page.waitForEvent('download')
  await page.getByRole('button',{name:'Baixar cópia dos dados (JSON)',exact:true}).click()
  const download=await downloadPromise
  assert(/^MED-recuperacao-local-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename()),'invalid backup filename')
  const file=JSON.parse(readFileSync(await download.path(),'utf8'))
  assert(file.workspaceId==='audit-workspace'&&file.office.clients.length===1&&file.office.tasks.length===1&&file.office.finance.length===2,'missing snapshot records')
  assert(Object.keys(file).sort().join(',')==='createdAt,office,workspaceId','unexpected backup envelope')
  await page.getByText('Cópia semanal dos dados em dia',{exact:true}).waitFor()
  await page.reload()
  await page.getByRole('button',{name:'settings-owner',exact:true}).click()
  await page.getByRole('button',{name:'Dados e backup',exact:true}).click()
  await page.getByText('Cópia semanal dos dados em dia',{exact:true}).waitFor()
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'settings overflow')
  await page.getByRole('button',{name:'settings-collaborator',exact:true}).click()
  await page.getByRole('button',{name:'Dados e backup',exact:true}).click()
  assert(await page.getByRole('button',{name:'Baixar cópia dos dados (JSON)',exact:true}).count()===0,'collaborator sees owner export')
 }finally{await page.close()}
})

await check('V16.8.4 task columns, narrow cards and client actions',async()=>{
 const page=await browser.newPage({viewport:{width:1600,height:900}})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 try{
  await page.goto('http://127.0.0.1:4179/audit.html?task-list')
  const table=page.locator('.task-table')
  const rows=table.locator('.task-row:not(.task-head)')
  const contact=rows.first().getByLabel('Comunicar cliente')
  await contact.waitFor({timeout:5000})
  assert(await rows.count()===2 && await rows.last().locator('summary').count()===0,'expected tasks with and without client actions')
  assert(await rows.first().locator('.due-overdue').isVisible() && (await rows.first().innerText()).includes('contabilidade.trabalhista@example.invalid'),'expected long assignee and overdue date')
  const verify=async width=>{
   const failure=await table.evaluate(table=>{
    const head=table.querySelector('.task-head')
    const cards=head.querySelector('.task-select-all').offsetWidth>0
    if(table.clientWidth<500 && !cards)return 'expected labeled cards on mobile'
    if(table.clientWidth>1150 && (cards || !head.querySelector('.task-actions-heading').offsetWidth))return 'expected all headers on desktop'
    const headers=[...head.querySelectorAll('span')]
    for(const el of table.querySelectorAll('.task-row, .task-title, .task-details > span, .task-row-actions, .task-badge, .subtask-list, button, summary')){
     if(el.scrollWidth>el.clientWidth+1)return 'overflow in '+el.outerHTML.slice(0,100)
    }
    if(table.scrollWidth>table.clientWidth+1)return 'table requires horizontal scrolling'
    for(const row of table.querySelectorAll('.task-row:not(.task-head)')){
     const cells=[row.querySelector('.task-title'),...row.querySelectorAll('.task-details > span'),row.querySelector('.task-row-actions')]
     if(cells.length!==8 || cells.some(cell=>!cell.offsetWidth))return 'missing field'
     for(const [i,cell] of cells.entries()){
      const rect=cell.getBoundingClientRect()
      if(!cards && headers[i].offsetWidth && Math.abs(rect.left-headers[i].getBoundingClientRect().left)>1)return 'misaligned '+headers[i].textContent
      if(cards && i>0 && i<7 && !cell.querySelector('.task-label').offsetWidth)return 'missing label'
      for(const other of cells.slice(i+1)){
       const b=other.getBoundingClientRect()
       if(rect.left<b.right && rect.right>b.left && rect.top<b.bottom && rect.bottom>b.top)return 'overlapping '+headers[i].textContent
      }
     }
    }
   })
   assert(!failure,width+'px '+failure)
  }
  for(const width of [1600,1440,1280,1068,768,390,320]){
   await page.setViewportSize({width,height:900})
   await verify(width)
   await contact.click()
   await rows.first().getByRole('button',{name:'Mensagem rápida'}).waitFor({timeout:3000})
   await verify(width)
   await contact.click()
  }
  await table.getByLabel('Selecionar tarefas visíveis').check()
  const bulk=page.locator('.task-bulk')
  assert(await bulk.evaluate(el=>el.scrollWidth<=el.clientWidth),'bulk actions overflow on mobile')
  await bulk.getByRole('button',{name:'Limpar seleção'}).click()
  await page.getByRole('tab',{name:/Concluídas/}).click()
  await rows.getByRole('button',{name:'Reabrir'}).waitFor()
  await verify(320)
  assert(!errors.length,errors.join(' / '))
 }finally{await page.close()}
})

await p.close();await browser.close()
console.log('VISUAL SUMMARY '+JSON.stringify({total:results.length,pass:results.length-failures.length,fail:failures.length,failures}))
if(failures.length)process.exitCode=1
