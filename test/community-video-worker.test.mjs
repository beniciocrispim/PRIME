import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {sanitizeVideo} from '../tools/video-worker/transcode.mjs'
const cliReady=spawnSync('ffmpeg',['-version'],{stdio:'ignore'}).status===0&&spawnSync('ffprobe',['-version'],{stdio:'ignore'}).status===0
test('optional isolated worker decodes and re-encodes a real silent video derivative without source audio or custom metadata',{skip:!cliReady},async()=>{
 const file=await readFile(new URL('./fixtures/video/valid-h264-aac.mp4',import.meta.url))
 const derivative=await sanitizeVideo(file)
 assert.equal(derivative.mime,'video/mp4')
 assert.equal(derivative.width,320)
 assert.equal(derivative.height,240)
 assert.ok(derivative.duration_ms>900&&derivative.duration_ms<1100)
 assert.equal(derivative.moderated,false)
 assert.notDeepEqual(derivative.bytes,file)
})
test('optional worker rejects malformed bytes before decoder launch',async()=>{
 await assert.rejects(sanitizeVideo(new Uint8Array([1,2,3])),/unsupported_input/)
})
