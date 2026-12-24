import {test} from 'node:test'
import assert from 'node:assert/strict'
import jpeg from 'jpeg-js'
import {interpretModeration,moderateJPEG} from '../supabase/functions/prime-community-media-auto-review/provider.mjs'
const fields=['sexual','violence','violence/graphic','self-harm','self-harm/intent','self-harm/instructions']
function reply(){return {id:'mod_test',model:'omni-moderation-latest',results:[{flagged:false,categories:Object.fromEntries(fields.map(k=>[k,false])),category_scores:Object.fromEntries(fields.map(k=>[k,.001])),category_applied_input_types:Object.fromEntries(fields.map(k=>[k,['image']]))}]}}
test('clean real-format mocked moderation response never authorizes anonymous publication',()=>{
 const r=interpretModeration(reply());assert.equal(r.valid,true);assert.equal(r.safetyPassed,true);assert.equal(r.approved,false);assert.equal(r.reason,'privacy_review_required')
})
test('flagged, uncertain, malformed or non-image provider responses fail closed',()=>{
 const flagged=reply();flagged.results[0].categories.sexual=true;assert.equal(interpretModeration(flagged).reason,'safety_flagged')
 const uncertain=reply();uncertain.results[0].category_scores.violence=.33;assert.equal(interpretModeration(uncertain).reason,'safety_uncertain')
 const missing=reply();delete missing.results[0].categories.sexual;assert.equal(interpretModeration(missing).valid,false)
 const text=reply();text.results[0].category_applied_input_types.sexual=['text'];assert.equal(interpretModeration(text).valid,false)
 assert.equal(interpretModeration({results:[]}).valid,false)
})
test('no key/no external call and exact image only transferred when configured in mocked client',async()=>{
 let calls=0;const image=jpeg.encode({width:32,height:32,data:new Uint8Array(4096).fill(150)},80).data
 const fetcher=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/moderations');assert.equal(opts.redirect,'error');const b=JSON.parse(opts.body);assert.deepEqual(Object.keys(b),['model','input']);assert.match(b.input[0].image_url.url,/^data:image\/jpeg;base64,/);return new Response(JSON.stringify(reply()),{status:200})}
 assert.equal((await moderateJPEG(image,{fetcher})).error,'provider_unavailable');assert.equal(calls,0)
 assert.equal((await moderateJPEG(image,{key:'test-only',fetcher})).approved,false);assert.equal(calls,1)
 assert.equal((await moderateJPEG(image,{key:'test-only',fetcher:async()=>new Response('',{status:429})})).valid,false)
})
