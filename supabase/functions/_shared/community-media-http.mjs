import {boundedBytes,sha256} from './video-http.mjs'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const objectOK=s=>s&&uuid.test(s.object_id)&&typeof s.object_version==='string'&&s.object_version.length>0&&Number.isInteger(s.size)&&s.size>0
export const validOriginal=(s,owner)=>objectOK(s)&&uuid.test(s.asset_id)&&s.path===owner+'/'+s.asset_id+({ 'image/jpeg':'.jpg','video/mp4':'.mp4','video/webm':'.webm'}[s.mime]||'INVALID')&&(s.media_kind==='photo'&&s.mime==='image/jpeg'&&s.size<=3_000_000||s.media_kind==='video'&&['video/mp4','video/webm'].includes(s.mime)&&s.size<=20_000_000)
export const validDerivative=(s,id)=>objectOK(s)&&uuid.test(id)&&s.path===id+'.jpg'&&s.mime==='image/jpeg'&&s.size<=1_500_000
export const validHash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)
export async function downloadCommunityObject(url,key,authorization,bucket,source,max){
 if(!['prime-private-media','prime-community-reviewed'].includes(bucket))throw Error('bucket')
 const path=source.path.split('/').map(encodeURIComponent).join('/')
 const r=await fetch(url+'/storage/v1/object/authenticated/'+bucket+'/'+path,{headers:{apikey:key,authorization},redirect:'error',signal:AbortSignal.timeout(30_000)})
 if(!r.ok||Number(r.headers.get('content-length'))>max)throw Error('storage_unavailable')
 const bytes=await boundedBytes(r.body,max)
 if(bytes.length!==source.size)throw Error('storage_mismatch')
 return bytes
}
