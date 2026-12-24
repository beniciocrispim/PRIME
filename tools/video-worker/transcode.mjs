// Offline/worker primitive. Not an authenticated public endpoint; never execute on
// untrusted network input unless isolated, resource-limited worker requirements are met.
import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {validateVideo} from '../../supabase/functions/prime-video-validate/parser.mjs'
const run=(command,args,timeout=35_000)=>new Promise((resolve,reject)=>{
 let child,output='',size=0,done=false
 try{child=spawn(command,args,{stdio:['ignore','pipe','pipe'],shell:false,windowsHide:true})}catch(e){return reject(e)}
 const end=e=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(output)}
 const timer=setTimeout(()=>{child.kill('SIGKILL');end(Error('worker_timeout'))},timeout)
 for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{size+=b.length;if(size>256_000){child.kill('SIGKILL');end(Error('worker_log_limit'))}else output+=b.toString()})
 child.on('error',end);child.on('close',code=>end(code===0?null:Error('worker_codec_failed')))
})
export async function sanitizeVideo(bytes,{ffmpeg='ffmpeg',ffprobe='ffprobe'}={}){
 const initial=validateVideo(bytes)
 if(!initial.valid)throw Error('unsupported_input')
 const dir=await mkdtemp(join(tmpdir(),'prime-clean-video-'))
 try{
  const source=join(dir,'source.'+(initial.mime==='video/mp4'?'mp4':'webm')),out=join(dir,'derivative.mp4')
  await writeFile(source,bytes,{mode:0o600})
  // Bounded, local-only input; discard audio, subtitles, data, attachments, all
  // original metadata/chapters. Transcode actual frames; never copy compressed stream.
  await run(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file,pipe','-threads','1','-i',source,'-map','0:v:0','-an','-sn','-dn','-map_metadata','-1','-map_chapters','-1','-t','60','-vf',"scale='min(720,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,fps=25",'-c:v','libx264','-threads','1','-preset','veryfast','-crf','24','-maxrate','1200k','-bufsize','2400k','-pix_fmt','yuv420p','-metadata','title=','-metadata','comment=','-movflags','+faststart','-fs','12000000','-y',out])
  const info=await stat(out);if(info.size>12_000_000||info.size<32)throw Error('worker_output_size')
  const clean=await readFile(out)
  const technical=validateVideo(clean)
  if(!technical.valid||technical.mime!=='video/mp4'||Math.max(technical.width,technical.height)>720||technical.duration_ms>60_000||Math.abs(technical.duration_ms-initial.duration_ms)>Math.max(500,initial.duration_ms*.05))throw Error('worker_output_validate')
  const probe=JSON.parse(await run(ffprobe,['-v','error','-show_format','-show_streams','-show_chapters','-print_format','json',out]))
  if(probe.streams.length!==1||probe.streams[0].codec_type!=='video'||probe.streams[0].codec_name!=='h264'||probe.chapters?.length)throw Error('worker_output_tracks')
  const tags={...probe.format.tags,...probe.streams[0].tags}
  // Allow only codec/container-generated technical tags, not arbitrary source metadata.
  if(Object.keys(tags).some(k=>!['major_brand','minor_version','compatible_brands','encoder','language','handler_name','vendor_id'].includes(k)))throw Error('worker_output_metadata')
  return {bytes:clean,mime:technical.mime,size:technical.size,width:technical.width,height:technical.height,duration_ms:technical.duration_ms,moderated:false}
 }finally{await rm(dir,{recursive:true,force:true})}
}
