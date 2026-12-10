import {chromium} from '/tmp/med-audit/node_modules/playwright/index.mjs'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({headless:true,args:['--no-sandbox']})
await mkdir('audit-screenshots',{recursive:true})
const failures=[],results=[]
async function check(name,fn){try{await fn();results.push({name,ok:true});console.log('VISUAL PASS '+name)}catch(e){failures.push(name);results.push({name,ok:false,error:e.message});console.log('VISUAL FAIL '+name+': '+e.message)}}
const assert=(v,msg)=>{if(!v)throw Error(msg)}
for(const width of [1440,768,390,320]){
 const page=await browser.newPage({viewport:{width,height:900},timezoneId:'America/Belem'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4179/audit.html');await page.getByRole('button',{name:'partners',exact:true}).waitFor()
 for(const view of ['partners','planning','tasks','obligations','calendar','obligation-workspace','process-workspace','process-quick','clients']){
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
await cl.goto('http://127.0.0.1:4179/audit.html')
async function openClient(){await cl.getByRole('button',{name:'clients',exact:true}).click();await cl.getByRole('button',{name:'Abrir',exact:true}).first().click();await cl.getByRole('dialog').waitFor()}
async function closeClient(){await cl.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click()}
await check('client detail: partial payment and canceled cash are included, canceled balance excluded',async()=>{
 await openClient()
 await cl.getByRole('dialog').getByRole('button',{name:'Financeiro',exact:true}).click()
 const values=await cl.locator('.overview-grid article').allTextContents()
 const norm=v=>v.replace(/\s/g,'')
 assert(values.some(v=>norm(v).includes('RecebidoR$150,00')),'received must include partial and canceled cash: '+JSON.stringify(values))
 assert(values.some(v=>norm(v).includes('AreceberR$300,00')),'pending balance must exclude canceled charge')
})
await check('client detail: canceled process not included in active count',async()=>{
 await cl.getByRole('dialog').getByRole('button',{name:'Visão geral',exact:true}).click()
 const values=await cl.locator('.overview-grid article').allTextContents()
 assert(values.some(v=>v.replace(/\s/g,'').includes('Processosativos1')),'expected 1 active process: '+JSON.stringify(values))
})
await check('client detail: obligation entity type isolates linked company with same ID',async()=>{
 await cl.getByRole('dialog').getByRole('button',{name:'Obrigações',exact:true}).click()
 assert(await cl.getByText('Obrigação direta sintética',{exact:true}).count()===1,'direct obligation missing')
 assert(await cl.getByText('Obrigação terceirizada sintética',{exact:true}).count()===0,'linked company obligation leaked into direct client')
})
await check('client detail mobile dialog fits viewport',async()=>{
 const dialog=cl.locator('.client-modal-card').first()
 const rect=await dialog.boundingBox()
 assert(rect&&rect.x>=-1&&rect.x+rect.width<=391,'client detail overflows viewport')
 await cl.screenshot({path:'audit-screenshots/client-details-390.png'})
})
await cl.close()

await p.close();await browser.close()
console.log('VISUAL SUMMARY '+JSON.stringify({total:results.length,pass:results.length-failures.length,fail:failures.length,failures}))
if(failures.length)process.exitCode=1
