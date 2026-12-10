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
 for(const view of ['partners','planning','tasks','obligations','calendar']){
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

await p.close();await browser.close()
console.log('VISUAL SUMMARY '+JSON.stringify({total:results.length,pass:results.length-failures.length,fail:failures.length,failures}))
if(failures.length)process.exitCode=1
