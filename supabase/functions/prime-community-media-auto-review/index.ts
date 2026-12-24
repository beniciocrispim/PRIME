import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {requestInput,response,sameObject,sha256,boundedBytes,cors} from '../_shared/video-http.mjs'
import {downloadCommunityObject,validDerivative,validHash} from '../_shared/community-media-http.mjs'
import {moderateJPEG,MODERATION_PROVIDER,MODERATION_MODEL,POLICY_VERSION} from './provider.mjs'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(req.method!=='POST')return response(405,{error:'method'})
 const authorization=req.headers.get('authorization')
 if(!authorization||!/^Bearer [\w.-]+$/.test(authorization))return response(401,{error:'unauthorized'})
 let submission_id
 try{
  const data=JSON.parse(new TextDecoder().decode(await boundedBytes(req.body,1024)))
  if(!data||Object.keys(data).length!==2||data.consent!==true||typeof data.submission_id!=='string'||!uuid.test(data.submission_id))throw Error('consent')
  submission_id=data.submission_id.toLowerCase()
 }catch{return response(400,{error:'explicit_consent_required'})}
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),key=Deno.env.get('PRIME_OPENAI_MODERATION_KEY')
 if(!url||!anon||!service||!key)return response(503,{error:'provider_unavailable',approved:false})
 const caller=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}})
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})
 try{
  const {data:user,error:authError}=await caller.auth.getUser(authorization.slice(7))
  if(authError||!user.user||user.user.is_anonymous)return response(401,{error:'unauthorized'})
  const read=()=>caller.rpc('prime_community_media_auto_source',{submission_id,consent:true})
  // SQL must independently require current verified adult and exact owner consent.
  const {data:source,error}=await read()
  if(error||!validDerivative(source,submission_id)||!validHash(source.byte_sha256))return response(404,{error:'submission_unavailable'})
  const bytes=await downloadCommunityObject(url,service,'Bearer '+service,'prime-community-reviewed',source,1_500_000)
  if(await sha256(bytes)!==source.byte_sha256)return response(409,{error:'derivative_changed'})
  const {data:current,error:changed}=await read()
  if(changed||!validDerivative(current,submission_id)||!sameObject(source,current)||current.byte_sha256!==source.byte_sha256)return response(404,{error:'submission_unavailable'})
  // Only the derivative bytes; no account ID, source file, caption, metadata or contact sent.
  const result=await moderateJPEG(bytes,{key})
  if(!result.valid)return response(503,{error:result.error,approved:false})
  const {data:latest,error:latestError}=await read()
  if(latestError||!validDerivative(latest,submission_id)||!sameObject(source,latest)||latest.byte_sha256!==source.byte_sha256)return response(409,{error:'submission_changed'})
  // Safety classification does not perform identity/privacy moderation. No automatic
  // publication until an independently validated privacy check exists and is deployed.
  const {error:recordError}=await admin.rpc('prime_community_media_auto_decide',{submission_id,byte_sha256:source.byte_sha256,provider:MODERATION_PROVIDER,model:MODERATION_MODEL,policy_version:POLICY_VERSION,approved:result.safetyPassed,reason:result.reason,privacy_provider:null,privacy_confirmed:false})
  if(recordError)return response(409,{error:'review_record_failed',approved:false})
  return response(200,{reviewed:true,approved:false,safetyPassed:result.safetyPassed,reason:result.reason,privacyReviewRequired:true})
 }catch{return response(503,{error:'provider_unavailable',approved:false})}
})
