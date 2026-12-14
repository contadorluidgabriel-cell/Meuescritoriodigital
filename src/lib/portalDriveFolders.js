// Stored with the existing client snapshot; never creates or shares a Drive folder.
export const driveDepartments=Object.freeze([
 {key:'contabil',label:'Contábil',description:'Balanços e demonstrações'},
 {key:'fiscal',label:'Fiscal',description:'Guias, declarações e apurações'},
 {key:'pessoal',label:'Departamento Pessoal',description:'Folha e documentos trabalhistas'},
 {key:'societario',label:'Societário',description:'Cadastro, contratos e certidões'},
 {key:'administrativo',label:'Administrativo',description:'Contratos de serviços e documentos complementares'}
])
export function driveFolderId(value){
 if(typeof value!=='string'||value.length>2048)return null
 try{const u=new URL(value.trim());if(u.origin!=='https://drive.google.com'||u.username||u.password)return null;return u.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]{10,128})\/?$/)?.[1]||null}catch{return null}
}
export const canonicalDriveFolder=value=>{const id=driveFolderId(value);return id?'https://drive.google.com/drive/folders/'+id:null}
export function readDriveFolders(client={}){
 return Object.fromEntries(driveDepartments.map(({key})=>[key,typeof client.portalDriveFolders?.[key]==='string'?client.portalDriveFolders[key]:'']))
}
export function validateDriveFolders(client,values){
 const folders={},seen=new Set(),root=driveFolderId(client?.drive)
 if(root)seen.add(root)
 for(const {key,label} of driveDepartments){
  const raw=values?.[key]
  if(raw==null||typeof raw==='string'&&!raw.trim())continue
  const url=canonicalDriveFolder(raw),id=driveFolderId(raw)
  if(!url)return {error:label+': informe um link de pasta do Google Drive.'}
  if(seen.has(id))return {error:label+': esta pasta já está vinculada a outro campo deste cliente.'}
  seen.add(id);folders[key]=url
 }
 return {folders}
}
export function folderIds(client){return [driveFolderId(client?.drive),...Object.values(readDriveFolders(client)).map(driveFolderId)].filter(Boolean)}
export function saveDriveFolders(office,clientId,values){
 const matches=Array.isArray(office?.clients)?office.clients.filter(c=>String(c?.id)===String(clientId)):[]
 if(!clientId||matches.length!==1||matches[0].status!=='Ativo')return false
 const client=matches[0],result=validateDriveFolders(client,values)
 if(result.error)return false
 const others=new Set(office.clients.filter(c=>c!==client).flatMap(folderIds))
 if(others.has(driveFolderId(client.drive))||Object.values(result.folders).some(url=>others.has(driveFolderId(url))))return false
 client.portalDriveFolders=result.folders
 return true
}
