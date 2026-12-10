import assert from 'node:assert/strict'
import {after,test} from 'node:test'
import {randomUUID} from 'node:crypto'
import pg from 'pg'
import {authClient,bucket,cookie,createBackend} from './backend.mjs'
import {readConfig} from './config.mjs'
import {PORTAL_WORKSPACE_ID as office} from '../src/lib/portalScope.js'

const config=readConfig()
const flags={finance:true,services:true,agenda:true,notices:true,documents:true,requests:true}
const documents=config.clients.map(c=>c.documento)
const password='Uma senha sintética com 28 caracteres'
const renewed='Senha definitiva sintética renovada'
const db=new pg.Pool({connectionString:config.db})
async function getUser(credentials) {
  const result=await authClient(config).auth.signInWithPassword({email:credentials.email,password:credentials.password})
  assert.ok(result.data.session,result.error?.message)
  return result.data.session
}
async function call(route,{body,session,bearer,origin=config.origin}={}) {
  const headers={Origin:origin}
  if(body!==undefined)headers['Content-Type']='application/json'
  if(session) headers.Cookie=session
  if(bearer)headers.Authorization='Bearer '+bearer
  const response=await fetch(config.origin+'/api/portal/'+route,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)})
  const json=response.headers.get('content-type')?.includes('application/json')
  const val=json?await response.json():Buffer.from(await response.arrayBuffer())
  return {status:response.status,val,cookie:response.headers.get('set-cookie'),cache:response.headers.get('cache-control')}
}
function sessionFrom(result){
  assert.equal(result.status,200,JSON.stringify(result.val))
  assert.match(result.cookie,new RegExp('^'+cookie+'=.*; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=14400$'))
  return result.cookie.split(';')[0]
}

test('Supabase real em homologação: administração, ciclo de acesso, seis módulos e isolamento',async t=>{
  const owner=await getUser(config.users.owner)
  const other=await getUser(config.users.other)
  const collaborator=await getUser(config.users.collaborator)
  const adm=(operation,clientId='cliente-a',extra={},identity=owner)=>call('admin',{body:{operation,clientId,...extra},bearer:identity.access_token})
  let a,b,aClaim,bClaim,docId
  await db.query('delete from med_security.portal_v16_attempts')
  for(const client of config.clients) {
    const result=await adm('status',client.id)
    if(['active','pending'].includes(result.val.state)) await adm('revoke',client.id)
  }
  await t.test('proprietário exclusivo e sessão interna obrigatória',async()=>{
    assert.equal((await adm('status')).status,200)
    assert.equal((await adm('status','cliente-a',{},other)).status,403)
    assert.equal((await adm('status','cliente-a',{},collaborator)).status,403)
    assert.equal((await call('overview')).status,401)
    assert.equal((await call('admin',{body:{operation:'status',clientId:'cliente-a'}})).status,403)
    const crossOrigin=await call('login',{body:{document:documents[0],password},origin:'https://example.invalid'})
    assert.equal(crossOrigin.status,403)
  })
  await t.test('CPF e CNPJ alfanumérico, primeiro acesso, expiração e uso único',async()=>{
    const issue=await adm('issue','cliente-a',{permissions:flags})
    assert.equal(issue.status,200,JSON.stringify(issue.val))
    aClaim=issue.val.claim
    bClaim=(await adm('issue','cliente-b',{permissions:{documents:true,notices:true}})).val.claim
    assert.ok(aClaim && bClaim && aClaim!==bClaim)
    assert.equal((await call('login',{body:{document:documents[0],password}})).status,401)
    assert.equal((await call('activate',{body:{document:documents[1],claim:aClaim,password}})).status,401)
    await db.query("update med_security.portal_v16_accounts set claim_until=now()-interval '1 hour' where client_id='cliente-a'")
    assert.equal((await call('activate',{body:{document:documents[0],claim:aClaim,password}})).status,401)
    aClaim=(await adm('issue','cliente-a',{permissions:flags})).val.claim
    a=sessionFrom(await call('activate',{body:{document:documents[0],claim:aClaim,password}}))
    b=sessionFrom(await call('activate',{body:{document:documents[1],claim:bClaim,password}}))
    assert.equal((await call('activate',{body:{document:documents[0],claim:aClaim,password}})).status,401)
    assert.equal((await call('overview',{session:a})).val.client.name,config.clients[0].nome)
    assert.equal((await call('overview',{session:b})).val.client.name,config.clients[1].razao)
  })
  await t.test('serviços, agenda, financeiro e publicações só do cliente direto',async()=>{
    const pub=(clientId,kind,source,title)=>adm('publish',clientId,{kind,source,title})
    assert.equal((await pub('cliente-a','services','b-service','Serviço de outro cliente')).status,403)
    for (const [kind,source,title] of [
      ['services','a-service','Serviço publicado Alfa'],
      ['agenda','a-obligation','Obrigação publicada Alfa'],
      ['notices','','Comunicado Alfa'],
      ['documents','comprovante.pdf','Documento Alfa'],
    ]) assert.equal((await pub('cliente-a',kind,source,title)).status,200)
    const result=await call('overview',{session:a})
    assert.equal(result.status,200)
    assert.equal(result.cache,'no-store')
    assert.deepEqual(result.val.finance.map(item=>item.id),['a-fin'])
    assert.equal(result.val.finance[0].balance,670)
    assert.equal(result.val.services[0].title,'Serviço publicado Alfa')
    assert.ok(result.val.agenda.some(item=>item.title==='Obrigação publicada Alfa'))
    assert.ok(result.val.agenda.some(item=>item.category==='Financeiro'))
    assert.ok(result.val.notices.some(item=>item.title==='Comunicado Alfa'))
    assert.ok(!JSON.stringify(result.val).includes('Interno Alfa'))
    docId=result.val.documents[0].id
    const beta=(await call('overview',{session:b})).val
    for (const key of ['finance','services','agenda','notices','documents','requests']) assert.deepEqual(beta[key],[])
    assert.equal((await call('document',{body:{id:docId},session:b})).status,403)
    const pdf=await call('document',{body:{id:docId},session:a})
    assert.equal(pdf.status,200)
    assert.match(pdf.val.toString(),/^%PDF-/)
    const publicUrl=authClient(config).storage.from(bucket).getPublicUrl(office+'/cliente-a/comprovante.pdf').data.publicUrl
    assert.ok(!(await fetch(publicUrl)).ok)
  })
  await t.test('upload privado, autorização e publicação em etapas distintas',async()=>{
    const storage=authClient(config,config.service).storage.from(bucket)
    const downloaded=await storage.download(office+'/cliente-a/comprovante.pdf')
    assert.ok(downloaded.data)
    const pdf=Buffer.from(await downloaded.data.arrayBuffer())
    const item='Certidão sintética '+randomUUID().slice(0,8)+'.pdf'
    const upload=async(bytes,identity=owner,type='application/pdf',name=item)=>{
      const response=await fetch(config.origin+'/api/portal/document-upload?clientId=cliente-a',{method:'POST',headers:{
        Origin:config.origin,Authorization:'Bearer '+identity.access_token,'X-Document-Name':encodeURIComponent(name),'Content-Type':type,
      },body:bytes})
      return {status:response.status,data:await response.json()}
    }
    assert.equal((await upload(pdf,other)).status,403)
    assert.equal((await upload(pdf,collaborator)).status,403)
    assert.equal((await upload(pdf,owner,'text/plain')).status,415)
    assert.equal((await upload(Buffer.from('arquivo não PDF'))).status,400)
    assert.equal((await upload(Buffer.alloc(5*1024*1024+1))).status,413)
    assert.equal((await upload(pdf,owner,'application/pdf','../documento.pdf')).status,400)
    const saved=await upload(pdf)
    assert.equal(saved.status,200,JSON.stringify(saved.data))
    const source=saved.data.source
    assert.equal((await upload(pdf)).data.source,source)
    assert.equal((await adm('status')).val.sources.documents.filter(d=>d.id===source).length,1)
    assert.ok(!(await call('overview',{session:a})).val.documents.some(d=>d.title==='PDF novo Alfa'))
    assert.equal((await adm('publish','cliente-b',{kind:'documents',source,title:'PDF de outro cliente'})).status,403)
    assert.ok(!(await fetch(storage.getPublicUrl(office+'/cliente-a/'+source).data.publicUrl)).ok)
    assert.equal((await adm('publish','cliente-a',{kind:'documents',source,title:'PDF novo Alfa'})).status,200)
    const doc=(await call('overview',{session:a})).val.documents.find(d=>d.title==='PDF novo Alfa')
    assert.ok(doc)
    assert.equal((await call('document',{body:{id:doc.id},session:b})).status,403)
    assert.deepEqual((await call('document',{body:{id:doc.id},session:a})).val,pdf)
    assert.equal((await adm('unpublish','cliente-a',{id:doc.id})).status,200)
    assert.equal((await call('document',{body:{id:doc.id},session:a})).status,403)
  })
  await t.test('documento do Drive usa somente referência e autorização atual',async()=>{
    const snapshot=(await db.query('select payload from public.office_workspace_snapshots where workspace_id=$1',[office])).rows[0].payload
    const next=structuredClone(snapshot)
    const folder='pasta-teste-drive-001'
    const file='arquivo-teste-drive-01'
    next.med_clientes[0].drive='https://drive.google.com/drive/folders/'+folder
    next.med_clientes[1].drive='https://drive.google.com/drive/folders/pasta-teste-drive-002'
    await db.query('update public.office_workspace_snapshots set payload=$2 where workspace_id=$1',[office,next])
    const document=Buffer.from('PDF sintético entregue pelo adaptador')
    const drive={
      canPublish:async(id,parent)=>id===file && parent===folder,
      download:async(id,parent)=>id===file && parent===folder?document:null,
    }
    const backend=createBackend(config,{drive})
    const aToken=a.slice(cookie.length+1)
    const bToken=b.slice(cookie.length+1)
    const source='https://drive.google.com/file/d/'+file+'/view?usp=sharing'
    const title='Referência Drive Alfa'
    const body={operation:'publish',kind:'documents',source,title}
    let item
    try {
      await assert.rejects(backend.admin(owner.access_token,'cliente-b',body),{status:403})
      await backend.admin(owner.access_token,'cliente-a',body)
      const overview=await backend.client(aToken,'overview')
      item=overview.documents.find(doc=>doc.title===title)
      assert.ok(item)
      assert.ok(!JSON.stringify(item).includes(file))
      assert.deepEqual(await backend.client(aToken,'document',{id:item.id}),document)
      await assert.rejects(backend.client(bToken,'document',{id:item.id}),{status:403})
      next.med_clientes[1].drive=next.med_clientes[0].drive
      await db.query('update public.office_workspace_snapshots set payload=$2 where workspace_id=$1',[office,next])
      await assert.rejects(backend.client(aToken,'document',{id:item.id}),{status:403})
    } finally {
      if(item) await backend.admin(owner.access_token,'cliente-a',{operation:'unpublish',id:item.id})
      await db.query('update public.office_workspace_snapshots set payload=$2 where workspace_id=$1',[office,snapshot])
      await backend.close()
    }
  })
  await t.test('solicitação idempotente, retorno administrativo e permissão em tempo real',async()=>{
    const body={id:randomUUID(),category:'Alteração cadastral',title:'Pedido de homologação',body:'Mensagem sintética'}
    assert.equal((await call('request',{session:b,body})).status,403)
    for(let i=0;i<2;i++)assert.equal((await call('request',{session:a,body})).status,201)
    assert.equal((await adm('status')).val.requests.filter(r=>r.id===body.id).length,1)
    assert.equal((await adm('request-status','cliente-a',{id:body.id,status:'Concluída'})).status,200)
    assert.equal((await call('overview',{session:a})).val.requests.find(r=>r.id===body.id).status,'Concluída')
    assert.equal((await adm('permissions','cliente-a',{permissions:{...flags,documents:false,finance:false}})).status,200)
    const result=await call('overview',{session:a})
    assert.deepEqual(result.val.finance,[])
    assert.deepEqual(result.val.documents,[])
    assert.equal((await call('document',{body:{id:docId},session:a})).status,403)
    assert.equal((await adm('permissions','cliente-a',{permissions:flags})).status,200)
  })
  await t.test('logout, recuperação e revogação invalidam sessões anteriores',async()=>{
    const extra=sessionFrom(await call('login',{body:{document:documents[0],password}}))
    const logout=await call('logout',{body:{},session:extra})
    assert.match(logout.cookie,/Max-Age=0$/)
    assert.equal((await call('overview',{session:extra})).status,401)
    assert.equal((await call('overview',{session:a})).status,200)
    const recover=await adm('recover','cliente-a',{permissions:flags})
    assert.equal(recover.status,200)
    assert.equal((await call('overview',{session:a})).status,401)
    a=sessionFrom(await call('activate',{body:{document:documents[0],claim:recover.val.claim,password:renewed}}))
    assert.equal((await call('login',{body:{document:documents[0],password}})).status,401)
    const second=sessionFrom(await call('login',{body:{document:documents[0],password:renewed}}))
    assert.notEqual(a,second)
    assert.equal((await adm('revoke')).status,200)
    for(const session of [a,second]) assert.equal((await call('overview',{session})).status,401)
    assert.equal((await call('overview',{session:b})).status,200)
  })
  await t.test('suspensão do escritório e bloqueio da identidade do portal no MED',async()=>{
    const result=await db.query("select alias,user_id from med_security.portal_v16_accounts where client_id='cliente-b'")
    const external=await getUser({email:result.rows[0].alias,password})
    assert.equal((await adm('status','cliente-a',{},external)).status,403)
    const rpc=await fetch(config.api+'/rest/v1/rpc/med_portal_v156',{method:'POST',headers:{
      apikey:config.anon,Authorization:'Bearer '+external.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({p_action:'list',p_workspace:office}),
    })
    assert.equal(rpc.status,403)
    const raw=await fetch(config.api+'/rest/v1/office_workspace_snapshots?select=payload',{headers:{
      apikey:config.anon,Authorization:'Bearer '+external.access_token,
    }})
    assert.ok(raw.status===403 || raw.ok && (await raw.json()).length===0)
    await assert.rejects(db.query("insert into public.crm_members(user_id) values($1)",[result.rows[0].user_id]),{code:'42501'})
    await db.query('insert into med_security.platform_pauses values($1,$2)',[office,owner.user.id])
    try {
      assert.equal((await call('overview',{session:b})).status,401)
      assert.equal((await adm('status')).status,403)
    } finally {await db.query('delete from med_security.platform_pauses where workspace_id=$1',[office])}
  })
  await t.test('limitação persistente de tentativas e respostas genéricas',async()=>{
    for(let i=0;i<10;i++)assert.equal((await call('login',{body:{document:'00000000999',password:'incorreta'}})).status,401)
    assert.equal((await call('login',{body:{document:'00000000999',password:'incorreta'}})).status,429)
  })
})
after(()=>db.end())
