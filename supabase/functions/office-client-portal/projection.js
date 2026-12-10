// Allowlist only. Never return a workspace snapshot or spread source records into the response.
const rows=v=>Array.isArray(v)?v:[]
const txt=(v,max=250)=>typeof v==='string'?v.trim().slice(0,max):''
const money=v=>Number.isFinite(Number(v))?Math.max(0,Math.round(Number(v)*100)/100):0
const iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:''
const same=(a,b)=>String(a??'')===String(b??'')
const kind=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const cancelled=v=>kind(v)==='cancelado'||kind(v)==='cancelada'
const complete=v=>['concluido','concluida','nao se aplica'].includes(kind(v))
export const portalSections=['finance','services','documents','notices']
export function normalizePermissions(value={}){return Object.fromEntries(portalSections.map(k=>[k,value?.[k]===true]))}
export function canReadPortal(grant,user,client,enabled=false){
 return enabled===true&&grant?.status==='active'&&Boolean(user?.id)&&same(grant.user_id,user.id)&&Boolean(user.email_confirmed_at)&&txt(grant.email).toLowerCase()===txt(user.email).toLowerCase()&&user.app_metadata?.portal_only===true&&Boolean(client?.id)&&same(grant.client_id,client.id)&&client.status==='Ativo'
}
export function publicDriveUrl(raw){try{const u=new URL(raw);return u.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(u.hostname)&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function portalProjection({client={},grant={},charges=[],processes=[],publications=[]}={}){
 const permissions=normalizePermissions(grant.permissions),clientId=String(client.id||'')
 const owns=r=>Boolean(clientId)&&same(r.clienteId??r.clientId,clientId)
 const finance=permissions.finance?rows(charges).filter(owns).map(c=>{
  const total=money(c.valor),payments=rows(c.pagamentos).map(p=>({data:iso(p.data||p.recebidoEm),valor:money(p.valorRecebido??p.valor),desconto:money(p.desconto),acrescimo:money(p.acrescimo)}))
  if(!payments.length&&kind(c.status)==='recebido')payments.push({data:iso(c.recebidoEm||c.vencimento),valor:total,desconto:0,acrescimo:0})
  const cash=money(payments.reduce((s,p)=>s+p.valor,0)),applied=money(payments.reduce((s,p)=>s+p.valor+p.desconto-p.acrescimo,0)),balance=cancelled(c.status)?0:money(total-applied)
  return {id:txt(c.id),description:'Cobrança de serviços',competence:txt(c.competencia,7),due:iso(c.vencimento),total,cash,balance,status:cancelled(c.status)?'Cancelado':balance===0?'Quitado':cash>0?'Parcial':'Pendente',payments:payments.map(p=>({date:p.data,value:p.valor}))}
 }):[]
 // Explicit publication is mandatory: internal process names, protocols, dates, stages and notes are not exposed.
 const approved=rows(publications).filter(p=>Boolean(clientId)&&same(p.client_id,clientId)&&p.published===true)
 const services=permissions.services?approved.filter(p=>p.kind==='service').flatMap(p=>{
  const process=rows(processes).find(r=>same(r.id,p.source_id)&&same(r.clientId,clientId));if(!process)return []
  const steps=rows(process.etapas).filter(s=>s.ativa!==false),done=steps.filter(s=>complete(s.status)).length
  return [{id:txt(p.id),title:txt(p.title),description:txt(p.body,1500),status:cancelled(process.status)?'Cancelado':complete(process.status)?'Concluído':'Em andamento',progress:steps.length?Math.round(done*100/steps.length):null}]
 }):[]
 const documents=permissions.documents?approved.filter(p=>p.kind==='document').flatMap(p=>{const url=publicDriveUrl(p.url);return url?[{id:txt(p.id),title:txt(p.title),url}]:[]}):[]
 const notices=permissions.notices?approved.filter(p=>p.kind==='notice').map(p=>({id:txt(p.id),title:txt(p.title),body:txt(p.body,2000)})):[]
 return {client:{name:txt(client.razao||client.nome||client.fantasia)||'Cliente'},permissions,finance,services,documents,notices}
}
