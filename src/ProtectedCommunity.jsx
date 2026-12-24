import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Dumbbell, EyeOff, Heart, HeartHandshake, Leaf, Plus, RefreshCw, RotateCcw, ShieldCheck, Sparkles, Trash2, UsersRound } from 'lucide-react'
import { Head, Icon, Modal, useApp } from './ui.jsx'
import { ask, demo, reason, sb } from './store.js'
import { CommunityStories } from './CommunityChannels.jsx'
import { Segments } from './ui.jsx'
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
export function ProtectedCommunity() {
  const {go,hub,notify,confirm,page} = useApp()
  const [tab,setTab]=useState('feed')
  const [feed,setFeed] = useState(null), [loading,setLoading]=useState(true), [error,setError]=useState(''),
    [compose,setCompose]=useState(false),[milestone,setMilestone]=useState(''),[busy,setBusy]=useState(false),[actionError,setActionError]=useState('')
  const alive=useRef(false), sequence=useRef(0), working=useRef(false)
  async function refresh(){
    const n=++sequence.current
    setLoading(true);setError('')
    try{
      const next=demo?demoPosts():await ask(sb.rpc('prime_community_feed'))
      if(alive.current&&n===sequence.current) setFeed(next)
    }catch(e){if(alive.current&&n===sequence.current)setError(errorText(e))}
    finally{if(alive.current&&n===sequence.current)setLoading(false)}
  }
  useEffect(()=>{alive.current=true;refresh();return()=>{alive.current=false;sequence.current++}},[])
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
  const open=()=>{setMilestone('');setActionError('');setCompose(true)}
  const publish=()=>act('publish',{milestone},()=>{setCompose(false);notify('Conquista compartilhada!')})
  const posts=Array.isArray(feed?.posts)?feed.posts:[]
  return <main className="slim stack communitySafe">
    <Head title="Comunidade" back={page==='protected'} action={<Icon icon={RefreshCw} label="Atualizar feed" disabled={loading||busy} onClick={refresh}/>}/>
    <Segments value={tab} onChange={t=>t==='chat'?go('communitychat'):setTab(t)} options={[['feed','Feed'],['stories','Stories'],['chat','Chat']]}/>
    {tab==='stories'?<CommunityStories/>:<><section className="communityHero">
      <div className="communityHeroArt"><UsersRound aria-hidden="true"/></div>
      <div className="communityHeroCopy">
        <h2>Juntos no progresso.</h2>
        <p>Compartilhe uma conquista e incentive quem também está se movimentando.</p>
        <button className="primary" disabled={!feed||feed.published||busy||loading||!!error||demo} onClick={open}>
          {feed?.published?<Check/>:<Plus/>}{feed?.published?'Conquista compartilhada hoje':'Compartilhar conquista'}
        </button>
        {demo&&<small>Na demonstração, publicações ficam desativadas.</small>}
      </div>
    </section>
    <div className="communityPrivacy"><ShieldCheck/><div><b>Seu perfil fica privado</b><small>Sem nome, fotos, localização ou dados do treino. Apenas conquistas e apoio.</small></div></div>
    <div className="row communityHeading"><h2>Últimas conquistas</h2><span>14 dias</span></div>
    {actionError&&!compose&&<div className="card" role="alert">{actionError}<button className="link" onClick={()=>setActionError('')}>Fechar</button></div>}
    {error?<section className="card stack" role="alert"><b>Não foi possível carregar o feed</b><p>{error}</p><button className="secondary" onClick={refresh}>Tentar novamente</button></section>:
      !feed&&loading?<section className="card stack" role="status">Carregando conquistas…</section>:
      !posts.length?<section className="communityEmpty card"><div className="communityEmptyIcon"><HeartHandshake/></div><h3>O feed começa com você.</h3><p>Ainda não há conquistas para mostrar. Compartilhe a sua quando quiser.</p></section>:
      <div className="stack" aria-busy={loading||busy}>{posts.map(post=>{
        const item=choices.find(c=>c.id===post.kind)
        if(!item)return null
        const Glyph=item.icon
        return <article className="card communityPost" key={post.id}>
          <div className="row communityPostTop"><div className="communityMember"><UsersRound/></div><div className="grow"><b>{post.mine?'Você':'Membro PRIME'}</b><small>{dayLabel(post.day,feed.today)}</small></div>
            <Icon icon={post.mine?Trash2:EyeOff} label={post.mine?'Excluir minha conquista':'Ocultar conquista'} disabled={busy||loading} onClick={()=>post.mine?confirm('Excluir conquista?','Ela deixará de aparecer para todos.',()=>act('remove',{post:post.id},()=>notify('Conquista excluída.')),'Excluir'):confirm('Ocultar conquista?','Ela não aparecerá mais no seu feed.',()=>act('hide',{post:post.id}),'Ocultar')}/>
          </div>
          <div className="communityMilestone"><div className="communityGlyph"><Glyph/></div><div><h3>{item.label}</h3><p>{item.desc}</p></div></div>
          <div className="row communityReact">{post.mine?<span><Heart/> {post.supports||0} {post.supports===1?'apoio':'apoios'}</span>:<button className={'communityLike '+(post.supported?'isSupported':'')} disabled={busy||loading} aria-pressed={!!post.supported} onClick={()=>act('react',{post:post.id,enabled:!post.supported})}><Heart/> {post.supported?'Apoiado':'Apoiar'} <span>{post.supports||0}</span></button>}</div>
        </article>
      })}</div>}
    </>}
    <section className="card stack communityOther">
      <div className="row"><div className="grow"><b>Salas de conversa</b><small>Treino, hábitos e recuperação.</small></div><UsersRound/></div>
      <button className="secondary" onClick={()=>go('communitychat')}>Abrir chat da comunidade<ChevronRight/></button>
      {(hub.permissions?.social_ok||demo)&&<button className="secondary" onClick={()=>go('social')}>Abrir rede de amigos<ChevronRight/></button>}
    </section>
    {compose&&<Modal title="Compartilhar conquista" onClose={()=>!busy&&setCompose(false)} lock={busy}>
      <p>Escolha o que você quer compartilhar. Apenas uma conquista por dia.</p>
      <div className="communityChoices" role="group" aria-label="Tipo de conquista">{choices.map(item=><button className={'communityChoice '+(milestone===item.id?'chosen':'')} key={item.id} aria-pressed={milestone===item.id} disabled={busy} onClick={()=>setMilestone(item.id)}><item.icon/><span>{item.label}</span>{milestone===item.id&&<Check/>}</button>)}</div>
      <div className="communityPrivacy"><ShieldCheck/><small>Outras contas verão a conquista como “Membro PRIME”, sem o seu perfil.</small></div>
      {actionError&&<p role="alert">{actionError}</p>}
      <button className="primary" disabled={!milestone||busy} onClick={publish}>{busy?'Publicando…':'Publicar conquista'}</button>
    </Modal>}
  </main>
}
