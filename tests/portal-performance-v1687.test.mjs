import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project} from '../homologacao/projection.mjs'
import {clientDriveProjection} from '../homologacao/drive-documents.mjs'
const folder=id=>'https://drive.google.com/drive/folders/fixture-folder-'+id
test('Drive projection reads each client folder once and rechecks ownership each request',()=>{
 let reads=0
 const clients=Array.from({length:500},(_,i)=>({id:String(i),get drive(){reads++;return folder(i)},portalDriveFolders:{fiscal:folder('fiscal-'+i)}}))
 const client=clients[0],data={client,payload:{med_clientes:clients}}
 const first=clientDriveProjection(data)
 assert.equal(first.driveFolderUrl,folder(0))
 assert.equal(first.driveDepartments[0].url,folder('fiscal-0'))
 assert.ok(reads<=502,'redundant scans: '+reads)
 clients[1].portalDriveFolders.fiscal=folder(0)
 assert.equal(clientDriveProjection(data).driveFolderUrl,null)
 client.portalDriveFolders.fiscal=folder(0)
 assert.deepEqual(clientDriveProjection(data),{driveFolderUrl:null,driveDepartments:[]})
})
test('projection skips disabled data sources and retains scoped output when enabled',()=>{
 const client={id:'a',tipo:'PJ',razao:'Fixture'}
 const payload={med_clientes:[client],get med_processos(){throw Error('disabled services scanned')},get med_obrigacoes(){throw Error('disabled agenda scanned')},get med_financeiro(){throw Error('disabled finance scanned')}}
 const result=project({client_id:'a',permissions:{}},{client,payload},[{kind:'services',client_id:'a'}],[])
 assert.deepEqual(result.services,[])
 assert.deepEqual(result.obligations,[])
 assert.deepEqual(result.finance,[])
 assert.equal(result.driveFolderUrl,null)
})
test('large synthetic projection preserves publication order and excludes foreign sources',()=>{
 const client={id:'a',tipo:'PJ',razao:'Fixture'}
 const processes=Array.from({length:2000},(_,i)=>({id:'p'+i,clientId:i%2?'b':'a',status:'Em andamento'}))
 const publications=Array.from({length:250},(_,i)=>({id:'pub'+i,kind:'services',client_id:'a',source_id:'p'+i,title:'Serviço '+i}))
 const result=project({client_id:'a',permissions:{services:true}},{client,payload:{med_clientes:[client],med_processos:processes}},publications,[])
 assert.equal(result.services.length,125)
 assert.deepEqual(result.services.map(s=>s.id),publications.filter((_,i)=>i%2===0).map(p=>p.id))
})
