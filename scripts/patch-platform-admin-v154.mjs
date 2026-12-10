import {readFileSync,writeFileSync} from 'node:fs'
export function applyPlatformAdminV154(root){
 const p=root+'src/App.jsx';let s=readFileSync(p,'utf8');if(s.includes('MED_PLATFORM_ADMIN_V154'))return
 const lines=s.split('\n');const i=lines.findIndex(l=>l.includes('<LegacyModule view={view}'))
 if(i<0||!lines[i].includes("view !== '"))throw Error('Native settings route anchor missing')
 lines[i]=lines[i].replace("{view !==","{view !== 'configuracoes' && view !==")
 lines.splice(i,0,"      {view === 'configuracoes' ? <NativeSettings key={(session?.user?.id||'none')+'|'+(access?.workspace?.id||'none')} office={office} update={update} session={session} access={access} sync={sync} refreshWorkspace={refreshWorkspace} downloadSyncBackup={downloadSyncBackup} onNavigate={navigate} /> : null}")
 writeFileSync(p,"// MED_PLATFORM_ADMIN_V154\nimport NativeSettings from './components/NativeSettings.jsx'\n"+lines.join('\n'))
}
