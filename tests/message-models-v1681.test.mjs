import {test} from 'node:test'
import assert from 'node:assert/strict'
import {messageModelState,editMessageSettings,renderMessage,messageReady,messageContext,DEFAULT_COMPLETION_MODEL,MESSAGE_SETTINGS_KEY,PORTAL_URL} from '../src/lib/messageModels.js'
import {payloadToOffice,officePayload} from '../src/lib/storage.js'
import {buildOfficePatch} from '../src/lib/workspaceSync.js'
const model={id:'custom-abc',name:'Apuração pronta',title:'Rotina {competencia}',message:'Olá {cliente}! {tarefa} de {competencia}. Prazo {vencimento}. {portal}',action:'documents',department:'Fiscal'}
const client={id:'c1',nome:'João',razao:'Empresa X',status:'Ativo'}
test('custom models use existing settings, preserve unrelated settings and protect defaults',()=>{
 const before={office:'Escritório',unrelated:{a:1}}
 assert.equal(messageModelState(before).models.length,6)
 const added=editMessageSettings(before,{type:'save',model})
 assert.equal(added.ok,true);assert.equal(added.settings.office,before.office);assert.deepEqual(added.settings.unrelated,before.unrelated)
 assert.equal(before[MESSAGE_SETTINGS_KEY],undefined)
 assert.equal(messageModelState(added.settings).custom.length,1)
 assert.equal(editMessageSettings(added.settings,{type:'save',model:{...model,id:'standard-1'}}).ok,false)
 assert.equal(editMessageSettings(added.settings,{type:'save',model:{...model,message:'{senha}'}}).ok,false)
 assert.equal(editMessageSettings(added.settings,{type:'delete',id:'standard-1'}).ok,false)
 const fav=editMessageSettings(added.settings,{type:'favorite',id:model.id})
 assert.equal(messageModelState(fav.settings).favorite,model.id)
 const edited=editMessageSettings(fav.settings,{type:'save',model:{...model,message:'Novo texto'}})
 assert.equal(messageModelState(edited.settings).custom[0].message,'Novo texto')
 const deleted=editMessageSettings(edited.settings,{type:'delete',id:model.id})
 assert.equal(messageModelState(deleted.settings).favorite,DEFAULT_COMPLETION_MODEL)
 assert.equal(messageModelState(deleted.settings).models.length,6)
})
test('stored models round trip through existing snapshot and settings synchronization patch',()=>{
 const before=payloadToOffice({med_configuracoes:{office:'Escritório'}})
 const after={...before,settings:editMessageSettings(before.settings,{type:'save',model}).settings}
 const owner={workspace:{id:'w',owner_user_id:'u'},membership:{user_id:'u',role:'admin',status:'active'}}
 const collaborator={workspace:{id:'w',owner_user_id:'u'},membership:{user_id:'v',role:'collaborator',status:'active',permissions:{tasks:true}}}
 const patch=buildOfficePatch(before,after,owner)
 assert.deepEqual(Object.keys(patch),['settings'])
 assert.deepEqual(patch.settings.replace,after.settings)
 assert.deepEqual(patch.settings.expectedValue,before.settings)
 assert.deepEqual(buildOfficePatch(before,after,collaborator),{})
 const restored=payloadToOffice({med_configuracoes:patch.settings.replace})
 assert.deepEqual(messageModelState(restored.settings).custom,[model])
})
test('variables are current, direct, explicitly allowed, and missing values block delivery',()=>{
 const task={id:'t',clientId:'c1',titulo:'Apuração',competencia:'2026-11',prazo:'2026-12-20',descricao:'SEGREDO INTERNO',observacao:'NÃO COPIAR'}
 const office={clients:[client],tasks:[task]}
 const values=messageContext(office,client,{kind:'task',id:'t'})
 assert.deepEqual(values,{cliente:'João',empresa:'Empresa X',tarefa:'Apuração',competencia:'11/2026',vencimento:'20/12/2026',portal:PORTAL_URL})
 const title=renderMessage(model.title,values),body=renderMessage(model.message,values)
 assert.equal(messageReady(title,body),true);assert.ok(!body.includes('SEGREDO'))
 for(const tasks of [[{...task,clientId:'other'}],[task,task],[{...task,entityType:'linkedCompany'}],[{...task,terceirizado:true}]]){
  const v=messageContext({...office,tasks},client,{kind:'task',id:'t'})
  assert.equal(v.tarefa,'');assert.equal(messageReady(renderMessage(model.title,v),renderMessage(model.message,v)),false)
 }
 const v=messageContext({...office,tasks:[{...task,prazo:'2026-02-30'}]},client,{kind:'task',id:'t'})
 assert.equal(v.vencimento,'')
 assert.equal(messageReady('Aviso','Olá {cliente}'),false)
 assert.equal(messageReady('Aviso','x'.repeat(1501)),false)
 assert.equal(messageReady('Aviso','Texto revisado'),true)
})
test('invalid stored custom entries are ignored and duplicate model ids are not reused',()=>{
 const state=messageModelState({[MESSAGE_SETTINGS_KEY]:{models:[null,model,{...model,message:'duplicado'},{...model,id:'custom-invalid',message:'{token}'}],favorite:'invalid'}})
 assert.deepEqual(state.custom,[model]);assert.equal(state.favorite,DEFAULT_COMPLETION_MODEL)
})
