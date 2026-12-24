import React,{useEffect,useState,useRef} from 'react'
import {Image,Film,Lock,ShieldCheck,RefreshCw,Flag,Plus} from 'lucide-react'
import {useApp,Modal,Icon,Empty} from './ui.jsx'
import {ask,sb,demo,reason} from './store.js'
import {loadMedia,saveMedia} from './MediaStore.js'
import {inspectMedia,mediaError} from './MediaFile.js'
import {saveDraft,removeDraft} from './MediaCache.js'
import {PrivateMediaCarousel} from './MediaPlayback.jsx'
import {safeCommunityStatus,validCommunityAsset,reviewCommunityAccess,communityDecisionAllowed,canRequestAutomaticReview} from './communityMedia.js'
import {useTeenCircle,TeenCircleSettings} from './TeenCircle.jsx'
import './community-media.css'
const cols='id,owner,asset_id,item_id,media_kind,status,created_at,decided_at,decision_reason,audience'
function useData(fetcher,dependencies,enabled=true,keepPrevious=false){
 const [result,set]=useState({data:null,loading:enabled,error:''}),[rev,bump]=useState(0)
 useEffect(()=>{let live=true;set(old=>({data:keepPrevious?old.data:null,loading:enabled,error:''}));if(enabled)fetcher().then(data=>live&&set({data,loading:false,error:''})).catch(e=>live&&set({data:null,loading:false,error:reason(e)}));return()=>{live=false}},[...dependencies,enabled,rev])
 return {...result,reload:()=>bump(x=>x+1)}
}
const active=row=>['preparing','pending','approved'].includes(row?.status)
function Status({row,eligible=false}){
 const [label,desc]=safeCommunityStatus(row?.status)
 return <div className="community-media-state"><b>{label}</b><small>{desc}</small>{row?.decision_reason&&<small>{row.decision_reason}</small>}{row?.status==='pending'&&eligible&&<small>Você pode solicitar análise automática desta foto. Se a análise não estiver disponível ou não for conclusiva, ela continuará em revisão.</small>}</div>
}
async function prepare(submission_id){const result=await ask(sb.functions.invoke('prime-community-media-prepare',{body:{submission_id}}));if(result?.prepared!==true)throw Error('community_media_preparation_incomplete');return result}
function Consent({checked,onChange}){
 return <label className="row video-review-consent"><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/><span>Autorizo o uso de uma cópia preparada para revisão. Não há rostos, pessoas identificáveis, voz, documentos, contatos, localização, nome de usuário, contatos de terceiros ou mensagens pessoais. O arquivo original e a legenda permanecem privados.</span></label>
}
function AutomaticConsent({checked,onChange,disabled}){return <div className="community-media-autoreview"><label className="row video-review-consent"><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/><span>Autorizo a análise automatizada desta foto pelo provedor de moderação OpenAI, quando configurado. Somente a cópia preparada (sem legenda, perfil ou metadados originais) será encaminhada. Posso optar pela revisão humana sem marcar esta opção.</span></label><small>Essa análise não garante publicação. Consulte a <a href="https://openai.com/privacy/" target="_blank" rel="noopener noreferrer">política de privacidade do provedor</a>.</small></div>}
function SubmissionAction({item,asset,row,reload,onDone,refreshing=false,audience="community"}){
 const {id,confirm,notify,hub}=useApp()
 const [consent,setConsent]=useState(false),[autoConsent,setAutoConsent]=useState(false),[working,setWorking]=useState(false),[error,fail]=useState(''),[feedback,setFeedback]=useState('')
 const automatic=audience==='community'&&(!row?.audience||row.audience==='community')&&canRequestAutomaticReview(hub,asset)
 const lock=useRef(false)
 async function run(operation){
  if(lock.current||refreshing)return
  lock.current=true;setWorking(true);fail('');setFeedback('')
  try{await operation();reload?.()}catch(e){fail(reason(e));reload?.()}finally{lock.current=false;setWorking(false)}
 }
 async function runAutomatic(submission_id){
  if(!automatic||!autoConsent)return
  try{const response=await ask(sb.functions.invoke('prime-community-media-auto-review',{body:{submission_id,consent:true}}));setFeedback(response?.reviewed===true&&response?.safetyPassed===true?'A verificação geral de segurança foi concluída. A análise de privacidade ainda é necessária se não houver aprovação confirmada.':response?.reviewed===true?'A análise não foi conclusiva para publicar automaticamente. O conteúdo permanece em revisão até uma decisão confirmada.':'Ainda não foi possível confirmar a análise. Consulte o estado no servidor.')}catch{setFeedback('A análise automática não pôde ser confirmada. A foto continua fora da comunidade enquanto não houver aprovação.')}finally{setAutoConsent(false)}
 }
 async function submit(){
  if(!consent||!validCommunityAsset(item,asset)||item.owner!==id)return
  await run(async()=>{
    const submission_id=await ask(sb.rpc(audience==='teen_circle'?'prime_teen_media_request':'prime_community_media_request',{asset_id:asset.id}))
    setConsent(false);notify('Solicitação registrada. A publicação ainda não foi aprovada.')
    if(asset.mime==='image/jpeg')try{await prepare(submission_id);if(automatic&&autoConsent)await runAutomatic(submission_id)}catch{fail('Solicitação registrada, mas a preparação da foto não foi concluída. Tente novamente mais tarde.')}
    onDone?.()
  })
 }
 function revoke(){
  confirm('Retirar mídia da comunidade?','A publicação e sua revisão serão revogadas, sem excluir o arquivo original privado.',()=>run(async()=>{await ask(sb.rpc('prime_community_media_revoke',{submission_id:row.id}));notify('Retirada solicitada ao servidor.')}),'Retirar')
 }
 return <div className="stack">
  {refreshing?<small role="status">Consultando estado atualizado…</small>:<Status row={row} eligible={automatic}/>}
  {active(row)&&row.audience&&row.audience!==audience&&<small>Esta mídia já foi enviada para outra audiência. Retire o envio antes de escolher uma audiência diferente.</small>}
  {automatic&&<small className="community-access-status"><ShieldCheck size={15}/> Maioridade já verificada na conta. Não é necessário repetir a verificação.</small>}
  {row?.status==='preparing'&&row?.media_kind!=='video'&&<button className="secondary" disabled={working||refreshing} onClick={()=>run(async()=>{await prepare(row.id);if(automatic&&autoConsent)await runAutomatic(row.id)})}>Tentar preparar foto novamente</button>}
  {automatic&&['preparing','pending'].includes(row?.status)&&<><AutomaticConsent checked={autoConsent} onChange={setAutoConsent} disabled={working||refreshing}/>{row?.status==='pending'&&<button className="primary" disabled={!autoConsent||working||refreshing} onClick={()=>run(()=>runAutomatic(row.id))}>{working?'Consultando…':'Solicitar análise automática'}</button>}</>}
  {row?.status==='preparing'&&row?.media_kind==='video'&&<small>O preparo seguro de vídeo ainda não está disponível. Não há previsão de publicação; a solicitação pode ser retirada.</small>}
  {active(row)?<button className="secondary" disabled={working||refreshing} onClick={revoke}>Retirar da comunidade</button>:validCommunityAsset(item,asset)&&<><Consent checked={consent} onChange={setConsent}/>{automatic&&<AutomaticConsent checked={autoConsent} onChange={setAutoConsent} disabled={working||refreshing}/>} {asset.mime.startsWith('video/')&&<small>Vídeos serão mantidos aguardando preparação segura. Não serão publicados enquanto ela não existir.</small>}<button className="primary" disabled={!consent||working||refreshing} onClick={submit}>{working?'Registrando…':automatic&&autoConsent?'Enviar para análise automática':'Enviar para preparação e revisão'}</button></>}
  {feedback&&<p role="status">{feedback}</p>}{error&&<p role="alert" className="danger">{error}</p>}
 </div>
}
export function CommunityMediaStatus({item,asset=item?.assets?.[0],audience="community"}){
 const {id}=useApp()
 const enabled=!demo&&!!sb&&item?.owner===id&&validCommunityAsset(item,asset)
 const state=useData(()=>ask(sb.from('prime_community_media_submissions').select(cols).eq('owner',id).eq('asset_id',asset.id).order('created_at',{ascending:false}).limit(1)),[id,asset?.id],enabled,true)
 if(!enabled)return null
 return <section className="community-media-panel"><h3>{audience==='teen_circle'?'Publicar no círculo de confiança':'Publicar na comunidade'}</h3><p>Uma cópia preparada sem sua legenda, identidade ou contatos. Somente uma revisão aprovada permite exibição.</p>{state.loading&&!state.data?<small role="status">Consultando…</small>:state.error?<p role="alert">{state.error} <button className="link" onClick={state.reload}>Atualizar</button></p>:<SubmissionAction item={item} asset={asset} row={state.data?.[0]} reload={state.reload} refreshing={state.loading} audience={audience}/>}</section>
}
export function CommunityComposer({close,onDone,kind='post',inline=false,audience='community'}){
 const {id,go,notify}=useApp()
 const [selected,set]=useState(null),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[error,fail]=useState('')
 const input=useRef(null),camera=useRef(null),videoCamera=useRef(null),lock=useRef(false),alive=useRef(true),request=useRef(null)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current?.abort()}},[])
 const query=useData(()=>loadMedia(id,{kind:kind==='story'?'story':'all',audience:'private',limit:100}),[id,kind],!demo&&!!sb)
 const items=(query.data||[]).filter(i=>validCommunityAsset(i,i.assets?.[0]))
 async function choose(file){
  if(!file||lock.current||demo)return
  lock.current=true;setBusy(true);setProgress(0);fail('')
  const abort=new AbortController();request.current=abort
  try{
   const media=await inspectMedia(file,kind)
   if(!alive.current||abort.signal.aborted)return
   const draft={id:crypto.randomUUID(),kind,caption:'',layout:{},assets:[media],when:Date.now(),reserved:true}
   await saveDraft(id,draft)
   const saved=await saveMedia(id,draft,v=>alive.current&&setProgress(v),abort.signal)
   if(!saved||saved.status!=='ready')throw Error('media_incomplete')
   await removeDraft(id,draft.id)
   if(alive.current){set(saved);query.reload();notify('Mídia salva como privada. Confirme a publicação abaixo.')}
  }catch(e){if(alive.current)fail(mediaError(e)+' Se o envio foi interrompido, confira os rascunhos na coleção privada.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const selectedFile=e=>{const file=e.target.files?.[0];e.target.value='';choose(file)}
 const content=<><h3>{audience==='teen_circle'?'Compartilhar no círculo de confiança':kind==='story'?'Story da comunidade':'Publicar na comunidade'}</h3>
 {audience==='teen_circle'&&<p>Somente conexões confirmadas na hora do envio poderão ver a cópia aprovada. Nenhum perfil ou contato é publicado.</p>}
 <p>Escolha uma única foto ou vídeo do aparelho ou da sua coleção. Primeiro salvamos uma mídia privada. Somente após sua confirmação será solicitada revisão. Nome, perfil, legenda e áudio não serão publicados.</p>
 <input type="file" ref={input} hidden accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={selectedFile}/>
 <input type="file" ref={camera} hidden accept="image/*" capture="environment" onChange={selectedFile}/>
 <input type="file" ref={videoCamera} hidden accept="video/*" capture="environment" onChange={selectedFile}/>
 <button className="primary" disabled={demo||busy} onClick={()=>input.current?.click()}><Image size={20}/> Escolher foto ou vídeo</button>
 <div className="row"><button className="secondary grow" disabled={demo||busy} onClick={()=>camera.current?.click()}>Tirar foto</button><button className="secondary grow" disabled={demo||busy} onClick={()=>videoCamera.current?.click()}>Gravar vídeo</button></div>
 {busy&&<div className="stack"><small role="status">{progress?'Salvando na coleção privada · '+progress+'%':'Preparando o arquivo…'}</small><progress max={100} value={progress} aria-label="Progresso do envio privado"/></div>}
 {error&&<p role="alert" className="danger">{error}</p>}
 {demo?<p>Entre numa conta para enviar mídias.</p>:query.loading?<small role="status">Consultando sua coleção…</small>:query.error?<p role="alert">{query.error}<button className="link" onClick={query.reload}>Tentar novamente</button></p>:!items.length?<p>Nenhuma mídia compatível na sua coleção.</p>:<><h3>Ou selecione da sua coleção</h3><div className="community-media-pick" role="group" aria-label="Escolher mídia privada">{items.map(item=><button disabled={busy} className="secondary" key={item.id} aria-pressed={selected?.id===item.id} onClick={()=>set(item)}>{item.assets[0].mime.startsWith('video/')?<Film size={18}/>:<Image size={18}/>}<span>{item.caption||'Mídia sem legenda'}<small>{new Date(item.created_at).toLocaleDateString('pt-BR')}</small></span></button>)}</div></>}
 {selected&&!busy&&<><h3>Prévia do original privado</h3><PrivateMediaCarousel key={selected.id} item={{...selected,layout:{}}} muted/><small>É apenas a prévia do arquivo original. A publicação usa uma cópia preparada e aprovada, sem legenda ou efeitos privados.</small><CommunityMediaStatus key={selected.id} item={selected} audience={audience}/></>}
 </>
 return inline?<section className="stack prime-community-story-compose">{content}<button className="secondary" disabled={busy} onClick={close}>Voltar</button></section>:<Modal title={audience==='teen_circle'?'Círculo de confiança':'Publicar na comunidade'} onClose={close} big lock={busy}>{content}</Modal>
}
async function fetchDerivative(submission_id,signal,viewer){
 const {data:{session}}=await sb.auth.getSession()
 if(!session||session.user.id!==viewer)throw Error('unauthorized')
 const res=await fetch(new URL('/functions/v1/prime-community-media-playback',import.meta.env.VITE_SUPABASE_URL),{method:'POST',signal,cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({submission_id})})
 const mime=res.headers.get('content-type')?.split(';')[0]
 if(!res.ok||mime!=='image/jpeg')throw Error('asset_unavailable')
 const blob=await res.blob();if(!blob.size||blob.size>3000000)throw Error('asset_unavailable')
 return {blob,mime}
}
function Derivative({row,onInspected,auto=false}){
 const {id}=useApp()
 const [state,set]=useState({url:'',mime:'',error:'',loading:false}),[open,setOpen]=useState(0),viewport=useRef(null)
 useEffect(()=>{if(!auto)return;if(typeof IntersectionObserver==='undefined'){setOpen(1);return}const io=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setOpen(n=>n||1);io.disconnect()}},{rootMargin:'50px'});if(viewport.current)io.observe(viewport.current);return()=>io.disconnect()},[auto,row.id])
 useEffect(()=>{let live=true,url;const controller=new AbortController()
  set({url:'',mime:'',error:'',loading:open>0});onInspected?.(false)
  if(open>0)fetchDerivative(row.id,controller.signal,id).then(({blob,mime})=>{if(live){url=URL.createObjectURL(blob);set({url,mime,error:'',loading:false})}}).catch(()=>live&&set({url:'',mime:'',error:'Mídia preparada indisponível. Atualize e tente novamente.',loading:false}))
  return()=>{live=false;controller.abort();if(url)URL.revokeObjectURL(url)}
 },[row.id,id,open])
 return <div className="community-media-derivative" ref={viewport}>{state.url?(state.mime==='image/jpeg'?<img src={state.url} alt="Foto preparada da comunidade" onLoad={()=>onInspected?.(true)} onError={()=>onInspected?.(false)}/>:<video src={state.url} controls muted playsInline preload="metadata" onEnded={()=>onInspected?.(true)} onError={()=>onInspected?.(false)}/>):<button className="secondary" disabled={state.loading} onClick={()=>setOpen(n=>n+1)}>{state.loading?'Abrindo cópia…':state.error?'Tentar novamente':'Abrir '+(row.media_kind==='video'?'vídeo':'foto')}</button>}{state.error&&<small role="alert">{state.error}</small>}</div>
}
export function CommunityMediaFeed({initialCompose=false,kind='post'}={}){
 const {id,notify,confirm}=useApp()
 const [compose,setCompose]=useState(initialCompose),[own,setOwn]=useState(false),[report,setReport]=useState(null),[explanation,write]=useState(''),[busy,setBusy]=useState(false),[error,fail]=useState('')
 const feed=useData(()=>ask(sb.rpc(kind==='story'?'prime_community_story_feed':'prime_community_media_feed')),[id,kind],!demo&&!!sb)
 const mine=useData(()=>ask(sb.from('prime_community_media_submissions').select(cols).eq('owner',id).order('created_at',{ascending:false}).limit(50)),[id],!demo&&!!sb&&own)
 const rows=Array.isArray(feed.data)?feed.data:[]
 const circle=useTeenCircle(),[circleOpen,setCircleOpen]=useState(false),[circleCompose,setCircleCompose]=useState(false)
 async function sendReport(e){e.preventDefault();if(busy||!report)return;setBusy(true);fail('');try{await ask(sb.rpc('prime_community_media_report',{submission_id:report.id,reason:explanation.trim()}));notify('Denúncia registrada.');setReport(null);feed.reload()}catch(e){fail(reason(e))}finally{setBusy(false)}}
 return <section className="stack community-media-feed">
 <div className="row spread"><h2>{kind==='story'?'Stories da comunidade':'Fotos e vídeos da comunidade'}</h2><Icon icon={RefreshCw} label="Atualizar mídias" onClick={feed.reload}/></div>
 <p>Somente cópias preparadas e revisadas. Sem perfil, legenda ou contatos; conteúdo identificável não é permitido.</p><button className="secondary" onClick={()=>setCircleOpen(true)}><ShieldCheck size={17}/> Círculo de confiança</button>{circle.eligible&&circle.connections>0&&<button className="secondary" onClick={()=>setCircleCompose(true)}>Publicar no círculo</button>}{circleOpen&&<TeenCircleSettings close={()=>{setCircleOpen(false);feed.reload()}} onChange={circle.reload}/>}{circleCompose&&<CommunityComposer audience="teen_circle" kind={kind} close={()=>{setCircleCompose(false);mine.reload();feed.reload()}}/>}
 <div className="row"><button className="secondary grow" disabled={demo} onClick={()=>setCompose(true)}><Plus size={17}/> Publicar na comunidade</button><button className="secondary" disabled={demo} onClick={()=>setOwn(v=>!v)}>{own?'Fechar':'Meus envios'}</button></div>
 {own&&<div className="card stack">{mine.loading?<p role="status">Consultando envios…</p>:mine.error?<p role="alert">{mine.error}</p>:!mine.data?.length?<p>Nenhum envio registrado.</p>:mine.data.map(row=><div key={row.id} className="community-media-panel"><b>{row.media_kind==='video'?'Vídeo':'Foto'} · {row.audience==='teen_circle'?'Círculo de confiança':'Comunidade'}</b><Status row={row}/>{active(row)&&<button className="secondary" onClick={()=>confirm('Retirar mídia?','A cópia deixará de aparecer; o original continuará privado.',async()=>{try{await ask(sb.rpc('prime_community_media_revoke',{submission_id:row.id}));mine.reload();feed.reload();notify('Retirada registrada.')}catch(e){notify(reason(e))}},'Retirar')}>Retirar</button>}</div>)}</div>}
 {demo?<p>Entre em uma conta para consultar mídias reais.</p>:feed.loading?<p role="status">Consultando mídias aprovadas…</p>:feed.error?<p role="alert">{feed.error} A disponibilidade não foi confirmada.</p>:rows.length===0?<Empty icon={Image}>Ainda não há mídias disponíveis nesta consulta.</Empty>:rows.map(row=><article className="card stack" key={row.id}><div className="row spread"><b>{row.mine?'Sua mídia':'Mídia da comunidade'}</b>{!row.mine&&<Icon icon={Flag} label="Denunciar mídia" onClick={()=>{setReport(row);write('');fail('')}}/>}</div><Derivative row={row} auto/></article>)}
 {compose&&<CommunityComposer kind={kind} close={()=>{setCompose(false);mine.reload();feed.reload()}}/>}
 {report&&<Modal title="Denunciar mídia" lock={busy} onClose={()=>setReport(null)}><form className="stack" onSubmit={sendReport}><label>Motivo<textarea required minLength={4} maxLength={220} value={explanation} onChange={e=>write(e.target.value)}/></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>Enviar denúncia</button></form></Modal>}
 </section>
}
export function CommunityMediaModeration(){
 const {id,hub,notify}=useApp()
 const enabled=!demo&&!!sb&&reviewCommunityAccess(hub,id)
 const query=useData(()=>ask(sb.from('prime_community_media_submissions').select(cols).eq('status','pending').order('created_at').limit(50)),[id],enabled)
 const [selected,setSelected]=useState(null)
 if(!enabled)return null
 return <section className="card stack"><div className="row spread"><h2>Revisão · mídia da comunidade</h2><Icon icon={RefreshCw} label="Atualizar fila" onClick={query.reload}/></div><p>Somente cópias preparadas podem ser revisadas, nunca o original privado.</p>
 {query.loading?<p role="status">Consultando fila…</p>:query.error?<p role="alert">{query.error}</p>:!query.data?.filter(r=>r.owner!==id).length?<p>Não há mídias pendentes nesta consulta.</p>:query.data.filter(r=>r.owner!==id).map(row=><div className="row spread" key={row.id}><span>{row.media_kind==='video'?'Vídeo':'Foto'} · {new Date(row.created_at).toLocaleDateString('pt-BR')}</span><button className="secondary" onClick={()=>setSelected(row)}>Revisar</button></div>)}
 {selected&&reviewCommunityAccess(hub,id,selected.owner)&&<ReviewModal row={selected} close={()=>setSelected(null)} done={()=>{setSelected(null);query.reload();notify('Decisão registrada pelo servidor.')}}/>}
 </section>
}
function ReviewModal({row,close,done}){
 const {id,hub}=useApp()
 const [inspected,setInspected]=useState(false),[attested,setAttested]=useState(false),[decision,setDecision]=useState(''),[text,write]=useState(''),[error,fail]=useState(''),[busy,setBusy]=useState(false)
 const allowed=communityDecisionAllowed({hub,viewer:id,row,decision,inspected,attested,reason:text})
 function reviewed(value){setInspected(value);if(!value)setAttested(false)}
 async function decide(e){e.preventDefault();if(!allowed||busy)return;setBusy(true);fail('');try{await ask(sb.rpc('prime_community_media_decide',{submission_id:row.id,approved:decision==='approve',reason:text.trim(),privacy_confirmed:decision==='approve'&&attested&&inspected}));done()}catch(e){fail(reason(e))}finally{setBusy(false)}}
 return <Modal title="Revisar cópia preparada" onClose={close} lock={busy} big><Derivative row={row} onInspected={reviewed}/><form className="stack" onSubmit={decide}><label className="row video-review-consent"><input type="checkbox" disabled={!inspected} checked={attested&&inspected} onChange={e=>setAttested(e.target.checked)}/><span>Examinei toda a cópia: não há rostos, pessoas reconhecíveis, voz, contatos, dados pessoais, localização, sinais identificáveis, conteúdo impróprio ou incentivo a práticas nocivas à saúde.</span></label><fieldset className="video-review-choices"><legend>Decisão</legend><label><input type="radio" name="community-decision" disabled={!inspected||!attested} checked={decision==='approve'} onChange={()=>setDecision('approve')}/> Aprovar</label><label><input type="radio" name="community-decision" checked={decision==='reject'} onChange={()=>setDecision('reject')}/> Rejeitar</label></fieldset><label>Motivo (sem dados pessoais)<textarea required minLength={4} maxLength={220} value={text} onChange={e=>write(e.target.value)}/></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={!allowed||busy}>Registrar decisão</button></form></Modal>
}

export function CommunityMediaStoryRail(){
 const {id}=useApp()
 const feed=useData(()=>ask(sb.rpc('prime_community_story_feed')),[id],!demo&&!!sb)
 const [view,open]=useState(null)
 const rows=Array.isArray(feed.data)?feed.data:[]
 if(!rows.length)return null
 return <section className="stack"><h3>Stories da comunidade</h3><div className="primeStoryScroll" aria-label="Stories revisados da comunidade">{rows.map(row=><button className="primeStoryThumb" key={row.id} onClick={()=>open(row)} aria-label="Abrir story da comunidade"><span className="storyMini"><Image/></span><small>{row.mine?'Seu story':'Comunidade'}</small></button>)}</div>{view&&<Modal title="Story da comunidade" big onClose={()=>open(null)}><Derivative row={view} auto/></Modal>}</section>
}
