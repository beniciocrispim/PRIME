import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {validateVideo} from '../supabase/functions/prime-video-validate/parser.mjs'
import {boundedBytes,requestInput,sha256,validSource,sameObject} from '../supabase/functions/_shared/video-http.mjs'
const fixture=(f)=>readFile(new URL('./fixtures/video/'+f,import.meta.url))
test('real 320×240 silent H.264 MP4 and VP9 WebM (ffmpeg synthetic color frames)',async()=>{
 for(const [file,mime] of [['valid-h264.mp4','video/mp4'],['valid-vp9.webm','video/webm']]){
  const bytes=await fixture(file)
  const result=validateVideo(bytes,{expected:{mime,size:bytes.length,width:320,height:240,duration_ms:1000}})
  assert.equal(result.valid,true,JSON.stringify(result))
  assert.equal(result.mime,mime)
  assert.equal(result.width,320)
  assert.equal(result.height,240)
  assert.equal(result.duration_ms,1000)
  assert.equal(result.moderated,false)
 }
})
test('reject arbitrary header, truncation, invalid lengths, audio-only/missing tracks, metadata disagreement',async()=>{
 const mp4=await fixture('valid-h264.mp4'),webm=await fixture('valid-vp9.webm')
 assert.equal(validateVideo(Buffer.from('0000ftypisom'+'.'.repeat(200))).valid,false)
 for(const b of [mp4,webm]){
  for(const pct of [.1,.5,.9,.99])assert.equal(validateVideo(b.subarray(0,Math.floor(b.length*pct))).valid,false)
  assert.equal(validateVideo(b,{expected:{mime:'audio/mp3',size:b.length,width:320,height:240,duration_ms:1000}}).valid,false)
  assert.equal(validateVideo(b,{expected:{mime:validateVideo(b).mime,size:b.length,width:1,height:1,duration_ms:1000}}).valid,false)
 }
 let falseMdat=Buffer.from(mp4);falseMdat.write('free',falseMdat.indexOf(Buffer.from('mdat')))
 assert.equal(validateVideo(falseMdat).valid,false)
 const malformed=Buffer.from(mp4);malformed.writeUInt32BE(0xffffffff,0)
 assert.equal(validateVideo(malformed).valid,false)
})
test('proxy rejects extra input, validates strict source, bounds chunks and binds SHA-256',async()=>{
 const asset='aaaaaaaa-1111-1111-1111-111111111111',owner='bbbbbbbb-1111-1111-1111-111111111111',object='cccccccc-1111-1111-1111-111111111111'
 const req=(body)=>new Request('https://example.invalid',{method:'POST',body:JSON.stringify(body),headers:{Authorization:'Bearer a.b.c'}})
 assert.equal((await requestInput(req({review_id:asset}),'review_id')).review_id,asset)
 assert.equal((await requestInput(req({review_id:asset,path:'escape'}),'review_id')).response.status,400)
 const src={asset_id:asset,object_id:object,object_version:'v0',path:owner+'/'+asset+'.mp4',mime:'video/mp4',size:10}
 assert.equal(validSource(src,asset),true)
 assert.equal(validSource({...src,path:'../'+asset+'.mp4'},asset),false)
 assert.equal(sameObject(src,{...src,object_version:'v1'}),false)
 await assert.rejects(boundedBytes(new Response(new Uint8Array(12)).body,10))
 assert.equal(await sha256(new Uint8Array([1,2,3])),'039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81')
})
test('H.264/AAC and VP8/Opus track combinations; reject corrupt encoded frame and invalid byte stream',async()=>{
 const mp4=await fixture('valid-h264-aac.mp4'),webm=await fixture('valid-vp8-opus.webm')
 assert.equal(validateVideo(mp4).valid,true)
 assert.equal(validateVideo(webm).valid,true)
 const bad=Buffer.from(mp4)
 const mdat=bad.indexOf(Buffer.from('mdat'))+4
 bad.writeUInt32BE(0xffffffff,mdat)
 assert.equal(validateVideo(bad).valid,false)
 const badWebm=Buffer.from(webm)
 const sync=badWebm.indexOf(Buffer.from([0x9d,1,0x2a]))
 assert.ok(sync>0)
 badWebm[sync]=0xff
 assert.equal(validateVideo(badWebm).valid,false)
})
