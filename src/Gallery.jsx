import React,{useEffect,useState} from 'react'
import {Head,useApp,Empty,download,Modal} from './ui.jsx'
import {sb,ask,reason} from './store.js'
import {MediaCreator} from './MediaCreator.jsx'
import {PrivateMediaGrid,PendingMedia} from './MediaLibrary.jsx'
import {dateLabel} from './core.js'
import {ImagePlus,Image,Video,Lock,Trash2,Plus,Download} from 'lucide-react'
export function Gallery({create:initialCreate=false,kind:initialKind='all'}){
 const {id,notify,confirm}=useApp()
 const [create,setCreate]=useState(!!initialCreate),[kind,setKind]=useState(initialKind),[creatorKind,setCreatorKind]=useState(initialKind==='all'?'progress':initialKind),[rev,reload]=useState(0),[legacy,setLegacy]=useState([]),[error,setError]=useState(''),[page,setPage]=useState(0),[view,setView]=useState(null)
 const bucket=sb?.storage.from('prime-media')
 const refresh=()=>reload(n=>n+1)
 useEffect(()=>{
   let live=true
   if(!bucket)return
   ask(bucket.list(id,{search:'progress-',limit:12,offset:page*12,sortBy:{column:'created_at',order:'desc'}})).then(rows=>{if(live){setLegacy(rows.filter(f=>f.name.startsWith('progress-')).map(f=>({path:id+'/'+f.name,date:f.created_at})));setError('')}}).catch(e=>{if(live)setError(reason(e))})
   return()=>{live=false}
 },[id,rev,page])
 if(create)return <MediaCreator overlay kind={creatorKind} onClose={()=>setCreate(false)} onSaved={refresh}/>
 return <div className="stack slim prime-gallery">
   <Head back title="Diário privado" action={<button type="button" className="primary" onClick={()=>{setCreatorKind(kind==='all'?'progress':kind);setCreate(true)}}><Plus size={18}/> Adicionar</button>}/>
   <div className="row"><Lock size={18}/><p>Suas fotos, vídeos e registros ficam nesta conta. Não aparecem no feed ou para outras pessoas.</p></div>
   <div className="segments" aria-label="Coleções privadas">{[['all','Tudo'],['progress','Evolução'],['post','Publicações'],['story','Stories'],['short','Curtos']].map(([k,label])=><button type="button" aria-pressed={k===kind} key={k} onClick={()=>setKind(k)}>{label}</button>)}</div>
   <PrivateMediaGrid kind={kind} refreshKey={rev}/>
   <PendingMedia refreshKey={rev}/>
   {(kind==='all'||kind==='progress')&&!!legacy.length&&<><h3>Fotos de evolução anteriores</h3><div className="prime-media-grid">{legacy.map(p=><LegacyPreview key={p.path} item={p} onClick={()=>setView(p)}/>)}</div>
   <div className="row spread">{page>0&&<button className="secondary" onClick={()=>setPage(p=>p-1)}>Anterior</button>}{legacy.length===12&&<button className="secondary" onClick={()=>setPage(p=>p+1)}>Mais fotos</button>}</div></>}
   {error&&<button type="button" className="link danger" onClick={refresh}>{error} • Atualizar fotos antigas</button>}
   {view&&<Modal title="Foto de evolução" onClose={()=>setView(null)}><LegacyPreview item={view} full/><button className="secondary" onClick={async()=>{try{download('PRIME-evolucao.jpg',await ask(bucket.download(view.path)),'image/jpeg')}catch(e){notify(reason(e))}}}><Download/> Baixar original</button><button className="link danger" onClick={()=>confirm('Excluir foto?', 'Esta foto antiga será excluída.',async()=>{try{await ask(bucket.remove([view.path]));setView(null);refresh()}catch(e){notify(reason(e))}})}><Trash2/> Excluir foto</button></Modal>}
 </div>
}
function LegacyPreview({item,onClick,full=false}){
 const [url,set]=useState(''),[error,setError]=useState(false)
 useEffect(()=>{let live=true,u;ask(sb.storage.from('prime-media').createSignedUrl(item.path,60)).then(x=>{if(live){u=x.signedUrl;set(u)}}).catch(()=>{if(live)setError(true)});return()=>{live=false}},[item.path])
 const content=url?<img src={url} loading={full?'eager':'lazy'} alt={'Foto de evolução em '+dateLabel(item.date)}/>:<span>{error?'Foto indisponível':'Carregando…'}</span>
 return full?<div className="prime-media-legacy-full">{content}</div>:<button type="button" className="prime-media-thumb" onClick={onClick}>{content}</button>
}
