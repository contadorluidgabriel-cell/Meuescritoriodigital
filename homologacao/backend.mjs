import {createHash, createHmac, randomBytes} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import pg from 'pg'
import {generatePortalAlias, normalizePortalDocument, passwordIssue, matchesPortalIdentity,
  updatePortalPassword, verifyPortalPassword} from '../supabase/functions/_shared/portal-credentials.mjs'
import {PORTAL_WORKSPACE_ID as office} from '../src/lib/portalScope.js'
import {financePortalDocument} from './finance-portal.mjs'
import {completedCommunicationSource} from '../src/lib/clientCommunication.js'
import {NOTICE_PREFIX,groupKey,noticeMeta,normalizeNotice,noticeDay,noticeStatus,summarizeNotices,eligibleNoticeDirectory,completionNoticeKey} from './notice-center.mjs'
import {eligibleSources, permissionsFor, project, requestCategories, rows, text} from './projection.mjs'
import {pushEndpoint,dispatchPortalPush} from './release/push.mjs'

export const bucket = 'portal-v16-homologacao'
export const cookie = '__Host-med_portal'
export const pdfMaxBytes = 5 * 1024 * 1024
export const ttl = 4 * 60 * 60
const token = () => randomBytes(32).toString('base64url')
const hash = value => createHash('sha256').update(value).digest('hex')
const isToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
const isPdfName = value => /^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,110}\.pdf$/i.test(value || '')
const isUuid = value => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
const documentLimit = 100
const filePrefix = (id) => {
  if (!/^[a-zA-Z0-9_-]{1,200}$/.test(id)) throw bad('Cadastro indisponível para arquivos.')
  return office+'/'+id
}
function pdfName(filename,bytes) {
  if (!/^[^/\\\p{Cc}]{1,160}\.pdf$/iu.test(filename) || !Buffer.isBuffer(bytes) || bytes.length > pdfMaxBytes ||
      !/^%PDF-(?:1\.[0-7]|2\.0)\r?\n/.test(bytes.subarray(0,16).toString('latin1')) ||
      !/%%EOF[\t\r\n ]*$/.test(bytes.subarray(-1024).toString('latin1'))) {
    throw bad('Selecione um PDF válido de até 5 MB.')
  }
  const label=filename.slice(0,-4).normalize('NFD').replace(/\p{M}/gu,'')
    .replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,42)
  return hash(bytes)+'-'+label+'.pdf'
}
const pdfLabel = name => name.replace(/^[a-f0-9]{64}-/,'')
const tbl = name => 'med_security.portal_v16_' + name

export class PortalError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
const denied = () => new PortalError(403, 'Acesso indisponível.')
const bad = message => new PortalError(400, message || 'Confira os dados informados.')
const credentials = () => new PortalError(401, 'Credenciais inválidas ou acesso indisponível.')
const first = async (db, sql, values) => (await db.query(sql, values)).rows[0]
export function authClient(config, key = config.anon) {
  return createClient(config.api, key, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
}

export function createBackend(config,{syntheticDocuments=true}={}) {
  const connection = {connectionString:config.backendDb}
  if (config.databaseCa) {
    const database = new URL(config.backendDb)
    // An SSL parameter in the URL would replace the explicit CA in node-postgres.
    database.searchParams.delete('sslmode')
    connection.connectionString = database.href
    connection.ssl = {ca:config.databaseCa, rejectUnauthorized:true}
  }
  const pool = new pg.Pool({...connection, max:8, connectionTimeoutMillis:4000})
  const service = authClient(config, config.service)
  const transact = async run => {
    const db = await pool.connect()
    try {
      await db.query('begin')
      await db.query("set local lock_timeout = '5s'")
      const value = await run(db)
      await db.query('commit')
      return value
    } catch (error) {
      await db.query('rollback')
      throw error
    } finally { db.release() }
  }
  const audit = (db, id, userId, event) => db.query(
    'insert into '+tbl('events')+'(workspace_id,client_id,actor_user_id,event) values ($1,$2,$3,$4)', [office,id,userId,event])
  const lock = (db, id) => db.query('select pg_advisory_xact_lock(hashtextextended($1,160))', [office+':'+id])
  const account = (db, id) => first(db,'select * from '+tbl('accounts')+' where workspace_id=$1 and client_id=$2', [office,id])
  const sessionsOff = (db,id) => db.query('delete from '+tbl('sessions')+' where workspace_id=$1 and client_id=$2', [office,id])

  async function limit(key, max) {
    const digest = createHmac('sha256',config.limitKey).update(key).digest('hex')
    const result = await first(pool,'insert into '+tbl('attempts')+` as a(attempt_key,window_start,attempts)
      values ($1,now(),1) on conflict (attempt_key) do update
      set attempts=case when a.window_start<=now()-interval '15 minutes' then 1 else least(a.attempts+1,10000) end,
      window_start=case when a.window_start<=now()-interval '15 minutes' then now() else a.window_start end
      returning attempts`, [digest])
    if (result.attempts > max) throw new PortalError(429,'Aguarde alguns minutos e tente novamente.')
  }

  async function workspaceSnapshot(db) {
    return first(db,`select s.payload from public.office_workspace_snapshots s
      join public.office_workspaces w on w.id=s.workspace_id
      join public.office_members m on m.workspace_id=w.id and m.user_id=w.owner_user_id
      where w.id=$1 and m.role='admin' and m.status='active'
      and not exists(select 1 from med_security.platform_pauses p where p.workspace_id=w.id)`, [office])
  }
  async function workspaceData(db,id) {
    const snapshot=await workspaceSnapshot(db)
    const clients = rows(snapshot?.payload?.med_clientes)
    const matches = clients.filter(c => String(c?.id) === id)
    const client = matches.length===1 ? matches[0] : null
    const docFor = c => normalizePortalDocument(c?.documento ?? c?.cnpj ?? c?.cpf)
    const document = docFor(client)
    const eligible = client?.status==='Ativo' && document &&
      ((client.tipo==='PF' && document.length===11) || (client.tipo==='PJ' && document.length===14)) &&
      clients.filter(c => docFor(c)===document).length===1
    return eligible ? {client,document,payload:snapshot.payload} : null
  }

  async function assertOwner(db,bearer) {
    if (!bearer || bearer.length>4096) throw denied()
    const {data:{user},error} = await service.auth.getUser(bearer)
    if (error || !user || user.app_metadata?.portal_only || user.is_anonymous || !user.email_confirmed_at) throw denied()
    // getUser verified the token above. Read its session identifier for live DB revocation.
    const sessionId = JSON.parse(Buffer.from(bearer.split('.')[1],'base64url')).session_id
    if (!isUuid(sessionId)) throw denied()
    const member = await first(db,`select w.id from public.office_workspaces w
      join public.office_members m on m.workspace_id=w.id and m.user_id=w.owner_user_id
      join med_security.portal_v16_owner_sessions s on s.user_id=w.owner_user_id
      where w.id=$1 and w.owner_user_id=$2 and m.role='admin' and m.status='active'
      and s.id=$3 and (s.not_after is null or s.not_after>now())
      and not exists(select 1 from med_security.platform_pauses p where p.workspace_id=w.id)`,[office,user.id,sessionId])
    if (!member) throw denied()
    return user
  }

  async function noticeDirectory(db){
    const snapshot=await workspaceSnapshot(db)
    if(!snapshot)throw denied()
    const accounts=(await db.query('select a.client_id,a.document_key,a.state,a.permissions,p.status as prepared_status,p.document_key as prepared_document,p.permissions as prepared_permissions from '+tbl('accounts')+' a join med_security.portal_password_accounts p using(workspace_id,client_id) where a.workspace_id=$1',[office])).rows
    return eligibleNoticeDirectory(rows(snapshot.payload?.med_clientes),accounts,normalizePortalDocument)
  }
  async function noticeRows(db){
    const result=(await db.query('select id,client_id,source_id,title,body,null::text as document_key from '+tbl('publications')+" where workspace_id=$1 and kind='notices' union all select id,client_id,source_id,title,body,document_key from "+tbl('notice_deliveries')+' where workspace_id=$1 limit 5001',[office])).rows
    if(result.length>5000)throw bad('Limite de histórico atingido. Consulte o suporte.')
    return result
  }
  async function pushNoticeGroup(source){
    if(!config.push)return null
    try{
      const endpoints=await transact(async db=>{
        const allowed=new Map((await noticeDirectory(db)).map(c=>[c.id,c.document]))
        const devices=(await db.query('select d.endpoint,d.client_id,d.document_key,n.source_id,n.title,n.body from '+tbl('push_devices')+' d join '+tbl('accounts')+' a using(workspace_id,client_id) join '+tbl('notice_deliveries')+' n on n.workspace_id=d.workspace_id and n.client_id=d.client_id and n.document_key=d.document_key join med_security.portal_v16_auth_users u on u.id=a.user_id where d.workspace_id=$1 and n.source_id=$2 and d.expires_at>now() and a.state=\'active\' and a.user_id=d.user_id and a.document_key=d.document_key and u.email=a.alias and u.raw_app_meta_data->\'portal_only\'=\'true\'::jsonb and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())',[office,source])).rows
        return devices.filter(d=>allowed.get(d.client_id)===d.document_key&&noticeStatus(noticeMeta(d),noticeDay())==='published'&&pushEndpoint(d.endpoint)).map(d=>d.endpoint)
      })
      const {expired,...stats}=await dispatchPortalPush(config.push,endpoints)
      if(expired.length)await pool.query('delete from '+tbl('push_devices')+' where workspace_id=$1 and endpoint=any($2::text[])',[office,expired])
      return stats
    }catch{return {unavailable:true}}
  }
  async function noticeAdmin(bearer,body){
    let pushGroup=null
    const result=await transact(async db=>{
      const owner=await assertOwner(db,bearer)
      await lock(db,'notice-center-v1')
      const today=noticeDay(),op=body.operation
      if(op==='notice-list')return {clients:(await noticeDirectory(db)).map(({document,...c})=>c),notices:summarizeNotices(await noticeRows(db),today)}
      if(op==='notice-create'){
        const value=normalizeNotice(body.notice,today),ids=Array.isArray(body.recipients)?[...new Set(body.recipients)]:[]
        if(!value||!isUuid(body.group)||!ids.length||ids.length>250||ids.some(id=>typeof id!=='string'||!id||id.length>200))throw bad('Revise o comunicado e selecione até 250 destinatários.')
        for(const id of ids.sort())await lock(db,id)
        const allowed=new Map((await noticeDirectory(db)).map(c=>[c.id,c.document]))
        if(ids.some(id=>!allowed.has(id)))throw bad('Os destinatários mudaram. Atualize a seleção.')
        let source=NOTICE_PREFIX+body.group
        if(body.completion!==undefined){
          const work=body.completion,id=ids[0]
          if(ids.length!==1||!work||typeof work.id!=='string'||value.meta.state!=='published'||value.meta.start!==today)throw bad('Revise a conclusão e o destinatário.')
          const data=await workspaceData(db,id)
          if(!data||data.document!==allowed.get(id)||!completedCommunicationSource(data.payload,id,work.kind,work.id))throw bad('A conclusão ainda não está confirmada na nuvem ou o vínculo não permite este aviso. Confira e sincronize o MED.')
          source=completionNoticeKey(office,id,data.document,work.kind,work.id)
        }
        const existing=await noticeRows(db)
        const duplicate=existing.filter(r=>r.source_id===source)
        if(duplicate.length){
          if(body.completion!==undefined&&duplicate.length===1&&duplicate[0].client_id===ids[0]&&duplicate[0].document_key===allowed.get(ids[0]))return {recipients:1,alreadySent:true}
          throw bad('Comunicado já registrado. Atualize a lista.')
        }
        if(existing.length+ids.length>5000||ids.some(id=>existing.filter(r=>r.client_id===id).length>=200))throw bad('Limite de comunicados atingido.')
        for(const id of ids){
          await db.query('insert into '+tbl('notice_deliveries')+'(workspace_id,client_id,document_key,source_id,title,body) values($1,$2,$3,$4,$5,$6)',[office,id,allowed.get(id),source,value.title,JSON.stringify(value.meta)])
          if(value.meta.state==='published')await audit(db,id,owner.id,'publish')
        }
        if(value.meta.state==='published'&&noticeStatus(value.meta,today)==='published')pushGroup=source
        return {recipients:ids.length}
      }
      if(!['notice-publish','notice-archive'].includes(op)||!groupKey(body.id))throw bad()
      const group=(await noticeRows(db)).filter(r=>r.source_id===body.id)
      if(!group.length)throw denied()
      for(const id of [...new Set(group.map(r=>r.client_id))].sort())await lock(db,id)
      const current=(await db.query('select id,client_id,document_key,source_id,title,body from '+tbl('notice_deliveries')+' where workspace_id=$1 and source_id=$2',[office,body.id])).rows
      if(!current.length)throw denied()
      for(const r of current){
        const m=noticeMeta(r);if(!m||op==='notice-publish'&&(m.state!=='draft'||m.end&&m.end<today)||op==='notice-archive'&&m.state==='archived')throw bad('Situação do comunicado não permite esta operação.')
      }
      if(op==='notice-publish'){
        const allowed=new Map((await noticeDirectory(db)).map(c=>[c.id,c.document]))
        if(current.some(r=>allowed.get(r.client_id)!==r.document_key))throw bad('Os destinatários mudaram. Reutilize o rascunho com uma nova seleção.')
      }
      for(const r of current){
        const m=noticeMeta(r);m.state=op==='notice-publish'?'published':'archived'
        await db.query('update '+tbl('notice_deliveries')+' set body=$4 where workspace_id=$1 and client_id=$2 and id=$3',[office,r.client_id,r.id,JSON.stringify(m)])
        await audit(db,r.client_id,owner.id,op==='notice-publish'?'publish':'unpublish')
      }
      if(op==='notice-publish')pushGroup=body.id
      return {recipients:current.length}
    })
    if(pushGroup&&config.push)result.push=await pushNoticeGroup(pushGroup)
    return result
  }
  function admin(bearer,id,body) {
    if (!id || id.length>200) throw bad()
    return transact(async db => {
      await lock(db,id)
      const owner = await assertOwner(db,bearer)
      const current = await account(db,id)
      const data = await workspaceData(db,id)
      const op = body.operation
      if (op==='status') {
        const publications = current ? [...await listPublications(db,id),...await listNoticeDeliveries(db,id,current.document_key)] : []
        const requests = current ? await listRequests(db,id) : []
        const sources = data ? eligibleSources(data.payload,id) : {services:[],agenda:[]}
        const documents = syntheticDocuments && data && /^[a-zA-Z0-9_-]{1,200}$/.test(id)
          ? await service.storage.from(bucket).list(filePrefix(id),{limit:documentLimit}) : null
        return {eligible:!!data, state:current?.state || 'none', permissions:permissionsFor(current?.permissions),
          publications, requests, sources:{services:sources.services.map(s=>({id:String(s.id),label:text(s.tipo || s.titulo)||'Serviço'})),
            agenda:sources.agenda.map(s=>({id:s.id,label:s.internalLabel})),
            documents:rows(documents?.data).filter(d=>d.id).map(d=>({id:d.name,label:pdfLabel(d.name)}))}}
      }
      if (op==='revoke') {
        if (!current) throw denied()
        await db.query('update '+tbl('accounts')+" set state='revoked',claim_hash=null,claim_until=null where workspace_id=$1 and client_id=$2",[office,id])
        await db.query("update med_security.portal_password_accounts set status='revoked',updated_at=now() where workspace_id=$1 and client_id=$2",[office,id])
        await sessionsOff(db,id)
        await audit(db,id,owner.id,op)
        return {}
      }
      if (!data) throw bad('Cliente inativo, documento ausente ou duplicado.')
      if (op==='issue' || op==='recover') {
        // A reused MED identifier must not inherit old publications, sessions or auth identity.
        if(current&&current.document_key!==data.document)throw new PortalError(409,'O documento deste vínculo foi alterado. Revise o cadastro com o escritório; não reutilize o acesso anterior.')
        if (op==='issue' && current?.state==='active') throw bad('Use a recuperação do acesso ativo.')
        if (op==='recover' && current?.state!=='active') throw bad('Este vínculo precisa de um novo primeiro acesso.')
        const flags = permissionsFor(body.permissions)
        const claim = token()
        await db.query(`insert into med_security.portal_office_links(workspace_id) values ($1) on conflict do nothing`,[office])
        await db.query(`insert into med_security.portal_password_accounts(workspace_id,client_id,document_key,status,permissions)
          values ($1,$2,$3,'prepared',$4) on conflict(workspace_id,client_id) do update
          set document_key=excluded.document_key,status='prepared',permissions=excluded.permissions,updated_at=now()`,[office,id,data.document,flags])
        await db.query('insert into '+tbl('accounts')+`(workspace_id,client_id,alias,document_key,permissions,state,claim_hash,claim_until)
          values ($1,$2,$3,$4,$5,'pending',$6,now()+interval '30 minutes') on conflict(workspace_id,client_id)
          do update set document_key=excluded.document_key,permissions=excluded.permissions,state='pending',
          claim_hash=excluded.claim_hash,claim_until=excluded.claim_until`,[office,id,current?.alias || generatePortalAlias(),data.document,flags,hash(claim)])
        await sessionsOff(db,id)
        await audit(db,id,owner.id,op)
        return {claim}
      }
      if (!current || current.state==='revoked' || current.document_key!==data.document) throw denied()
      if (op==='permissions') {
        const flags = permissionsFor(body.permissions)
        await db.query('update '+tbl('accounts')+' set permissions=$3 where workspace_id=$1 and client_id=$2',[office,id,flags])
        await db.query('update med_security.portal_password_accounts set permissions=$3,updated_at=now() where workspace_id=$1 and client_id=$2',[office,id,flags])
      } else if (op==='publish') {
        const kind=body.kind, title=text(body.title), source=text(body.source,200)
        const sources = eligibleSources(data.payload,id)
        const owned = kind==='services' || kind==='agenda' ? sources[kind].some(item=>String(item.id)===source) : false
        let sourceId = source
        if (kind==='documents') {
          if (!syntheticDocuments) throw denied()
          if (!isPdfName(source)) throw bad('Selecione um PDF deste cliente.')
          const listed = await service.storage.from(bucket).list(filePrefix(id),{search:source,limit:documentLimit})
          if (listed.error || !listed.data.some(file=>file.id && file.name===source)) throw denied()
        } else if (kind==='notices') {
          sourceId = crypto.randomUUID()
        } else if (!owned) throw denied()
        if (!title) throw bad('Informe o título da publicação.')
        let publicationBody=text(body.body,1500)
        if(kind==='notices'){
          if(current.permissions?.notices!==true)throw denied()
          if(!publicationBody)throw bad('Informe uma mensagem válida.')
          const count=(await db.query('select count(*)::int as count from '+tbl('notice_deliveries')+' where workspace_id=$1 and client_id=$2',[office,id])).rows[0].count
          if(count>=200)throw bad('Limite de comunicados atingido.')
          const value=normalizeNotice({title,message:publicationBody,department:'Geral',action:'',state:'published'},noticeDay())
          if(!value)throw bad('Informe uma mensagem válida.')
          sourceId=NOTICE_PREFIX+sourceId;publicationBody=JSON.stringify(value.meta)
          await db.query('insert into '+tbl('notice_deliveries')+'(workspace_id,client_id,document_key,source_id,title,body) values($1,$2,$3,$4,$5,$6)',[office,id,data.document,sourceId,title,publicationBody])
          await audit(db,id,owner.id,'publish');return {}
        }
        await db.query('insert into '+tbl('publications')+`(workspace_id,client_id,kind,source_id,title,body)
          values($1,$2,$3,$4,$5,$6) on conflict(workspace_id,client_id,kind,source_id) do update set title=excluded.title,body=excluded.body`,
          [office,id,kind,sourceId,title,publicationBody])
      } else if (op==='unpublish' && isUuid(body.id)) {
        const pub=await first(db,'select id,kind,source_id,title,body from '+tbl('publications')+' where workspace_id=$1 and client_id=$2 and id=$3',[office,id,body.id])
        if(pub?.kind==='notices'&&groupKey(pub.source_id)||await first(db,'select id from '+tbl('notice_deliveries')+' where workspace_id=$1 and client_id=$2 and id=$3',[office,id,body.id]))throw bad('Gerencie este comunicado pela Central de Comunicados.')
        await db.query('delete from '+tbl('publications')+' where workspace_id=$1 and client_id=$2 and id=$3',[office,id,body.id])
      } else if (op==='request-status' && isUuid(body.id) && ['Pendente','Em andamento','Concluída','Cancelada'].includes(body.status)) {
        await db.query('update '+tbl('requests')+' set status=$4 where workspace_id=$1 and client_id=$2 and id=$3',[office,id,body.id,body.status])
      } else throw bad()
      await audit(db,id,owner.id,op)
      return {}
    })
  }

  function uploadDocument(bearer,id,filename,readPdf) {
    if (!syntheticDocuments) throw denied()
    const prefix=filePrefix(id)
    return transact(async db => {
      await lock(db,id)
      const owner=await assertOwner(db,bearer)
      const current=await account(db,id)
      const data=await workspaceData(db,id)
      if (!current || current.state==='revoked' || !data || data.document!==current.document_key) throw denied()
      const bytes=await readPdf()
      const name=pdfName(filename,bytes)
      const files=service.storage.from(bucket)
      const result=await files.list(prefix,{limit:documentLimit})
      if (result.error) throw new PortalError(503,'Arquivos temporariamente indisponíveis.')
      if (!result.data.some(file=>file.id && file.name===name)) {
        if (result.data.length>=documentLimit) throw bad('Este cadastro atingiu o limite de arquivos na homologação.')
        const uploaded=await files.upload(prefix+'/'+name,bytes,{contentType:'application/pdf',upsert:false})
        if (uploaded.error) throw new PortalError(503,'Não foi possível guardar o arquivo.')
      }
      await audit(db,id,owner.id,'document-upload')
      return {source:name}
    })
  }
  const listPublications = (db,id) => db.query('(select id,kind,source_id,title,body from '+tbl('publications')+" where workspace_id=$1 and client_id=$2 and kind<>'notices' order by title,id limit 250) union all (select id,kind,source_id,title,body from "+tbl('publications')+" where workspace_id=$1 and client_id=$2 and kind='notices' order by title,id limit 200)",[office,id]).then(r=>r.rows)
  const listNoticeDeliveries=(db,id,document)=>db.query("select id,'notices' as kind,source_id,title,body from "+tbl('notice_deliveries')+' where workspace_id=$1 and client_id=$2 and document_key=$3 order by created_at desc,id limit 200',[office,id,document]).then(r=>r.rows)
  const listRequests = (db,id) => db.query('select id,category,title,body,status,created_at from '+tbl('requests')+
    ' where workspace_id=$1 and client_id=$2 order by created_at desc,id limit 100',[office,id]).then(r=>r.rows)

  async function authenticate(mode,body,network) {
    const doc = normalizePortalDocument(body.document)
    await limit('ip:'+network,80)
    await limit('document:'+(doc || '<invalid>'),10)
    if (!doc) throw credentials()
    if (mode==='activate' && passwordIssue(body.password,doc)) throw bad(passwordIssue(body.password,doc))
    const key = await first(pool,'select client_id from '+tbl('accounts')+
      " where workspace_id=$1 and document_key=$2 and state<>'revoked'",[office,doc])
    if (!key) throw credentials()
    return transact(async db => {
      const id = key.client_id
      await lock(db,id)
      const current = await account(db,id)
      const data = await workspaceData(db,id)
      if (!current || current.document_key!==doc || data?.document!==doc) throw credentials()
      const binding = {userId:current.user_id,alias:current.alias,document:doc}
      if (mode==='activate') {
        if (current.state!=='pending' || !isToken(body.claim) || current.claim_hash!==hash(body.claim) ||
            !(new Date(current.claim_until).getTime()>Date.now())) throw credentials()
        if (binding.userId) {
          await updatePortalPassword(service.auth.admin,binding,body.password)
        } else {
          // A previously persisted alias lets a retry reconcile a provider creation that succeeded
          // before the database commit. The marker is set only through the Auth Admin API.
          const marker = hash(office+':'+id+':'+current.alias)
          const orphan = await first(db,'select id from med_security.portal_v16_auth_users where email=$1 and raw_app_meta_data->>\'portal_binding\'=$2',[current.alias,marker])
          if (orphan) {
            binding.userId = orphan.id
            await updatePortalPassword(service.auth.admin,binding,body.password)
          } else {
            const result = await service.auth.admin.createUser({
              email:current.alias,password:body.password,email_confirm:true,app_metadata:{portal_only:true,portal_binding:marker},
            })
            binding.userId = result.data?.user?.id
            if (result.error || !matchesPortalIdentity(result.data?.user,binding)) throw credentials()
          }
        }
        await db.query('update '+tbl('accounts')+" set user_id=$3,state='active',claim_hash=null,claim_until=null where workspace_id=$1 and client_id=$2",
          [office,id,binding.userId])
        await audit(db,id,binding.userId,'activate')
      } else {
        if (current.state!=='active') throw credentials()
        try { await verifyPortalPassword(authClient(config).auth,binding,body.password) }
        catch { throw credentials() }
      }
      const session = token()
      await db.query('delete from '+tbl('sessions')+' where workspace_id=$1 and client_id=$2 and until_at<=now()',[office,id])
      await db.query('insert into '+tbl('sessions')+" values($1,$2,$3,now()+interval '4 hours')",[hash(session),office,id])
      return session
    })
  }

  async function asClient(session,run) {
    if (!isToken(session)) throw credentials()
    return transact(async db => {
      const key = await first(db,'select client_id from '+tbl('sessions')+' where token_hash=$1 and workspace_id=$2',[hash(session),office])
      if (!key) throw credentials()
      const id=key.client_id
      await lock(db,id)
      const current = await first(db,'select a.*,p.permissions as prepared_permissions from '+tbl('accounts')+' a join '+tbl('sessions')+` s
        using (workspace_id,client_id) join med_security.portal_v16_auth_users u on u.id=a.user_id
        join med_security.portal_password_accounts p on p.workspace_id=a.workspace_id and p.client_id=a.client_id
        where s.token_hash=$1 and a.workspace_id=$2 and a.client_id=$3 and s.until_at>now()
        and a.state='active' and p.status='prepared' and p.document_key=a.document_key
        and u.email=a.alias and u.raw_app_meta_data->'portal_only'='true'::jsonb
        and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
        and (u.banned_until is null or u.banned_until<now())`,[hash(session),office,id])
      const data = current && await workspaceData(db,id)
      if (!current || data?.document!==current.document_key) throw credentials()
      // Existing owner draft permissions can additionally revoke the original four modules.
      const flags=permissionsFor(current.permissions)
      for(const module of ['finance','services','documents','notices']){
        flags[module]=flags[module] && current.prepared_permissions?.[module]===true
      }
      return run(db,{...current,permissions:flags},data)
    })
  }

  function client(session,operation,body={}) {
    return asClient(session,async(db,current,data)=>{
      const id=current.client_id
      if (operation==='overview') {
        const publications=(await listPublications(db,id)).filter(publication =>
          publication.kind!=='documents' || !publication.source_id.startsWith('drive:'))
        if(current.permissions.notices===true)publications.push(...await listNoticeDeliveries(db,id,data.document))
        const requests=current.permissions.requests===true ? await listRequests(db,id) : []
        return {...project(current,data,publications,requests),pushAvailable:!!config.push&&current.permissions.notices===true}
      }
      if(['push-config','push-enable','push-disable'].includes(operation)){
        if(!config.push)return {available:false}
        const endpoint=pushEndpoint(body.endpoint)
        if(operation==='push-disable'){
          if(!endpoint)throw bad('Dispositivo inválido.')
          await db.query('delete from '+tbl('push_devices')+' where workspace_id=$1 and client_id=$2 and user_id=$3 and endpoint=$4',[office,id,current.user_id,endpoint])
          return {available:true,enabled:false}
        }
        if(current.permissions.notices!==true)return {available:false}
        const existing=endpoint&&await first(db,'select endpoint,expires_at from '+tbl('push_devices')+' where workspace_id=$1 and client_id=$2 and user_id=$3 and document_key=$4 and endpoint=$5',[office,id,current.user_id,data.document,endpoint])
        if(operation==='push-config')return {available:true,publicKey:config.push.publicKey,enabled:!!existing&&new Date(existing.expires_at).getTime()>Date.now()}
        if(!endpoint)throw bad('Dispositivo inválido.')
        await db.query('delete from '+tbl('push_devices')+' where workspace_id=$1 and client_id=$2 and expires_at<=now()',[office,id])
        const count=await first(db,'select count(*)::int as count from '+tbl('push_devices')+' where workspace_id=$1 and client_id=$2',[office,id])
        if(!existing&&count.count>=5)throw bad('Limite de cinco dispositivos atingido. Desative um dispositivo anterior.')
        const saved=await db.query('insert into '+tbl('push_devices')+" as d(endpoint,workspace_id,client_id,document_key,user_id,expires_at) values($1,$2,$3,$4,$5,now()+interval '90 days') on conflict(endpoint) do update set expires_at=excluded.expires_at where d.workspace_id=excluded.workspace_id and d.client_id=excluded.client_id and d.document_key=excluded.document_key and d.user_id=excluded.user_id returning endpoint",[endpoint,office,id,data.document,current.user_id])
        if(!saved.rowCount)throw bad('Este dispositivo está vinculado a outro acesso. Desative a assinatura do navegador e tente novamente.')
        return {available:true,enabled:true}
      }
      if(operation==='notice-read'){
        if(current.permissions.notices!==true||!isUuid(body.id))throw denied()
        const pub=await first(db,'select id,source_id,title,body from '+tbl('notice_deliveries')+' where workspace_id=$1 and client_id=$2 and id=$3 and document_key=$4',[office,id,body.id,data.document])
        const m=pub&&noticeMeta(pub)
        if(!m||m.legacy||noticeStatus(m,noticeDay())!=='published')throw denied()
        if(!m.readAt){m.readAt=new Date().toISOString();await db.query('update '+tbl('notice_deliveries')+' set body=$4 where workspace_id=$1 and client_id=$2 and id=$3 and document_key=$5',[office,id,body.id,JSON.stringify(m),data.document])}
        return {readAt:m.readAt}
      }
      if (operation==='finance-document') {
        const pdf=financePortalDocument(current,data,body,new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem'}).format(new Date()))
        if(!pdf)throw denied()
        return pdf
      }
      if (operation==='request' && current.permissions.requests===true) {
        const title=text(body.title),message=text(body.body,1500)
        if (!isUuid(body.id) || !requestCategories.includes(body.category) || !title || !message) throw bad()
        await db.query('insert into '+tbl('requests')+`(id,workspace_id,client_id,category,title,body)
          values($1,$2,$3,$4,$5,$6) on conflict(id) do nothing`,[body.id,office,id,body.category,title,message])
        return {}
      }
      if (syntheticDocuments && operation==='document' && current.permissions.documents===true && isUuid(body.id)) {
        const pub=await first(db,'select source_id from '+tbl('publications')+
          " where workspace_id=$1 and client_id=$2 and id=$3 and kind='documents'",[office,id,body.id])
        if (!isPdfName(pub?.source_id)) throw denied()
        const result=await service.storage.from(bucket).download(filePrefix(id)+'/'+pub.source_id)
        if (result.error || result.data.size>pdfMaxBytes) throw denied()
        return Buffer.from(await result.data.arrayBuffer())
      }
      throw denied()
    })
  }

  async function logout(session,body={}) {
    if (!isToken(session)) return
    await transact(async db=>{
      const key = await first(db,'select client_id from '+tbl('sessions')+' where token_hash=$1 and workspace_id=$2',[hash(session),office])
      if (!key) return
      await lock(db,key.client_id)
      await db.query('delete from '+tbl('sessions')+' where token_hash=$1 and workspace_id=$2',[hash(session),office])
      const endpoint=pushEndpoint(body.endpoint)
      if(endpoint){
        // Cleanup is optional: an absent push migration must never prevent session revocation.
        await db.query('savepoint portal_push_logout')
        try{await db.query('delete from '+tbl('push_devices')+' where workspace_id=$1 and client_id=$2 and endpoint=$3',[office,key.client_id,endpoint])}
        catch{await db.query('rollback to savepoint portal_push_logout')}
        await db.query('release savepoint portal_push_logout')
      }
    })
  }

  return {admin,noticeAdmin,uploadDocument,authenticate,client,logout,owner:bearer=>transact(db=>assertOwner(db,bearer)).then(user=>({id:user.id})),close:()=>pool.end()}
}
