import {test} from 'node:test'
import assert from 'node:assert/strict'
import {completedCommunicationSource,communicationClient,communicationWhatsApp,communicationModels} from '../src/lib/clientCommunication.js'
const a={id:'a',status:'Ativo',tipo:'PJ',whatsapp:'(91) 99999-9999'},b={id:'b',status:'Ativo'}
const task={id:'t',clientId:'a',status:'Concluída',subtarefas:[]}
const payload={med_clientes:[a,b],med_tarefas:[task],med_obrigacoes:[{id:'o',clientes:[{clienteId:'a',status:'Concluída'},{clienteId:'b',status:'Pendente'}]}],med_processos:[{id:'p',clientId:'a',status:'Concluído',etapas:[{id:'s',nome:'Etapa',status:'Concluída'}]}]}
test('completion notices require one direct saved completed source for its own client',()=>{for(const [k,v] of [['task','t'],['obligation','o'],['process','p']]){assert.equal(completedCommunicationSource(payload,'a',k,v),true);assert.equal(completedCommunicationSource(payload,'b',k,v),false)}assert.equal(completedCommunicationSource({...payload,med_tarefas:[{...task,status:'Pendente'}]},'a','task','t'),false);assert.equal(completedCommunicationSource({...payload,med_tarefas:[{...task,terceirizado:true}]},'a','task','t'),false);assert.equal(completedCommunicationSource({...payload,med_tarefas:[task,task]},'a','task','t'),false);assert.equal(completedCommunicationSource({...payload,med_clientes:[a,a]},'a','task','t'),false)})
test('completion cannot be inferred from pending or third-party obligation link',()=>{const o={id:'o',clientes:[{clienteId:'a',status:'Concluída',entityType:'linkedCompany'}]};assert.equal(completedCommunicationSource({...payload,med_obrigacoes:[o]},'a','obligation','o'),false);assert.equal(completedCommunicationSource({...payload,med_obrigacoes:[{...o,quantitativo:true,clientes:[{clienteId:'a',status:'Concluída',quantidadePessoas:10,quantidadeConcluida:1}]}]},'a','obligation','o'),false)})
test('contact links use explicit client and no internal data by default',()=>{assert.equal(communicationClient([a,b],'a',task),a);assert.equal(communicationClient([a,a],'a',task),null);assert.equal(communicationClient([{...a,perfilAtendimento:'Terceirizador'}],'a',task),null);assert.equal(communicationWhatsApp(a,'Olá!'),'https://wa.me/5591999999999?text=Ol%C3%A1!');assert.equal(communicationWhatsApp(b,'Olá!'),'');assert.equal(communicationModels.length,6)})

import {completionNoticeKey,groupKey} from '../homologacao/notice-center.mjs'
test('completion identity stays stable on retry and reopening, isolates clients, kinds, records and documents',()=>{const base=['office','a','document-a','task','t'];const key=completionNoticeKey(...base);assert.equal(groupKey(key),true);assert.equal(completionNoticeKey(...base),key);for(let i=0;i<base.length;i++){const other=base.slice();other[i]+='-other';assert.notEqual(completionNoticeKey(...other),key)}})

test('hotfix: contact requires a direct record belonging exclusively to its recipient',()=>{
 assert.equal(communicationClient([a,b],'b',task),null)
 assert.equal(communicationClient([a,b],'a',{clienteId:'a',entityType:'client'}),a)
 assert.equal(communicationClient([a,b],'a',{clienteId:'b'}),null)
 assert.equal(communicationClient([a,b],'a',{clientId:'a',clienteId:'b'}),null)
 assert.equal(communicationClient([a,b],'a',{}),null)
 assert.equal(communicationClient([a,b],'a'),a)
})
test('hotfix: malformed and over-limit tasks cannot publish completion',()=>{
 const check=patch=>completedCommunicationSource({...payload,med_tarefas:[{...task,...patch}]},'a','task','t')
 for(const subtarefas of [{},'invalid',[null],[[]]])assert.equal(check({subtarefas}),false)
 assert.equal(check({subtarefas:[{concluida:false}]}),false)
 assert.equal(check({quantitativo:true,quantidadeTotal:10,quantidadeConcluida:11}),false)
 assert.equal(check({quantitativo:true,quantidadeTotal:10,quantidadeConcluida:10}),true)
 assert.equal(check({subtarefas:[]}),true)
})
test('hotfix: process completion requires at least one valid active settled step',()=>{
 const p=payload.med_processos[0]
 const check=etapas=>completedCommunicationSource({...payload,med_processos:[{...p,etapas}]},'a','process','p')
 for(const etapas of [[],{},'invalid',[null],[[]],[{ativa:false,status:'Concluída'}],[{status:'Pendente'}]])assert.equal(check(etapas),false)
 assert.equal(check([{status:'Concluída'}]),true)
 assert.equal(check([{status:'Não se aplica'},{ativa:false,status:'Pendente'}]),true)
})
