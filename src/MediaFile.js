export const MEDIA_BUCKET='prime-private-media'
export const LIMITS=Object.freeze({sourcePhoto:15000000,photo:3000000,video:20000000,maxDurationMs:60000,storyMs:30000,maxFiles:10,maxDimension:4096})
export function mediaMagic(bytes) {
  if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg'
  if(bytes.length>=8&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)return 'image/png'
  const s=(a,b)=>String.fromCharCode(...bytes.slice(a,b))
  if(bytes.length>=12&&s(0,4)==='RIFF'&&s(8,12)==='WEBP')return 'image/webp'
  if(bytes.length>=12&&s(4,8)==='ftyp') {
    const brand=s(8,12)
    if(['heic','heix','hevc','hevx','mif1','msf1','avif','avis'].includes(brand))return 'unsupported'
    return 'video/mp4'
  }
  if(bytes.length>=4&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return 'video/webm'
  return 'unsupported'
}
export function mediaPath(owner,id,mime) {
  const ext={'image/jpeg':'jpg','video/mp4':'mp4','video/webm':'webm'}[mime]
  if(!ext)throw Error('Formato de mídia inválido.')
  return owner+'/'+id+'.'+ext
}
export function validateMeta(m,kind='post') {
  const video=m.mime==='video/mp4'||m.mime==='video/webm'
  if(kind==='short'&&!video)throw Error('Escolha um vídeo para Curtos.')
  if(!video&&m.mime!=='image/jpeg')throw Error('Formato não aceito.')
  if(!Number.isInteger(m.width)||!Number.isInteger(m.height)||m.width<1||m.height<1||Math.max(m.width,m.height)>LIMITS.maxDimension)throw Error('A resolução é incompatível. Use uma mídia com até 4.096 px por lado.')
  if(!Number.isInteger(m.size)||m.size<=0||m.size>(video?LIMITS.video:LIMITS.photo))throw Error(video?'O vídeo deve ter até 20 MB.':'A foto deve ter até 3 MB após o recorte.')
  if(video&&(!Number.isFinite(m.duration_ms)||m.duration_ms<1||m.duration_ms>(kind==='story'?LIMITS.storyMs:LIMITS.maxDurationMs)))throw Error(kind==='story'?'Use um vídeo de até 30 segundos.':'Use um vídeo de até 60 segundos.')
  if(!video&&m.duration_ms!==0)throw Error('A foto não deve ter duração.')
  return true
}
const withTimeout=(promise,ms=12000)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('A mídia demorou para abrir. Tente outro arquivo.')),ms)
  promise.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)})
})
export async function inspectMedia(file,kind='post') {
  if(!file||!file.size||file.size>LIMITS.video)throw Error('Escolha uma mídia de até 20 MB.')
  const detected=mediaMagic(new Uint8Array(await file.slice(0,64).arrayBuffer()))
  if(detected==='unsupported')throw Error('Formato incompatível. Escolha JPG, PNG, WebP, MP4 ou WebM (converta HEIC/MOV se necessário).')
  const photo=detected.startsWith('image/')
  if(photo&&kind==='short')throw Error('Curtos precisam de um vídeo.')
  if(photo&&file.size>LIMITS.sourcePhoto)throw Error('Escolha uma foto de até 15 MB.')
  const url=URL.createObjectURL(file)
  try {
    if(photo) {
      const img=new Image()
      await withTimeout(new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Não consegui abrir esta foto.'));img.src=url}))
      if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>50000000)throw Error('Foto grande demais para editar com segurança.')
      const max=1920, ratio=Math.min(1,max/img.naturalWidth,max/img.naturalHeight)
      const canvas=document.createElement('canvas')
      canvas.width=Math.round(img.naturalWidth*ratio); canvas.height=Math.round(img.naturalHeight*ratio)
      const context=canvas.getContext('2d')
      if(!context)throw Error('A edição de imagem está indisponível neste dispositivo.')
      context.fillStyle='#fff'; context.fillRect(0,0,canvas.width,canvas.height)
      context.drawImage(img,0,0,canvas.width,canvas.height)
      let blob
      for(const quality of [.89,.78,.65]) {
        blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
        if(blob?.size<=LIMITS.photo)break
      }
      if(!blob)throw Error('Não consegui salvar a foto.')
      const meta={id:crypto.randomUUID(),mime:'image/jpeg',size:blob.size,width:canvas.width,height:canvas.height,duration_ms:0,blob}
      validateMeta(meta,kind)
      return meta
    }
    const video=document.createElement('video')
    video.preload='metadata';video.muted=true;video.playsInline=true
    try {
      await withTimeout(new Promise((resolve,reject)=>{video.onloadedmetadata=resolve;video.onerror=()=>reject(Error('Este vídeo não abre neste navegador. Converta para MP4 H.264 ou WebM.'));video.src=url;video.load()}))
      // Some MediaRecorder WebM containers lack the optional duration header.
      // Chromium learns duration by seeking to the end; never invent it.
      if(!Number.isFinite(video.duration)){
        await withTimeout(new Promise((resolve,reject)=>{
          const done=()=>{if(Number.isFinite(video.duration)){video.removeEventListener('durationchange',done);video.removeEventListener('seeked',done);resolve()}}
          video.addEventListener('durationchange',done);video.addEventListener('seeked',done)
          try{video.currentTime=1e8}catch(e){reject(e)}
        }),8000)
      }
      const meta={id:crypto.randomUUID(),mime:detected,size:file.size,width:video.videoWidth,height:video.videoHeight,duration_ms:Math.ceil(video.duration*1000),blob:new Blob([file],{type:detected})}
      validateMeta(meta,kind)
      // The video stays private; no false promise of transcoding or removing metadata.
      return meta
    } finally {video.removeAttribute('src');video.load()}
  } finally { URL.revokeObjectURL(url) }
}
export function mediaError(e) {
  const msg=e?.message||String(e||'')
  if(/media_quota/.test(msg))return 'Você atingiu o limite da galeria: até 40 arquivos ou 100 MB. Remova mídia que não usa.'
  if(/media_pending/.test(msg))return 'Existe um envio incompleto. Abra Diário → Rascunhos e retome ou descarte antes de criar outro.'
  if(/media_conflict/.test(msg))return 'O rascunho já foi modificado. Salve ou exclua a versão existente antes de tentar outra.'
  if(/media_incomplete/.test(msg))return 'O envio ainda não terminou. Tente novamente.'
  if(/media_access|unauthorized|jwt/i.test(msg))return 'Sua sessão expirou. Entre novamente.'
  if(/media_invalid/.test(msg))return 'A mídia não atende aos limites de formato, duração ou resolução.'
  if(/fetch|network|offline|abort/i.test(msg))return 'Envio interrompido. O rascunho foi preservado.'
  return msg && !/^\{/.test(msg) && msg.length<190 ? msg : 'Não foi possível concluir. Tente novamente.'
}
