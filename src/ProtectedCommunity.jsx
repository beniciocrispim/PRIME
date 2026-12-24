import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Dumbbell, EyeOff, Heart, HeartHandshake, Leaf, Plus, RefreshCw, RotateCcw, ShieldCheck, Sparkles, Trash2, UsersRound } from 'lucide-react'
import { Head, Icon, Modal, useApp } from './ui.jsx'
import { ask, demo, reason, sb } from './store.js'
import {CommunityMediaFeed,CommunityMediaStoryRail} from './CommunityMedia.jsx'
import { CommunityStories } from './CommunityChannels.jsx'
import { communityTopics } from './topics.js'
import './community.css'

const choices = [
  { id:'workout', label:'Treino concluído', desc:'Mais um dia de movimento.', icon:Dumbbell },
  { id:'first', label:'Meu primeiro treino', desc:'Todo começo conta.', icon:Sparkles },
  { id:'return', label:'Voltei a me movimentar', desc:'Recomeçar também é progresso.', icon:RotateCcw },
  { id:'rest', label:'Dia de recuperação', desc:'Descansar faz parte.', icon:Leaf },
  { id:'mobility', label:'Cuidei da mobilidade', desc:'Um momento de autocuidado.', icon:HeartHandshake },
]
const dayLabel = (day,today) => day===today?'Hoje':new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'short'})
const today = () => new Date().toISOString().slice(0,10)
const demoPosts = () => ({today:today(),published:false,posts:[]})
function errorText(e) {
  if(e?.code==='23505') return 'Você já compartilhou uma conquista hoje. Atualize o feed.'
  if(e?.message==='community_access') return 'Esta conta não tem acesso à comunidade neste momento.'
  if(e?.message==='community_unavailable') return 'Esta publicação não está mais disponível. Atualize o feed.'
  return reason(e)
}
export function ProtectedCommunity({embedded=false,initialCompose=false,initialTopic='',initialMediaCompose=false}={}) {
  const {go,hub,notify,confirm,page} = useApp()
  const [communityTab,setCommunityTab]=useState(initialMediaCompose?'media':'achievements'),[filter,setFilter]=useState(communityTopics.some(x=>x.id===initialTopic)?initialTopic:''),[selectedTopic,selectTopic]=useState(communityTopics.some(x=>x.id===initialTopic)?initialTopic:'')
  const [feed,setFeed] = useState(null), [loading,setLoading]=useState(true), [error,setError]=useState(''),
    [compose,setCompose]=useState(!!initialCompose),[milestone,setMilestone]=useState(''),[busy,setBusy]=useState(false),[actionError,setActionError]=useState('')
  const alive=useRef(false), sequence=useRef(0), working=useRef(false)
  async function refresh(){
    const n=++sequence.current
    setLoading(true);setError('');setFeed(null)
    try{
      const next=demo?demoPosts():await ask(sb.rpc('prime_community_topic_feed',{selected_topic:filter||null}))
      if(alive.current&&n===sequence.current) setFeed(next)
    }catch(e){if(alive.current&&n===sequence.current)setError(errorText(e))}
    finally{if(alive.current&&n===sequence.current)setLoading(false)}
  }
  useEffect(()=>{alive.current=true;refresh();return()=>{alive.current=false;sequence.current++}},[filter])
  async function act(name,params,done){
    if(working.current)return
    working.current=true;setBusy(true);setActionError('')
    try{
      if(demo){notify('Entre em uma conta conectada para publicar na comunidade.');return}
      await ask(sb.rpc('prime_community_'+name,params))
      if(!alive.current)return
      done?.()
      await refresh()
    }catch(e){if(alive.current)setActionError(errorText(e))}
    finally{working.current=false;if(alive.current)setBusy(false)}
  }
  const open=()=>{setMilestone('');selectTopic(filter);setActionError('');setCompose(true)}
  const publish=()=>act('publish_topic',{milestone,selected_topic:selectedTopic||null},()=>{setCompose(false);notify('Conquista compartilhada!')})
  const posts=Array.isArray(feed?.posts)?feed.posts:[]
  return <section className={embedded?"stack communitySafe":"slim stack communitySafe"}>
    {!embedded&&<Head title="Conquistas da comunidade" back={page==='protected'} action={<div className="row"><Icon icon={RefreshCw} label="Atualizar feed" disabled={loading||busy} onClick={refresh}/><Icon icon={Plus} label="Criar publicação" disabled={!feed||feed.published||busy||loading||!!error||demo} onClick={open}/></div>}/>}
    <p className="net-community-explainer">Descubra conquistas e fotos e vídeos da comunidade sem expor sua identidade. Conquistas usam mensagens prontas; mídias compartilhadas precisam de preparação e revisão.</p>
    <div className="communityNav" role="group" aria-label="Navegação da comunidade">
      <button aria-pressed={communityTab==='achievements'} onClick={()=>setCommunityTab('achievements')}>Conquistas</button>
      <button aria-pressed={communityTab==='media'} onClick={()=>setCommunityTab('media')}>Fotos e vídeos</button>
      <button onClick={()=>go('shorts')}>Meus vídeos</button>
    </div>
    {communityTab==='media'?<CommunityMediaFeed initialCompose={initialMediaCompose}/>:<>
    <CommunityStories/><CommunityMediaStoryRail/>
    <div className="stack communityTopicExplore">
      <div className="row spread"><h2>Explorar assuntos</h2><Icon icon={RefreshCw} label="Atualizar comunidade" disabled={loading||busy} onClick={refresh}/></div>
      <div className="communityTopicRail" role="group" aria-label="Filtrar conquistas">
        <button aria-pressed={!filter} disabled={busy} onClick={()=>setFilter('')}>Todos</button>
        {communityTopics.map(t=><button key={t.id} aria-pressed={filter===t.id} disabled={busy} onClick={()=>setFilter(t.id)}>#{t.label}</button>)}
      </div>
      <small>Escolha um assunto para encontrar conquistas de outros membros, sem nomes ou perfis.</small>
    </div>
    <div className="row communityHeading"><h2>Publicações</h2><button className="soft" disabled={!feed||feed.published||busy||loading||!!error||demo} onClick={open}>{feed?.published?<Check/>:<Plus/>}{feed?.published?'Publicado hoje':'Publicar'}</button></div>
    {actionError&&!compose&&<div className="card" role="alert">{actionError}<button className="link" onClick={()=>setActionError('')}>Fechar</button></div>}
    {error?<section className="card stack" role="alert"><b>Não foi possível carregar o feed</b><p>{error}</p><button className="secondary" onClick={refresh}>Tentar novamente</button></section>:
      !feed&&loading?<section className="card stack" role="status">Carregando conquistas…</section>:
      !posts.length?<section className="communityEmpty card"><div className="communityEmptyIcon"><HeartHandshake/></div><h3>{filter?'Nenhuma conquista neste assunto':'Nenhuma publicação'}</h3><p>{filter?'Explore outro assunto ou compartilhe sua própria conquista.':'Compartilhe uma conquista quando quiser.'}</p>{filter&&<button className="link" onClick={()=>setFilter('')}>Ver todas</button>}</section>:
      <div className="stack" aria-busy={loading||busy}>{posts.map(post=>{
        const item=choices.find(c=>c.id===post.kind)
        if(!item)return null
        const Glyph=item.icon
        return <article className="card communityPost" key={post.id}>
          <div className="row communityPostTop"><div className="communityMember"><UsersRound/></div><div className="grow"><b>{post.mine?'Você':'Membro PRIME'}</b><small>{dayLabel(post.day,feed.today)}</small></div>
            <Icon icon={post.mine?Trash2:EyeOff} label={post.mine?'Excluir minha conquista':'Ocultar conquista'} disabled={busy||loading} onClick={()=>post.mine?confirm('Excluir conquista?','Ela deixará de aparecer para todos.',()=>act('remove',{post:post.id},()=>notify('Conquista excluída.')),'Excluir'):confirm('Ocultar conquista?','Ela não aparecerá mais no seu feed.',()=>act('hide',{post:post.id}),'Ocultar')}/>
          </div>
          <div className="communityMilestone"><div className="communityGlyph"><Glyph/></div><div><h3>{item.label}</h3><p>{item.desc}</p></div></div>
          {post.topic&&communityTopics.some(t=>t.id===post.topic)&&<button className="communityTag" disabled={busy} onClick={()=>setFilter(post.topic)}>#{communityTopics.find(t=>t.id===post.topic).label}</button>}
          <div className="row communityReact">{post.mine?<span><Heart/> {post.supports||0} {post.supports===1?'apoio':'apoios'}</span>:<button className={'communityLike '+(post.supported?'isSupported':'')} disabled={busy||loading} aria-pressed={!!post.supported} onClick={()=>act('react',{post:post.id,enabled:!post.supported})}><Heart/> {post.supported?'Apoiado':'Apoiar'} <span>{post.supports||0}</span></button>}</div>
        </article>
      })}</div>}

    </>}
    {!embedded&&(hub.permissions?.social_ok||demo)&&<button className="secondary" onClick={()=>go('social')}>Rede de amigos<ChevronRight/></button>}
    {compose&&<Modal title="Compartilhar conquista" onClose={()=>!busy&&setCompose(false)} lock={busy}>
      <p>Escolha o que você quer compartilhar. Apenas uma conquista por dia.</p>
      <div className="communityChoices" role="group" aria-label="Tipo de conquista">{choices.map(item=><button className={'communityChoice '+(milestone===item.id?'chosen':'')} key={item.id} aria-pressed={milestone===item.id} disabled={busy} onClick={()=>setMilestone(item.id)}><item.icon/><span>{item.label}</span>{milestone===item.id&&<Check/>}</button>)}</div>
      <div className="stack"><b>Assunto (opcional)</b><div className="communityTopicRail" role="group" aria-label="Assunto da publicação"><button aria-pressed={!selectedTopic} onClick={()=>selectTopic('')}>Sem assunto</button>{communityTopics.map(t=><button key={t.id} aria-pressed={selectedTopic===t.id} onClick={()=>selectTopic(t.id)}>#{t.label}</button>)}</div><small>Use apenas um dos assuntos disponíveis.</small></div>
      <div className="communityPrivacy"><ShieldCheck/><small>Outras contas verão a conquista como “Membro PRIME”, sem o seu perfil.</small></div>
      {actionError&&<p role="alert">{actionError}</p>}
      <button className="primary" disabled={!milestone||busy||!feed||feed.published||!!error||demo} onClick={publish}>{busy?'Publicando…':'Publicar conquista'}</button>
    </Modal>}
  </section>
}

