// Apply after all existing source-restoration and compatibility patches.
import {readFileSync,writeFileSync} from 'node:fs'
export function applyLazyModulesV1687(root){
 const path=root+'src/App.jsx'
 let source=readFileSync(path,'utf8')
 if(source.includes('MED_LAZY_MODULES_V1687'))return
 const modules=['ClientsReact','TasksReact','CalendarReact','ObligationsReact','LegacyModule','NativeSettings','TeamManagement','PartnerFinanceView']
 const declarations=[]
 for(const component of modules){
  const pattern=new RegExp("^import "+component+" from ('[^']+')$",'m')
  const match=source.match(pattern)
  if(!match)throw Error('Lazy module import missing: '+component)
  declarations.push('const '+component+' = lazy(() => import('+match[1]+'))')
  source=source.replace(pattern,'')
 }
 const anchor="const ProcessesReact = lazy("
 if(!source.includes(anchor))throw Error('Lazy module declaration anchor missing')
 source=source.replace(anchor,declarations.join('\n')+'\n'+anchor)
 const open='<main className="react-workspace">',close='    </main>'
 if(source.split(open).length!==2||source.split(close).length!==2)throw Error('Workspace suspense anchor missing or ambiguous')
 source=source.replace(open,open+'\n      {view === \'meu-dia\' ? <RecoveryReminder key={access?.workspace?.id||"none"} access={access} session={session} downloadSyncBackup={downloadSyncBackup}/> : null}\n      <ModuleRecovery key={"workspace-"+view} label="Módulo" code="MED-MODULE" onBack={()=>navigate("meu-dia")}><Suspense fallback={<div className="module-loading" role="status"><span>ED</span><b>Carregando módulo…</b></div>}>')
 source=source.replace(close,'      </Suspense></ModuleRecovery>\n'+close)
 writeFileSync(path,"// MED_LAZY_MODULES_V1687\nimport RecoveryReminder from './components/RecoveryReminder.jsx'\n"+source)
}
