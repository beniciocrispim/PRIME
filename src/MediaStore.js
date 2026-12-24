import { sb, ask } from './store.js'
import { MEDIA_BUCKET, mediaPath } from './MediaFile.js'
const bucket=()=>sb.storage.from(MEDIA_BUCKET)
export async function loadMedia(owner,{kind='all',audience='private',limit=24,offset=0}={}) {
  if(!sb)return []
  let query=sb.from('prime_media_items').select('*,prime_media_assets(*)').eq('owner',owner).eq('status','ready').order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+limit-1)
  if(kind&&kind!=='all')query=query.eq('kind',kind)
  if(audience)query=query.eq('audience',audience)
  const rows=await ask(query)
  return rows.map(item=>({...item,assets:[...(item.prime_media_assets||[])].sort((a,b)=>a.position-b.position)}))
}
export async function loadMediaItem(id){
  if(!sb)return null
  const row=await ask(sb.from('prime_media_items').select('*,prime_media_assets(*)').eq('id',id).maybeSingle())
  return row?{...row,assets:[...(row.prime_media_assets||[])].sort((a,b)=>a.position-b.position)}:null
}
export async function downloadMedia(asset){
  return ask(bucket().download(asset.path))
}
export async function signedMediaURL(asset,seconds=300) {
  // Short-lived scoped read grants, issued only through the bucket's RLS.
  // Keep the response URL in memory; never save it inside vault/saved drafts.
  const response=await ask(bucket().createSignedUrl(asset.path,seconds))
  if(!response?.signedUrl)throw Error('Mídia indisponível.')
  return response.signedUrl
}
export async function saveMedia(owner,draft,onProgress=()=>{},signal){
  if(!sb)return {id:draft.id,owner,kind:draft.kind,caption:draft.caption,layout:draft.layout,assets:draft.assets,status:'ready',audience:'private',local:true,created_at:new Date(draft.when).toISOString()}
  const session=(await sb.auth.getSession()).data?.session
  if(!session||session.user.id!==owner)throw Error('media_access')
  const { id,kind,caption,layout,assets }=draft
  const metadata=assets.map(({id,mime,size,width,height,duration_ms})=>({id,mime,size,width,height,duration_ms}))
  await ask(sb.rpc('prime_media_reserve',{item:id,kind,caption,layout,files:metadata}))
  const already=await loadMediaItem(id)
  if(already?.status==='ready'){await ask(sb.rpc('prime_media_edit',{item:id,new_caption:caption,new_layout:layout}));return await loadMediaItem(id)}
  let uploadedBytes=0
  const total=assets.reduce((n,a)=>n+a.size,0)
  for(const asset of assets){
    if(signal?.aborted)throw Error('abort')
    const path=mediaPath(owner,asset.id,asset.mime)
    const result=await bucket().exists(path)
    const existing=result.data
    if(!existing&&result.error&&result.error.code!=='NoSuchKey'&&result.error.status!==404)throw result.error
    if(!existing){
      // Direct private Storage upload. XHR provides actual byte progress and abort, never sends credentials to another origin.
      const url=new URL(import.meta.env.VITE_SUPABASE_URL)
      const endpoint=url.origin+'/storage/v1/object/'+MEDIA_BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/')
      await new Promise((resolve,reject)=>{
        const xhr=new XMLHttpRequest()
        const abort=()=>xhr.abort()
        const unbind=()=>signal?.removeEventListener('abort',abort)
        xhr.open('POST',endpoint);xhr.setRequestHeader('Authorization','Bearer '+session.access_token)
        xhr.setRequestHeader('apikey',import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);xhr.setRequestHeader('Content-Type',asset.mime);xhr.setRequestHeader('x-upsert','false')
        xhr.setRequestHeader('Cache-Control','no-store')
        xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.min(99,Math.round((uploadedBytes+e.loaded)/total*100)))}
        xhr.onload=()=>{unbind();if(xhr.status>=200&&xhr.status<300)resolve();else reject(Error('Falha no envio ('+xhr.status+'). Tente novamente.'))}
        xhr.onerror=()=>{unbind();reject(Error('network'))};xhr.onabort=()=>{unbind();reject(Error('abort'))}
        xhr.timeout=90000;xhr.ontimeout=()=>{unbind();reject(Error('network'))}
        signal?.addEventListener('abort',abort,{once:true})
        if(signal?.aborted){unbind();reject(Error('abort'));return}
        xhr.send(asset.blob)
      })
    }
    uploadedBytes+=asset.size;onProgress(Math.min(99,Math.round(uploadedBytes/total*100)))
  }
  if(signal?.aborted)throw Error('abort')
  await ask(sb.rpc('prime_media_commit',{item:id}))
  await ask(sb.rpc('prime_media_edit',{item:id,new_caption:caption,new_layout:layout}))
  onProgress(100)
  return await loadMediaItem(id)
}
export async function removeMedia(item){
  if(!sb)return
  await ask(sb.rpc('prime_media_begin_delete',{item:item.id}))
  const paths=item.assets?.map(a=>a.path).filter(Boolean)||[]
  if(paths.length)await ask(bucket().remove(paths))
  await ask(sb.rpc('prime_media_remove',{item:item.id}))
}
export async function loadPendingMedia(owner){
  if(!sb)return []
  const rows=await ask(sb.from('prime_media_items').select('*,prime_media_assets(*)').eq('owner',owner).in('status',['draft','deleting']).order('created_at',{ascending:false}).limit(40))
  return rows.map(item=>({...item,assets:[...(item.prime_media_assets||[])].sort((a,b)=>a.position-b.position)}))
}
