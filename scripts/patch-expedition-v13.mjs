import { readFileSync, writeFileSync } from 'node:fs'
function required(source, from, to, label) {
  if (!source.includes(from)) throw new Error('V13 patch failed: '+label)
  return source.replace(from,to)
}
export function applyExpeditionV13(root) {
  const edit=(path,transform)=>{const file=root+path;const source=readFileSync(file,'utf8');const next=transform(source);if(next!==source)writeFileSync(file,next)}
  edit('src/hooks/useOfficeData.js',source=>{
    if(source.includes('recordExpeditionMutation(current, draft'))return source
    return "import { expeditionOwner, recordExpeditionMutation } from '../lib/expedition.js'\n"+required(source,'    recipe(draft)\n','    recipe(draft)\n    recordExpeditionMutation(current, draft, expeditionOwner(accessRef.current))\n','central update')
  })
  edit('src/App.jsx',source=>{
    if(source.includes('expedienteOwner={expeditionOwner(access)}'))return source
    if(!source.includes('access, switchWorkspace'))throw new Error('V13 patch failed: workspace access')
    source=required(source,'<OperationalCommandCenter ','<OperationalCommandCenter expedienteOwner={expeditionOwner(access)} ','Meu Dia route')
    source=required(source,"      {view === 'dashboard' ? <Dashboard","      {view === 'dashboard' ? <ExpedienteHistory office={office} access={access} /> : null}\n      {view === 'dashboard' ? <Dashboard",'management history')
    return "import { ExpedienteHistory } from './components/MeuExpediente.jsx'\nimport { expeditionOwner } from './lib/expedition.js'\n"+source
  })
  edit('src/components/OperationalCommandCenter.jsx',source=>{
    if(source.includes('<MeuExpediente '))return source
    source=required(source,'function OperationalCommandCenter({','function OperationalCommandCenter({ expedienteOwner,','Meu Dia props')
    source=required(source,'    </header>','    </header>\n    <MeuExpediente office={office} update={update} owner={expedienteOwner} day={day} />','Meu Dia panel')
    return "import MeuExpediente from './MeuExpediente.jsx'\n"+source
  })
  edit('src/components/AppChrome.jsx',source=>source.replaceAll('V12.1','V13.1.6'))
}

export function applyExpeditionV131(root) {
  const path=root+'src/components/OperationalCommandCenter.jsx'
  let source=readFileSync(path,'utf8')
  if(source.includes('MED_EXPEDITION_V131_COLLAPSE'))return
  source=required(source,"import MeuExpediente from './MeuExpediente.jsx'","import MeuExpediente, { useExpeditionDay } from './MeuExpediente.jsx'\nimport { expeditionForDay, expeditionIsClosed } from '../lib/expedition.js'",'day rollover and closed state')
  source=required(source,'const day = today()','const day = useExpeditionDay()\n  const expeditionClosed = expeditionIsClosed(expeditionForDay(office, expedienteOwner, day))','current day')
  source=required(source,'<p>{heroText}</p>','<p>{expeditionClosed ? \'Seu expediente está registrado.\' : heroText}</p>','neutral closed header')
  source=required(source,'    <nav className="occ-tabs"','    {/* MED_EXPEDITION_V131_COLLAPSE */}\n    <ExpeditionWorkVisibility closed={expeditionClosed} day={day}>\n    <nav className="occ-tabs"','collapsed work start')
  const end=source.lastIndexOf('\n  </div>')
  if(end<0)throw new Error('V13.1 patch failed: collapsed work end')
  source=source.slice(0,end)+'\n    </ExpeditionWorkVisibility>'+source.slice(end)
  source += "\nfunction ExpeditionWorkVisibility({closed, day, children}) {\n  return closed ? <details key={day} className=\"med-exp-collapsed-work\"><summary>Consultar atividades pendentes</summary><div>{children}</div></details> : <>{children}</>\n}\n"
  writeFileSync(path,source)
}

export function applyExpeditionV1312(root) {
  const edit=(path,transform)=>{const file=root+path;const source=readFileSync(file,'utf8');if(source.includes('MED_EXPEDITION_V1312'))return;writeFileSync(file,transform(source))}
  edit('src/components/OperationalCommandCenter.jsx',source=>{
    source="import { resumeActivitySummary, currentExpeditionPriorities } from '../lib/expeditionPanel.js'\n"+source
    source=required(source,'const expeditionClosed = expeditionIsClosed(expeditionForDay(office, expedienteOwner, day))','const expeditionClosed = expeditionIsClosed(expeditionForDay(office, expedienteOwner, day))\n  const expeditionPriorities = useMemo(()=>currentExpeditionPriorities(office,expedienteOwner,day),[office,expedienteOwner,day])','V13.1.2 active priorities')
    source=required(source,'<ExpeditionWorkVisibility closed={expeditionClosed} day={day}>','<ExpeditionWorkVisibility closed={expeditionClosed} day={day} office={office}>','V13.1.2 summary props')
    source=source.replaceAll('<WorkHorizonBoard office=', '<WorkHorizonBoard expeditionPriorities={expeditionPriorities} office=')
    source=source.replaceAll('<PendingInbox office=', '<PendingInbox expeditionPriorities={expeditionPriorities} office=')
    source=required(source,'function ExpeditionWorkVisibility({closed, day, children}) {\n  return closed ? <details key={day} className="med-exp-collapsed-work"><summary>Consultar atividades pendentes</summary><div>{children}</div></details> : <>{children}</>\n}',`// MED_EXPEDITION_V1312
function ExpeditionWorkVisibility({closed,day,office,children}) {
  if(!closed)return <>{children}</>
  const counts=resumeActivitySummary(office,day)
  const parts=[['task','tarefa','tarefas'],['process','processo','processos'],['obligation','obrigação','obrigações']]
  return <details key={day} className="med-exp-collapsed-work med-exp-resume"><summary><span className="med-exp-resume-title"><strong>Atividades para retomar</strong><span>{counts.total} {counts.total===1?'atividade':'atividades'}</span></span><span className="med-exp-resume-counts">{parts.map(([key,one,many])=><span key={key}><b>{counts[key]}</b> {counts[key]===1?one:many}</span>)}</span></summary><div>{children}</div></details>
}`,'V13.1.2 resume summary')
    return source
  })
  edit('src/components/WorkHorizonBoard.jsx',source=>{
    source="// MED_EXPEDITION_V1312\nimport ExpeditionPriorityMark from './ExpeditionPriorityMark.jsx'\n"+source
    source=required(source,'function HorizonItem({ item,','function HorizonItem({ expeditionPriorities = [], item,','V13.1.2 work card props')
    source=required(source,'export default function WorkHorizonBoard({ office,','export default function WorkHorizonBoard({ expeditionPriorities = [], office,','V13.1.2 board props')
    source=required(source,'<strong>{item.title}</strong>','<strong>{item.title}</strong><ExpeditionPriorityMark item={item} priorities={expeditionPriorities} />','V13.1.2 work card label')
    source=required(source,'<HorizonItem key={item.key}','<HorizonItem expeditionPriorities={expeditionPriorities} key={item.key}','V13.1.2 work card render')
    return source
  })
  edit('src/components/PendingInbox.jsx',source=>{
    source="// MED_EXPEDITION_V1312\nimport ExpeditionPriorityMark from './ExpeditionPriorityMark.jsx'\n"+source
    source=required(source,'function PendingCard({ item,','function PendingCard({ expeditionPriorities = [], item,','V13.1.2 pending card props')
    source=required(source,'export default function PendingInbox({ office,','export default function PendingInbox({ expeditionPriorities = [], office,','V13.1.2 pending inbox props')
    source=required(source,'<strong>{item.title}</strong>','<strong>{item.title}</strong><ExpeditionPriorityMark item={item} priorities={expeditionPriorities} />','V13.1.2 pending label')
    source=required(source,'<PendingCard key={itemIdentity(item)}','<PendingCard expeditionPriorities={expeditionPriorities} key={itemIdentity(item)}','V13.1.2 pending card render')
    return source
  })
}
