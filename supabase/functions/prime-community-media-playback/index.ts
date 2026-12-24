import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {requestInput,response,sameObject,sha256,cors} from '../_shared/video-http.mjs'
import {downloadCommunityObject,validDerivative,validHash} from '../_shared/community-media-http.mjs'
Deno.serve(async req=>{
 const input=await requestInput(req,'submission_id')
 if(input.response)return input.response
 const {authorization,submission_id}=input
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!anon||!service)return response(503,{error:'media_unavailable'})
 const caller=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}})
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
 try{
  const {data:user,error:authError}=await caller.auth.getUser(authorization.slice(7))
  if(authError||!user.user||user.user.is_anonymous)return response(401,{error:'unauthorized'})
  const read=()=>caller.rpc('prime_community_media_playback_source',{submission_id})
  const {data:source,error}=await read()
  if(error||!validDerivative(source,submission_id)||!validHash(source.byte_sha256))return response(404,{error:'media_unavailable'})
  const bytes=await downloadCommunityObject(url,service,'Bearer '+service,'prime-community-reviewed',source,1_500_000)
  if(await sha256(bytes)!==source.byte_sha256)return response(409,{error:'derivative_changed'})
  const {data:current,error:changed}=await read()
  if(changed||!validDerivative(current,submission_id)||!sameObject(source,current)||current.byte_sha256!==source.byte_sha256)return response(404,{error:'media_unavailable'})
  const {error:accessError}=await admin.rpc('prime_community_media_access_record',{submission_id,reviewer:user.user.id,byte_sha256:source.byte_sha256})
  if(accessError)return response(409,{error:'review_access_failed'})
  return new Response(bytes,{status:200,headers:{...cors,'Content-Type':'image/jpeg','Content-Length':String(bytes.length),'X-Content-Type-Options':'nosniff'}})
 }catch{return response(503,{error:'media_unavailable'})}
})
