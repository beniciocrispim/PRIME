import React,{useEffect,useRef,useState} from 'react'
import { Camera, RotateCcw, Circle, StopCircle, Video, ImagePlus, X } from 'lucide-react'

// Only the camera stream is requested: users may record silent clips or choose
// pre-recorded video from their camera roll. Microphone remains disabled.
export function InlineMediaCamera({kind='story',onFile,onClose,onFallback,onGallery}){
 const video=useRef(null),stream=useRef(null),recorder=useRef(null),nonce=useRef(0),started=useRef(0),timer=useRef(null)
 const [facing,setFacing]=useState('environment'),[ready,setReady]=useState(false),[error,setError]=useState(''),[recording,setRecording]=useState(false),[seconds,setSeconds]=useState(0),[mode,setMode]=useState(kind==='short'?'video':'photo')
 const max=kind==='story'?30:60
 function release(){nonce.current++;clearInterval(timer.current);if(recorder.current?.state==='recording'){recorder.current.onstop=null;recorder.current.stop()}stream.current?.getTracks().forEach(t=>t.stop());stream.current=null}
 useEffect(()=>{
  let active=true;const token=++nonce.current;setReady(false);setError('')
  async function open(){
   try{if(!navigator.mediaDevices?.getUserMedia)throw Error('unsupported')
    const value=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:720}}})
    if(!active||nonce.current!==token){value.getTracks().forEach(t=>t.stop());return}
    stream.current=value;video.current.srcObject=value;await video.current.play();if(active)setReady(true)
   }catch{if(active)setError('Não foi possível acessar a câmera. Abra a galeria ou use a câmera do aparelho.')}
  }
  open()
  const hide=()=>{if(document.hidden){release();onClose()}}
  document.addEventListener('visibilitychange',hide)
  return()=>{active=false;document.removeEventListener('visibilitychange',hide);release()}
 },[facing])
 async function capture(){
  if(!video.current?.videoWidth)return
  const c=document.createElement('canvas'),v=video.current,k=Math.min(1,1920/Math.max(v.videoWidth,v.videoHeight))
  c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height)
  const token=nonce.current;const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.88))
  if(token!==nonce.current)return
  if(!blob){setError('Não foi possível capturar.');return}
  release();onFile(new File([blob],'prime-camera.jpg',{type:'image/jpeg'}))
 }
 function record(){
  if(recording){recorder.current?.stop();return}
  if(!stream.current||!ready)return
  const types=['video/mp4;codecs="avc1.424028"','video/mp4','video/webm;codecs=vp8','video/webm']
  const mime=typeof MediaRecorder!=='undefined'&&types.find(t=>MediaRecorder.isTypeSupported(t))
  if(!mime){setError('Gravação direta indisponível. Grave com a câmera do aparelho e abra o vídeo.');return}
  try{
   const r=new MediaRecorder(stream.current,{mimeType:mime,videoBitsPerSecond:1200000}),chunks=[];recorder.current=r
   const token=nonce.current
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   r.onerror=()=>{if(token===nonce.current){setError('Falha ao gravar. Tente a câmera do aparelho.');setRecording(false)}}
   r.onstop=()=>{clearInterval(timer.current);if(token!==nonce.current)return
    const type=r.mimeType.startsWith('video/mp4')?'video/mp4':'video/webm'
    const blob=new Blob(chunks,{type});setRecording(false);release()
    if(blob.size)onFile(new File([blob],'prime-camera.'+(type==='video/mp4'?'mp4':'webm'),{type}))
    else setError('Não foi possível gravar o vídeo.')
   }
   r.start(500);setRecording(true);started.current=Date.now();setSeconds(0)
   timer.current=setInterval(()=>{const elapsed=Math.floor((Date.now()-started.current)/1000);setSeconds(elapsed);if(elapsed>=max-1&&r.state==='recording')r.stop()},250)
  }catch{setError('Gravação indisponível neste navegador. Use a câmera do aparelho.')}
 }
 return <div className="prime-inline-camera">
   <video ref={video} muted autoPlay playsInline className={facing==='user'?'camera-selfie':''}/>
   {recording&&<div className="prime-camera-clock" role="status"><i/> {seconds}s / {max}s</div>}
   {!ready&&!error&&<span className="prime-camera-message" role="status">Abrindo câmera…</span>}
   {error&&<div className="prime-camera-message" role="alert">{error}<button className="secondary" onClick={()=>{release();onClose();onGallery()}}><ImagePlus size={17}/> Abrir galeria</button><button className="soft" onClick={()=>{release();onClose();onFallback(mode)}}>Câmera do aparelho</button></div>}
   {!recording&&kind!=='short'&&<div className="prime-camera-modes">{[['photo','Foto'],['video','Vídeo']].map(([k,label])=><button type="button" aria-pressed={mode===k} key={k} onClick={()=>setMode(k)}>{label}</button>)}</div>}
   <div className="prime-camera-controls">
     <button type="button" className="icon" disabled={recording} onClick={()=>{release();onClose()}} aria-label="Fechar câmera"><X/></button>
     <button type="button" className={'prime-shutter '+(mode==='video'?'record':'')} aria-label={mode==='photo'?'Capturar foto':recording?'Parar gravação':'Gravar vídeo'} disabled={!ready} onClick={mode==='photo'?capture:record}>{recording?<StopCircle/>:mode==='video'?<Video/>:<Circle/>}</button>
     <button type="button" className="icon" disabled={!ready||recording} onClick={()=>setFacing(f=>f==='user'?'environment':'user')} aria-label="Alternar câmera"><RotateCcw/></button>
   </div>
   {mode==='video'&&<small className="prime-camera-sound">Gravação sem áudio. Vídeos da galeria mantêm o áudio original.</small>}
 </div>
}
