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
  edit('src/components/AppChrome.jsx',source=>source.replaceAll('V12.1','V13'))
}
