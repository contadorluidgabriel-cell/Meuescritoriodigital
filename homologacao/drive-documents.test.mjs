import assert from 'node:assert/strict'
import {test} from 'node:test'
import {clientDriveFolder,createDriveDocuments,driveFileId} from './drive-documents.mjs'

const file='pdf-teste-00001'
const folder='pasta-teste-00001'
const other='pasta-teste-00002'
const link=id=>'https://drive.google.com/file/d/'+id+'/view'
const folderLink=id=>'https://drive.google.com/drive/folders/'+id

test('aceita IDs somente em links do Drive e exige pasta exclusiva na ficha',()=>{
  assert.equal(driveFileId(link(file)+'?usp=sharing'),file)
  assert.equal(driveFileId(link(file).replace('drive.google.com','drive.google.com.example.org')),null)
  assert.equal(driveFileId('https://outro.example@drive.google.com/file/d/'+file+'/view'),null)
  const client={drive:folderLink(folder)}
  const data={client,payload:{med_clientes:[client,{drive:folderLink(other)}]}}
  assert.equal(clientDriveFolder(data),folder)
  data.payload.med_clientes[1].drive=folderLink(folder)+'?usp=sharing'
  assert.equal(clientDriveFolder(data),null)
})

test('revalida pasta, formato e compartilhamento no download',async()=>{
  const fixture={id:file,trashed:false,parents:[folder],mimeType:'application/pdf',size:'12',capabilities:{canDownload:true}}
  let share={permissions:[{type:'user'}]}
  let media=0
  let contentType='application/pdf'
  let content='PDF de teste'
  const provider=createDriveDocuments({maxBytes:32,accessToken:async()=>'token-sintetico',fetchImpl:async(url,options)=>{
    assert.equal(url.origin,'https://www.googleapis.com')
    assert.equal(options.redirect,'error')
    assert.equal(options.headers.Authorization,'Bearer token-sintetico')
    if(url.pathname.endsWith('/permissions'))return Response.json(share)
    if(url.searchParams.get('alt')==='media'){
      media++
      return new Response(content,{headers:{'Content-Type':contentType}})
    }
    return Response.json(fixture)
  }})
  assert.equal(await provider.canPublish(file,folder),true)
  assert.equal(await provider.canPublish(file,other),false)
  assert.equal(String(await provider.download(file,folder)),'PDF de teste')
  fixture.parents=[other]
  assert.equal(await provider.download(file,folder),null)
  fixture.parents=[folder]
  share={permissions:[{type:'anyone'}]}
  assert.equal(await provider.download(file,folder),null)
  share={permissions:[{type:'domain'}]}
  assert.equal(await provider.canPublish(file,folder),false)
  share={permissions:[{type:'group'}],nextPageToken:'mais'}
  assert.equal(await provider.canPublish(file,folder),false)
  share={permissions:[{type:'user'}]}
  fixture.mimeType='application/vnd.google-apps.shortcut'
  assert.equal(await provider.download(file,folder),null)
  assert.equal(media,1)
  fixture.mimeType='application/pdf'
  contentType='text/html'
  assert.equal(await provider.download(file,folder),null)
  contentType='application/pdf'
  content='a'.repeat(33)
  assert.equal(await provider.download(file,folder),null)
})
