import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {validateVideo} from './parser.mjs'
import {requestInput,response,validSource,sameObject,getVideo,sha256} from '../_shared/video-http.mjs'
Deno.serve(async req=>{
 const input=await requestInput(req)
 if(input.response)return input.response
 const {authorization,asset_id}=input
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!anon||!service)return response(503,{error:'validation_unavailable'})
 const caller=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}})
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
 try{
  const {data:user,error:authError}=await caller.auth.getUser(authorization.slice(7))
  if(authError||!user.user||user.user.is_anonymous)return response(401,{error:'unauthorized'})
  const read=()=>caller.rpc('prime_video_validation_source',{asset_id})
  const {data:source,error}=await read()
  if(error||!validSource(source,asset_id)||!source.path.startsWith(user.user.id+'/'))return response(404,{error:'asset_unavailable'})
  // Use the caller's own RLS-bound storage credentials, not the service key, for validation.
  const bytes=await getVideo(url,anon,authorization,source)
  const result=validateVideo(bytes,{kind:source.kind,expected:source})
  if(!result.valid)return response(422,result)
  const {data:current,error:changed}=await read()
  if(changed||!validSource(current,asset_id)||!sameObject(source,current))return response(409,{error:'asset_changed'})
  const {error:receiptError}=await admin.rpc('prime_video_validation_record',{asset_id,object_id:source.object_id,object_version:source.object_version,byte_sha256:await sha256(bytes),measured_mime:result.mime,measured_size:result.size,measured_width:result.width,measured_height:result.height,measured_duration_ms:result.duration_ms})
  if(receiptError)return response(409,{error:'validation_record_failed'})
  return response(200,result)
 }catch{return response(503,{error:'validation_unavailable'})}
})
