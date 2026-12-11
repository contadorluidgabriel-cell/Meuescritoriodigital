import {useState,useEffect} from 'react'
import {driveDepartments,readDriveFolders,validateDriveFolders,saveDriveFolders,canonicalDriveFolder} from '../lib/portalDriveFolders.js'
export default function PortalDriveFolders({client,update,enabled}){
 const [values,setValues]=useState(()=>readDriveFolders(client)),[message,setMessage]=useState(''),[expected,setExpected]=useState(null)
 const stored=JSON.stringify(readDriveFolders(client))
 useEffect(()=>{if(!expected)return;const saved=JSON.stringify(readDriveFolders({...client,portalDriveFolders:expected}));if(saved===stored){setMessage('Links registrados no MED. Aguarde a indicação de sincronização da nuvem.');setExpected(null)}else{setMessage('Alteração não confirmada. Confira se a pasta já foi vinculada a outro cliente.');setExpected(null)}},[expected,stored])
 function save(e){
  e.preventDefault();const result=validateDriveFolders(client,values)
  if(result.error){setMessage(result.error);return}
  setExpected(result.folders);setValues(readDriveFolders({...client,portalDriveFolders:result.folders}))
  update(draft=>{saveDriveFolders(draft,client.id,result.folders)})
 }
 const principal=canonicalDriveFolder(client.drive)
 return <section className="med-drive-folders" aria-label="Pastas do cliente">
  <header><h3>Documentos · Pastas do Google Drive</h3><span className="cc-tag">{driveDepartments.filter(x=>canonicalDriveFolder(readDriveFolders(client)[x.key])).length} de 5 configuradas</span></header>
  <p>Compartilhe cada pasta como Restrita com o e-mail Google do cliente (Leitor). Cole os links abaixo uma única vez.</p>
  <div className="med-drive-root"><b>Pasta principal</b>{principal?<a href={principal} target="_blank" rel="noopener noreferrer">Abrir pasta principal</a>:<span>Não cadastrada. Configure em Editar cadastro → Google Drive.</span>}</div>
  {!enabled?<p className="med-portal-hint">Habilite a permissão Documentos para exibir os links no Portal.</p>:null}
  <form onSubmit={save}>
   <div className="med-drive-grid">{driveDepartments.map(d=><label key={d.key} className="client-field"><span>{d.label}</span><small>{d.description}</small><input type="url" aria-label={'Pasta '+d.label} placeholder="https://drive.google.com/drive/folders/..." value={values[d.key]||''} onChange={e=>{setValues(v=>({...v,[d.key]:e.target.value}));setMessage('')}} maxLength={2048}/></label>)}</div>
   <p className="med-portal-hint">Campos vazios não aparecem no Portal. Links repetidos entre clientes são bloqueados. Revogue o compartilhamento diretamente no Drive quando necessário.</p>
   <div className="med-portal-actions"><button type="submit" className="primary" disabled={!!expected}>Salvar links das pastas</button></div>
   {message?<p role="status">{message}</p>:null}
  </form>
 </section>
}
