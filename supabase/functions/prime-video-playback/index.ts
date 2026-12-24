import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {requestInput,response,validSource,sameObject,getVideo,sha256,cors} from '../_shared/video-http.mjs'
Deno.serve(async req=>{
 const input=await requestInput(req,'review_id')
 if(input.response)return input.response
 const {authorization,review_id}=input
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!anon||!service)return response(503,{error:'playback_unavailable'})
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
 const caller=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}})
 try{
  const {data:user,error:authError}=await caller.auth.getUser(authorization.slice(7))
  if(authError||!user.user||user.user.is_anonymous)return response(401,{error:'unauthorized'})
  const read=()=>caller.rpc('prime_video_playback_source',{review_id})
  const {data:source,error}=await read()
  if(error||!validSource(source,source?.asset_id)||!(/^[a-f0-9]{64}$/.test(source.byte_sha256)))return response(404,{error:'asset_unavailable'})
  // Fetch via internal service token ONLY after exact per-caller authorization from the database.
  // No path or URLs supplied by caller, and SHA-256 binds the actual returned bytes.
  const bytes=await getVideo(url,service,'Bearer '+service,source)
  if(await sha256(bytes)!==source.byte_sha256)return response(409,{error:'asset_changed'})
  const {data:current,error:changed}=await read()
  if(changed||!validSource(current,source.asset_id)||!sameObject(source,current)||source.byte_sha256!==current.byte_sha256)return response(404,{error:'asset_unavailable'})
  const {error:reviewRecordError}=await admin.rpc('prime_video_review_access_record',{review_id,reviewer:user.user.id,byte_sha256:source.byte_sha256})
  if(reviewRecordError)return response(409,{error:'review_access_failed'})
  // A path-based signed URL is not version-bounded. Return the exact validated bytes instead.
  return new Response(bytes,{status:200,headers:{...cors,'Content-Type':source.mime,'Content-Length':String(bytes.length),'X-Content-Type-Options':'nosniff'}})
 }catch{return response(503,{error:'playback_unavailable'})}
})
