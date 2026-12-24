import {boundedBytes} from '../_shared/video-http.mjs'
export const MODERATION_PROVIDER='openai',MODERATION_MODEL='omni-moderation-latest',POLICY_VERSION='prime-jpeg-safety-v1'
const imageCapable=['sexual','violence','violence/graphic','self-harm','self-harm/intent','self-harm/instructions']
function failure(code){return {valid:false,error:code,approved:false}}
export function interpretModeration(payload){
 if(!payload||typeof payload.id!=='string'||!payload.id||typeof payload.model!=='string'||!/^omni-moderation-(latest|\d{4}-\d{2}-\d{2})$/.test(payload.model)||!Array.isArray(payload.results)||payload.results.length!==1)return failure('invalid_provider_response')
 const r=payload.results[0],categories=r?.categories,scores=r?.category_scores,applies=r?.category_applied_input_types
 if(typeof r?.flagged!=='boolean'||!categories||!scores||!applies)return failure('invalid_provider_response')
 for(const k of imageCapable){
  if(typeof categories[k]!=='boolean'||typeof scores[k]!=='number'||!Number.isFinite(scores[k])||scores[k]<0||scores[k]>1||!Array.isArray(applies[k])||!applies[k].includes('image'))return failure('invalid_provider_response')
 }
 if(!Object.values(categories).every(v=>typeof v==='boolean')||!Object.values(scores).every(v=>Number.isFinite(v)&&v>=0&&v<=1))return failure('invalid_provider_response')
 // A non-flagged safety check cannot establish anonymous-media privacy. Also,
 // unsupported visual categories or high near-threshold scores stay pending.
 const flagged=r.flagged||Object.values(categories).some(Boolean)
 const uncertain=imageCapable.some(k=>scores[k]>=0.25)
 return {valid:true,flagged,uncertain,model:payload.model,safetyPassed:!flagged&&!uncertain,approved:false,reason:flagged?'safety_flagged':uncertain?'safety_uncertain':'privacy_review_required'}
}
function base64(bytes){
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(binary)
}
export async function moderateJPEG(bytes,{key,fetcher=fetch}={}){
 if(!key)return failure('provider_unavailable')
 if(!(bytes instanceof Uint8Array)||bytes.length<32||bytes.length>1_500_000||bytes[0]!==0xff||bytes[1]!==0xd8)return failure('invalid_derivative')
 try{
  const res=await fetcher('https://api.openai.com/v1/moderations',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({model:MODERATION_MODEL,input:[{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+base64(bytes)}}]}),redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok)return failure('provider_unavailable')
  const data=JSON.parse(new TextDecoder().decode(await boundedBytes(res.body,128000)))
  return interpretModeration(data)
 }catch{return failure('provider_unavailable')}
}
