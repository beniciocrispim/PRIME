import React,{useEffect,useRef,useState} from 'react'
import {Film,RefreshCw,Flag,ChevronUp,ChevronDown} from 'lucide-react'
import {useApp,Modal,Avatar} from './ui.jsx'
import {ask,sb,demo,reason} from './store.js'
import {visibleProfiles} from './socialData.js'
import {swipeDelta} from './MediaLayout.js'
import './network-video.css'

export function NetworkVideos(){
 const {id,hub,notify,go}=useApp()
 const [rows,setRows]=useState([]),[users,setUsers]=useState([]),[index,setIndex]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,refresh]=useState(0),[report,setReport]=useState(null)
 const eligible=hub.permissions?.social_ok===true
 useEffect(()=>{
  let live=true
  setLoading(true);setError('')
  if(!eligible||demo||!sb){setRows([]);setLoading(false);return}
  ;(async()=>{try{
   const list=await ask(sb.rpc('prime_video_publications'))
   const people=await visibleProfiles([...new Set((list||[]).map(v=>v.owner))])
   if(live){setRows(Array.isArray(list)?list:[]);setUsers(people||[]);setIndex(0)}
  }catch(e){if(live){setError(reason(e));setRows([])}}finally{if(live)setLoading(false)}})()
  return()=>{live=false}
 },[eligible,id,revision])
 const current=rows[Math.min(index,Math.max(0,rows.length-1))]
 const next=step=>setIndex(i=>Math.min(Math.max(i+step,0),rows.length-1))
 const sender=users.find(u=>u.id===current?.owner)
 if(!eligible)return <section className="network-video-empty"><Film/><h2>Vídeos da sua rede</h2><p>Use o diário para criar vídeos. Os vídeos de conexões ficam disponíveis de acordo com as permissões de cada conta.</p><button className="secondary" onClick={()=>go('gallery',{kind:'short'})}>Meus vídeos</button></section>
 if(loading)return <p role="status">Carregando vídeos da rede…</p>
 if(error)return <section role="alert"><p>{error}</p><button className="secondary" onClick={()=>refresh(x=>x+1)}><RefreshCw/> Tentar novamente</button></section>
 if(!current)return <section className="network-video-empty"><Film/><h2>Nenhum vídeo novo</h2><p>Vídeos publicados por suas conexões aparecerão aqui depois da revisão.</p><button className="secondary" onClick={()=>go('people')}>Encontrar conexões</button><button className="link" onClick={()=>refresh(x=>x+1)}>Atualizar</button></section>
 return <section className="network-video-stack">
  <div className="row spread"><button className="row left" onClick={()=>go('socialprofile',{profileID:current.owner})}><Avatar p={sender} size={40}/><span>{sender?.name||'Conexão PRIME'}<small>{sender?.handle?'@'+sender.handle:''}</small></span></button><button className="icon" aria-label="Denunciar vídeo" onClick={()=>setReport(current.id)}><Flag/></button></div>
  <SharedVideo key={current.id} reviewID={current.id} onStep={next}/>
  {current.caption&&<p className="network-video-caption">{current.caption}</p>}
  <div className="row spread"><button className="secondary" disabled={!index} onClick={()=>next(-1)} aria-label="Vídeo anterior"><ChevronUp/></button><small>{index+1} de {rows.length}</small><button className="secondary" disabled={index>=rows.length-1} onClick={()=>next(1)} aria-label="Próximo vídeo"><ChevronDown/></button></div>
  <button className="link" onClick={()=>refresh(x=>x+1)}>Atualizar vídeos</button>
  {report&&<Report reviewID={report} onClose={()=>setReport(null)} onSuccess={()=>{setReport(null);notify('Denúncia registrada. Vídeo removido enquanto é revisto.');refresh(x=>x+1)}}/>}
 </section>
}
function Report({reviewID,onClose,onSuccess}){
 const [body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,fail]=useState('')
 async function send(e){e.preventDefault();if(busy||body.trim().length<5)return;setBusy(true);fail('');try{await ask(sb.rpc('prime_video_report',{review_id:reviewID,reason:body.trim()}));onSuccess()}catch(e){fail(reason(e))}finally{setBusy(false)}}
 return <Modal title="Denunciar vídeo" onClose={()=>!busy&&onClose()} lock={busy}><form className="stack" onSubmit={send}><label>Motivo<textarea value={body} maxLength={450} minLength={5} onChange={e=>setBody(e.target.value)} required/></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy||body.trim().length<5}>Enviar denúncia</button></form></Modal>
}
function SharedVideo({reviewID,onStep}){
 const [url,setURL]=useState(''),[error,fail]=useState(''),[retry,refresh]=useState(0),[loading,setLoading]=useState(true)
 const media=useRef(null),start=useRef(null)
 useEffect(()=>{
  let live=true,objectURL=''; const abort=new AbortController()
  setLoading(true);setURL('');fail('')
  ;(async()=>{try{
   // The server checks the signed-in viewer, current relationship and immutable review.
   const session=(await sb.auth.getSession()).data?.session
   if(!session)throw Error('Sessão indisponível')
   const response=await fetch(import.meta.env.VITE_SUPABASE_URL+'/functions/v1/prime-video-playback',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token,'apikey':import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({review_id:reviewID}),signal:abort.signal,cache:'no-store'})
   if(!response.ok||!/^video\/(mp4|webm)(;|$)/i.test(response.headers.get('content-type')||''))throw Error('Mídia indisponível')
   const bytes=await response.blob()
   if(!bytes.size||bytes.size>20000000)throw Error('Mídia indisponível')
   if(live){objectURL=URL.createObjectURL(bytes);setURL(objectURL)}
  }catch{if(live)fail('Não foi possível abrir este vídeo. A publicação pode ter deixado de estar disponível.')}finally{if(live)setLoading(false)}})()
  return()=>{live=false;abort.abort();if(objectURL)URL.revokeObjectURL(objectURL)}
 },[reviewID,retry])
 useEffect(()=>{const node=media.current;const pause=()=>{if(document.hidden)node?.pause()};document.addEventListener('visibilitychange',pause);return()=>{node?.pause();document.removeEventListener('visibilitychange',pause)}},[url])
 return <div className="network-video-frame" tabIndex={0} aria-label="Vídeo compartilhado" onKeyDown={e=>{if(e.target.tagName==='VIDEO')return;if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();onStep(e.key==='ArrowUp'?-1:1)}}} onTouchStart={e=>{const p=e.touches[0];start.current={x:p.clientX,y:p.clientY}}} onTouchEnd={e=>{const p=e.changedTouches[0];const step=swipeDelta(start.current,{x:p.clientX,y:p.clientY},'vertical');if(step)onStep(step);start.current=null}}>
  {url&&!error?<video key={url} ref={media} src={url} controls playsInline preload="metadata" muted onError={()=>fail('Não foi possível reproduzir este vídeo. Tente novamente.')}/>:<div role={error?'alert':'status'}><Film/>{loading?'Carregando vídeo…':error||'Vídeo indisponível'}</div>}
  {error&&<button className="secondary" onClick={()=>refresh(x=>x+1)}>Tentar novamente</button>}
 </div>
}
