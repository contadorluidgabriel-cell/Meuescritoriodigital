import {test} from 'node:test'
import assert from 'node:assert/strict'
import {companyPortalProfile} from '../homologacao/company-portal.mjs'
import {financePortalData,financePortalDocument} from '../homologacao/finance-portal.mjs'
import {applyFeeAdjustment} from '../src/lib/financeEditing.js'
import {saveDriveFolders} from '../src/lib/portalDriveFolders.js'
import {project} from '../homologacao/projection.mjs'
test('company profile supports numeric and alphanumeric documents without exposing CPF',()=>{
 assert.equal(companyPortalProfile({tipo:'PJ',documento:'ab.cde.fgh/ijkl-12'}).document,'AB.CDE.FGH/IJKL-12')
 assert.equal(companyPortalProfile({tipo:'PJ',cnpj:'00000000000100'}).document,'00.000.000/0001-00')
 assert.equal(companyPortalProfile({tipo:'PF',cpf:'12345678900'}).document,'***.***.789-**')
 assert.equal(companyPortalProfile({tipo:'PJ',documento:'123-invalid'}).document,'')
})
test('portal shows recurring fee in force and does not expose later adjustment early',()=>{
 const client=applyFeeAdjustment({id:'a',relacionamento:'Recorrente',mensalidade:300},{valor:450,competenciaInicio:'2027-01'})
 const account={client_id:'a',permissions:{finance:true}}
 const data={client,payload:{med_financeiro:[]}}
 assert.equal(financePortalData(account,data,'2026-12-31').financeContract.value,300)
 assert.equal(financePortalData(account,data,'2027-01-01').financeContract.value,450)
 assert.equal(financePortalData({...account,permissions:{}},data,'2026-12-31').financeContract,null)
})
test('explicit shared charge with unidentified collector never inherits office PIX from current client',()=>{
 const account={client_id:'a',permissions:{finance:true}}
 const client={id:'a',perfilAtendimento:'Compartilhado',compartilhadoRecebedor:'Escritorio'}
 const charge={id:'p',clienteId:'a',valor:200,status:'Pendente',vencimento:'2026-12-20',compartilhado:true}
 const data={client,payload:{med_financeiro:[charge]}}
 assert.equal(financePortalData(account,data,'2026-12-13').finance[0].pixAvailable,false)
 assert.equal(financePortalDocument(account,data,{id:'p',type:'invoice'},'2026-12-13'),null)
})
test('duplicate principal folder prevents saving conflicting department configuration',()=>{
 const folder='https://drive.google.com/drive/folders/fixture-root-0001'
 const office={clients:[{id:'a',status:'Ativo',drive:folder},{id:'b',status:'Ativo',drive:folder+'?usp=sharing'}]}
 assert.equal(saveDriveFolders(office,'a',{fiscal:'https://drive.google.com/drive/folders/fixture-fiscal-001'}),false)
 assert.equal(office.clients[0].portalDriveFolders,undefined)
})
test('permissions revoke access to published agenda, services, finance and Drive on next projection',()=>{
 const client={id:'a',tipo:'PJ',razao:'Fixture',documento:'00000000000100',drive:'https://drive.google.com/drive/folders/fixture-root-0001'}
 const payload={med_clientes:[client],med_financeiro:[{id:'fin',clienteId:'a',valor:300,status:'Pendente',vencimento:'2026-12-20'}],med_processos:[{id:'p',clientId:'a',tipo:'Interno',status:'Em andamento'}],med_obrigacoes:[{id:'o',nome:'Interna',vencimento:'2026-12-20',clientes:[{clienteId:'a',status:'Pendente'}]}]}
 const publications=[{id:'ps',client_id:'a',kind:'services',source_id:'p',title:'Serviço'},{id:'po',client_id:'a',kind:'agenda',source_id:'o',title:'Obrigação'}]
 const account={client_id:'a',permissions:{finance:true,services:true,agenda:true,documents:true}}
 const data={client,payload}
 const open=project(account,data,publications,[])
 assert.equal(open.finance.length,1)
 assert.equal(open.services.length,1)
 assert.equal(open.obligations.length,1)
 assert.ok(open.driveFolderUrl)
 const closed=project({...account,permissions:{}},data,publications,[])
 for(const key of ['finance','services','obligations','agenda','driveDepartments','documents','requests','notices'])assert.deepEqual(closed[key],[])
 assert.equal(closed.driveFolderUrl,null)
 assert.equal(closed.financePix,null)
})
