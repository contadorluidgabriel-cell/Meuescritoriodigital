const folderPath=/^\/drive\/(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]{10,128})\/?$/

function folderId(value) {
  if(typeof value!=='string')return null
  try {
    const url=new URL(value)
    if(url.origin!=='https://drive.google.com' || url.username || url.password)return null
    return url.pathname.match(folderPath)?.[1] ?? null
  } catch {return null}
}

export function clientDriveLink(data) {
  const id=folderId(data?.client?.drive)
  if(!id || !Array.isArray(data.payload.med_clientes))return null
  const clients=data.payload.med_clientes.filter(client=>folderId(client?.drive)===id)
  if(clients.length!==1)return null
  return 'https://drive.google.com/drive/folders/'+id
}
