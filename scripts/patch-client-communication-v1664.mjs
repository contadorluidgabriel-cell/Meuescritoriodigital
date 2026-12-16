import {readFileSync,writeFileSync} from 'node:fs'
const replace=(s,a,b)=>{if(!s.includes(a))throw Error('Communication patch missing '+a.slice(0,100));return s.replace(a,b)}
export function applyClientCommunicationV1664(root){
 const change=(file,edit)=>{const path=root+'src/'+file;let s=readFileSync(path,'utf8');if(s.includes('MED_COMMUNICATION_V1664'))return;writeFileSync(path,'// MED_COMMUNICATION_V1664\n'+edit(s))}
 change('App.jsx',s=>{
  s="import {ClientCommunicationProvider} from './components/ClientCommunication.jsx'\nimport MessageModels from './components/MessageModels.jsx'\n"+s
  s=replace(s,'  return <>\n    {inviteSetupOpen','  return <ClientCommunicationProvider access={access} clients={office.clients||[]} office={office}>\n    {inviteSetupOpen')
  const lines=s.split('\n'),legacy=lines.findIndex(l=>l.includes('<LegacyModule view={view}'));if(legacy<0)throw Error('Models route missing');lines[legacy]=lines[legacy].replace("{view !==","{view !== 'modelos-mensagens' && view !==");lines.splice(legacy,0,"      {view === 'modelos-mensagens' ? <MessageModels key={String(access?.workspace?.id||'')} office={office} access={access} update={update} expanded/> : null}");s=lines.join('\n')
  const end=s.lastIndexOf('  </>\n}');if(end<0)throw Error('provider close missing')
  return s.slice(0,end)+'  </ClientCommunicationProvider>\n}'+s.slice(end+'  </>\n}'.length)
 })
 change('components/TasksReactBase.jsx',s=>{
  s="import {ClientContactActions,useClientCommunication} from './ClientCommunication.jsx'\nimport {communicationClient} from '../lib/clientCommunication.js'\n"+s
  s=replace(s,'  function toggleTask(id) {','  function toggleTask(id,notify=false) {')
  s=replace(s,"    setNotice(wasDone ? 'Tarefa reaberta.' : 'Tarefa concluída.')","    setNotice(wasDone ? 'Tarefa reaberta.' : 'Tarefa concluída.')\n    if(notify&&!wasDone&&communication?.allowed){const client=communicationClient(office.clients,current.clientId,current);if(client)communication.open(client,{kind:'task',id:String(current.id)})}")
  s=replace(s,'  const completedCount = useMemo','  const communication=useClientCommunication()\n  const completedCount = useMemo')
  s=replace(s,'<div className="task-history-actions">','<div className="task-history-actions"><ClientContactActions client={client} record={task} kind="task" completed compact/>')
  s=replace(s,"{done ? 'Reabrir' : 'Concluir'}</button>","{done ? 'Reabrir' : 'Concluir'}</button><ClientContactActions client={client} record={task} kind=\"task\" completed={done} compact onComplete={!done&&communication?.allowed&&communicationClient(office.clients,task.clientId,task)?()=>toggleTask(task.id,true):undefined}/>")
  return s
 })
 change('components/ProcessesReact.jsx',s=>{
  s="import {ClientContactActions,useClientCommunication} from './ClientCommunication.jsx'\nimport {communicationClient} from '../lib/clientCommunication.js'\n"+s
  s=replace(s,'function ProcessDetails({ process, clientsById, update, onClose, followUps, onOpenFollowUp, onStartFollowUp }) {','function ProcessDetails({ process, clientsById, update, onClose, followUps, onOpenFollowUp, onStartFollowUp }) {\n  const communication=useClientCommunication(),contactClient=communicationClient([...clientsById.values()],process.clientId,process)')
  s=replace(s,'>Concluir processo</button> : null}', '>Concluir processo</button> : null}<ClientContactActions client={contactClient} record={process} kind="process" completed={process.status===\'Concluído\'} compact onComplete={action.allStepsDone&&action.stepCount>0&&!processIsClosed(process)&&contactClient&&communication?.allowed?()=>{mutate(item=>{item.status=\'Concluído\';item.dataConclusao=today()});communication.open(contactClient,{kind:\'process\',id:String(process.id)})}:undefined}/>')
  return s
 })
 change('components/CalendarReact.jsx',s=>s.includes('clients={office.clients')?s:replace(s,'<TaskQuickExecution task={selectedTask} tasks={office.tasks || []}','<TaskQuickExecution task={selectedTask} tasks={office.tasks || []} clients={office.clients||[]}'))
}
