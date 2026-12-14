import {driveDepartments,driveFolderId,canonicalDriveFolder,readDriveFolders,folderIds} from '../src/lib/portalDriveFolders.js'
// Build an ephemeral index per projection; never cache ownership across requests.
function folderIndex(data){
 const index=new Map(),clients=data?.payload?.med_clientes
 if(!Array.isArray(clients))return index
 for(const client of clients){
  if(!client||typeof client!=='object')continue
  for(const id of folderIds(client)){
   if(index.has(id))index.set(id,null)
   else index.set(id,client)
  }
 }
 return index
}
function authorizedFolder(data,value,index){
 const id=driveFolderId(value),own=id&&index.get(id),client=data?.client
 if(!own||!client)return null
 if(own!==client&&(!client.id||String(own.id)!==String(client.id)))return null
 return canonicalDriveFolder(value)
}
export function clientDriveLink(data){return authorizedFolder(data,data?.client?.drive,folderIndex(data))}
export function clientDriveDepartments(data){return clientDriveProjection(data).driveDepartments}
export function clientDriveProjection(data){
 const index=folderIndex(data),values=readDriveFolders(data?.client||{})
 return {
  driveFolderUrl:authorizedFolder(data,data?.client?.drive,index),
  driveDepartments:driveDepartments.flatMap(({key,label,description})=>{
   const url=authorizedFolder(data,values[key],index);return url?[{key,label,description,url}]:[]
  })
 }
}
