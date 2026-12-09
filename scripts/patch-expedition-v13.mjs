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
  edit('src/components/AppChrome.jsx',source=>source.replaceAll('V12.1','V13.1.1'))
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
