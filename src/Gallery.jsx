import React,{useEffect,useState} from 'react'
import {Head,useApp,Empty,download,Modal} from './ui.jsx'
import {sb,ask,reason,demo} from './store.js'
import {MediaCreator} from './MediaCreator.jsx'
import {PrivateMediaGrid,PendingMedia} from './MediaLibrary.jsx'
import {CommunityStoryComposer} from './CommunityChannels.jsx'
import {CommunityComposer} from './CommunityMedia.jsx'
import {StoryEditor} from './Stories.jsx'
import {TeenCircleSettings,useTeenCircle} from './TeenCircle.jsx'
import {dateLabel} from './core.js'
import {ImagePlus,Image,Video,Lock,Trash2,Plus,Download,UsersRound,Globe,ChevronRight,ShieldCheck} from 'lucide-react'
export function Gallery({create:initialCreate=false,kind:initialKind='all'}){
 const {id,notify,confirm,hub,go}=useApp()
 const [create,setCreate]=useState(!!initialCreate),[kind,setKind]=useState(initialKind),[creatorKind,setCreatorKind]=useState(initialKind==='all'?'progress':initialKind),[rev,reload]=useState(0),[legacy,setLegacy]=useState([]),[error,setError]=useState(''),[page,setPage]=useState(0),[view,setView]=useState(null)
 const [audience,setAudience]=useState(''),[circleSettings,setCircleSettings]=useState(false)
 const circle=useTeenCircle()
 const eligible=demo||hub?.permissions?.social_ok===true
 const startCreation=(k)=>{setCreatorKind(k);setAudience('');setCreate(true)}
 const bucket=sb?.storage.from('prime-media')
 const refresh=()=>reload(n=>n+1)
 useEffect(()=>{
   let live=true
   if(!bucket)return
   ask(bucket.list(id,{search:'progress-',limit:12,offset:page*12,sortBy:{column:'created_at',order:'desc'}})).then(rows=>{if(live){setLegacy(rows.filter(f=>f.name.startsWith('progress-')).map(f=>({path:id+'/'+f.name,date:f.created_at})));setError('')}}).catch(e=>{if(live)setError(reason(e))})
   return()=>{live=false}
 },[id,rev,page])
 if(create&&creatorKind==='story'){
   if(audience==='teen_circle')return <section className="stack slim"><CommunityComposer inline kind="story" audience="teen_circle" close={()=>setAudience('')}/></section>
   if(audience==='community')return <section className="stack slim"><CommunityComposer inline kind="story" close={()=>setAudience('')}/><button className="link" onClick={()=>setAudience('card')}>Criar cartão de conquista</button></section>
   if(audience==='card')return <CommunityStoryComposer onBack={()=>setAudience('')} onDone={()=>go('protected')}/>
   if(audience==='friends'&&eligible)return <section className="stack slim prime-story-friends"><StoryEditor inline close={()=>setAudience('')} onPublished={()=>go('social')}/></section>
   if(audience!=='private')return <><StoryAudienceChooser eligible={eligible} circle={circle} onChoose={setAudience} onCircle={()=>setCircleSettings(true)} onBack={()=>{setCreate(false);setAudience('')}}/>{circleSettings&&<TeenCircleSettings close={()=>setCircleSettings(false)} onChange={circle.reload}/>}</>
 }
 if(create)return <MediaCreator overlay kind={creatorKind} onClose={()=>{setCreate(false);setAudience('')}} onSaved={refresh}/>
 return <div className="stack slim prime-gallery">
   <Head back title="Diário privado" action={<button type="button" className="primary" onClick={()=>startCreation(kind==='all'?'progress':kind)}><Plus size={18}/> Adicionar</button>}/>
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

function StoryAudienceChooser({eligible,circle,onChoose,onCircle,onBack}){
 const options=[
  {id:'private',icon:Lock,title:'Meu story privado',detail:'Fotos e vídeos reais da câmera ou da galeria. Visível apenas para você.',badge:'Só você'},
  {id:'community',icon:Globe,title:'Comunidade',detail:'Escolha uma foto ou vídeo da galeria ou câmera. Stories preparados e aprovados aparecem por até 24 horas.',badge:'Enviar mídia para revisão'},
  {id:'teen_circle',icon:UsersRound,title:'Círculo de confiança',detail:'Compartilhe com conexões confirmadas da sua faixa etária. O story não aparece para desconhecidos.',badge:'Conexões confirmadas',disabled:!circle.eligible||!circle.connections},
  {id:'friends',icon:UsersRound,title:'Amigos',detail:eligible?'Foto, texto ou ficha de treino para amigos confirmados por 24 horas.':'Disponível somente para contas qualificadas com acesso verificado à rede.',badge:eligible?'Amigos confirmados':'Indisponível nesta conta',disabled:!eligible}
 ]
 return <section className="stack slim prime-story-audience"><Head title="Criar story" kicker="Etapa 1 · Audiência" back={onBack}/><p>Quem deve ver seu story? Escolha onde você quer compartilhar.</p>
 <div className="prime-story-audience-options" role="group" aria-label="Escolher audiência">{options.filter(option=>!option.disabled).map(option=><button type="button" className="prime-story-audience-option" key={option.id} disabled={option.disabled} onClick={()=>onChoose(option.id)}><span className="prime-story-audience-icon"><option.icon/></span><span><b>{option.title}</b><small>{option.detail}</small><em>{option.badge}</em></span>{!option.disabled?<ChevronRight aria-hidden="true"/>:<Lock aria-hidden="true"/>}</button>)}</div>
 <button type="button" className="secondary" onClick={onCircle}><UsersRound size={18}/> Gerenciar círculo de confiança</button><div className="prime-story-audience-note"><ShieldCheck size={18}/><small>Seu conteúdo privado nunca é compartilhado automaticamente. A comunidade aceita apenas conteúdo que preserve a privacidade dos membros.</small></div></section>
}
