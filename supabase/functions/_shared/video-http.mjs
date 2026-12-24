export const cors={
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
 'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Cache-Control':'no-store',
}
export const response=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function requestInput(req,field='asset_id'){
 if(req.method==='OPTIONS')return {response:new Response(null,{status:204,headers:cors})}
 if(req.method!=='POST')return {response:response(405,{error:'method'})}
 const authorization=req.headers.get('authorization')
 if(!authorization||!/^Bearer [\w.-]+$/.test(authorization))return {response:response(401,{error:'unauthorized'})}
 try{
  const raw=await boundedBytes(req.body,1024)
  const data=JSON.parse(new TextDecoder().decode(raw))
  if(!data||typeof data[field]!=='string'||!uuid.test(data[field])||Object.keys(data).length!==1)throw Error(field)
  return {authorization,[field]:data[field].toLowerCase()}
 }catch{return {response:response(400,{error:field})}}
}
export async function boundedBytes(stream,max){
 if(!stream)throw Error('missing_stream')
 const reader=stream.getReader(),pieces=[];let total=0
 try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>max)throw Error('size_limit');pieces.push(value)}}
 catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let offset=0;for(const x of pieces){bytes.set(x,offset);offset+=x.length}
 return bytes
}
export async function sha256(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')}
export function validSource(source,asset_id){
 return source&&source.asset_id===asset_id&&uuid.test(source.asset_id)&&uuid.test(source.object_id)&&typeof source.object_version==='string'&&source.object_version.length>0&&typeof source.path==='string'&&source.path.split('/').length===2&&uuid.test(source.path.split('/')[0])&&source.path.split('/')[1]===asset_id+(source.mime==='video/mp4'?'.mp4':'.webm')&&['video/mp4','video/webm'].includes(source.mime)&&Number.isInteger(source.size)&&source.size>0&&source.size<=20_000_000
}
export function sameObject(a,b){return a.object_id===b.object_id&&a.object_version===b.object_version&&a.path===b.path&&a.size===b.size}
export async function getVideo(url,key,authorization,source){
 const path=source.path.split('/').map(encodeURIComponent).join('/')
 const r=await fetch(url+'/storage/v1/object/authenticated/prime-private-media/'+path,{headers:{apikey:key,authorization},redirect:'error',signal:AbortSignal.timeout(30_000)})
 if(!r.ok||Number(r.headers.get('content-length'))>20_000_000)throw Error('storage_unavailable')
 const bytes=await boundedBytes(r.body,20_000_000)
 if(bytes.length!==source.size)throw Error('storage_mismatch')
 return bytes
}
