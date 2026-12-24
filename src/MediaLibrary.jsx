import React,{useEffect,useState,useRef} from 'react'
import {Image,Video,Plus,X,Trash2,Download,ChevronLeft,ChevronRight,Lock,PenLine,RefreshCw} from 'lucide-react'
import {useApp, Modal, download} from './ui.jsx'
import {sb, ask} from './store.js'
import {MediaCreator} from './MediaCreator.jsx'
import {VideoPublicationStatus} from './VideoReview.jsx'
import {CommunityMediaStatus} from './CommunityMedia.jsx'
import {PrivateMediaCarousel,useAssetSource} from './MediaPlayback.jsx'
import {loadMedia,loadPendingMedia,downloadMedia,removeMedia} from './MediaStore.js'
import {listDrafts,removeDraft} from './MediaCache.js'
import {mediaError} from './MediaFile.js'
import './media-private.css'
export function useMediaItems({kind='all',owner,audience='private',refreshKey=0,enabled=true}={}){
  const {id}=useApp(),who=owner||id
  const [items,set]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[counter,setCounter]=useState(0),[limit,setLimit]=useState(24)
  useEffect(()=>{
    let alive=true
    set([]);setLoading(enabled);setError('')
    const read=async()=>{
      try{
        if(!who||!enabled)return
        const records=sb?await loadMedia(who,{kind,audience,limit}):who===id?(await listDrafts(id)).filter(i=>i.localReady&&(kind==='all'||i.kind===kind)).map(i=>({...i,created_at:new Date(i.when).toISOString()})):[]
        if(alive)set(records)
      }catch(e){if(alive)setError(mediaError(e))}finally{if(alive)setLoading(false)}
    }
    read()
    return()=>{alive=false}
  },[who,kind,audience,refreshKey,counter,id,limit,enabled])
  return {items,loading,error,hasMore:!!sb&&items.length>=limit,more:()=>setLimit(i=>i+24),reload:()=>setCounter(i=>i+1)}
}
export function MediaDisplay({item,className='',compact=false,onOpen}){
  if(!compact)return <PrivateMediaCarousel item={item} className={className}/>
  return <MediaTile item={item} className={className} onOpen={onOpen}/>
}
function MediaTile({item,className='',onOpen}){
 const assets=item.assets||item.prime_media_assets||[],asset=assets[0],video=asset?.mime?.startsWith('video/')
 const [visible,setVisible]=useState(false),[failed,setFailed]=useState(false),ref=useRef(null)
 useEffect(()=>{setFailed(false);setVisible(typeof IntersectionObserver==='undefined')
  if(typeof IntersectionObserver==='undefined')return
  const io=new IntersectionObserver(([entry])=>{setVisible(entry.isIntersecting)},{rootMargin:'70px'})
  if(ref.current)io.observe(ref.current);return()=>io.disconnect()
 },[item.id])
 const source=useAssetSource(asset,visible&&!video)
 // Video tiles deliberately show the play glyph; loading a full 20 MB blob
 // on the grid would be costly. Real preview starts on open, not on scroll.
 return <div ref={ref} className={'prime-media-display '+className}><button type="button" className={'prime-media-thumb '+(video?'video-thumb':'')} onClick={onOpen} aria-label={video?'Abrir vídeo':'Abrir foto'}>
  {source.url&&!failed?<img src={source.url} loading="lazy" alt="Mídia privada" onError={()=>setFailed(true)}/>:<>{video?<Video size={25}/>:<Image size={25}/>}<small>{video?'Vídeo':source.error||failed?'Foto indisponível':source.loading?'Carregando…':'Foto'}</small></>}
  {assets.length>1&&<span className="prime-media-count">{assets.length}</span>}
 </button></div>
}
export function PrivateMediaGrid({kind='all',refreshKey=0}){
  const {id,notify,confirm}=useApp()
  const {items,loading,error,reload,hasMore,more}=useMediaItems({kind,refreshKey}),[view,setView]=useState(null),[edit,setEdit]=useState(null),[caption,setCaption]=useState(''),[create,setCreate]=useState(false),[busy,setBusy]=useState(false),[actionError,setError]=useState('')
  if(create)return <MediaCreator overlay kind={kind==='all'?'post':kind} onSaved={reload} onClose={()=>{setCreate(false);reload()}}/>
  async function erase(item){
    confirm('Excluir mídia privada?', 'A mídia será removida desta coleção e do armazenamento PRIME.',async()=>{
      try{if(sb)await removeMedia(item);else await removeDraft(id,item.id);notify('Mídia excluída.');setView(null);reload()}catch(e){setError(mediaError(e))}
    })
  }
  async function editCaption(){
    setBusy(true)
    try{await ask(sb.rpc('prime_media_edit',{item:view.id,new_caption:caption,new_layout:view.layout||{}}));setView(i=>({...i,caption}));setEdit(null);reload()}catch(e){setError(mediaError(e))}finally{setBusy(false)}
  }
  return <section className="prime-private-grid">
    <div className="row spread"><small><Lock size={13}/> Só você pode abrir esta coleção.</small><button type="button" className="link" onClick={()=>setCreate(true)}><Plus size={17}/> Criar</button></div>
    {loading?<p role="status">Carregando mídias…</p>:error?<div><p role="alert" className="danger">{error}</p><button onClick={reload} className="link">Tentar novamente</button></div>:!items.length?<div className="prime-media-empty"><Image/><b>Nenhuma mídia nesta coleção</b><small>Adicione sua primeira foto ou vídeo privado.</small><button className="secondary" onClick={()=>setCreate(true)}>Adicionar mídia</button></div>:<div className="prime-media-grid">{items.map(item=><MediaDisplay item={item} compact onOpen={()=>{setView(item);setCaption(item.caption||'');setEdit(null);setError('')}} key={item.id}/>)}</div>}
    {hasMore&&<button type='button' className='secondary' onClick={more}>Mais mídias</button>}
    {view&&<Modal title="Mídia privada" big onClose={()=>setView(null)}><MediaDisplay item={view}/>
      {edit?<label>Legenda<textarea maxLength={1000} value={caption} onChange={e=>setCaption(e.target.value)}/><button disabled={busy} onClick={editCaption} className="primary">Salvar legenda</button></label>:<>{view.caption&&<p className="prime-media-caption">{view.caption}</p>}<small>{new Date(view.created_at).toLocaleDateString('pt-BR')}</small></>}
      <div className="wrap">{sb&&<button type="button" className="soft" onClick={()=>setEdit(true)}><PenLine size={17}/> Editar legenda</button>}{view.assets?.map((asset,i)=><button key={asset.id} type="button" className="soft" onClick={async()=>{try{const blob=asset.blob||await downloadMedia(asset);download('PRIME-'+(i+1)+'.'+(asset.mime==='image/jpeg'?'jpg':asset.mime==='video/mp4'?'mp4':'webm'),blob,asset.mime)}catch(e){setError(mediaError(e))}}}><Download size={17}/> Arquivo {view.assets.length>1?i+1:''}</button>)}<button className="link danger" onClick={()=>erase(view)}><Trash2 size={17}/> Excluir</button></div>
      {view.assets?.length===1&&view.assets[0].mime?.startsWith('video/')&&<VideoPublicationStatus key={view.id} item={view} asset={view.assets[0]} refreshKey={refreshKey}/>}
      {view.assets?.length===1&&<CommunityMediaStatus key={view.id+'-community'} item={view} asset={view.assets[0]}/>}
      {actionError&&<p role="alert" className="danger">{actionError}</p>}
    </Modal>}
  </section>
}
export function PendingMedia({refreshKey=0}){
  const {id,notify,confirm}=useApp()
  const [local,setLocal]=useState([]),[server,setServer]=useState([]),[edit,setEdit]=useState(null),[error,setError]=useState(''),[revision,rerender]=useState(0)
  const refresh=()=>rerender(n=>n+1)
  useEffect(()=>{
    let alive=true
    listDrafts(id).then(r=>{if(alive)setLocal(r.filter(x=>!x.localReady))}).catch(()=>{})
    loadPendingMedia(id).then(r=>{if(alive)setServer(r)}).catch(e=>{if(alive)setError(mediaError(e))})
    return()=>{alive=false}
  },[id,revision,refreshKey])
  if(edit)return <MediaCreator overlay kind={edit.kind} draft={edit} onSaved={refresh} onClose={()=>{setEdit(null);refresh()}}/>
  const all=[...local,...server.filter(x=>!local.some(d=>d.id===x.id))]
  if(!all.length&&!error)return null
  return <section className="stack"><h3>Rascunhos e envios pendentes</h3>{error&&<p className="danger" role="alert">{error}</p>}
    {all.map(draft=><div className="prime-draft-row" key={draft.id}><div className="grow"><b>{draft.caption||({post:'Publicação',story:'Story',short:'Curto',progress:'Diário'}[draft.kind])}</b><small>{draft.owner&&draft.when?'Salvo neste aparelho':'Envio incompleto neste dispositivo'}</small></div>{local.some(d=>d.id===draft.id)&&<button type="button" className="soft" onClick={()=>setEdit(draft)}>Retomar</button>}<button type="button" className="icon" aria-label="Descartar rascunho" onClick={()=>confirm('Descartar rascunho?', 'A mídia pendente será removida.',async()=>{try{
      const item=server.find(s=>s.id===draft.id);if(item)await removeMedia(item)
      await removeDraft(id,draft.id);refresh();notify('Rascunho removido.')
    }catch(e){setError(mediaError(e))}})}><Trash2/></button></div>)}
  </section>
}
