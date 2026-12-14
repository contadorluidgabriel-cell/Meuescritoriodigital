const pushResultText=p=>!p?'':p.unavailable?' · Push indisponível; o aviso permanece no Portal.':p.attempted||p.skipped?' · Push: '+p.accepted+' aceito(s) pelo serviço, '+p.failed+' falha(s), '+p.skipped+' não tentado(s).':' · Nenhum dispositivo ativo para push.'
import {useState,useEffect} from 'react'
import {isPortalOwner} from '../lib/portalScope.js'
import {requestOfficialPortal} from './ClientCenter.jsx'
import './portalNoticeCenter.css'
const departments=['Geral','Contábil','Fiscal','Departamento Pessoal','Societário','Administrativo']
const actions=[['','Sem ação'],['documents','Documentos'],['finance','Financeiro'],['agenda','Agenda'],['services','Serviços e Processos'],['obligations','Obrigações']]
const models=[['Envio de documentos mensais','Solicitamos o envio dos documentos referentes à competência anterior para continuidade do fechamento.','Contábil','documents'],['Envio do faturamento','Encaminhe as informações de faturamento da competência para a apuração.','Fiscal',''],['Guias disponíveis','Confira os documentos compartilhados pelo escritório e os respectivos prazos.','Fiscal','documents'],['Horário de atendimento','Confira as orientações do escritório sobre o horário de atendimento.','Administrativo',''],['Orientação legislativa','','Fiscal',''],['Atualização cadastral','Entre em contato com o escritório para confirmar seus dados cadastrais.','Societário',''],['Recesso do escritório','','Administrativo','']]
const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem'}).format(new Date())
const blank=()=>({title:'',message:'',department:'Geral',action:'',start:localDay(),end:'',important:false,pinned:false})
const labels={draft:'Rascunho',published:'Publicado',scheduled:'Agendado',expired:'Expirado',archived:'Arquivado'}
export default function PortalNoticeCenter({access,request=requestOfficialPortal,synthetic=false}){
 if(!isPortalOwner(access)||(!synthetic&&import.meta.env.VITE_MED_PORTAL_V16_ENABLED!=='true'))return null
 return <NoticeCenter key={access.workspace.id+'|'+access.membership.user_id} request={request}/>
}
function NoticeCenter({request}){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[form,setForm]=useState(blank),[scope,setScope]=useState(''),[selected,setSelected]=useState([]),[filter,setFilter]=useState('all'),[limit,setLimit]=useState(20)
 const clients=data?.clients||[],notices=data?.notices||[]
 const call=(op,extra={})=>request('',op,extra)
 async function reload(){const r=await call('notice-list');setData(r);setSelected(s=>s.filter(id=>r.clients.some(c=>c.id===id)))}
 useEffect(()=>{if(!open)return;let live=true;setBusy(true);call('notice-list').then(r=>{if(live)setData(r)}).catch(e=>{if(live)setStatus(e.message)}).finally(()=>{if(live)setBusy(false)});return()=>{live=false}},[open])
 function set(key,value){setForm(f=>({...f,[key]:value}))}
 function audience(value){setScope(value);setSelected(value==='all'?clients.map(c=>c.id):value==='individual'||!value?[]:clients.filter(c=>c.regime===value).map(c=>c.id))}
 async function perform(op,extra){if(busy)return;setBusy(true);setStatus('');try{const r=await call(op,extra);setStatus('Operação registrada para '+r.recipients+' destinatário(s).'+pushResultText(r.push));if(op==='notice-create'){setForm(blank());setSelected([]);setScope('')}await reload()}catch(e){setStatus(e.message)}finally{setBusy(false)}}
 function save(state){if(!form.title.trim()||!form.message.trim()||!selected.length){setStatus('Informe título, mensagem e destinatários.');return}void perform('notice-create',{group:crypto.randomUUID(),notice:{...form,state},recipients:selected})}
 return <section className="react-module-card med-notice-center" aria-label="Central de Comunicados"><header><div><h2>Central de Comunicados</h2><p>Publicações do Portal do Cliente.</p></div><button type="button" onClick={()=>{setOpen(v=>!v);setStatus('')}}>{open?'Fechar central':'Abrir central'}</button></header>{open&&<>
 <p role="status">{status|| (busy?'Consultando…':'')}</p>
 <button type="button" disabled={busy} onClick={async()=>{setBusy(true);try{await reload()}catch(e){setStatus(e.message)}finally{setBusy(false)}}}>Atualizar lista</button>
 {data&&<><div className="med-notice-stats">{[['Publicados','published'],['Agendados','scheduled'],['Rascunhos','draft']].map(([label,key])=><div key={key}><small>{label}</small><strong>{notices.filter(n=>n.status===key).length}</strong></div>)}</div>
 <form onSubmit={e=>{e.preventDefault();save('published')}} className="med-notice-form">
 <label className="client-field">Modelo<select aria-label="Modelo de comunicado" value="" onChange={e=>{const m=e.target.value!==''?models[Number(e.target.value)]:null;if(m)setForm(f=>({...f,title:m[0],message:m[1],department:m[2],action:m[3]}))}}><option value="">Escolher modelo</option>{models.map((m,i)=><option key={m[0]} value={i}>{m[0]}</option>)}</select></label>
 <label className="client-field">Título<input required maxLength={120} value={form.title} onChange={e=>set('title',e.target.value)}/></label>
 <label className="client-field med-notice-wide">Mensagem<textarea required maxLength={1500} rows={4} value={form.message} onChange={e=>set('message',e.target.value)}/></label>
 <label className="client-field">Departamento<select aria-label="Departamento" value={form.department} onChange={e=>set('department',e.target.value)}>{departments.map(d=><option key={d}>{d}</option>)}</select></label>
 <label className="client-field">Botão de ação<select aria-label="Botão de ação" value={form.action} onChange={e=>set('action',e.target.value)}>{actions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label className="client-field">Publicar em<input type="date" required value={form.start} onChange={e=>set('start',e.target.value)}/></label>
 <label className="client-field">Expira em<input type="date" min={form.start} value={form.end} onChange={e=>set('end',e.target.value)}/></label>
 <div className="med-notice-wide med-notice-checks"><label><input type="checkbox" checked={form.important} onChange={e=>set('important',e.target.checked)}/> Importante</label><label><input type="checkbox" checked={form.pinned} onChange={e=>set('pinned',e.target.checked)}/> Fixar no topo</label></div>
 <label className="client-field med-notice-wide">Destinatários<select aria-label="Destinatários" value={scope} onChange={e=>audience(e.target.value)}><option value="">Selecione</option><option value="all">Todos habilitados</option><option value="individual">Selecionar clientes</option>{[...new Set(clients.map(c=>c.regime))].sort().map(r=><option key={r} value={r}>{r}</option>)}</select></label>
 <details className="med-notice-wide" open={scope==='individual'||undefined}><summary>{selected.length} destinatário(s) selecionado(s)</summary><div className="med-notice-recipients">{clients.map(c=><label key={c.id}><input type="checkbox" checked={selected.includes(c.id)} onChange={e=>setSelected(s=>e.target.checked?[...s,c.id]:s.filter(id=>id!==c.id))}/> {c.name} · {c.regime}</label>)}</div></details>
 <p className="med-notice-wide med-portal-hint">Somente clientes ativos com acesso emitido e permissão Comunicados. A seleção é fixa; novos clientes não entram retroativamente. Datas seguem o horário de Belém.</p>
 <div className="med-notice-wide med-notice-checks"><button type="submit" className="primary" disabled={busy||!selected.length}>{form.start>localDay()?'Agendar comunicado':'Publicar comunicado'}</button><button type="button" disabled={busy||!selected.length} onClick={()=>save('draft')}>Salvar rascunho</button></div>
 </form>
 <label className="client-field">Histórico<select aria-label="Histórico" value={filter} onChange={e=>{setFilter(e.target.value);setLimit(20)}}><option value="all">Todos</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <div className="med-notice-history">{notices.filter(n=>filter==='all'||n.status===filter).slice(0,limit).map(n=><article key={n.id}><strong>{n.title}</strong><small>{labels[n.status]} · {n.department} · {n.recipients} destinatário(s){n.legacy?' · Publicação anterior':' · '+n.read+' confirmaram leitura'}</small><p>{n.message}</p><div className="med-notice-checks">{n.status==='draft'&&!n.legacy&&<button disabled={busy} onClick={()=>perform('notice-publish',{id:n.id})}>Liberar rascunho</button>}{!n.legacy&&n.status!=='archived'&&<button disabled={busy} onClick={()=>perform('notice-archive',{id:n.id})}>Arquivar</button>}<button disabled={busy} onClick={()=>{setForm({...blank(),title:n.title,message:n.message,department:n.department,action:n.action,important:n.important,pinned:n.pinned});setScope('');setSelected([])}}>Reutilizar</button></div></article>)}</div>{notices.filter(n=>filter==='all'||n.status===filter).length>limit&&<button onClick={()=>setLimit(v=>v+20)}>Mostrar mais</button>}
 </>}</>}</section>
}
