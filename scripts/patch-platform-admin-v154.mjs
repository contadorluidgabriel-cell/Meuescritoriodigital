import {readFileSync,writeFileSync} from 'node:fs'
export function applyPlatformAdminV154(root){
 const p=root+'src/App.jsx';let s=readFileSync(p,'utf8');if(s.includes('MED_PLATFORM_ADMIN_V154'))return
 const lines=s.split('\n');const i=lines.findIndex(l=>l.includes('<LegacyModule view={view}'))
 if(i<0||!lines[i].includes("view !== '"))throw Error('Native settings route anchor missing')
 lines[i]=lines[i].replace("{view !==","{view !== 'configuracoes' && view !==")
 lines.splice(i,0,"      {view === 'configuracoes' ? <NativeSettings key={(session?.user?.id||'none')+'|'+(access?.workspace?.id||'none')} office={office} update={update} session={session} access={access} sync={sync} refreshWorkspace={refreshWorkspace} downloadSyncBackup={downloadSyncBackup} onNavigate={navigate} /> : null}")
 for(const [component,label,code] of [['ExpedienteHistory','Histórico de expedientes','MED-HIST'],['Dashboard','Painel do Escritório','MED-PAINEL']]){
  const j=lines.findIndex(l=>l.includes("view === 'dashboard'")&&l.includes('<'+component+' '))
  if(j<0)throw Error('Dashboard recovery route missing: '+component)
  const re=new RegExp('<'+component+' [^\\n]*?/>')
  if(!re.test(lines[j]))throw Error('Dashboard component anchor invalid: '+component)
  lines[j]=lines[j].replace(re,match=>'<ModuleRecovery key={'+JSON.stringify(code)+'+String(access?.workspace?.id||"")} label='+JSON.stringify(label)+' code='+JSON.stringify(code)+' onBack={()=>navigate("meu-dia")}>{'+match+'}</ModuleRecovery>')
 }
 writeFileSync(p,"// MED_PLATFORM_ADMIN_V154\nimport ModuleRecovery from './components/ModuleRecovery.jsx'\nimport NativeSettings from './components/NativeSettings.jsx'\n"+lines.join('\n'))
}
