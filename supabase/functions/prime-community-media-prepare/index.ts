import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import jpeg from 'npm:jpeg-js@0.4.4'
import {requestInput,response,sameObject,sha256} from '../_shared/video-http.mjs'
import {downloadCommunityObject,validOriginal,validDerivative} from '../_shared/community-media-http.mjs'
import {sanitizePhoto} from './photo.mjs'
Deno.serve(async req=>{
 const input=await requestInput(req,'submission_id')
 if(input.response)return input.response
 const {authorization,submission_id}=input
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!anon||!service)return response(503,{error:'preparation_unavailable'})
 const caller=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}})
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
 try{
  const {data:user,error:authError}=await caller.auth.getUser(authorization.slice(7))
  if(authError||!user.user||user.user.is_anonymous)return response(401,{error:'unauthorized'})
  const read=()=>caller.rpc('prime_community_media_source',{submission_id})
  const {data:source,error}=await read()
  if(error||!validOriginal(source,user.user.id))return response(404,{error:'submission_unavailable'})
  if(source.media_kind==='video')return response(422,{prepared:false,error:'video_transcode_unavailable',moderated:false})
  // No unsupported format passthrough, no original upload to the derivative bucket.
  const original=await downloadCommunityObject(url,anon,authorization,'prime-private-media',source,3_000_000)
  let cleaned
  try{cleaned=sanitizePhoto(original,jpeg,source)}catch{return response(422,{prepared:false,error:'photo_decode_failed',moderated:false})}
  const hash=await sha256(cleaned.bytes)
  const {data:current,error:changed}=await read()
  if(changed||!validOriginal(current,user.user.id)||!sameObject(source,current))return response(409,{error:'source_changed'})
  const path=submission_id+'.jpg'
  const readDerivative=()=>admin.rpc('prime_community_media_derivative_source',{submission_id})
  const {data:existing,error:lookupError}=await readDerivative()
  if(lookupError)return response(503,{error:'preparation_unavailable'})
  if(!existing){
   // Immutable derivative path: no overwrite, including concurrent retries.
   await admin.storage.from('prime-community-reviewed').upload(path,cleaned.bytes,{contentType:'image/jpeg',upsert:false,cacheControl:'0'})
  }
  const {data:derivative,error:derivativeError}=await readDerivative()
  if(derivativeError||!validDerivative(derivative,submission_id))return response(409,{error:'derivative_unavailable'})
  const retained=await downloadCommunityObject(url,service,'Bearer '+service,'prime-community-reviewed',derivative,1_500_000)
  if(await sha256(retained)!==hash)return response(409,{error:'derivative_conflict'})
  const {data:latest,error:sourceChanged}=await read()
  if(sourceChanged||!validOriginal(latest,user.user.id)||!sameObject(source,latest))return response(409,{error:'source_changed'})
  const {error:recordError}=await admin.rpc('prime_community_media_derivative_record',{submission_id,source_object_id:source.object_id,source_object_version:source.object_version,derivative_path:path,derivative_object_id:derivative.object_id,derivative_object_version:derivative.object_version,byte_sha256:hash,measured_mime:cleaned.mime,measured_size:cleaned.size,measured_width:cleaned.width,measured_height:cleaned.height})
  if(recordError)return response(409,{error:'derivative_record_failed'})
  return response(200,{prepared:true,mime:cleaned.mime,size:cleaned.size,width:cleaned.width,height:cleaned.height,moderated:false})
 }catch{return response(503,{error:'preparation_unavailable'})}
})
