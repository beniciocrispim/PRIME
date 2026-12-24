import React,{useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,Play,Pause,Volume2,VolumeX,Video,Image,RefreshCw,Lock,Film,ArrowUp,ArrowDown} from 'lucide-react'
import {MediaCanvas} from './MediaCreator.jsx'
import {downloadMedia,signedMediaURL} from './MediaStore.js'
import {mediaError} from './MediaFile.js'
import {layoutFor,swipeDelta} from './MediaLayout.js'
import './media-private.css'
export function useAssetSource(asset,enabled=true){
 const [state,set]=useState({id:null,url:'',error:'',loading:true}),[retry,setRetry]=useState(0)
 const local=asset?.blob
 useEffect(()=>{
  let live=true,objectURL
  const id=asset?.id
  set({id,url:'',error:'',loading:!!asset&&enabled})
  if(!asset||!enabled)return
  async function get(){
   try {
    let url
    if(local){objectURL=URL.createObjectURL(local);url=objectURL}
    else {
     try{url=await signedMediaURL(asset)}catch(error){
      // Browser playback may use an owner-authorized blob if signed URLs are unavailable.
      // Never fall back to an anonymous public URL.
      const blob=await downloadMedia(asset);if(!live)return
      objectURL=URL.createObjectURL(blob);url=objectURL
     }
    }
    if(!live)return
    set({id,url,error:'',loading:false})
   }catch(error){if(live)set({id,url:'',error:mediaError(error),loading:false})}
  }
  get()
  return()=>{live=false;if(objectURL)URL.revokeObjectURL(objectURL)}
 },[asset?.id,asset?.path,local,enabled,retry])
 return {...(state.id===asset?.id?state:{url:'',error:'',loading:!!asset&&enabled}),reload:()=>setRetry(i=>i+1)}
}
export function PrivateMediaCarousel({item,className='',active=true,autoPlay=false,muted=false,loop=false,onPlayback,hidePicker=false,compact=false}){
 const assets=item.assets||item.prime_media_assets||[]
 const [index,setIndex]=useState(0),[visible,setVisible]=useState(typeof IntersectionObserver==='undefined'),[playError,setPlayError]=useState(''),[watched,setWatched]=useState(false)
 const viewport=useRef(null),videoRef=useRef(null),start=useRef(null)
 const i=Math.min(index,Math.max(0,assets.length-1)),asset=assets[i],video=asset?.mime?.startsWith('video/')
 const source=useAssetSource(asset,active&&visible)
 useEffect(()=>{setIndex(0);setPlayError('');setWatched(false)},[item.id])
 useEffect(()=>{setPlayError('');setWatched(false)},[asset?.id,source.url])
 useEffect(()=>{
  if(typeof IntersectionObserver==='undefined'){setVisible(true);return}
  const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'80px'})
  if(viewport.current)observer.observe(viewport.current)
  return()=>observer.disconnect()
 },[item.id])
 useEffect(()=>{
  const pause=()=>{if(!active||!visible||document.hidden)videoRef.current?.pause()}
  pause()
  document.addEventListener('visibilitychange',pause)
  return()=>document.removeEventListener('visibilitychange',pause)
 },[active,visible])
 function nav(delta){setIndex(v=>Math.max(0,Math.min(v+delta,assets.length-1)))}
 function to(j){if(j>=0&&j<assets.length)setIndex(j)}
 const goSwipe=e=>{const point=e.changedTouches?.[0];if(point){const move=swipeDelta(start.current,{x:point.clientX,y:point.clientY});if(move)nav(move)}start.current=null}
 if(!assets.length)return <p className="prime-media-playback-state">Nenhuma mídia.</p>
 return <section className={'prime-media-carousel '+className} ref={viewport} tabIndex={assets.length>1?0:undefined} aria-label={'Carrossel de '+assets.length+' mídia(s)'} onKeyDown={e=>{if(e.target.tagName!=='VIDEO'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();nav(e.key==='ArrowRight'?1:-1)}}}>
  <div className="prime-carousel-frame" onTouchStart={e=>{const p=e.touches[0];start.current=p&&{x:p.clientX,y:p.clientY}}} onTouchEnd={goSwipe} onTouchCancel={()=>{start.current=null}}>
   {source.url?<MediaCanvas asset={asset} src={source.url} layout={layoutFor(item.layout,asset.id)} autoPlay={autoPlay&&active&&visible&&(!video||muted||watched)} muted={muted} loop={loop} videoRef={videoRef} videoEvents={{onError:()=>setPlayError('Não foi possível reproduzir esta mídia. Tente novamente.'),onPlay:e=>{setWatched(true);onPlayback?.({playing:true,element:e.currentTarget})},onPause:e=>onPlayback?.({playing:false,element:e.currentTarget}),onTimeUpdate:e=>onPlayback?.({current:e.currentTarget.currentTime,duration:e.currentTarget.duration,element:e.currentTarget}),onEnded:e=>onPlayback?.({playing:false,ended:true,element:e.currentTarget})}}/>:<div className="prime-carousel-placeholder" role="status">{video?<Video/>:<Image/>}<span>{source.loading?'Carregando mídia…':source.error?'Mídia indisponível':'Mídia'}</span></div>}
   {!!(source.error||playError)&&<div className="prime-carousel-error" role="alert"><p>{source.error||playError}</p><button type="button" className="secondary" onClick={()=>{setPlayError('');source.reload()}}><RefreshCw size={16}/> Tentar novamente</button></div>}
   {assets.length>1&&<><button className="prime-carousel-arrow left" type="button" disabled={i===0} onClick={()=>nav(-1)} aria-label="Mídia anterior"><ChevronLeft/></button><button className="prime-carousel-arrow right" type="button" disabled={i===assets.length-1} onClick={()=>nav(1)} aria-label="Próxima mídia"><ChevronRight/></button><span className="prime-carousel-count" aria-live="polite">{i+1}/{assets.length}</span></>}
  </div>
  {assets.length>1&&!hidePicker&&<div className="prime-carousel-dots" aria-label="Escolher mídia do álbum">{assets.map((a,j)=><button type="button" key={a.id} aria-label={'Mídia '+(j+1)+' de '+assets.length} aria-current={i===j?'true':undefined} onClick={()=>to(j)}><span/></button>)}</div>}
 </section>
}
export function PrivateShortPlayer({items,index=0,onIndex=()=>{},hasMore=false,onMore,loadingMore=false}){
 const [muted,setMuted]=useState(true),[playing,setPlaying]=useState(false),[time,setTime]=useState({current:0,duration:0}),[blocked,setBlocked]=useState(false)
 const ref=useRef(null),swipe=useRef(null),scrollTime=useRef(0),element=useRef(null)
 const current=items[Math.min(index,Math.max(0,items.length-1))]
 useEffect(()=>{element.current=null;setPlaying(false);setTime({current:0,duration:0});setBlocked(false);setMuted(true)},[current?.id])
 useEffect(()=>()=>element.current?.pause(),[])
 function next(d){
  const to=index+d
  if(to>=0&&to<items.length){element.current?.pause();onIndex(to)}
  else if(d>0&&hasMore&&!loadingMore)onMore?.()
 }
 function playback(v){if(v.element)element.current=v.element;if(typeof v.playing==='boolean')setPlaying(v.playing);if(typeof v.current==='number')setTime({current:v.current,duration:v.duration||0});if(v.playing)setBlocked(false)}
 async function toggle(){const active=element.current||ref.current?.querySelector('video');if(!active)return;if(!active.paused)active.pause();else try{await active.play()}catch{setBlocked(true)}}
 useEffect(()=>{const node=ref.current;if(!node)return;const wheel=e=>{if(Math.abs(e.deltaY)<40||Date.now()-scrollTime.current<600)return;e.preventDefault();scrollTime.current=Date.now();next(e.deltaY>0?1:-1)};node.addEventListener('wheel',wheel,{passive:false});return()=>node.removeEventListener('wheel',wheel)},[index,items.length,hasMore,loadingMore])
 if(!current)return null
 return <div className="prime-shorts-player" ref={ref} aria-label="Leitor de vídeos privados" onKeyDown={e=>{if(e.target.tagName==='VIDEO')return;if(['ArrowUp','PageUp','ArrowDown','PageDown'].includes(e.key)){e.preventDefault();next(['ArrowUp','PageUp'].includes(e.key)?-1:1)}if(e.key===' '&&e.target===e.currentTarget){e.preventDefault();toggle()}}} tabIndex={0} onTouchStart={e=>{if(e.target.closest?.('button,input,progress'))return;const p=e.touches[0];swipe.current=p&&{x:p.clientX,y:p.clientY}}} onTouchEnd={e=>{const p=e.changedTouches[0],d=p&&swipeDelta(swipe.current,{x:p.clientX,y:p.clientY},'vertical',55);if(d)next(d);swipe.current=null}}>
   <div className="prime-short-view">
    <PrivateMediaCarousel key={current.id} item={current} autoPlay loop muted={muted} hidePicker onPlayback={playback} className="prime-short-asset"/>
    <div className="prime-short-badge"><Lock size={14}/> Somente você</div>
    <div className="prime-short-actions"><button type="button" onClick={toggle} aria-label={playing?'Pausar vídeo':'Reproduzir vídeo'}>{playing?<Pause/>:<Play/>}</button><button type="button" onClick={()=>setMuted(v=>!v)} aria-label={muted?'Ativar áudio':'Silenciar vídeo'}>{muted?<VolumeX/>:<Volume2/>}</button><button type="button" onClick={()=>next(-1)} disabled={index===0} aria-label="Vídeo anterior"><ArrowUp/></button><button type="button" onClick={()=>next(1)} disabled={index>=items.length-1&&(!hasMore||loadingMore)} aria-label="Próximo vídeo"><ArrowDown/></button></div>
    {current.caption&&<div className="prime-short-caption"><p>{current.caption}</p></div>}
   </div>
   <div className="prime-short-playback-info"><progress value={Number.isFinite(time.current)?time.current:0} max={Number.isFinite(time.duration)&&time.duration>0?time.duration:1} aria-label="Progresso do vídeo"/><span>{index+1}/{items.length}{hasMore?' +':''}</span></div>
   {blocked&&<button className="secondary" onClick={toggle}>Reproduzir vídeo</button>}
   <small>Deslize para cima ou para baixo entre seus vídeos.</small>
 </div>
}
