import {driveDepartments,driveFolderId,canonicalDriveFolder,readDriveFolders,folderIds} from '../src/lib/portalDriveFolders.js'
// Fail closed for duplicates across any client's principal or department folder.
function authorizedFolder(data,value){
 const id=driveFolderId(value),clients=data?.payload?.med_clientes
 if(!id||!Array.isArray(clients))return null
 const matches=clients.filter(c=>folderIds(c).includes(id))
 if(matches.length!==1)return null
 const own=matches[0],client=data.client
 if(own!==client&&(!client?.id||String(own?.id)!==String(client.id)))return null
 if(folderIds(own).filter(x=>x===id).length!==1)return null
 return canonicalDriveFolder(value)
}
export function clientDriveLink(data){return authorizedFolder(data,data?.client?.drive)}
export function clientDriveDepartments(data){
 const values=readDriveFolders(data?.client||{})
 return driveDepartments.flatMap(({key,label,description})=>{
  const url=authorizedFolder(data,values[key]);return url?[{key,label,description,url}]:[]
 })
}
