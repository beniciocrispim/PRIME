import React,{useState,useEffect,useRef} from 'react'
import {Film,ShieldCheck,RefreshCw,Lock,CheckCircle2,XCircle,Clock3,TriangleAlert} from 'lucide-react'
import {useApp,Modal} from './ui.jsx'
import {sb,ask,demo,reason} from './store.js'
import {reviewAccess,reviewStatus,canDecideVideo} from './videoReview.js'
import './video-review.css'

async function reviews(field,value,limit=1){
  if(!sb)return []
  return ask(sb.from('prime_video_reviews').select('id,owner,asset_id,item_id,status,caption,created_at,decided_at,decision_reason').eq(field,value).order('created_at',{ascending:false}).limit(limit))
}
function useVideoReviews(field,value,enabled,refreshKey,limit=1){
 const [state,set]=useState({rows:[],loading:true,error:''}),[revision,bump]=useState(0)
 useEffect(()=>{
  let current=true
  set({rows:[],loading:enabled,error:''})
  if(enabled)reviews(field,value,limit).then(rows=>current&&set({rows,loading:false,error:''})).catch(e=>current&&set({rows:[],loading:false,error:reason(e)}))
  return()=>{current=false}
 },[field,value,enabled,refreshKey,revision,limit])
 return {...state,reload:()=>bump(n=>n+1)}
}
function StatusBadge({row}){
 const status=reviewStatus(row),Icon=row?.status==='approved'?CheckCircle2:row?.status==='rejected'?XCircle:row?.status==='pending'?Clock3:Lock
 return <span className={'video-review-badge '+(row?.status||'private')}><Icon size={16}/>{status.label}</span>
}
export function VideoPublicationStatus({item,asset,refreshKey=0}){
 const {id,hub,notify,confirm}=useApp()
 const assets=item?.assets||item?.prime_media_assets||[]
 const video=asset||assets.find(a=>a.mime?.startsWith('video/'))
 const enabled=!!sb&&!demo&&item?.owner===id&&!!video&&item?.status==='ready'
 const {rows,loading,error,reload}=useVideoReviews('asset_id',video?.id,enabled,refreshKey)
 const [visible,setVisible]=useState(null)
 const [busy,setBusy]=useState(false),[actionError,fail]=useState(''),[consent,setConsent]=useState(false)
 const lock=useRef(false)
 const row=rows[0],status=reviewStatus(row)
 useEffect(()=>{let live=true;setVisible(null);if(enabled&&row?.status==='approved')ask(sb.rpc('prime_video_playback_source',{review_id:row.id})).then(data=>{if(live)setVisible(Boolean(data))}).catch(()=>{if(live)setVisible(false)});return()=>{live=false}},[enabled,row?.id,row?.status,loading])
 if(!video||item?.owner!==id)return null
 if(assets.length!==1||!['post','short','story'].includes(item.kind))return <section className="video-review-panel"><StatusBadge/><p>Para solicitar compartilhamento, crie uma publicação com apenas um vídeo. Álbuns permanecem privados.</p></section>
 if(!enabled)return <section className="video-review-panel"><StatusBadge/><p>Vídeos locais ou envios incompletos ainda não podem ser submetidos.</p></section>
 async function submit(){
  if(lock.current||!consent||row?.status==='pending'||row?.status==='approved'||hub.permissions?.social_ok!==true||!hub.loaded)return
  lock.current=true;setBusy(true);fail('')
  try{
   const receipt=await ask(sb.functions.invoke('prime-video-validate',{body:{asset_id:video.id}}))
   if(receipt?.valid!==true)throw Error('video_validation_failed')
   await ask(sb.rpc('prime_video_review_request',{asset_id:video.id}))
   setConsent(false);reload();notify('Solicitação registrada. Confira o estado após a atualização.')
  }catch(e){fail(e?.message==='video_validation_failed'?'O servidor não confirmou que o vídeo passou pela validação técnica. O vídeo continua privado.':reason(e)+' A solicitação não foi confirmada.');reload()}finally{lock.current=false;setBusy(false)}
 }
 async function revoke(){
  if(lock.current||!row||!['pending','approved'].includes(row.status))return
  confirm('Retirar compartilhamento?','O vídeo continuará na sua coleção privada. A revisão e o acesso compartilhado serão revogados.',async()=>{
   if(lock.current)return
   lock.current=true;setBusy(true);fail('')
   try{await ask(sb.rpc('prime_video_review_revoke',{review_id:row.id}));reload();notify('Retirada registrada.')}
   catch(e){fail(reason(e))}finally{lock.current=false;setBusy(false)}
  },'Retirar')
 }
 return <section className="video-review-panel">
   <div className="row spread"><h3>Publicação do vídeo</h3><button className="link" disabled={busy||loading} onClick={reload}><RefreshCw size={16}/> Atualizar</button></div>
   {loading?<p role="status">Consultando estado no servidor…</p>:error?<p role="alert" className="danger">{error} Nenhum estado confirmado.</p>:<>
     <StatusBadge row={row}/><p>{status.description}</p>{row?.status==='approved'&&<small role="status">{visible===true?'Disponibilidade verificada nesta consulta.':visible===false?'O vídeo não está disponível para compartilhamento neste momento. Aprovação histórica não garante acesso atual.':'Verificando disponibilidade atual…'}</small>}
     {row?.decision_reason&&<div className="video-review-reason"><b>Decisão da moderação</b><p>{row.decision_reason}</p></div>}
     {['pending','approved'].includes(row?.status)?<button type="button" className="secondary" disabled={busy} onClick={revoke}>Retirar compartilhamento</button>:hub.loaded&&hub.permissions?.social_ok===true?<><label className="row video-review-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>Confirmo que tenho autorização para compartilhar o vídeo original e a legenda. O arquivo será analisado pela moderação autorizada; filtros e sobreposições privadas não fazem parte da publicação.</span></label><button className="secondary" disabled={!consent||busy} onClick={submit}>{busy?'Enviando…':'Validar e solicitar revisão'}</button><small>O envio não garante aprovação, e não há prazo confirmado para revisão. Se aprovado, somente conexões adultas mútuas autorizadas poderão ver o vídeo original com a legenda enviada.</small></>:<small>O compartilhamento identificado requer acesso social ativo. É possível continuar usando a coleção privada.</small>}
   </>}
   {actionError&&<p role="alert" className="danger">{actionError}</p>}
 </section>
}
export function VideoModerationQueue(){
 const {id,hub,notify}=useApp()
 const enabled=!demo&&!!sb&&reviewAccess(hub,id)
 const {rows,error,loading,reload}=useVideoReviews('status','pending',enabled,0,50)
 const [selected,setSelected]=useState(null)
 if(!enabled)return null
 return <section className="card stack video-queue" aria-label="Revisão de vídeos">
  <div className="row spread"><h2><Film size={19}/> Revisão de vídeos</h2><button className="link" disabled={loading} onClick={reload}><RefreshCw size={16}/> Atualizar</button></div>
  <p>Somente a moderação adulta autorizada pode revisar os vídeos de terceiros. Aprovação depende de validação técnica e revisão do conteúdo; nenhuma decisão é tomada automaticamente.</p>
  {loading?<p role="status">Consultando fila…</p>:error?<p role="alert" className="danger">{error} Não foi possível consultar a fila.</p>:!rows.filter(row=>row.owner!==id).length?<p>Não há solicitações pendentes de terceiros nesta consulta.</p>:rows.filter(row=>row.owner!==id).map(row=><div key={row.id} className="video-queue-row"><div><b>{row.caption||'Vídeo sem legenda'}</b><small>Enviado em {new Date(row.created_at).toLocaleString('pt-BR')}</small><StatusBadge row={row}/></div><button className="secondary" onClick={()=>setSelected(row)}>Revisar</button></div>)}
  {rows.length===50&&<small>Exibindo até 50 solicitações. Atualize após concluir as primeiras.</small>}
  {selected&&reviewAccess(hub,id,selected.owner)&&<VideoReviewDecision key={selected.id} row={selected} onClose={()=>setSelected(null)} onDone={()=>{setSelected(null);reload();notify('Decisão registrada no servidor.')}}/>}
 </section>
}
function VideoReviewDecision({row,onClose,onDone}){
 const {id,hub}=useApp()
 const [decision,setDecision]=useState(''),[explanation,setExplanation]=useState(''),[technical,setTechnical]=useState(false),[details,setDetails]=useState(null),[source,setSource]=useState(''),[loading,setLoading]=useState(false),[playError,setPlayError]=useState(''),[watched,setWatched]=useState(false),[affirmed,setAffirmed]=useState(false),[busy,setBusy]=useState(false),[error,fail]=useState('')
 const lock=useRef(false),playRequest=useRef(0),videoRef=useRef(null),objectURL=useRef(null),abortCurrent=useRef(null)
 function clearSource(){videoRef.current?.pause();if(objectURL.current){URL.revokeObjectURL(objectURL.current);objectURL.current=null}}
 useEffect(()=>()=>{playRequest.current++;abortCurrent.current?.abort();clearSource()},[])
 async function load(){
   const request=++playRequest.current
   abortCurrent.current?.abort();const controller=new AbortController();abortCurrent.current=controller
   clearSource();setSource('');setTechnical(false);setDetails(null);setWatched(false);setAffirmed(false);setPlayError('');setLoading(true)
   try{
    const {data:{session}}=await sb.auth.getSession()
    if(!session||session.user.id!==id)throw Error('unauthorized')
    const metadata=await ask(sb.rpc('prime_video_playback_source',{review_id:row.id}))
    if(!metadata||request!==playRequest.current)throw Error('video_unavailable')
    const response=await fetch(new URL('/functions/v1/prime-video-playback',import.meta.env.VITE_SUPABASE_URL),{method:'POST',cache:'no-store',signal:controller.signal,headers:{Authorization:'Bearer '+session.access_token,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({review_id:row.id})})
    const mime=response.headers.get('content-type')?.split(';')[0]
    if(!response.ok||!['video/mp4','video/webm'].includes(mime))throw Error('video_unavailable')
    const blob=await response.blob()
    if(request!==playRequest.current)return
    if(!blob.size||blob.size>20000000||blob.size!==metadata.size||mime!==metadata.mime)throw Error('video_unavailable')
    objectURL.current=URL.createObjectURL(blob);setSource(objectURL.current)
    // The secured endpoint returns only exact bytes matching the immutable validation hash.
    setTechnical(true)
    setDetails({size:blob.size,mime,width:metadata.width,height:metadata.height,duration_ms:metadata.duration_ms})
   }catch(e){if(request===playRequest.current)setPlayError('Não foi possível obter acesso temporário à mídia para revisão. '+reason(e))}
   finally{if(request===playRequest.current)setLoading(false)}
 }
 const allowed=canDecideVideo({hub,viewer:id,row,technical,watched:watched&&affirmed,reason:explanation,decision})
 async function submit(e){
  e.preventDefault()
  if(lock.current||!allowed)return
  lock.current=true;setBusy(true);fail('')
  try{await ask(sb.rpc('prime_video_review_decide',{review_id:row.id,approved:decision==='approve',reason:explanation.trim()}));onDone()}
  catch(e){fail(reason(e))}finally{lock.current=false;setBusy(false)}
 }
 return <Modal title="Revisar vídeo" big onClose={onClose} lock={busy}>
  <p className="video-review-caption">{row.caption||'Sem legenda'}</p>
  <div className="video-review-panel">
    <div className="row"><TriangleAlert size={18}/><p>Validação técnica e reprodução precisam ser confirmadas antes de aprovar.</p></div>
    {technical&&<p><ShieldCheck size={16}/> Validação técnica confirmada pelo servidor{details?.codec?' · '+details.codec:''}{details?.duration_ms?' · '+(details.duration_ms/1000).toFixed(1)+' s':''}{details?.width&&details?.height?' · '+details.width+'×'+details.height:''}{details?.size?' · '+(details.size/1000000).toFixed(2)+' MB':''}. Isso não substitui a análise do conteúdo.</p>}
    {!technical&&source&&<p>O servidor não confirmou a validação técnica necessária para aprovação.</p>}
    {source&&<video className="video-review-player" ref={videoRef} key={source} src={source} controls playsInline preload="metadata" onEnded={()=>setWatched(true)} onError={()=>{setWatched(false);setPlayError('Não foi possível reproduzir o arquivo. Atualize o acesso temporário.')}}/>}
    <button className="secondary" type="button" disabled={loading} onClick={load}>{loading?'Carregando arquivo…':source?'Atualizar acesso ao vídeo':'Abrir vídeo submetido'}</button>
    {watched&&<small role="status">Fim da reprodução registrado. Confirme a decisão e descreva o motivo.</small>}
    {playError&&<p role="alert" className="danger">{playError}</p>}
  </div>
  <form className="stack" onSubmit={submit}>
   {watched&&technical&&<label className="row video-review-consent"><input type="checkbox" checked={affirmed} onChange={e=>setAffirmed(e.target.checked)}/><span>Revisei o vídeo original completo e a legenda, verifiquei o respeito à privacidade e as regras da comunidade.</span></label>}
   <fieldset className="video-review-choices"><legend>Decisão</legend><label><input type="radio" name="decision" disabled={!technical||!watched||!affirmed} checked={decision==='approve'} onChange={()=>setDecision('approve')}/> Aprovar</label><label><input type="radio" name="decision" checked={decision==='reject'} onChange={()=>setDecision('reject')}/> Rejeitar</label></fieldset>
   <label>Motivo (será visível ao titular)<textarea required minLength={4} maxLength={220} rows={3} value={explanation} onChange={e=>setExplanation(e.target.value)} placeholder="Informe um motivo claro, sem dados pessoais."/></label>
   {error&&<p role="alert" className="danger">{error}</p>}
   <button className="primary" disabled={!allowed||busy}>{busy?'Registrando…':'Registrar decisão'}</button>
  </form>
 </Modal>
}
