import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import pg from 'pg'
import {configPath} from './config.mjs'
import {authClient,bucket} from './backend.mjs'
import {PORTAL_WORKSPACE_ID as office} from '../src/lib/portalScope.js'

if (existsSync(configPath)) throw Error('Esta homologação já tem configuração. Preserve o ambiente existente.')
const status=JSON.parse(readFileSync(new URL('.env.stack-status',import.meta.url),'utf8'))
for (const url of [status.API_URL,status.DB_URL]) {
  if (!['127.0.0.1','localhost'].includes(new URL(url).hostname)) throw Error('Use somente Supabase local.')
}
const config={api:status.API_URL,db:status.DB_URL,anon:status.ANON_KEY,service:status.SERVICE_ROLE_KEY,origin:'http://localhost:3000',limitKey:randomBytes(32).toString('hex')}
const backendPassword=randomBytes(32).toString('hex')
const backendDb=new URL(config.db)
backendDb.username='med_portal_local'
backendDb.password=backendPassword
config.backendDb=backendDb.href
const db=new pg.Client({connectionString:config.db})
await db.connect()
const service=authClient(config,config.service)
const syntheticOffice='c8c19295-a21c-4c8d-a3ed-a16319d275f3'
const assets=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const users=Object.fromEntries(['owner','other','collaborator'].map(role=>[role,{email:role+'-'+randomUUID()+'@med-test.example.org',password:randomBytes(24).toString('base64url')}]))
const clients=[
  {id:'cliente-a',tipo:'PF',nome:'Cliente Alfa (sintético)',documento:'000.000.000-01',status:'Ativo'},
  {id:'cliente-b',tipo:'PJ',razao:'Cliente Beta (sintético)',documento:'AA.000.000/0001-00',status:'Ativo'},
]
const payload={
  med_clientes:clients,
  med_financeiro:[
    {id:'a-fin',clienteId:'cliente-a',origem:'recorrente',status:'Pendente',competencia:'2026-12',vencimento:'2026-12-21',valor:800,pagamentos:[{data:'2026-12-01',valorRecebido:100,desconto:50,acrescimo:20}]},
    {id:'b-fin',clienteId:'cliente-b',status:'Pendente',competencia:'2026-12',vencimento:'2026-12-22',valor:1700},
    {id:'hidden-charge',clienteId:'cliente-a',entityType:'partner',status:'Pendente',valor:9999},
  ],
  med_processos:[
    {id:'a-service',clientId:'cliente-a',tipo:'Serviço Alfa',status:'Em andamento',notas:'Interno Alfa'},
    {id:'b-service',clientId:'cliente-b',tipo:'Serviço Beta',status:'Em andamento',notas:'Interno Beta'},
  ],
  med_obrigacoes:[
    {id:'a-obligation',nome:'Obrigação Alfa',clientes:[{clienteId:'cliente-a',vencimento:'2026-12-23',status:'Pendente'}]},
    {id:'b-obligation',nome:'Obrigação Beta',clientes:[{clienteId:'cliente-b',vencimento:'2026-12-24',status:'Pendente'}]},
  ],
}
function syntheticPdf() {
  const stream='BT /F1 18 Tf 40 110 Td (Comprovante sintetico - homologacao MED) Tj ET'
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream']
  let pdf='%PDF-1.4\n'
  const offsets=['0000000000 65535 f ']
  for(const [index,object] of objects.entries()){
    offsets.push(String(pdf.length).padStart(10,'0')+' 00000 n ')
    pdf+=(index+1)+' 0 obj\n'+object+'\nendobj\n'
  }
  const xref=pdf.length
  pdf+='xref\n0 '+offsets.length+'\n'+offsets.join('\n')+'\ntrailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  return Buffer.from(pdf)
}
let bucketCreated=false
try {
  const published=await db.query("select to_regclass('public.office_workspaces') is not null as existing")
  if (published.rows[0].existing) throw Error('Use uma instância vazia e dedicada à homologação.')
  const storage=await db.query("select to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null as ready")
  if(!storage.rows[0].ready) throw Error('Storage local ainda está inicializando.')
  await db.query('grant select,insert,update,delete on storage.buckets,storage.objects to service_role')
  for (const user of Object.values(users)) {
    const result=await service.auth.admin.createUser({...user,email_confirm:true})
    if(result.error) throw Error('Falha ao criar identidade sintética: '+result.error.message)
    user.id=result.data.user.id
  }
  const baseline=assets('supabase/migrations/20260901163000_workspace_multiuser_base.sql').split('insert into public.office_workspaces')[0]
  await db.query('begin')
  await db.query(baseline)
  await db.query(`create schema med_security;
    revoke all on schema med_security from public,anon,authenticated;
    grant usage on schema med_security to authenticated;
    create table med_security.platform_pauses(workspace_id uuid primary key references public.office_workspaces(id), member_id uuid not null);
    alter table med_security.platform_pauses enable row level security;
    create table public.crm_members(user_id uuid references auth.users(id));
    alter table public.crm_members enable row level security;`)
  for (const path of ['portal/security-v155-foundation.sql','portal/security-v156-exclusive.sql','portal/security-v1561-owner.sql','homologacao/schema.sql','homologacao/document-upload.sql','homologacao/release/runtime-views.sql']) {
    await db.query(assets(path))
  }
  // Dedicated localhost-only role reads the same scoped Auth views as release.
  await db.query(`create role med_portal_local login password '${backendPassword}';
    grant usage on schema public,med_security to med_portal_local;
    grant select on med_security.portal_v16_auth_users,med_security.portal_v16_owner_sessions to med_portal_local;
    grant select on public.office_workspaces,public.office_members,public.office_workspace_snapshots,med_security.platform_pauses to med_portal_local;
    grant select,insert on med_security.portal_office_links to med_portal_local;
    grant select,insert,update on med_security.portal_password_accounts to med_portal_local;
    grant select,insert,update on med_security.portal_v16_accounts, med_security.portal_v16_requests to med_portal_local;
    grant select,insert,update,delete on med_security.portal_v16_sessions,med_security.portal_v16_attempts,med_security.portal_v16_publications to med_portal_local;
    grant insert on med_security.portal_v16_events to med_portal_local;`)
  await db.query(assets('homologacao/release/notice-deliveries-v1657.sql').replaceAll('med_portal_runtime','med_portal_local'))
  await db.query(assets('homologacao/release/consolidation-v1660.sql'))
  const tables=['public.office_workspaces','public.office_members','public.office_workspace_snapshots','med_security.platform_pauses',
    'med_security.portal_office_links','med_security.portal_password_accounts','med_security.portal_v16_accounts','med_security.portal_v16_requests',
    'med_security.portal_v16_sessions','med_security.portal_v16_publications']
  for(const table of tables) {
    const id=table==='public.office_workspaces'?'id':'workspace_id'
    await db.query(`create policy homolog_scope on ${table} to med_portal_local using (${id}='${office}') with check (${id}='${office}')`)
  }
  await db.query(`create policy homolog_events on med_security.portal_v16_events for insert to med_portal_local with check (workspace_id='${office}');
    create policy homolog_rate on med_security.portal_v16_attempts to med_portal_local using (true) with check (true);`)
  for (const [workspace,user,key] of [[office,users.owner,'Escritório Contador Luid Gabriel (homologação)'],[syntheticOffice,users.other,'Outro escritório (homologação)']]) {
    await db.query('insert into public.office_workspaces(id,owner_user_id,name) values($1,$2,$3)',[workspace,user.id,key])
    await db.query("insert into public.office_members(workspace_id,user_id,email,role,status) values($1,$2,$3,'admin','active')",[workspace,user.id,user.email])
    await db.query('insert into public.office_workspace_snapshots(workspace_id,payload) values($1,$2)',[workspace,workspace===office?payload:{med_clientes:clients}])
  }
  const collaborator=users.collaborator
  await db.query("insert into public.office_members(workspace_id,user_id,email,role,status) values($1,$2,$3,'collaborator','active')",[office,collaborator.id,collaborator.email])
  const created=await service.storage.createBucket(bucket,{public:false,allowedMimeTypes:['application/pdf'],fileSizeLimit:5*1024*1024})
  if(created.error) throw Error('Falha ao criar bucket privado: '+created.error.message)
  bucketCreated=true
  for(const client of clients) {
    const content=syntheticPdf()
    const uploaded=await service.storage.from(bucket).upload(office+'/'+client.id+'/comprovante.pdf',content,{contentType:'application/pdf'})
    if(uploaded.error) throw Error('Falha ao preparar PDF privado: '+uploaded.error.message)
  }
  await db.query("notify pgrst, 'reload schema'")
  await db.query('commit')
  writeFileSync(configPath,JSON.stringify({...config,users,clients,syntheticOffice},null,2),{mode:0o600,flag:'wx'})
  console.log('Banco, Auth e Storage locais preparados com dados sintéticos.')
} catch(error) {
  await db.query('rollback')
  if(bucketCreated) {
    await service.storage.emptyBucket(bucket)
    await service.storage.deleteBucket(bucket)
  }
  for(const user of Object.values(users)) if(user.id)await service.auth.admin.deleteUser(user.id)
  throw error
} finally {
  await db.end()
}
