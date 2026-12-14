import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project} from '../homologacao/projection.mjs'
import {normalizePortalDocument} from '../supabase/functions/_shared/portal-credentials.mjs'
import {eligibleNoticeDirectory} from '../homologacao/notice-center.mjs'
import {portalNavigation,portalHomeSummary} from '../homologacao/portal/presentation.mjs'
const client={id:'a',tipo:'PJ',razao:'Empresa sintética',status:'Ativo',documento:'AB12CD34EF5601',tributacao:'MEI'}
const data={client,payload:{med_clientes:[client],med_financeiro:[{id:'a1',clienteId:'a',valor:100,status:'Pendente'},{id:'b1',clienteId:'b',valor:999,status:'Pendente'}],med_processos:[{id:'own',clientId:'a'}]}}
test('all seven modules preserve scope and reject explicit foreign publications even with owned source ids',()=>{
 const publications=[{id:'bad',client_id:'b',kind:'services',source_id:'own',title:'Do not expose'},{id:'notice-b',client_id:'b',kind:'notices',source_id:'legacy',title:'Do not expose',body:'private'}, {id:'notice-a',client_id:'a',kind:'notices',source_id:'legacy-a',title:'Own',body:'Visible'}]
 const r=project({client_id:'a',permissions:{finance:true,services:true,agenda:true,documents:true,notices:true}},data,publications,[])
 assert.equal(portalNavigation(r.permissions).length,7);assert.equal(r.finance.length,1);assert.deepEqual(r.services,[]);assert.deepEqual(r.notices.map(n=>n.id),['notice-a'])
 const denied=project({client_id:'a',permissions:{}},data,publications,[])
 assert.deepEqual(portalNavigation(denied.permissions),['company']);assert.deepEqual(portalHomeSummary(denied),[]);for(const k of ['finance','agenda','documents','services','notices','obligations','requests'])assert.deepEqual(denied[k],[])
})
test('alphanumeric CNPJ directory matches same saved identity and rejects swapped document',()=>{
 const doc=normalizePortalDocument(client.documento),a={client_id:'a',document_key:doc,state:'active',permissions:{notices:true},prepared_permissions:{notices:true},prepared_status:'prepared',prepared_document:doc}
 assert.equal(doc,'AB12CD34EF5601');assert.equal(eligibleNoticeDirectory([client],[a],normalizePortalDocument).length,1)
 assert.deepEqual(eligibleNoticeDirectory([{...client,documento:'00000000000100'}],[a],normalizePortalDocument),[])
})
