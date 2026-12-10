// The server reads existing Drive PDFs. It never changes their bytes or sharing.
const driveHost='drive.google.com'
const api='https://www.googleapis.com/drive/v3/'
const validId=value=>typeof value==='string' && /^[A-Za-z0-9_-]{10,128}$/.test(value)

function linkId(value,path) {
  if(typeof value!=='string')return null
  try {
    const url=new URL(value)
    if(url.origin!=='https://'+driveHost || url.username || url.password)return null
    const match=url.pathname.match(path)
    return validId(match?.[1])?match[1]:null
  } catch {return null}
}

export const driveFolderId=value=>linkId(value,/^\/drive\/(?:u\/\d+\/)?folders\/([^/]+)\/?$/)
export const driveFileId=value=>linkId(value,/^\/file\/d\/([^/]+)(?:\/view|\/preview)?\/?$/)

export function clientDriveFolder(data) {
  const id=driveFolderId(data?.client?.drive)
  if(!id || !Array.isArray(data.payload.med_clientes)) return null
  return data.payload.med_clientes.filter(client=>driveFolderId(client?.drive)===id).length===1?id:null
}

export function createDriveDocuments({accessToken,fetchImpl=fetch,maxBytes}) {
  async function request(path,params,token) {
    const url=new URL(path,api)
    url.search=new URLSearchParams(params).toString()
    const response=await fetchImpl(url,{headers:{Authorization:'Bearer '+token},
      redirect:'error',signal:AbortSignal.timeout(8000)})
    if(!response.ok) throw Error('Drive indisponível.')
    return response
  }
  async function privateResource(id,token) {
    const result=await request('files/'+id+'/permissions',{
      supportsAllDrives:'true',fields:'nextPageToken,permissions(type)',pageSize:'100',
    },token).then(r=>r.json())
    return !result.nextPageToken && Array.isArray(result.permissions) && result.permissions.length>0 &&
      result.permissions.every(permission=>permission.type==='user' || permission.type==='group')
  }
  async function validate(id,folder,token) {
    if(!validId(id) || !validId(folder) || !token)return false
    const result=await request('files/'+id,{
      supportsAllDrives:'true',fields:'id,parents,mimeType,trashed,size,capabilities(canDownload)',
    },token).then(r=>r.json())
    const size=Number(result.size)
    if(result.id!==id || result.trashed!==false || result.mimeType!=='application/pdf' ||
       !Number.isSafeInteger(size) || size<1 || size>maxBytes ||
       result.capabilities?.canDownload!==true || !Array.isArray(result.parents) ||
       result.parents.length!==1 || result.parents[0]!==folder)return false
    return await privateResource(folder,token) && await privateResource(id,token)
  }
  async function canPublish(id,folder) {
    try { return await validate(id,folder,await accessToken()) } catch { return false }
  }
  async function download(id,folder) {
    try {
      const token=await accessToken()
      if(!await validate(id,folder,token))return null
      const response=await request('files/'+id,{alt:'media',supportsAllDrives:'true'},token)
      if(response.headers.get('content-type')?.split(';')[0]!=='application/pdf' ||
         Number(response.headers.get('content-length'))>maxBytes || !response.body)return null
      let size=0
      const chunks=[]
      for await(const chunk of response.body){
        size+=chunk.length
        if(size>maxBytes)return null
        chunks.push(chunk)
      }
      return size?Buffer.concat(chunks,size):null
    } catch {return null}
  }
  return {canPublish,download}
}
