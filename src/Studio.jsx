import React, { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Sticker, Music2, Type, SlidersHorizontal, X, Check, Play, Pause, Plus, Trash2 } from 'lucide-react'
import { Modal } from './ui.jsx'
import { PhotoPicker } from './PhotoPicker.jsx'
import { TRACKS, STICKERS, FILTERS, BACKGROUNDS, knownTrack, clampPosition, coverRect } from './media.js'

export async function compressPhoto(f, max=15000000) {
  if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > max) throw Error('Formato inválido')
  const img = new Image(), url=URL.createObjectURL(f)
  try {
    img.src=url; await img.decode()
    const canvas=document.createElement('canvas')
    for(const w of [800,720,600,480,360]){
      const k=Math.min(1,w/img.naturalWidth,w*1.7/img.naturalHeight)
      canvas.width=Math.max(1,Math.round(img.naturalWidth*k))
      canvas.height=Math.max(1,Math.round(img.naturalHeight*k))
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
      const data=canvas.toDataURL('image/jpeg',.78)
      if(data.startsWith('data:image/jpeg;base64,')&&data.length<=190000)return data
    }
    throw Error('Foto muito grande')
  } finally { URL.revokeObjectURL(url) }
}

function rounded(ctx,x,y,w,h,r) {
  ctx.beginPath()
  if(ctx.roundRect)ctx.roundRect(x,y,w,h,r)
  else ctx.rect(x,y,w,h)
  ctx.fill()
}
async function renderDesign({source,format,filter,background,stickers,text}, size=720) {
  const img=new Image()
  if(source){img.src=source;await img.decode()}
  const canvas=document.createElement('canvas')
  let w=size,h=Math.round(size*(format==='story'?16/9:format==='square'?1:5/4))
  if(format==='original'&&source){const k=Math.min(1,size/img.width,size*1.7/img.height);w=Math.round(img.width*k);h=Math.round(img.height*k)}
  canvas.width=Math.max(1,w);canvas.height=Math.max(1,h)
  const ctx=canvas.getContext('2d')
  const colors=BACKGROUNDS[background]||BACKGROUNDS[0]
  const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,colors[1]);grad.addColorStop(1,colors[2]);ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
  if(source){
    ctx.filter=FILTERS.find(x=>x.id===filter)?.css||'none'
    const r=coverRect(img.width,img.height,w,h);ctx.drawImage(img,r.x,r.y,r.w,r.h);ctx.filter='none'
  }else{
    ctx.fillStyle='rgba(255,255,255,.08)'
    ctx.save();ctx.translate(w*.8,h*.2);ctx.rotate(.40);for(let i=0;i<3;i++)ctx.fillRect(-80+i*w*.16,-h,h*.08,h*2);ctx.restore()
    ctx.fillStyle='rgba(255,255,255,.8)';ctx.font='bold '+Math.round(w*.046)+'px Arial';ctx.textAlign='left';ctx.fillText('PRIME',w*.065,h*.92)
  }
  function draw(label,x,y,kind) {
    const scale=kind==='text'?.058: label.length>3?.045:.100
    let font=w*scale
    const maxWidth=w*.84
    ctx.font=(kind==='text'?'700 ':'bold ')+font+'px Arial, sans-serif'
    // Keep the complete caption within the image, including on narrow screens.
    const measured=ctx.measureText(label).width
    if(measured>maxWidth-font){font*= (maxWidth-font)/measured;ctx.font='bold '+font+'px Arial, sans-serif'}
    const tw=ctx.measureText(label).width,pad=font*.38
    const bw=Math.min(w*.92,tw+pad*2),bh=font*1.45
    const px=Math.min(w-bw/2,Math.max(bw/2,clampPosition(x)*w)),py=Math.min(h-bh/2,Math.max(bh/2,clampPosition(y)*h))
    ctx.textAlign='center';ctx.textBaseline='middle'
    if(kind!=='emoji'){
      ctx.fillStyle=kind==='text'?'rgba(11,15,12,.86)':'#c0fa49';rounded(ctx,px-bw/2,py-bh/2,bw,bh,Math.min(14,bh*.27))
      ctx.fillStyle=kind==='text'?'#ffffff':'#121710'
    }else{ctx.fillStyle='#fff';ctx.shadowColor='#0009';ctx.shadowBlur=font*.14}
    ctx.fillText(label,px,py+font*.035,maxWidth)
    ctx.shadowBlur=0
  }
  if(text.trim())draw(text.trim(),.5,.17,'text')
  for(const s of stickers)draw(s.label,s.x,s.y,s.label.length<=3?'emoji':'badge')
  for(const quality of [.86,.76,.64,.5]){
    const data=canvas.toDataURL('image/jpeg',quality)
    if(data.length<=190000)return data
  }
  if(size>360)return renderDesign({source,format,filter,background,stickers,text},Math.round(size*.72))
  throw Error('Não foi possível compactar a imagem.')
}

let playing=null
export function TrackAudio({ id, compact=false }) {
  const track=knownTrack(id)
  const audio=useRef(null)
  const [on,setOn]=useState(false),[error,fail]=useState(false)
  function stop(){
    if(audio.current){audio.current.pause();audio.current.currentTime=0;if(playing===audio.current)playing=null}
    setOn(false)
  }
  useEffect(()=>{
    setOn(false);fail(false)
    return ()=>{if(audio.current){audio.current.pause();if(playing===audio.current)playing=null;audio.current=null}}
  },[id])
  if(!track)return null
  async function toggle(){
    if(on){stop();return}
    try{
      if(playing&&playing!==audio.current)playing.pause()
      if(!audio.current){
        const a=new Audio((location.protocol === 'file:' ? 'public/audio/' : '/audio/')+track.id+'.mp3')
        a.preload='none';a.volume=.65
        a.onpause=()=>setOn(false);a.onended=()=>{if(playing===a)playing=null;setOn(false)}
        audio.current=a
      }
      const a=audio.current
      playing=a;a.currentTime=0
      await a.play();setOn(!a.paused);fail(false)
    }catch{setOn(false);fail(true)}
  }
  return <button type="button" className={'track-audio '+(compact?'compact':'')} aria-label={(on?'Pausar ':'Ouvir ')+track.title} onClick={toggle}>
    <span className="track-icon">{on?<Pause size={17}/>:<Play size={17}/>}</span>
    <span className="grow"><b>{track.title}</b><small>{error?'Áudio indisponível. Tente de novo.':track.genre+' • PRIME Sounds'}</small></span><Music2 size={18}/>
  </button>
}

export function Studio({initialImage='',initialMusic='',story=false,initialTab='photo',onSave,onClose}){
  const [source,setSource]=useState(initialImage),[music,setMusic]=useState(initialMusic||''),
    [format,setFormat]=useState(story?'story':'original'),[filter,setFilter]=useState('natural'),
    [background,setBackground]=useState(0),[useBackground,setUseBackground]=useState(false),
    [stickers,setStickers]=useState([]),[selected,setSelected]=useState(-1),[text,write]=useState(''),
    [tab,setTab]=useState(initialTab),[preview,setPreview]=useState(initialImage),[working,setWorking]=useState(false),[error,setError]=useState('')
  const design=!!source||useBackground||stickers.length>0||!!text.trim()
  const revision=useRef(0)
  const painted=useRef({ready:!initialImage,result:initialImage})
  useEffect(()=>{
    const token=++revision.current
    if(!design){painted.current={ready:true,result:''};setPreview('');setWorking(false);return}
    setWorking(true);painted.current.ready=false
    renderDesign({source,format,filter,background,stickers,text}).then(image=>{
      if(revision.current!==token)return
      painted.current={ready:true,result:image};setPreview(image);setWorking(false);setError('')
    }).catch(()=>{if(revision.current===token){painted.current.ready=false;setWorking(false);setError('Não foi possível montar a imagem.')}})
    return ()=>{revision.current++}
  },[source,format,filter,background,useBackground,stickers,text,design])
  async function choose(file){setError('');try{setSource(await compressPhoto(file))}catch{setError('Use uma foto JPG, PNG ou WebP de até 15 MB.')}}
  function addSticker(label){
    if(stickers.length>=5)return setError('Use até 5 figurinhas.')
    setStickers(s=>[...s,{label,x:.5,y:.4+s.length*.11}]);setSelected(stickers.length)
  }
  function move(x,y){if(selected<0)return;setStickers(s=>s.map((t,i)=>i===selected?{...t,x:clampPosition(x),y:clampPosition(y)}:t))}
  function removeSticker(i){setStickers(s=>s.filter((_,k)=>i!==k));setSelected(-1)}
  function save(){if(working||!painted.current.ready)return;onSave({image:painted.current.result,music});onClose()}
  const tabs=[['photo','Foto',Camera],['sticker','Figurinhas',Sticker],['text','Texto',Type],['filter','Visual',SlidersHorizontal],['music','Música',Music2]]
  return <Modal title={story?'Estúdio do story':'Editar publicação'} big onClose={onClose}>
    <div className="studio-preview" data-format={format}>
      {preview?<img alt="Prévia da criação" src={preview} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();move((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}}/>:<div className="studio-placeholder"><ImagePlus/><b>Crie do seu jeito</b><small>Foto, figurinha, texto ou fundo</small></div>}
      {working&&<small className="studio-status" role="status">Preparando imagem…</small>}
    </div>
    <div className="studio-tools" role="tablist" aria-label="Ferramentas de edição">
      {tabs.map(([id,label,Glyph])=><button type="button" role="tab" aria-selected={tab===id} key={id} onClick={()=>setTab(id)}><Glyph/><small>{label}</small></button>)}
    </div>
    <div className="studio-panel">
      {tab==='photo'&&<><div className="row even">
        <PhotoPicker label={source?'Trocar foto':'Adicionar foto'} className="secondary" onPhoto={choose} onError={setError} />
        {source&&<button type="button" className="secondary" onClick={()=>setSource('')}><Trash2/> Remover</button>}
      </div><button type="button" className="link" onClick={()=>{setUseBackground(true);setTab('filter')}}>Criar com fundo de cor</button></>}
      {tab==='sticker'&&<>
        <div className="sticker-grid">{STICKERS.map(label=><button type="button" key={label} onClick={()=>addSticker(label)} aria-label={'Adicionar '+label}>{label}</button>)}</div>
        {stickers.length>0&&<><small>Selecione uma figurinha e toque na imagem para posicionar.</small><div className="wrap">{stickers.map((s,i)=><span className={'sticker-chip '+(selected===i?'active':'')} key={i}><button type="button" onClick={()=>setSelected(i)} aria-pressed={selected===i}>{s.label}</button><button type="button" aria-label={'Remover '+s.label} onClick={()=>removeSticker(i)}><X size={16}/></button></span>)}</div>
        {selected>=0&&<div className="row even"><button type="button" className="soft" onClick={()=>move(.5,.24)}>Topo</button><button type="button" className="soft" onClick={()=>move(.5,.5)}>Centro</button><button type="button" className="soft" onClick={()=>move(.5,.76)}>Base</button></div>}</>}
      </>}
      {tab==='text'&&<label>Texto na imagem<input value={text} maxLength={55} placeholder="Ex. dia de peito" onChange={e=>write(e.target.value)}/><small>{text.length}/55</small></label>}
      {tab==='filter'&&<>
        <div className="wrap studio-formats">{(story?[['story','9:16'],['original','Original']]:[['original','Original'],['square','1:1'],['portrait','4:5']]).map(([id,label])=><button type="button" className="soft" aria-pressed={format===id} key={id} onClick={()=>setFormat(id)}>{label}</button>)}</div>
        {source?<div className="filter-grid">{FILTERS.map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}><img alt="" src={source} style={{filter:f.css}}/><small>{f.label}</small></button>)}</div>:
        <div className="wrap">{BACKGROUNDS.map(([label,a,b],i)=><button type="button" key={label} className="bg-swatch" style={{background:'linear-gradient(135deg,'+a+','+b+')'}} aria-label={'Fundo '+label} aria-pressed={background===i&&useBackground} onClick={()=>{setBackground(i);setUseBackground(true)}}>{background===i&&useBackground&&<Check/>}</button>)}</div>}
      </>}
      {tab==='music'&&<><div className="music-list">
        <button type="button" className="music-option" onClick={()=>setMusic('')} aria-pressed={!music}><Music2/><span className="grow">Sem música</span>{!music&&<Check/>}</button>
        {TRACKS.map(t=><div key={t.id} className={'music-row '+(music===t.id?'selected':'')}><TrackAudio id={t.id} compact/><button type="button" className="icon" aria-label={'Selecionar '+t.title} aria-pressed={music===t.id} onClick={()=>setMusic(t.id)}>{music===t.id?<Check/>:<Plus/>}</button></div>)}</div><small>Trilhas instrumentais do PRIME. O som toca quando a pessoa clicar para ouvir.</small></>}
    </div>
    {error&&<p className="danger" role="alert">{error}</p>}
    <button type="button" className="primary studio-done" disabled={working||!painted.current.ready} onClick={save}><Check/> Aplicar</button>
  </Modal>
}
