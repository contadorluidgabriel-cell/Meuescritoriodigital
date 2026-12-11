import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalizeNotice,noticeMeta,noticeStatus,visibleNotices,summarizeNotices,eligibleNoticeDirectory} from '../homologacao/notice-center.mjs'
import {project} from '../homologacao/projection.mjs'
const day='2026-12-11',source='notice-v1:11111111-1111-4111-8111-111111111111'
const form={title:'Aviso',message:'Mensagem aprovada',department:'Fiscal',action:'documents',state:'published',start:day,end:'2026-12-20',important:true,pinned:true}
const row=(id,over={})=>({id,client_id:'a',kind:'notices',source_id:source,title:form.title,body:JSON.stringify({...normalizeNotice(form,day).meta,...over})})
test('notice visibility checks dates, state, permission, action and preserves legacy content',()=>{
 const notices=[row('a'),row('b',{start:'2026-12-12'}),row('c',{end:'2026-12-10',start:'2026-12-01'}),row('d',{state:'draft'}),row('e',{state:'archived'}),{id:'legacy',source_id:'legacy-id',title:'Anterior',body:'Texto original'}]
 const items=visibleNotices(notices,{notices:true},day)
 assert.deepEqual(items.map(x=>x.id),['a','legacy']);assert.equal(items[0].action,'');assert.equal(items[0].canConfirm,true);assert.equal(items[1].body,'Texto original');assert.equal(items[1].canConfirm,false)
 assert.equal(visibleNotices(notices,{notices:true,documents:true},day)[0].action,'documents')
 assert.deepEqual(visibleNotices(notices,{notices:false,documents:true},day),[])
 assert.equal(visibleNotices([row('a')],{notices:true},'2026-12-20').length,1);assert.equal(visibleNotices([row('a')],{notices:true},'2026-12-21').length,0)
 assert.ok(!JSON.stringify(items).includes(source))
})
test('reject malformed input, unapproved actions, invalid dates and invalid stored metadata',()=>{
 for(const input of [null,{}, {...form,action:'https://example.invalid'}, {...form,start:'2026-02-30'}, {...form,end:'2026-12-01'}, {...form,message:' '}, {...form,state:'archived'}])assert.equal(normalizeNotice(input,day),null)
 assert.equal(noticeMeta({...row('a'),body:'invalid'}),null)
 assert.deepEqual(visibleNotices([{...row('a'),body:'invalid'}],{notices:true},day),[])
})
test('read count reflects explicit persisted receipts per recipient; history retains archived/draft',()=>{
 const rows=[row('a',{readAt:'2026-12-11T15:00:00.000Z'}),{...row('b'),client_id:'b'}, {...row('c',{state:'draft'}),source_id:'notice-v1:22222222-2222-4222-8222-222222222222'}]
 const g=summarizeNotices(rows,day).find(x=>x.id===source)
 assert.equal(g.recipients,2);assert.equal(g.read,1);assert.equal(g.status,'published')
 assert.equal(summarizeNotices(rows,day).find(x=>x.status==='draft').recipients,1)
})
test('directory only permits unique eligible document and saved notices permission in both sources',()=>{
 const doc=v=>String(v||'').replace(/\D/g,'')
 const client={id:'a',tipo:'PJ',status:'Ativo',documento:'12345678000190',tributacao:'MEI',razao:'Cliente A'}
 const a={client_id:'a',document_key:client.documento,state:'active',permissions:{notices:true},prepared_permissions:{notices:true},prepared_status:'prepared',prepared_document:client.documento}
 assert.deepEqual(eligibleNoticeDirectory([client],[a],doc),[{id:'a',document:client.documento,name:'Cliente A',regime:'MEI'}])
 for(const changed of [{state:'revoked'},{permissions:{notices:'true'}},{prepared_permissions:{}},{prepared_status:'revoked'},{prepared_document:'00000000000000'}])assert.deepEqual(eligibleNoticeDirectory([client],[{...a,...changed}],doc),[])
 assert.deepEqual(eligibleNoticeDirectory([client,{...client,id:'b'}],[a],doc),[])
 assert.deepEqual(eligibleNoticeDirectory([{...client,status:'Inativo'}],[a],doc),[])
})
test('projection returns only rendered fields with authorization, never draft or internal metadata',()=>{
 const client={id:'a',tipo:'PJ',status:'Ativo'},data={client,payload:{med_clientes:[client]}}
 const items=project({client_id:'a',permissions:{notices:true}},data,[row('draft',{state:'draft'}),{...row('legacy'),source_id:'legacy',body:'Texto'}],[]).notices
 assert.deepEqual(items.map(x=>x.id),['legacy']);assert.deepEqual(project({client_id:'a',permissions:{}},data,[row('a')],[]).notices,[])
})
