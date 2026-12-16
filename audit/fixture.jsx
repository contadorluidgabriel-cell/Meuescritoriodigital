import {AppSidebar,allowedViewsForAccess} from '../src/components/AppChrome.jsx'
import ModelsReact from '../src/components/ModelsReact.jsx'
import TasksReact from '../src/components/TasksReact.jsx'
import MessageModels from '../src/components/MessageModels.jsx'
import NativeSettings from '../src/components/NativeSettings.jsx'
import {downloadOfficeRecovery} from '../src/lib/officeRecoveryDownload.js'
import {ClientCommunicationProvider} from '../src/components/ClientCommunication.jsx'
import {completedCommunicationSource} from '../src/lib/clientCommunication.js'
import Dashboard from '../src/components/Dashboard.jsx'
import PortalDriveFolders from '../src/components/PortalDriveFolders.jsx'
import PortalNoticeCenter from '../src/components/PortalNoticeCenter.jsx'
import '../src/components/portalOwner.css'
import {ExpedienteHistory} from '../src/components/MeuExpediente.jsx'
import ModuleRecovery from '../src/components/ModuleRecovery.jsx'
import ClientsReact from '../src/components/ClientsReact.jsx'
import {recordProcessMutation,validateProcessMutation} from '../src/lib/processHistory.js'
import ProcessesReact from '../src/components/ProcessesReact.jsx'
import ProcessStepQuickStatus from '../src/components/ProcessStepQuickStatus.jsx'
import React,{useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {defaults,today} from '../src/lib/storage.js'
import ObligationsWorkspace from '../src/components/ObligationsWorkspace.jsx'
import CalendarReact from '../src/components/CalendarReact.jsx'
import FinancePlanning from '../src/components/FinancePlanning.jsx'
import PartnerDeskReact from '../src/components/PartnerDeskReact.jsx'
import TaskQuickExecution from '../src/components/TaskQuickExecution.jsx'
import ObligationAccordionList from '../src/components/ObligationAccordionList.jsx'
import '../src/styles.css'
import '../src/legacy-host.css'
import '../src/migration-shell.css'
import '../src/login-enhancements.css'
import '../src/clients-react.css'
import '../src/tasks-react.css'
import '../src/dashboard-react.css'
import '../src/calendar-react.css'
import '../src/obligations-react.css'
import '../src/obligation-execution-fixes.css'
import '../src/processes-react.css'
import '../src/saas-system-v11.css'
import '../src/mobile-saas-v11.css'
import '../src/mobile-nav-fix.css'
import '../src/client-mobile-fix.css'
import '../src/third-party-work.css'
import '../src/client-outsourcing.css'
import '../src/visual-refresh-v13.css'
import '../src/pwa-install.css'
import '../src/modal-hardening.css'
import '../src/finance-complete.css'
const day=today(),month=day.slice(0,7)
const client={id:'c',nome:'Cliente fictício para conferência de nomes longos e responsividade',perfilAtendimento:'Compartilhado',parceiroIds:['p'],relacionamento:'Recorrente',mensalidade:400,status:'Ativo'}
const charge=id=>({id,clienteId:'c',descricao:'Serviço de regularização empresarial com descrição longa',competencia:month,vencimento:day,valor:400,status:'Parcial',compartilhado:true,parceiroIds:['p'],parceiroId:'p',compartilhadoRecebedor:'Escritorio',compartilhadoMinhaParte:200,compartilhadoParceiroParte:200,compartilhadoPartesParceiros:[{parceiroId:'p',valor:200}],compartilhadoAcertoStatus:'Pendente',pagamentos:[{id:'pay',data:day,valorRecebido:100,contaId:'a'}]})
const processFixture={id:'process-audit',clientId:'c',tipo:'Regularização empresarial fictícia com nome longo',status:'Em andamento',dataAbertura:day,prazoFinal:day,etapaAtual:0,etapas:[{id:'step-a',nome:'Conferir documentos',status:'Pendente',responsavelTipo:'interno',ordem:0,ativa:true},{id:'step-b',nome:'Aguardar órgão',status:'Pendente',responsavelTipo:'orgao',ordem:1,ativa:true,followupDias:2}],protocolos:[]}
const initial={processes:[processFixture],...structuredClone(defaults),processes:[processFixture],clients:[client],partners:[{id:'p',nome:'Parceiro fictício com nome empresarial extenso para teste'}],finance:[charge('r1'),charge('r2')],financeAccounts:[{id:'a',nome:'Conta fictícia',saldoInicial:0}],financeConfig:{planningPolicies:[{start:month,fixed:0,variablePct:25,marketingPct:50}]},tasks:[{id:'t',titulo:'Conferência fictícia',status:'Pendente',quantitativo:true,quantidadeTotal:10,quantidadeConcluida:0,subtarefas:[{titulo:'Conferir documentos',concluida:false}]}],obligations:[{id:'o',nome:'Obrigação fictícia de longo nome para teste de largura',quantitativo:true,vencimento:day,clientes:[{clienteId:'c',quantidadePessoas:100,quantidadeConcluida:25,status:'Em andamento'}]}]}
const auditClient={id:'audit-client',razao:'Cliente sintético da auditoria',nome:'Cliente sintético da auditoria',tipo:'PJ',documento:'00.000.000/0000-00',perfilAtendimento:'Direto',relacionamento:'Recorrente',mensalidade:400,status:'Ativo',tributacao:'MEI',atividade:'Serviço',dataEntrada:'2026-12-01',departamentos:[],comunicacoes:[]}
const clientAuditInitial={...structuredClone(defaults),clients:[auditClient],linkedCompanies:[{id:'audit-client',cnpj:'00.000.000/0000-01',razao:'Terceirizado sintético'}],finance:[{id:'audit-partial',clienteId:auditClient.id,valor:400,status:'Parcial',vencimento:day,competencia:month,pagamentos:[{id:'audit-payment',data:day,valorRecebido:100,contaId:'a'}]},{id:'audit-canceled',clienteId:auditClient.id,valor:200,status:'Cancelado',vencimento:day,pagamentos:[{id:'audit-payment2',data:day,valorRecebido:50,contaId:'a'}]}],processes:[{...processFixture,id:'audit-canceled-process',clientId:auditClient.id,status:'Cancelado'},{...processFixture,id:'audit-active-process',clientId:auditClient.id}],tasks:[],obligations:[{id:'audit-direct',nome:'Obrigação direta sintética',clientes:[{clienteId:auditClient.id,entityType:'client',status:'Pendente'}]},{id:'audit-linked',nome:'Obrigação terceirizada sintética',clientes:[{clienteId:auditClient.id,entityType:'linkedCompany',status:'Pendente'}]}],financeAccounts:[{id:'a',nome:'Conta fictícia'}],partners:[],departments:[],taskTemplates:[],processModels:[]}
const noticeFixture={clients:[{id:'a',name:'Empresa MEI sintética',regime:'MEI'},{id:'b',name:'Empresa Simples sintética',regime:'Simples Nacional'}],notices:[]}
async function noticeFixtureRequest(id,op,extra){if(op==='notice-list')return structuredClone(noticeFixture);if(op==='notice-create'){noticeFixture.notices.unshift({id:'notice-v1:'+extra.group,title:extra.notice.title,message:extra.notice.message,department:extra.notice.department,action:extra.notice.action,start:extra.notice.start,end:extra.notice.end,important:extra.notice.important,pinned:extra.notice.pinned,status:extra.notice.state==='draft'?'draft':'published',recipients:extra.recipients.length,read:0});return {recipients:extra.recipients.length}}const item=noticeFixture.notices.find(n=>n.id===extra.id);if(!item)throw Error('not found');item.status=op==='notice-archive'?'archived':'published';return {recipients:item.recipients}}
function CommunicationFixture(){
 const client={id:'communication-client',nome:'Cliente comunicação sintético',status:'Ativo',tipo:'PJ',documento:'00.000.000/0000-00',whatsapp:'91999999999',drive:'https://drive.google.com/drive/folders/EXAMPLE12345'}
 const access={workspace:{id:'119182a3-b58f-4088-ae9e-27e4fa1b1022',owner_user_id:'audit-owner'},membership:{role:'admin',user_id:'audit-owner',status:'active'}}
 const [office,setOffice]=useState({clients:[client],settings:{office:'Escritório sintético'},tasks:[{id:'communication-task',clientId:client.id,titulo:'Tarefa interna de teste',competencia:'2026-11',prazo:'2026-12-20',descricao:'OBSERVACAO PRIVADA INTERNA',status:'Pendente',subtarefas:[]}]})
 const ref=useRef(office)
 function update(fn){const next=structuredClone(ref.current);fn(next);ref.current=next;setOffice(next)}
 const [published,setPublished]=useState(null)
 const request=async(id,op,body)=>{
  if(op!=='notice-create'||body.recipients.length!==1||body.recipients[0]!==client.id||!completedCommunicationSource({med_clientes:[client],med_tarefas:office.tasks},client.id,body.completion?.kind,body.completion?.id))throw Error('Conclusão não sincronizada')
  if(published)return {recipients:1,alreadySent:true}
  setPublished(body);return {recipients:1}
 }
 return <ClientCommunicationProvider synthetic access={access} clients={[client]} office={office} request={request}><TaskQuickExecution task={office.tasks[0]} tasks={office.tasks} clients={[client]} update={update}/><MessageModels office={office} access={access} update={update}/><p data-testid="published-count">{published?'1':'0'}</p>{published&&<pre data-testid="published-payload">{JSON.stringify(published)}</pre>}</ClientCommunicationProvider>
}
function ModelsNavigationFixture({owner}){
 const access={workspace:{id:'119182a3-b58f-4088-ae9e-27e4fa1b1022',owner_user_id:'audit-owner'},membership:{role:owner?'admin':'collaborator',user_id:owner?'audit-owner':'audit-collaborator',status:'active',permissions:{tasks:true}}}
 const [view,setView]=useState('meu-dia')
 const [office,setOffice]=useState(()=>({...structuredClone(defaults),settings:{office:'Escritório sintético'}}))
 const officeRef=useRef(office)
 const allowed=allowedViewsForAccess(access)
 const navigate=id=>setView(allowed.has(id)?id:'meu-dia')
 const update=fn=>{const next=structuredClone(officeRef.current);fn(next);officeRef.current=next;setOffice(next)}
 const props={office,access,update,onNavigate:navigate,sync:'Teste',session:{user:{id:access.membership.user_id,email:'fixture@example.invalid'}}}
 return <>
  <AppSidebar currentView={view} identity={{office:'Escritório sintético',system:'MED',user:'Auditoria'}} access={access} sync="Teste" onNavigate={navigate} onSignOut={()=>{}} onToggle={()=>{}}/>
  <main className="react-workspace" style={{marginLeft:0}}>
   {view==='meu-dia'&&<h1>Meu Dia</h1>}
   {view==='modelos-mensagens'&&<MessageModels {...props} expanded/>}
   {view==='modelos'&&<ModelsReact {...props}/>}
   {view==='tarefas'&&<TasksReact {...props}/>}
   {view==='processos'&&<ProcessesReact {...props}/>}
   {view==='configuracoes'&&<NativeSettings {...props}/>}
  </main>
 </>
}
function ForcedDashboardFault(){throw new TypeError('synthetic render failure')}
function App(){const [clientAudit,setClientAudit]=useState(clientAuditInitial);function updateClient(fn){setClientAudit(o=>{const n=structuredClone(o);fn(n);return n})}const [office,setOffice]=useState(initial),[view,setView]=useState('partners');function update(fn){setOffice(o=>{const n=structuredClone(o);fn(n);if(validateProcessMutation(o,n))return o;recordProcessMutation(o,n,{user_id:'audit-user',display_name:'Usuário de teste'});return n})}return <main id="audit-shell" style={{padding:12,maxWidth:'100%',minWidth:0}}><nav style={{display:'flex',gap:6,flexWrap:'wrap'}}>{['partners','planning','tasks','obligations','calendar','obligation-workspace','process-workspace','process-quick','clients','portal-admin','portal-foreign','drive-folders','notice-center','communication','dashboard','dashboard-fault','settings-owner','settings-collaborator','models-nav-owner','models-nav-collaborator'].map(v=><button key={v} onClick={()=>setView(v)}>{v}</button>)}</nav>{view==='dashboard'||view==='dashboard-fault'?<><ModuleRecovery key={view+'hist'} label="Histórico de expedientes" code="MED-HIST" onBack={()=>setView('partners')}><ExpedienteHistory office={{...office,ui:{meuExpedienteV13:[{owner:'audit-owner',day,cycles:[{id:'cycle-1',status:'closed',activity:[{key:'synthetic',kind:'task',label:'Tarefa fictícia',amount:1}],manual:[]}]}]}}} access={{workspace:{id:'audit-workspace',owner_user_id:'audit-owner'},membership:{user_id:'audit-owner',role:'admin'}}}/></ModuleRecovery><ModuleRecovery key={view+'panel'} label="Painel do Escritório" code="MED-PAINEL" onBack={()=>setView('partners')}>{view==='dashboard-fault'?<ForcedDashboardFault/>:<Dashboard office={office} sync="Teste" onNavigate={()=>{}}/>}</ModuleRecovery></>:(view==='settings-owner'||view==='settings-collaborator')?<NativeSettings key={view} office={office} update={update} session={{user:{id:'audit-owner',email:'fixture@example.invalid'}}} access={{workspace:{id:'audit-workspace',owner_user_id:'audit-owner'},membership:{status:'active',role:view==='settings-owner'?'admin':'collaborator'}}} sync="Sincronizado · teste" refreshWorkspace={async()=>false} downloadSyncBackup={()=>downloadOfficeRecovery(office,'audit-workspace')} onNavigate={()=>{}}/>:view==='models-nav-owner'||view==='models-nav-collaborator'?<ModelsNavigationFixture key={view} owner={view==='models-nav-owner'}/>:view==='communication'?<CommunicationFixture/>:view==='notice-center'?<PortalNoticeCenter synthetic access={{workspace:{id:'119182a3-b58f-4088-ae9e-27e4fa1b1022',owner_user_id:'audit-owner'},membership:{role:'admin',user_id:'audit-owner',status:'active'}}} request={noticeFixtureRequest}/>:view==='drive-folders'?<PortalDriveFolders client={clientAudit.clients[0]} update={updateClient} enabled={true}/>:(view==='clients'||view==='portal-admin'||view==='portal-foreign')?<ClientsReact key={view} access={view==='portal-admin'?{workspace:{id:'119182a3-b58f-4088-ae9e-27e4fa1b1022',owner_user_id:'audit-owner'},membership:{role:'admin',user_id:'audit-owner',status:'active'}}:view==='portal-foreign'?{workspace:{id:'other-office',owner_user_id:'audit-owner'},membership:{role:'admin',user_id:'audit-owner',status:'active'}}:undefined} office={clientAudit} update={updateClient} sync="Teste" onOpenTasks={()=>{}} onOpenProcesses={()=>{}} onOpenFinance={()=>{}}/>:view==='partners'?<PartnerDeskReact office={office} update={update} onOpenReceivables={()=>{}}/>:view==='planning'?<FinancePlanning office={office} update={update}/>:view==='process-workspace'?<ProcessesReact office={office} update={update} sync="Teste" onNavigate={()=>{}}/>:view==='process-quick'?<ProcessStepQuickStatus process={office.processes[0]} stepId="step-a" onChangeProcess={next=>update(d=>{d.processes[0]=next})}/>:view==='obligation-workspace'?<ObligationsWorkspace office={office} update={update} sync="Teste" onNavigate={()=>{}}/>:view==='calendar'?<CalendarReact office={office} update={update} sync="Teste" onOpenEvent={()=>{}}/>:view==='tasks'?<TaskQuickExecution task={office.tasks[0]} tasks={office.tasks} clients={office.clients} update={update}/>:<ObligationAccordionList office={office} rows={office.obligations} onOpenDetails={()=>{}} onEdit={()=>{}}/>}</main>}
function TaskListFixture(){
 const access={workspace:{id:'119182a3-b58f-4088-ae9e-27e4fa1b1022',owner_user_id:'audit-owner'},membership:{role:'admin',user_id:'audit-owner',status:'active'}}
 const long='ConferenciaDeDocumentos'.repeat(3)
 const office={...structuredClone(defaults),clients:[{id:'c',nome:long,status:'Ativo'}],tasks:[
  {id:'first',titulo:'Folha de Pagamento',clientId:'c',departamento:'DP',responsavel:'contabilidade.trabalhista@example.invalid',prazo:'2020-01-02',recorrencia:'monthly',usaCompetencia:true,competencia:month,prioridade:'Alta',status:'Pendente'},
  {id:'second',titulo:long,departamento:long,responsavel:'Ana',prioridade:'Urgente',status:'Aguardando cliente',subtarefas:[{id:'st',titulo:long}]},
  {id:'third',titulo:'Arquivada',responsavel:long,status:'Concluída',prioridade:'Normal'},
 ]}
 return <main className="react-workspace" style={{marginLeft:0}}>
  <ClientCommunicationProvider synthetic access={access} clients={office.clients} office={office}>
   <TasksReact office={office} access={access} session={{user:{id:'audit-owner'}}} sync="Teste"/>
  </ClientCommunicationProvider>
 </main>
}
createRoot(document.getElementById('root')).render(location.search==='?task-list'?<TaskListFixture/>:<App/>)
