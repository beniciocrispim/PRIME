import React,{useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Camera,ImagePlus,X,Type,RotateCcw,Undo2,Redo2,ZoomIn,ChevronLeft,ChevronRight,Move,Check,Trash2,Video,ArrowUp,ArrowDown,Save,Lock,Plus} from 'lucide-react'
import {useApp} from './ui.jsx'
import {inspectMedia,mediaError,LIMITS} from './MediaFile.js'
import {saveDraft,removeDraft} from './MediaCache.js'
import {saveMedia} from './MediaStore.js'
import {InlineMediaCamera} from './InlineMediaCamera.jsx'
import {layoutFor,withAssetLayout,pruneLayout,moveAsset,fitsLayout} from './MediaLayout.js'
import './media-private.css'
const blankLayer=()=>({text:'',x:50,y:50,scale:1,rotation:0,color:'#ffffff',style:'bold'})
const initialLayout=()=>({ratio:'original',fit:'contain',zoom:1,x:50,y:50,filter:'none',layers:[]})
const names={post:'Publicação',story:'Story',short:'Curto',progress:'Diário'}
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
const defaults={ratio:'original',fit:'contain',zoom:1,x:50,y:50,filter:'none',layers:[]}
export function MediaCanvas({asset,src,layout={},onLayerChange,activeLayer,onSelectLayer,showControls=true,className='',autoPlay=false,muted=false,loop=false,videoRef,videoEvents={}}) {
  const l={...defaults,...layout,layers:Array.isArray(layout?.layers)?layout.layers.filter(a=>a&&typeof a==='object'):[]}
  const el=useRef(null), gesture=useRef({pointers:new Map()})
  function down(e,i) {
    if(!onLayerChange)return
    e.preventDefault();e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId);onSelectLayer?.(i)
    const layer=l.layers[i],g=gesture.current
    if(g.layer!==i){g.pointers=new Map();g.layer=i}
    g.pointers.set(e.pointerId,[e.clientX,e.clientY])
    if(g.pointers.size===1)onLayerChange(i,{},false);g.initial={...layer};g.origin=[e.clientX,e.clientY]
    if(g.pointers.size===2){const [a,b]=[...g.pointers.values()];g.distance=Math.hypot(b[0]-a[0],b[1]-a[1]);g.angle=Math.atan2(b[1]-a[1],b[0]-a[0])}
  }
  function move(e,i){
    const g=gesture.current;if(!g.pointers.has(e.pointerId)||g.layer!==i)return
    e.preventDefault();g.pointers.set(e.pointerId,[e.clientX,e.clientY])
    const r=el.current.getBoundingClientRect(),layer=g.initial
    if(g.pointers.size===2){const [a,b]=[...g.pointers.values()];const d=Math.hypot(b[0]-a[0],b[1]-a[1]);const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
      onLayerChange(i,{scale:clamp(layer.scale*d/(g.distance||1),.5,3),rotation:clamp(layer.rotation+(angle-g.angle)*180/Math.PI,-180,180)},true)
    }else onLayerChange(i,{x:clamp(layer.x+(e.clientX-g.origin[0])*100/r.width,7,93),y:clamp(layer.y+(e.clientY-g.origin[1])*100/r.height,7,93)},true)
  }
  function end(e){gesture.current.pointers.delete(e.pointerId);if(gesture.current.pointers.size===0)gesture.current.layer=null}
  const ratio=l.ratio==='original'?asset?.width&&asset?.height?asset.width+'/'+asset.height:'4/5':l.ratio==='story'?'9/16':l.ratio==='portrait'?'4/5':'1/1'
  const safeFilter=['none','grayscale(1)','saturate(1.35)','sepia(.25)','contrast(1.2)'].includes(l.filter)?l.filter:'none'
  const mediaStyle={objectFit:l.fit==='cover'?'cover':'contain',objectPosition:clamp(Number(l.x)||50,0,100)+'% '+clamp(Number(l.y)||50,0,100)+'%',transform:'scale('+clamp(Number(l.zoom)||1,1,2.5)+')',filter:safeFilter}
  return <div ref={el} className={'prime-media-canvas '+className} style={{aspectRatio:ratio}}>
    {src&&(asset?.mime?.startsWith('video/')?<video key={src} ref={videoRef} controls={showControls} autoPlay={autoPlay} muted={muted} loop={loop} playsInline preload="metadata" src={src} style={mediaStyle} {...videoEvents}/>:<img alt="Prévia da mídia" src={src} style={mediaStyle}/>)}
    {!src&&<div className="prime-media-placeholder"><ImagePlus size={28}/><span>Selecione uma foto ou vídeo</span></div>}
    {l.layers?.slice(0,12).map((layer,i)=><button type="button" disabled={!onLayerChange} key={i} className={'prime-media-layer '+(activeLayer===i?'selected':'')+(layer.style==='badge'?' badge-layer':'')} 
      style={{left:clamp(Number(layer.x)||50,7,93)+'%',top:clamp(Number(layer.y)||50,7,93)+'%',transform:'translate(-50%,-50%) rotate('+clamp(Number(layer.rotation)||0,-180,180)+'deg) scale('+clamp(Number(layer.scale)||1,.5,3)+')',color:/^#[0-9a-f]{6}$/i.test(layer.color)?layer.color:'#ffffff',fontWeight:layer.style==='normal'?400:750}}
      onPointerDown={e=>down(e,i)} onPointerMove={e=>move(e,i)} onPointerUp={end} onPointerCancel={end} onClick={()=>onSelectLayer?.(i)} aria-label={'Camada '+(i+1)+': '+layer.text}>{String(layer.text||'').slice(0,200)}</button>)}
  </div>
}
export function MediaCreator({kind='post',onClose=()=>{},onSaved=()=>{},initialFile,draft:initialDraft=null,overlay=false}) {
  const {id:appID,notify}=useApp()
  const [kindState]=useState(initialDraft?.kind||kind)
  const [itemID,setID]=useState(initialDraft?.id||crypto.randomUUID())
  const [assets,setAssets]=useState(initialDraft?.assets||[])
  const [caption,setCaption]=useState(initialDraft?.caption||'')
  const [documentLayout,setDocumentLayout]=useState(initialDraft?.layout||{...initialLayout(),ratio:kind==='story'||kind==='short'?'story':'original'})
  const [index,setIndex]=useState(0),[layer,setLayer]=useState(-1),[mode,setMode]=useState('media'),[cameraOpen,setCameraOpen]=useState(false),[panelOpen,setPanelOpen]=useState(false)
  const [progress,setProgress]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false),[reserved,setReserved]=useState(Boolean(initialDraft?.reserved))
  const [back,setBack]=useState([]),[forward,setForward]=useState([])
  const currentAssetId=assets[index]?.id
  const layout=layoutFor(documentLayout,currentAssetId)
  function setLayout(next){setDocumentLayout(previous=>withAssetLayout(previous,currentAssetId,typeof next==='function'?next(layoutFor(previous,currentAssetId)):next))}
  function selectAsset(i){setIndex(i);setLayer(-1);setBack([]);setForward([])}
  function nextAsset(delta){const i=Math.max(0,Math.min(assets.length-1,index+delta));if(i!==index)selectAsset(i)}
  const editorRef=useRef(null),input=useRef(null),cameraPhoto=useRef(null),cameraVideo=useRef(null),abort=useRef(null),alive=useRef(true),lock=useRef(false),stateRef=useRef(null),draftWrites=useRef(Promise.resolve()),completed=useRef(false)
  const [urls,setURLs]=useState([])
  const data={id:itemID,kind:kindState,caption,layout:pruneLayout(documentLayout,assets),assets,when:initialDraft?.when||Date.now(),reserved}
  stateRef.current=data
  const persist=d=>{const next=draftWrites.current.catch(()=>{}).then(()=>saveDraft(appID,d));draftWrites.current=next;return next}
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;abort.current?.abort();if(!completed.current&&stateRef.current?.assets.length)persist(stateRef.current).catch(()=>{})}},[])
  useEffect(()=>{const u=assets.map(a=>URL.createObjectURL(a.blob));setURLs(u);return()=>u.forEach(x=>URL.revokeObjectURL(x))},[assets])
  useEffect(()=>{if(initialFile)choose([initialFile])},[])
  useEffect(()=>{
    if(!assets.length||!appID||busy||lock.current||completed.current)return
    const t=setTimeout(()=>persist(stateRef.current).then(()=>{if(alive.current)setSaved(true)}).catch(()=>{if(alive.current)setSaved(false)}),300)
    return()=>clearTimeout(t)
  },[assets,caption,documentLayout,reserved,appID,itemID,busy])
  function changeLayout(next,transient=false){
    if(!transient)setBack(x=>[...x.slice(-39),layout]);setForward([])
    setLayout(next)
  }
  function editLayer(i,patch,transient){
    if(!transient){setBack(b=>[...b.slice(-39),layout]);setForward([])}
    setLayout(l=>({...l,layers:l.layers.map((a,j)=>i===j?{...a,...patch}:a)}))
  }
  function undo(){if(back.length){setForward(f=>[...f,layout]);setLayout(back.at(-1));setBack(back.slice(0,-1));setLayer(-1)}}
  function redo(){if(forward.length){setBack(b=>[...b,layout]);setLayout(forward.at(-1));setForward(forward.slice(0,-1));setLayer(-1)}}
  async function choose(files){
    if(!files.length||busy||reserved)return
    setBusy(true);setError('')
    try{
      const max=kindState==='post'?LIMITS.maxFiles:1,remaining=max-assets.length
      if(files.length>remaining)throw Error('Escolha até '+max+' arquivo(s).')
      const next=[]
      for(const f of files)next.push(await inspectMedia(f,kindState))
      setAssets(old=>[...old,...next]);selectAsset(assets.length);setMode('media');setPanelOpen(false)
    }catch(e){setError(mediaError(e))}finally{setBusy(false)}
  }
  function shift(delta){const next=moveAsset(assets,index,delta);setAssets(next.items);selectAsset(next.index)}
  useEffect(()=>{if(overlay){
    const previous=document.activeElement
    const shell=document.querySelector('.prime-shell'),oldInert=shell?.inert
    if(shell)shell.inert=true
    editorRef.current?.focus();const old=document.body.style.overflow;document.body.style.overflow='hidden'
    return()=>{document.body.style.overflow=old;if(shell)shell.inert=oldInert;previous?.focus?.()}
  }},[overlay])
  function remove(i){const remaining=assets.filter((_,j)=>i!==j);setAssets(remaining);setDocumentLayout(l=>pruneLayout(l,remaining));selectAsset(Math.max(0,Math.min(i,assets.length-2)))}
  async function close(){if(lock.current)return;if(assets.length){try{await persist(stateRef.current)}catch{setError('O rascunho não pôde ser salvo neste aparelho. Salve a mídia antes de sair ou descarte explicitamente.');return}}onClose()}
  async function discard(){if(lock.current)return;if(!window.confirm('Descartar esta edição?'))return;completed.current=true;try{await draftWrites.current.catch(()=>{});await removeDraft(appID,itemID)}catch{completed.current=false;setError('Não foi possível remover o rascunho. Tente novamente.');return}onClose()}
  async function save(){
    if(lock.current||!assets.length)return
    if(!fitsLayout(stateRef.current.layout)){setError('Reduza os textos ou figurinhas do álbum para salvar.');return}
    lock.current=true;setBusy(true);setError('');setProgress(0)
    const request=new AbortController();abort.current=request
    try{
      const snapshot={...stateRef.current,reserved:true};setReserved(true)
      // persist before network, preserving idempotency for response-loss/retry.
      await persist(snapshot)
      const result=await saveMedia(appID,snapshot,v=>alive.current&&setProgress(v),request.signal)
      completed.current=true;await draftWrites.current.catch(()=>{});if(!result.local)await removeDraft(appID,itemID)
      else await persist({...snapshot,reserved:false,localReady:true})
      if(alive.current){notify?.('Mídia privada salva.');onSaved(result);onClose()}
    }catch(e){if(alive.current)setError(mediaError(e))}finally{lock.current=false;if(alive.current)setBusy(false)}
  }
  const current=assets[index]
  const canAdd=!busy&&!reserved&&assets.length<(kindState==='post'?10:1)
  const openCamera=()=>{if(canAdd)setCameraOpen(true)}
  const chooseButton=<button type="button" className="secondary" disabled={!canAdd} onClick={()=>input.current.click()}><ImagePlus size={18}/> Galeria</button>
  const editor=<section className={'prime-media-editor '+(overlay?'prime-media-overlay':'')} ref={editorRef} tabIndex={overlay?-1:undefined} onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();cameraOpen?setCameraOpen(false):close()}
      if(!/INPUT|TEXTAREA|VIDEO/.test(e.target.tagName)&&assets.length>1&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();nextAsset(e.key==='ArrowRight'?1:-1)}
      if(overlay&&e.key==='Tab'){
        const items=[...editorRef.current.querySelectorAll('button:not(:disabled),textarea:not(:disabled),input:not([hidden]):not(:disabled),a[href]')].filter(x=>!x.hidden&&x.getClientRects().length)
        if(items.length&&e.shiftKey&&(document.activeElement===items[0]||document.activeElement===editorRef.current)){e.preventDefault();items.at(-1).focus()}
        else if(items.length&&!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}
      }
    }} role={overlay?'dialog':undefined} aria-modal={overlay?'true':undefined} aria-label={'Criar '+names[kindState]}>
    <header className="prime-media-bar"><button type="button" className="icon" onClick={()=>{if(cameraOpen){setCameraOpen(false);return}close()}} disabled={busy} aria-label="Fechar editor"><X/></button><div><h2>{names[kindState]}</h2><small><Lock size={12}/> Somente eu</small></div><span aria-hidden='true' className='prime-editor-header-spacer'/></header>
    <input ref={input} type="file" hidden accept={kindState==='short'?'video/mp4,video/webm,video/quicktime':'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime'} multiple={kindState==='post'} onChange={e=>{choose([...e.target.files]);e.target.value=''}}/>
    <input ref={cameraPhoto} type="file" hidden accept="image/*" capture="environment" onChange={e=>{choose([...e.target.files]);e.target.value=''}}/>
    <input ref={cameraVideo} type="file" hidden accept="video/*" capture="environment" onChange={e=>{choose([...e.target.files]);e.target.value=''}}/>
    <main className="prime-editor-workspace">
     <div className={'prime-media-stage '+(!current&&!cameraOpen?'prime-media-source-stage':'')}>
      {cameraOpen?<InlineMediaCamera kind={kindState} onClose={()=>setCameraOpen(false)} onGallery={()=>input.current.click()} onFallback={mode=>(mode==='video'?cameraVideo:cameraPhoto).current.click()} onFile={file=>{setCameraOpen(false);choose([file])}}/>:current?<MediaCanvas asset={current} src={urls[index]} layout={layout} activeLayer={layer} onSelectLayer={i=>{setLayer(i);setMode('text');setPanelOpen(true)}} onLayerChange={mode==='text'?editLayer:undefined}/>:<div className="prime-media-source-picker">
       <span className="prime-source-mark"><ImagePlus size={32}/></span>
       <h2>{kindState==='short'?'Seu próximo vídeo':kindState==='story'?'Crie seu story':'Crie seu conteúdo'}</h2>
       <p>{kindState==='short'?'Abra um vídeo da galeria ou grave agora.':'Escolha uma mídia do aparelho ou use a câmera.'}</p>
       <button type="button" className="primary" disabled={!canAdd} onClick={()=>input.current.click()}><ImagePlus size={21}/> Abrir galeria</button>
       <button type="button" className="secondary" disabled={!canAdd} onClick={openCamera}><Camera size={21}/> Abrir câmera</button>
       <small><Lock size={13}/> Somente eu · Salvo no seu diário</small>
      </div>}
     </div>
    {kindState==='post'&&assets.length>0&&<div className="prime-carousel-tray"><div className="row spread"><small>{assets.length} de {LIMITS.maxFiles} mídias · Editando {index+1}</small><div className="wrap"><button type="button" className="icon" aria-label="Mudar mídia para a esquerda" disabled={reserved||index===0} onClick={()=>shift(-1)}><ChevronLeft size={18}/></button><button type="button" className="icon" aria-label="Mudar mídia para a direita" disabled={reserved||index===assets.length-1} onClick={()=>shift(1)}><ChevronRight size={18}/></button><button type="button" className="icon" aria-label="Remover esta mídia" disabled={reserved} onClick={()=>remove(index)}><Trash2 size={17}/></button></div></div><div className="prime-media-reorder" aria-label="Ordem das mídias">{assets.map((a,i)=><button type="button" aria-pressed={i===index} onClick={()=>selectAsset(i)} key={a.id} aria-label={'Editar mídia '+(i+1)}>{a.mime.startsWith('image/')?<img src={urls[i]} alt={'Mídia '+(i+1)}/>:<><Video size={18}/><span>Vídeo {i+1}</span></>}<span className="prime-media-order">{i+1}</span></button>)}<button type="button" className="prime-media-add" disabled={!canAdd} onClick={()=>input.current.click()} aria-label="Adicionar mídia ao álbum"><Plus size={21}/><small>Adicionar</small></button></div></div>}
    </main>
    {current&&!cameraOpen&&<div className="prime-editor-dock">
     <nav className="prime-media-tools" aria-label="Ferramentas de edição">{[['media','Mídia',ImagePlus],['text','Texto',Type],['crop','Enquadrar',ZoomIn],['filters','Visual',RotateCcw]].map(([k,label,Icon])=><button key={k} type="button" aria-pressed={panelOpen&&mode===k} className={panelOpen&&mode===k?'selected':''} onClick={()=>{setPanelOpen(mode!==k||!panelOpen);setMode(k)}}><Icon size={20}/>{label}</button>)}<button type="button" onClick={undo} disabled={!back.length} aria-label="Desfazer"><Undo2 size={19}/></button><button type="button" onClick={redo} disabled={!forward.length} aria-label="Refazer"><Redo2 size={19}/></button></nav>
    {panelOpen&&<fieldset disabled={busy&&reserved} className="prime-media-control"><button type="button" className="link" onClick={()=>setPanelOpen(false)} aria-label="Fechar ferramentas"><Check size={17}/> Concluir edição</button>
      {mode==='media'&&<><div className="wrap">{chooseButton}<button type="button" className="secondary" disabled={!canAdd} onClick={openCamera}><Camera size={18}/> Câmera</button></div>
        {current&&<div className="wrap"><button type="button" className="soft" disabled={reserved||index===0} onClick={()=>shift(-1)}><ChevronLeft size={16}/> Antes</button><button type="button" className="soft" disabled={reserved||index===assets.length-1} onClick={()=>shift(1)}>Depois <ChevronRight size={16}/></button><button type="button" className="link danger" disabled={reserved} onClick={()=>remove(index)}><Trash2 size={16}/> Remover</button></div>}
        <small>JPG, PNG e WebP são convertidos para JPEG sem EXIF. MP4 e WebM compatíveis, até 20 MB e {kindState==='story'?'30':'60'} s. Vídeos privados permanecem no formato original.</small></>}
      {mode==='text'&&<><div className="wrap"><button type="button" className="secondary" disabled={layout.layers.length>=12} onClick={()=>{changeLayout({...layout,layers:[...layout.layers,{...blankLayer(),text:'Seu texto'}]});setLayer(layout.layers.length)}}><Plus size={16}/> Texto</button>{['💪','🔥','✓','PRIME','Treino concluído'].map(text=><button className="soft" type="button" key={text} disabled={layout.layers.length>=12} onClick={()=>{changeLayout({...layout,layers:[...layout.layers,{...blankLayer(),text,style:'badge'}]});setLayer(layout.layers.length)}}>{text}</button>)}</div>
        {layer>=0&&layout.layers[layer]&&<div className="stack"><label>Texto<textarea rows={2} maxLength={200} value={layout.layers[layer].text} onChange={e=>editLayer(layer,{text:e.target.value})}/></label><div className="wrap">{['#ffffff','#121212','#c0fa49','#ffc0c0','#aad6ff'].map(color=><button key={color} type="button" aria-label={'Cor '+color} style={{background:color,width:32,height:32,border:'1px solid var(--muted)'}} onClick={()=>editLayer(layer,{color})}/>)}</div>
        <div className="grid2"><label>Posição horizontal<input type="range" min={7} max={93} value={layout.layers[layer].x} onChange={e=>editLayer(layer,{x:+e.target.value})}/></label><label>Posição vertical<input type="range" min={7} max={93} value={layout.layers[layer].y} onChange={e=>editLayer(layer,{y:+e.target.value})}/></label><label>Tamanho<input type="range" min={.5} max={3} step={.05} value={layout.layers[layer].scale} onChange={e=>editLayer(layer,{scale:+e.target.value})}/></label><label>Girar<input type="range" min={-180} max={180} value={layout.layers[layer].rotation} onChange={e=>editLayer(layer,{rotation:+e.target.value})}/></label></div>
        <div className="wrap"><button type="button" className="soft" onClick={()=>editLayer(layer,{style:'normal'})}>Simples</button><button type="button" className="soft" onClick={()=>editLayer(layer,{style:'bold'})}>Negrito</button><button type="button" className="soft" onClick={()=>editLayer(layer,{style:'badge'})}>Fundo</button><button type="button" className="link danger" onClick={()=>{changeLayout({...layout,layers:layout.layers.filter((_,i)=>i!==layer)});setLayer(-1)}}>Excluir camada</button></div><small>Arraste, use dois dedos para girar e redimensionar, ou ajuste os controles.</small></div>}</>}
      {mode==='crop'&&<div className="stack"><div className="wrap">{[['original','Original'],['square','1:1'],['portrait','4:5'],['story','9:16']].map(([ratio,label])=><button type="button" className="soft" aria-pressed={layout.ratio===ratio} onClick={()=>changeLayout({...layout,ratio})} key={ratio}>{label}</button>)}</div><div className="wrap"><button type="button" className="soft" aria-pressed={layout.fit==='contain'} onClick={()=>changeLayout({...layout,fit:'contain'})}>Mostrar tudo</button><button type="button" className="soft" aria-pressed={layout.fit==='cover'} onClick={()=>changeLayout({...layout,fit:'cover'})}>Preencher</button></div><label>Zoom<input type="range" min="1" max="2.5" step=".05" value={layout.zoom} onChange={e=>changeLayout({...layout,zoom:+e.target.value})}/></label><div className="grid2"><label>Horizontal<input type="range" min="0" max="100" value={layout.x} onChange={e=>changeLayout({...layout,x:+e.target.value})}/></label><label>Vertical<input type="range" min="0" max="100" value={layout.y} onChange={e=>changeLayout({...layout,y:+e.target.value})}/></label></div></div>}
      {mode==='filters'&&<div className="wrap">{[['none','Original'],['grayscale(1)','P&B'],['saturate(1.35)','Vivo'],['sepia(.25)','Quente'],['contrast(1.2)','Contraste']].map(([filter,label])=><button type="button" className="soft" aria-pressed={layout.filter===filter} key={filter} onClick={()=>changeLayout({...layout,filter})}>{label}</button>)}</div>}
    </fieldset>}
    <label className="prime-editor-caption">Legenda privada<textarea maxLength={1000} rows={1} disabled={busy&&reserved} value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Escreva algo…"/></label>
    </div>}
    <div className="prime-editor-footer">
    {busy&&reserved&&<div role="status" className="stack"><progress value={progress} max={100}/><small>Envio: {progress}%</small><button type="button" className="secondary" onClick={()=>abort.current?.abort()}>Cancelar envio</button></div>}
    {error&&<p className="danger" role="alert">{error}</p>}
    {current&&!busy&&<button className="primary prime-editor-bottom-save" type="button" onClick={save}>{kindState==='story'?'Salvar meu story':kindState==='short'?'Salvar meu vídeo':'Salvar na minha galeria'}</button>}
    <footer className="row spread"><small>{saved?'Rascunho salvo neste aparelho':'Sua criação permanece privada.'} {assets.length>0&&'• '+assets.length+' arquivo(s)'}</small>{!reserved&&assets.length>0&&<button type="button" className="link danger" onClick={discard}>Descartar</button>}</footer>
    </div>
  </section>
  return overlay?createPortal(editor,document.body):editor
}
