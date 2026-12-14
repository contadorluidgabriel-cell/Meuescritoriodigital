import { useMemo, useState } from 'react'
import {ClientContactActions,useClientCommunication} from './ClientCommunication.jsx'
import {communicationClient} from '../lib/clientCommunication.js'
import { applyQuickTaskAction, taskExecutionState } from '../lib/taskExecution.js'
import { Icon } from './ui/SaasUI.jsx'
import './task-quick-execution.css'

const taskTitle = task => task?.titulo || 'Tarefa'

export default function TaskQuickExecution({ task, tasks = [], clients = [], update, onOpen, onNotice, onCompleted, compact = false }) {
  const [expanded, setExpanded] = useState(false)
  const communication=useClientCommunication(),client=communicationClient(clients,task?.clientId,task)
  const state = useMemo(() => taskExecutionState(task), [task])

  function commit(action, message) {
    let result
    const accepted = update(draft => { result = applyQuickTaskAction(draft, task.id, action) })
    if (accepted === false || !result?.changed) {
      onNotice?.(result?.error || 'Não foi possível atualizar a tarefa.')
      return null
    }
    if (message) onNotice?.(message)
    return result
  }

  function finish(notify=false) {
    const result = commit({ type: 'complete' }, `${taskTitle(task)} concluída.`)
    if (!result) return
    onCompleted?.(result.transaction, taskTitle(task))
    if(notify&&client&&communication?.allowed)communication.open(client,{kind:'task',id:String(task.id)})
  }

  function changeSubtask(index) {
    commit({ type: 'subtask', index, subtaskId: state.subtasks[index]?.id }, 'Etapa atualizada.')
  }

  function addProgress(amount) {
    commit({ type: 'progress', amount }, 'Progresso atualizado.')
  }

  const pendingSubtasks = Math.max(0, state.subtaskTotal - state.subtaskDone)
  const completionHint = pendingSubtasks
    ? `${pendingSubtasks} subtarefa${pendingSubtasks === 1 ? '' : 's'} pendente${pendingSubtasks === 1 ? '' : 's'}`
    : state.quantitative && state.progress.current < state.progress.total
      ? `Meta ${state.progress.current}/${state.progress.total} ${state.progress.unit}`
      : ''

  return <div className={`task-quick ${compact ? 'is-compact' : ''}`} onClick={event => event.stopPropagation()}>
    {state.quantitative ? <div className="task-quick-progress" aria-label={`Progresso ${state.progress.pct}%`}>
      <div><span>Progresso</span><strong>{state.progress.current}/{state.progress.total} {state.progress.unit}</strong><em>{state.progress.pct}%</em></div>
      <div className="task-quick-progress-bar"><i style={{ width: `${state.progress.pct}%` }} /></div>
      {!state.done ? <div className="task-quick-progress-actions">
        <button type="button" onClick={() => addProgress(1)} disabled={state.progress.current >= state.progress.total}>+1</button>
        <button type="button" onClick={() => addProgress(10)} disabled={state.progress.current >= state.progress.total}>+10</button>
      </div> : null}
    </div> : null}

    {state.hasSubtasks ? <div className="task-quick-subtasks">
      <button type="button" className="task-quick-expand" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>
        <span><Icon name="chevronRight" size={14} className={expanded ? 'is-expanded' : ''} />Etapas</span><strong>{state.subtaskDone}/{state.subtaskTotal}</strong>
      </button>
      {expanded ? <div className="task-quick-checklist">
        {state.subtasks.map((subtask, index) => <label className={subtask.concluida ? 'done' : ''} key={`${task.id}-sub-${index}`}>
          <input type="checkbox" checked={Boolean(subtask.concluida)} disabled={state.done} onChange={() => changeSubtask(index)} />
          <span>{subtask.titulo || subtask.nome || subtask.descricao || `Subtarefa ${index + 1}`}</span>
        </label>)}
      </div> : null}
    </div> : null}

    <div className="task-quick-actions">
      {!state.done ? <button type="button" className="task-quick-complete" onClick={()=>finish()} disabled={!state.canComplete} title={state.blocker || 'Concluir tarefa'}><Icon name="check" size={15} />Concluir</button> : <span className="task-quick-done"><Icon name="check" size={15} />Concluída</span>}
      <button type="button" className="task-quick-open" onClick={() => onOpen?.(task)}>Abrir</button>
    </div>
    <ClientContactActions client={client} record={task} kind="task" completed={state.done} compact/>
    {!state.done&&state.canComplete&&client&&communication?.allowed?<button type="button" onClick={()=>finish(true)}>Concluir e preparar aviso</button>:null}
    {!state.done && completionHint ? <small className="task-quick-hint">Para concluir: {completionHint}.</small> : null}
  </div>
}
