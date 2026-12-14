import assert from 'node:assert/strict'
import {test} from 'node:test'
import {clientDriveLink} from './drive-documents.mjs'

const folder='pasta-teste-00001'
const link='https://drive.google.com/drive/folders/'+folder
const dataFor=(drive,other={})=>{
  const client={drive}
  return {client,payload:{med_clientes:[client,other]}}
}

test('aceita pasta do Drive e devolve somente a URL canônica',()=>{
  assert.equal(clientDriveLink(dataFor(link+'?usp=sharing')),link)
  assert.equal(clientDriveLink(dataFor('https://drive.google.com/drive/u/1/folders/'+folder)),link)
  for(const invalid of [
    'https://drive.google.com.example.org/drive/folders/'+folder,
    'https://outro.example@drive.google.com/drive/folders/'+folder,
    'http://drive.google.com/drive/folders/'+folder,
    'https://drive.google.com/file/d/'+folder+'/view',
    'javascript:alert(1)',
  ]) assert.equal(clientDriveLink(dataFor(invalid)),null)
})

test('oculta pasta ausente ou vinculada a mais de um cliente',()=>{
  assert.equal(clientDriveLink(dataFor(null)),null)
  assert.equal(clientDriveLink(dataFor(link,{drive:link+'?usp=sharing'})),null)
})
