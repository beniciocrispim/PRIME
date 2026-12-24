import React,{useEffect,useState,useRef} from 'react'
import {Plus,Search,Send,Heart,Bookmark,MessageCircle,MoreHorizontal,Image,Film,Grid2X2,Lock,UserRoundPlus,Check,ChevronLeft,UsersRound,Flag,AlertCircle,Share2,Dumbbell,Link as LinkIcon,Trash2,Edit3,X} from 'lucide-react'
import { useApp, Head, Icon, Avatar, Empty, Finder, Modal, ExerciseRow } from './ui.jsx'
import { LegacySocial } from './Social.jsx'
import { StoryRail } from './Stories.jsx'
import { Studio } from './Studio.jsx'
import { ProtectedCommunity } from './ProtectedCommunity.jsx'
import { Choice } from './Choice.jsx'
import { PrivateShortPlayer } from './MediaPlayback.jsx'
import { NetworkVideos } from './NetworkVideos.jsx'
import { VideoPublicationStatus } from './VideoReview.jsx'
import { MediaCreator } from './MediaCreator.jsx'
import { PrivateMediaGrid, useMediaItems, MediaDisplay } from './MediaLibrary.jsx'
import { hashtags,topicNormalize,topicList,topicFeed } from './topics.js'
import { cleanPlan,dateLabel,total } from './core.js'
import { ask, table, demo, reason, mutate, photoURL, peer, sb } from './store.js'
import { searchPeople,followsFor,changeFollow,socialCounts,visibleProfiles,savedFor,toggleSaved,profileData,feedPage,postDetails,hashtagPage } from './socialData.js'
import './social3.css'

const eligible=hub=>demo||hub?.permissions?.social_ok===true
const audienceLabel={friends:'Conexões aprovadas',followers:'Seguidores aprovados',members:'Rede social elegível'}
const fmt=d=>Date.now()-Date.parse(d)<60000?'Agora':dateLabel(d)
const isStale=(hub)=>!demo&&!hub.loaded
function useFollows(active=true){
 const {id}=useApp()
 const [rows,set]=useState([]),[error,fail]=useState('')
 const request=useRef(0),lock=useRef(false)
 const load=()=>{if(!active)return;const v=++request.current;followsFor(id).then(r=>{if(v===request.current){set(r);fail('')}}).catch(e=>{if(v===request.current)fail(reason(e))})}
 useEffect(()=>{set([]);fail('');load();window.addEventListener('prime-social-change',load);const t=setInterval(()=>!document.hidden&&load(),30000);return()=>{request.current++;window.removeEventListener('prime-social-change',load);clearInterval(t)}},[id,active])
 const change=async(target,op)=>{
  if(lock.current)return false
  lock.current=true;try{await changeFollow(id,target,op);load();return true}catch(e){fail(reason(e));return false}finally{lock.current=false}
 }
 return {rows,error,change,load}
}
function Access({compact=false}){
 const {hub,go}=useApp()
 if(isStale(hub))return <small role="status">Carregando sua conta…</small>
 if(eligible(hub))return null
 return <p className={'social-access '+(compact?'compact':'')}><Lock size={18}/><span>Conversas com identificação requerem acesso social. Você já pode participar da comunidade sem essa etapa. <button className="link" onClick={()=>go('support',{category:'Privacidade'})}>Saiba mais</button></span></p>
}
function InviteApp(){
 const {notify}=useApp()
 async function share(){
  const url=location.origin+'/conheca'
  try{if(navigator.share)await navigator.share({title:'PRIME',text:'Conheça o PRIME',url});else{await navigator.clipboard.writeText(url);notify('Link público copiado')}}
  catch(e){if(e?.name!=='AbortError')notify('Não foi possível compartilhar. Copie o endereço da página.')}
 }
 return <button className="secondary" onClick={share}><Share2 size={18}/> Convidar para o PRIME</button>
}
function ContactInvite({close}){
 const {hub,notify,go}=useApp(),[code,setCode]=useState(''),[input,setInput]=useState(''),[busy,setBusy]=useState(false),[error,fail]=useState(''),[confirmAccept,accept]=useState(false)
 const lock=useRef(false)
 async function api(op,fields={},done=()=>{}){
  if(lock.current)return;lock.current=true;setBusy(true);fail('')
  try{const result=await ask(sb.rpc('prime_contact_invite_'+op,fields));done(result)}
  catch(e){fail(reason(e))}finally{lock.current=false;setBusy(false)}
 }
 if(!eligible(hub)||demo)return <Modal title="Convidar para o PRIME" onClose={close}><p>Compartilhe apenas o endereço público do aplicativo.</p><InviteApp/></Modal>
 return <Modal title="Conectar por convite" onClose={()=>!busy&&close()} lock={busy}>
 <p>Conecte-se com alguém que você já conhece. O código é de uso único, expira em 24 horas e só funciona entre duas contas com acesso social.</p>
 <small>Não publique seu código. Envie-o apenas à pessoa escolhida, por um canal de confiança. Ao resgatar, vocês verão os perfis um do outro e poderão conversar.</small>
 <h2>Meu convite</h2>
 {code?<><textarea readOnly rows={2} aria-label="Código do convite" value={code}/><div className="row"><button className="secondary" disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(code);notify('Código copiado')}catch{fail('Selecione e copie o código manualmente.')}}}>Copiar código</button><button className="link" disabled={busy} onClick={()=>api('revoke',{},()=>{setCode('');notify('Convite cancelado')})}>Cancelar convite</button></div></>:<div className="row"><button className="secondary" disabled={busy||!hub.loaded} onClick={()=>api('create',{},setCode)}>Gerar código</button><button className="link" disabled={busy} onClick={()=>api('revoke',{},()=>notify('Convites pendentes cancelados'))}>Cancelar anteriores</button></div>}
 <hr/><h2>Recebi um convite</h2>
 <label>Código<input autoComplete="off" spellCheck={false} value={input} maxLength={80} onChange={e=>{setInput(e.target.value);accept(false)}} placeholder="Cole o código recebido"/></label>
 <label className="row"><input type="checkbox" checked={confirmAccept} onChange={e=>accept(e.target.checked)}/> Reconheço quem me enviou este código e quero conectar os perfis.</label>
 <button className="primary" disabled={busy||!confirmAccept||!(/^[0-9a-f]{64}$/.test(input.trim().toLowerCase()))} onClick={()=>api('redeem',{token:input.trim().toLowerCase()},ok=>{if(!ok){fail('Convite indisponível. Confirme o código com quem enviou ou peça um novo.');return}setInput('');accept(false);hub.refresh();notify('Conexão confirmada');close();go('chat')})}>Conectar</button>
 {error&&<p role="alert" className="danger">{error}</p>}
 <InviteApp/>
 </Modal>
}
function RowPerson({user,children,onClick}){
 return <div className="net-person"><button className="net-person-link" onClick={onClick}><Avatar p={user} size={48}/><span><b>{user.name}</b><small>@{user.handle}</small></span></button>{children}</div>
}
function FollowButton({target,listed,following,onChange}){
 const [busy,wait]=useState(false)
 const op=following?'unfollow':'follow'
 return <button type="button" className={'net-follow '+(following?'following':'')} disabled={busy||(!following&&!listed)} onClick={async()=>{wait(true);try{await onChange(target,op)}finally{wait(false)}}}>
 {busy?'Aguarde…':following?.accepted?'Seguindo':following?'Solicitado':listed?'Seguir':'Reservado'}
 </button>
}
function Requests({rows,onChange}){
 const {id,go}=useApp()
 const pending=rows.filter(f=>f.followed===id&&!f.accepted)
 const key=pending.map(f=>f.follower).join(',')
 const [users,set]=useState([]),[error,fail]=useState('')
 useEffect(()=>{let live=true;visibleProfiles(pending.map(f=>f.follower)).then(v=>{if(live){set(v);fail('')}}).catch(e=>live&&fail(reason(e)));return()=>{live=false}},[key])
 if(!pending.length)return null
 return <section className="net-list"><h2>Solicitações de seguidores</h2>{error&&<p role="alert">{error}</p>}{users.map(u=><RowPerson user={u} key={u.id} onClick={()=>go('socialprofile',{profileID:u.id})}>
  <button className="net-follow" onClick={()=>onChange(u.id,'accept')}>Aceitar</button>
  <button className="soft" onClick={()=>onChange(u.id,'reject')}>Recusar</button>
 </RowPerson>)}</section>
}
function savedTopicPrefs(id){
 try{const p=JSON.parse(localStorage.getItem('prime-topic-preferences.'+id));return {interests:Array.isArray(p?.interests)?p.interests.filter(x=>typeof x==='string'):[],muted:Array.isArray(p?.muted)?p.muted.filter(x=>typeof x==='string'):[]}}
 catch{return {interests:[],muted:[]}}
}
function Explore({initialTopic=''}) {
 const {hub,id,go}=useApp(),auth=eligible(hub)
 const [mode,setMode]=useState(initialTopic?'tags':'people'),[term,setTerm]=useState(initialTopic?'#'+initialTopic:''),[topic,setTopic]=useState(topicNormalize(initialTopic))
 const prefs=savedTopicPrefs(id),searchRef=useRef(null),[invite,setInvite]=useState(false)
 const validTerm=/^#?[\p{L}\p{N}_]{1,48}$/u.test(term.trim().normalize('NFC'));useEffect(()=>{const timer=setTimeout(()=>setTopic(validTerm?topicNormalize(term):''),250);return()=>clearTimeout(timer)},[term,validTerm])
 useEffect(()=>{if(mode==='tags')searchRef.current?.querySelector('input')?.focus()},[mode])
 if(!auth)return <main className="net-shell"><Head title="Explorar"/><InviteApp/><ProtectedCommunity embedded initialTopic={topic}/><button className="link" onClick={()=>go('search')}>Pesquisar treinos e exercícios</button></main>
 return <section className="net-shell">
 <Head title="Explorar" action={<Icon icon={MessageCircle} label="Mensagens" onClick={()=>go('chat')}/>}/><button className="secondary" onClick={()=>setInvite(true)}><LinkIcon size={18}/> Conectar por convite</button>{invite&&<ContactInvite close={()=>setInvite(false)}/>}
 <div className="net-feed-tabs" role="group" aria-label="Pesquisar"><button aria-pressed={mode==='people'} className={mode==='people'?'active':''} onClick={()=>setMode('people')}>Pessoas</button><button aria-pressed={mode==='tags'} className={mode==='tags'?'active':''} onClick={()=>setMode('tags')}>Hashtags</button></div>
 {mode==='people'?<ConnectionsPage embedded onTagSearch={v=>{setTerm(v);setTopic(topicNormalize(v));setMode('tags')}}/>:<>
 <div ref={searchRef}><Finder value={term} onChange={setTerm} placeholder="Pesquisar #peito, #treino…" /></div>
 <small>Pesquise por uma hashtag exata, inclusive em publicações mais antigas que você pode ver. {term.trim()&&!validTerm&&'Use apenas letras, números e _.'}</small>
 <div className="net-topics">{topicList.map(t=><button className="soft" key={t} aria-pressed={topicNormalize(t)===topic} onClick={()=>{setTerm('#'+t);setTopic(topicNormalize(t))}}>#{t}</button>)}</div>
 {topic?<><div className="net-explore-result"><h2>#{topic}</h2><small>Mais recentes primeiro</small></div><Feed key={topic} filter="explore" topic={topic} preferences={prefs}/></>:<Empty icon={Search}>Escolha uma hashtag ou digite um assunto.</Empty>}
 </>}
 <button className="link" onClick={()=>go('search')}>Pesquisar treinos e exercícios</button>
 </section>
}
function ConnectionsPage({embedded=false,onTagSearch}={}){
 const {hub,id,go,notify,confirm,data}=useApp()
 const auth=eligible(hub)
 const {rows,error,change}=useFollows(auth)
 const [blocked,setBlocked]=useState([]),[q,setQ]=useState(''),[list,setList]=useState([]),[offset,off]=useState(0),[loading,wait]=useState(false),[failure,fail]=useState(''),[more,setMore]=useState(false)
 const seq=useRef(0)
 const term=q.trim()
 const inputChange=v=>{if(onTagSearch&&v.startsWith('#')){onTagSearch(v);return}setQ(v)}
 const [oldRequests,setOld]=useState([])
 const pendingLinks=hub.links?.filter(x=>x.recipient===id&&!x.accepted)||[]
 useEffect(()=>{let live=true;if(auth){visibleProfiles(pendingLinks.map(x=>x.sender)).then(r=>live&&setOld(r)).catch(()=>{});if(!demo)ask(table('blocks').select('target')).then(v=>live&&setBlocked(v)).catch(()=>{})}return()=>{live=false}},[auth,id,pendingLinks.map(x=>x.id).join(',')])
 async function changeLink(user,accept){const row=pendingLinks.find(x=>x.sender===user);if(!row)return;try{await mutate(id,'links',accept?'update':'del',accept?{accepted:true}:null,{id:row.id});hub.refresh()}catch(e){notify(reason(e))}}
 const find=async(start=0)=>{
  if(!auth||term.length<2)return
  const n=++seq.current;wait(true);fail('')
  try{const r=await searchPeople(id,term,start);if(n===seq.current){setList(prev=>start?[...new Map([...prev,...r].map(v=>[v.id,v])).values()]:r);off(start);setMore(r.length===25)}}catch(e){if(n===seq.current)fail(reason(e))}finally{if(n===seq.current)wait(false)}
 }
 useEffect(()=>{seq.current++;setList([]);setMore(false);wait(false);fail('');const t=setTimeout(()=>find(0),250);return()=>{clearTimeout(t);seq.current++}},[term,id,auth])
 return <section className={embedded?"stack":"net-shell"}>
 {!embedded&&<Head title="Pesquisar" action={<Icon icon={MessageCircle} label="Mensagens" onClick={()=>go('chat')}/>}/>}
 {auth&&<Finder value={q} onChange={inputChange} placeholder="Pesquisar nome ou @usuário"/>}
 {!auth?<><Access/><button className="secondary" onClick={()=>go('social',{distribution:'community'})}>Explorar conquistas da comunidade</button></>:<>
 <Requests rows={rows} onChange={change}/>
 {!!oldRequests.length&&<div className="net-list"><h2>Solicitações para conversar</h2>{oldRequests.map(u=><RowPerson key={u.id} user={u} onClick={()=>go('socialprofile',{profileID:u.id})}><button className="net-follow" onClick={()=>changeLink(u.id,true)}>Aceitar</button><button className="soft" onClick={()=>changeLink(u.id,false)}>Recusar</button></RowPerson>)}</div>}
 {!!blocked.length&&<details className="net-list"><summary>Perfis bloqueados</summary>{blocked.map((b,i)=><div className="row spread" key={b.target}><small>{data.blockedNames?.[b.target]||'Perfil bloqueado '+(i+1)}</small><button className="secondary" onClick={()=>confirm('Desbloquear perfil?','O vínculo antigo não será restaurado automaticamente.',async()=>{try{await mutate(id,'blocks','del',null,{target:b.target});setBlocked(v=>v.filter(x=>x.target!==b.target));hub.refresh()}catch(e){notify(reason(e))}})}>Desbloquear</button></div>)}</details>}
 {error&&<p role="alert" className="danger">{error}</p>}
 {failure&&<p role="alert">{failure}<button className="link" onClick={()=>find(offset)}> Tentar novamente</button></p>}
 {loading&&!list.length&&<small role="status">Pesquisando…</small>}
 {list.length>0&&<div className="net-list" aria-label="Resultados da pesquisa">{list.map(u=><RowPerson key={u.id} user={u} onClick={()=>go('socialprofile',{profileID:u.id})}>
 <FollowButton target={u.id} listed={u.listed} following={rows.find(f=>f.follower===id&&f.followed===u.id)} onChange={change}/>
 </RowPerson>)}</div>}
 {auth&&!loading&&!failure&&term.length>=2&&!list.length&&<Empty icon={Search}>Nenhum perfil encontrado. Tente outro nome ou @usuário.</Empty>}
 {auth&&term.length<2&&<small>Digite pelo menos duas letras. Somente perfis elegíveis e visíveis entram na pesquisa.</small>}
 {more&&<button className="secondary" disabled={loading} onClick={()=>find(offset+25)}>Mais resultados</button>}
 </>}
 {!embedded&&<button className="link" onClick={()=>go('search')}>Pesquisar treinos e exercícios</button>}
 </section>
}

function FollowModal({kind,close,rows,change}){
 const {id,go}=useApp()
 const shown=rows.filter(f=>f.accepted&&(kind==='followers'?f.followed===id:f.follower===id))
 const ids=shown.map(f=>kind==='followers'?f.follower:f.followed)
 const [profiles,set]=useState([]),[error,fail]=useState('')
 useEffect(()=>{let live=true;visibleProfiles(ids).then(v=>{if(live)set(v)}).catch(e=>live&&fail(reason(e)));return()=>{live=false}},[ids.join(',')])
 return <Modal title={kind==='followers'?'Seguidores':'Seguindo'} onClose={close}>
 {error&&<p role="alert">{error}</p>}{!shown.length&&<Empty icon={UsersRound}>Nenhuma conexão ainda.</Empty>}
 {profiles.map(u=><RowPerson key={u.id} user={u} onClick={()=>{close();go('socialprofile',{profileID:u.id})}}>
  <button className="soft" onClick={()=>change(u.id,kind==='followers'?'reject':'unfollow')}>{kind==='followers'?'Remover':'Deixar de seguir'}</button>
 </RowPerson>)}
 </Modal>
}
export function SocialStats({profileID}){
 const {id,hub}=useApp();const auth=eligible(hub)
 const target=profileID||id
 const {rows,change}=useFollows(auth&&target===id)
 const [counts,set]=useState(null),[modal,setModal]=useState('')
 useEffect(()=>{let live=true;set(null);if(auth)socialCounts(target).then(c=>live&&set(c)).catch(()=>{});return()=>{live=false}},[target,rows.map(x=>x.follower+x.followed+x.accepted).join(','),auth])
 if(!auth||!counts)return null
 return <><div className="net-stats">
 <button disabled={target!==id} onClick={()=>setModal('followers')}><b>{counts.followers}</b><span>Seguidores</span></button>
 <button disabled={target!==id} onClick={()=>setModal('following')}><b>{counts.following}</b><span>Seguindo</span></button>
 </div>{modal&&<FollowModal kind={modal} close={()=>setModal('')} rows={rows} change={change}/>}</>
}
function ProfileActions({user}){
 const {id,hub,go,notify,confirm,patch,data}=useApp()
 const {rows,error,change}=useFollows(true)
 const follow=rows.find(f=>f.follower===id&&f.followed===user.id),incoming=rows.find(f=>f.followed===id&&f.follower===user.id&&!f.accepted)
 const friend=hub.links?.find(l=>peer(l,id)===user.id&&l.accepted)
 const connection=hub.links?.find(l=>peer(l,id)===user.id)
 const [menu,setMenu]=useState(false),[report,setReport]=useState(false),[why,setWhy]=useState(''),[busy,setBusy]=useState(false)
 async function action(t,op,fields,where,done){if(busy)return;setBusy(true);try{await mutate(id,t,op,fields,where);hub.refresh();done?.()}catch(e){notify(reason(e))}finally{setBusy(false)}}
 return <><div className="net-profile-actions">
 <FollowButton target={user.id} listed={user.listed||!!connection} following={follow} onChange={change}/>
 {friend?<button className="secondary" onClick={()=>go('chat',{peerID:user.id})}><MessageCircle size={17}/> Mensagem</button>:
 connection?.sender===id?<button className="secondary" onClick={()=>action('links','del',null,{id:connection.id})}>Cancelar conexão</button>:
 connection?<button className="secondary" onClick={()=>action('links','update',{accepted:true},{id:connection.id})}>Aceitar conexão</button>:
 <button className="secondary" disabled={!user.listed||busy} onClick={()=>action('links','add',{recipient:user.id},null,()=>notify('Solicitação de conexão enviada'))}>Conectar para conversar</button>}
 <Icon label="Opções do perfil" icon={MoreHorizontal} onClick={()=>setMenu(true)}/>
 </div>
 {incoming&&<div className="net-request"><small>Esta pessoa quer seguir você.</small><button className="net-follow" onClick={()=>change(user.id,'accept')}>Aceitar</button><button className="soft" onClick={()=>change(user.id,'reject')}>Recusar</button></div>}
 {error&&<p role="alert">{error}</p>}
 {menu&&<Modal title="Opções do perfil" onClose={()=>setMenu(false)}>
  {friend&&<button className="secondary" onClick={()=>{setMenu(false);confirm('Desfazer conexão?','As mensagens deixarão de estar disponíveis.',()=>action('links','del',null,{id:friend.id}))}}>Desfazer conexão</button>}
  <button className="secondary" onClick={()=>{setMenu(false);setReport(true)}}><Flag/> Denunciar perfil</button>
  {!demo&&<button className="secondary" onClick={()=>action('mutes',hub.mutes?.some(x=>x.target===user.id)?'del':'add',{target:user.id},{target:user.id},()=>setMenu(false))}>{hub.mutes?.some(x=>x.target===user.id)?'Voltar a receber posts':'Silenciar'}</button>}
  <button className="danger" onClick={()=>{setMenu(false);confirm('Bloquear '+user.name+'?','A conexão e as relações de seguir serão desfeitas; o chat ficará indisponível.',()=>action('blocks','add',{target:user.id},null,()=>{patch({blockedNames:{...data.blockedNames,[user.id]:user.name}});go('people')}))}}>Bloquear</button>
 </Modal>}
 {report&&<Modal title="Denunciar perfil" onClose={()=>setReport(false)}>
 <label>Motivo<textarea value={why} onChange={e=>setWhy(e.target.value)} maxLength={500}/></label>
 <button className="primary" disabled={busy||why.trim().length<4} onClick={()=>action('reports','add',{target:user.id,reason:'Perfil · '+why.trim()},null,()=>{setReport(false);notify('Denúncia registrada')})}>Registrar denúncia</button>
 </Modal>}</>
}
function PostImage({post,small=false}){
 const [src,set]=useState(post.image||''),[error,fail]=useState(false)
 const ref=useRef(null)
 useEffect(()=>{let live=true;set(post.image||'');fail(false);if(!post.media||demo)return;let o=null
 const get=()=>{o?.disconnect();photoURL(post.media).then(url=>live&&set(url)).catch(()=>live&&fail(true))}
 if(typeof IntersectionObserver!=='undefined'&&ref.current){o=new IntersectionObserver(rows=>{if(rows.some(r=>r.isIntersecting))get()},{rootMargin:'100px'});o.observe(ref.current)}else get()
 return()=>{live=false;o?.disconnect()}},[post.media,post.image])
 if(!post.media&&!post.image)return null
 return <div className={'net-photo '+(small?'small':'')} ref={ref}>{src?<img src={src} alt={post.body?.slice(0,120)||'Foto da publicação'} loading="lazy" onError={()=>fail(true)}/>:error?<small>Foto indisponível.</small>:<span className="net-skeleton" aria-label="Carregando foto"/>}</div>
}
function Caption({body}){
 const {go}=useApp()
 return String(body||'').normalize('NFC').split(/((?<![\p{L}\p{N}_])#[\p{L}\p{N}_]{1,48}(?![\p{L}\p{N}_]))/gu).map((part,i)=>i%2===1&&hashtags(part).length?<button className="net-topic-link" key={i} onClick={()=>go('people',{topic:topicNormalize(part)})}>{part}</button>:<React.Fragment key={i}>{part}</React.Fragment>)
}
function PostCard({post,user,onChange,onSave,saved}){
 const {id,p,go,confirm,notify}=useApp()
 const [details,set]=useState(null),[failure,fail]=useState(''),[commentOpen,expand]=useState(false),[comment,write]=useState(''),[people,peopleSet]=useState([]),[limit,setLimit]=useState(30),[menu,setMenu]=useState(false),[edit,setEdit]=useState(false),[caption,setCaption]=useState(post.body),[audience,choose]=useState(post.audience),[report,setReport]=useState(false),[why,setWhy]=useState('')
 const lock=useRef(new Set()),[busy,setBusy]=useState({})
 const n=useRef(0)
 const load=async()=>{
  const token=++n.current
  try{const d=await postDetails(id,post.id,commentOpen,limit);if(token!==n.current)return;set(d);fail('');if(commentOpen){const profiles=await visibleProfiles(d.comments.map(c=>c.author));if(token===n.current)peopleSet(profiles)}}catch(e){if(token===n.current)fail(reason(e))}
 }
 useEffect(()=>{load();return()=>{n.current++}},[id,post.id,commentOpen,limit])
 async function action(key,fn,after){if(lock.current.has(key))return;lock.current.add(key);setBusy(x=>({...x,[key]:true}));try{await fn();after?.();await load()}catch(e){await load();fail(reason(e))}finally{lock.current.delete(key);setBusy(x=>({...x,[key]:false}))}}
 const own=post.author===id,shared=post.shared&&cleanPlan(post.shared)
 const sendComment=e=>{e.preventDefault();if(!comment.trim())return;action('comment',()=>mutate(id,'comments','add',{post_id:post.id,body:comment.trim()},null),()=>write(''))}
 const like=()=>{if(!details||busy.like)return;const was=details.liked;set(d=>({...d,liked:!was,likes:Math.max(0,d.likes+(was?-1:1))}));action('like',()=>mutate(id,'likes',was?'del':'add',{post_id:post.id},{post_id:post.id,author:id}),null)}
 async function share(){const url=location.origin+'/#post/'+post.id;try{if(navigator.share)await navigator.share({title:'PRIME',url});else{await navigator.clipboard.writeText(url);notify('Link privado copiado')}}catch(e){if(e?.name!=='AbortError')notify('Não foi possível compartilhar o link.')}}
 return <article className="net-post">
 <header className="net-post-header"><button className="net-person-link" onClick={()=>user&&go(user.id===id?'profile':'socialprofile',{profileID:user.id})}><Avatar p={user} size={42}/><span><b>{user?.name||'Perfil reservado'}</b><small>{fmt(post.created_at)} · {audienceLabel[post.audience]||'Conexões'}</small></span></button><Icon icon={MoreHorizontal} label="Opções da publicação" onClick={()=>setMenu(true)}/></header>
 <PostImage post={post}/>
 <div className="net-post-actions">
 <button type="button" aria-label={details?.liked?'Descurtir':'Curtir'} aria-pressed={!!details?.liked} disabled={!details||busy.like} onClick={like}><Heart className={details?.liked?'liked':''} fill={details?.liked?'currentColor':'none'}/></button>
 <button aria-label="Comentários" aria-expanded={commentOpen} onClick={()=>expand(!commentOpen)}><MessageCircle/></button>
 {!demo&&<button aria-label="Compartilhar publicação" onClick={share}><Share2/></button>}
 <button aria-label={saved?'Remover dos salvos':'Salvar publicação'} aria-pressed={saved} onClick={()=>onSave(post.id,!saved)}><Bookmark fill={saved?'currentColor':'none'}/></button>
 </div>
 <div className="net-caption">{details&&<small>{details.likes} curtidas · {details.commentCount} comentários</small>}<p><b>{user?.handle||'PRIME'}</b> <Caption body={post.body}/></p></div>
 {shared&&<button className="net-plan" onClick={()=>go('editor',{plan:shared})}><Dumbbell/><span>{shared.name}<small>{total(shared)} séries · personalizar ficha</small></span></button>}
 {failure&&<p role="alert" className="danger">{failure}</p>}
 {commentOpen&&<section className="net-comments"><h2>Comentários</h2>
 {details?.comments.length===0&&<small>Seja a primeira pessoa a comentar.</small>}
 {details?.comments.map(c=><div className="net-comment" key={c.id}><Avatar p={people.find(x=>x.id===c.author)} size={32}/><span><b>{people.find(x=>x.id===c.author)?.handle||'Perfil reservado'}</b><p>{c.body}</p></span>{(c.author===id||own)&&<Icon icon={Trash2} label="Excluir comentário" onClick={()=>confirm('Excluir comentário?','Ele deixará de aparecer nesta publicação.',()=>action('remove-comment-'+c.id,()=>mutate(id,'comments','del',null,{id:c.id})))}/>}</div>)}
 {details&&details.commentCount>details.comments.length&&<button className="link" onClick={()=>setLimit(x=>x+30)}>Ver mais comentários</button>}
 <form onSubmit={sendComment} className="net-comment-form"><input aria-label="Escrever comentário" placeholder="Adicione um comentário…" value={comment} onChange={e=>write(e.target.value)} maxLength={450}/><button className="net-follow" type="submit" disabled={busy.comment||!comment.trim()}>Enviar</button></form>
 </section>}
 {menu&&<Modal title="Publicação" onClose={()=>setMenu(false)}>{own&&<>
 <button className="secondary" onClick={()=>{setMenu(false);setEdit(true)}}><Edit3/> Editar legenda e público</button>
 <button className="danger" onClick={()=>{setMenu(false);confirm('Excluir publicação?','Ela deixará de aparecer para todos.',()=>action('delete',()=>mutate(id,'posts','del',null,{id:post.id}),onChange))}}><Trash2/> Excluir</button></>}
 {!own&&<button className="secondary" onClick={()=>{setMenu(false);setReport(true)}}><Flag/> Denunciar</button>}
 </Modal>}
 {edit&&<Modal title="Editar publicação" onClose={()=>setEdit(false)}><label>Legenda<textarea maxLength={1000} value={caption} onChange={e=>setCaption(e.target.value)}/></label><label>Público<Choice value={audience} onChange={e=>choose(e.target.value)}>{Object.entries(audienceLabel).filter(([k])=>k!=='members'||p.listed).map(([key,val])=><option key={key} value={key}>{val}</option>)}</Choice></label><button className="primary" disabled={!caption.trim()||busy.edit} onClick={()=>action('edit',()=>mutate(id,'posts','update',{body:caption.trim(),audience},{id:post.id}),()=>{setEdit(false);onChange()})}>Salvar alterações</button></Modal>}
 {report&&<Modal title="Denunciar publicação" onClose={()=>setReport(false)}><textarea value={why} onChange={e=>setWhy(e.target.value)} maxLength={500} aria-label="Motivo da denúncia"/><button className="primary" disabled={why.trim().length<4||busy.report} onClick={()=>action('report',()=>mutate(id,'reports','add',{target:post.author,reason:'Publicação '+post.id+' · '+why.trim()},null),()=>{setReport(false);notify('Denúncia registrada')})}>Registrar denúncia</button></Modal>}
 </article>
}
function PostComposer({close,initialPlan,text='',onDone}){
 const {id,p,plans,notify,go}=useApp()
 const [body,setBody]=useState(text),[audience,setAudience]=useState('friends'),[plan,setPlan]=useState(initialPlan||null),[image,setImage]=useState(''),[studio,setStudio]=useState(false),[busy,setBusy]=useState(false),[error,fail]=useState('')
 const lock=useRef(false)
 async function publish(){if(lock.current||(!body.trim()&&!image&&!plan))return;lock.current=true;setBusy(true);fail('');try{const shared=plan?cleanPlan(plan):null;if(plan&&!shared)throw Error('plan_size');await mutate(id,'posts','add',{body:body.trim()||(plan?plan.name:'Minha foto'),audience,image,shared},null);notify('Publicação compartilhada');onDone?.();close()}catch(e){fail(reason(e))}finally{lock.current=false;setBusy(false)}}
 if(studio)return <Studio initialImage={image} onClose={()=>setStudio(false)} onSave={v=>setImage(v.image)}/>
 return <Modal title="Nova publicação" onClose={()=>!busy&&close()}>
 <div className="net-create-intro"><Avatar p={p}/><span><b>{p.name}</b><small>Escolha quem poderá ver a publicação.</small></span></div>
 <label>Legenda<textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={1000} placeholder="Compartilhe como foi seu treino… #peito #treino"/></label>
 {image&&<img src={image} className="net-composer-image" alt="Prévia da fotografia"/>}
 <div className="wrap"><button className="secondary" onClick={()=>setStudio(true)}><Image/> {image?'Editar foto':'Adicionar foto'}</button><button className="secondary" onClick={()=>{close();go('gallery',{create:true,kind:'post'})}}><Film/> Criar mídia privada</button></div>
 <label>Anexar ficha<Choice value={plan?.id||''} onChange={e=>setPlan(plans.find(x=>x.id===e.target.value)||null)}><option value="">Sem ficha</option>{plans.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</Choice></label>
 <fieldset className="net-audience"><legend>Quem poderá ver?</legend>{Object.entries(audienceLabel).filter(([k])=>k!=='members'||p.listed).map(([k,v])=><button key={k} type="button" aria-pressed={audience===k} onClick={()=>setAudience(k)}><span><b>{k==='members'?'Rede social elegível':v}</b><small>{k==='friends'?'Pessoas que você aceitou como conexão.':k==='followers'?'Seguidores autorizados do seu perfil.':'Pessoas elegíveis com acesso ao seu perfil visível.'}</small></span>{audience===k&&<Check size={18}/>}</button>)}</fieldset>
 <small>Veja a audiência antes de compartilhar. Nunca inclua endereço, telefone ou localização privada.</small>
 {error&&<p role="alert">{error}</p>}
 <button className="primary" disabled={busy||(!body.trim()&&!image&&!plan)} onClick={publish}>{busy?'Enviando…':'Publicar'}</button>

 </Modal>
}
function Feed({postID,create,share,text='',onlySaved=false,author=null,filter='all',includePrivate=false,topic='',preferences={}}){
 const {id,p,hub,go}=useApp(),auth=eligible(hub)
 const {rows}=useFollows(auth)
 const [posts,set]=useState([]),[profiles,setProfiles]=useState([]),[saved,setSaved]=useState([]),[loading,wait]=useState(true),[more,setMore]=useState(false),[error,fail]=useState(''),[composer,compose]=useState(!!create||!!share||!!text)
 const privateMedia=useMediaItems({kind:'post',enabled:includePrivate})
 const version=useRef(0),savedLock=useRef(new Set())
 const followingIds=rows.filter(f=>f.follower===id&&f.accepted).map(f=>f.followed)
 const related=filter==='following'?[id,...followingIds]:null
 const visible=topicFeed(posts,{interests:preferences.interests,muted:postID||author||onlySaved?[]:preferences.muted,query:topic,rank:filter==='recommend'})
 const load=async(reset=true)=>{
  if(!auth)return
  const v=++version.current;wait(true);fail('')
  try{
   const s=await savedFor(id)
   const cursor=reset?null:posts.at(-1)
   const result=topic?await hashtagPage(id,{topic,cursor,muted:preferences.muted||[]}):await feedPage(id,{cursor,author,postID,savedIds:onlySaved?s:null,followingIds:related})
   const people=await visibleProfiles(result.map(x=>x.author))
   if(v!==version.current)return
   setSaved(s);set(prev=>reset?result:[...new Map([...prev,...result].map(x=>[x.id,x])).values()])
   setProfiles(prev=>reset?people:[...new Map([...prev,...people].map(x=>[x.id,x])).values()])
   setMore(result.length===(topic?25:20))
  }catch(e){if(v===version.current)fail(reason(e))}finally{if(v===version.current)wait(false)}
 }
 useEffect(()=>{set([]);setProfiles([]);if(auth)load();else wait(false);return()=>{version.current++}},[auth,id,author,postID,onlySaved,filter,related?.join(','),topic,preferences.muted?.join(',')])
 async function savePost(post,yes){if(savedLock.current.has(post))return;savedLock.current.add(post);setSaved(s=>yes?[...s,post]:s.filter(x=>x!==post));try{await toggleSaved(id,post,yes);if(onlySaved&&!yes)set(xs=>xs.filter(x=>x.id!==post))}catch(e){setSaved(s=>yes?s.filter(x=>x!==post):[...new Set([...s,post])]);fail(reason(e))}finally{savedLock.current.delete(post)}}
 if(!auth)return <Access/>
 return <>
 {!postID&&!author&&!onlySaved&&<button className="link net-refresh" onClick={()=>{load();privateMedia.reload()}}>Atualizar</button>}
 {loading&&!posts.length&&<div className="net-skeleton tall" role="status" aria-label="Carregando feed"/>}
 {error&&<p role="alert">{error}<button className="link" onClick={()=>load()}> Tentar novamente</button></p>}
 {!loading&&!error&&!visible.length&&(!includePrivate||!privateMedia.items.length)&&<Empty icon={onlySaved?Bookmark:Image}>{postID?'Publicação indisponível para esta conta.':onlySaved?'Nenhuma publicação salva disponível.':topic?'Nenhuma publicação visível com essa hashtag.':'Nenhuma publicação por aqui. Crie uma ou encontre pessoas.'}</Empty>}
 {includePrivate&&privateMedia.error&&<p role="alert">{privateMedia.error}<button className="link" onClick={privateMedia.reload}>Tentar novamente</button></p>}
 {[...visible.map(post=>({item:post,private:false})),...(includePrivate?privateMedia.items.map(item=>({item,private:true})):[])].sort((a,b)=>includePrivate?Date.parse(b.item.created_at)-Date.parse(a.item.created_at)||String(b.item.id).localeCompare(String(a.item.id)):0).map(({item,private:personal})=>personal?<PrivatePost key={'private-'+item.id} item={item}/>:<PostCard key={item.id} post={item} user={profiles.find(x=>x.id===item.author)||(item.author===id?p:null)} onChange={()=>load()} saved={saved.includes(item.id)} onSave={savePost}/>)}
 {more&&<button className="secondary" disabled={loading} onClick={()=>load(false)}>Ver mais publicações</button>}{includePrivate&&privateMedia.hasMore&&<button className="secondary" onClick={privateMedia.more}>Ver mais publicações privadas</button>}
 {composer&&<PostComposer initialPlan={share} text={text} close={()=>compose(false)} onDone={()=>load()}/>}
 </>
}
export function SocialStoryRail(){
 const {p,hub,go,show}=useApp()
 const {items,reload}=useMediaItems({kind:'story'})
 const [view,setView]=useState(null)
 return <><div className="net-story-rail">
 <button className="net-story-own" onClick={()=>go('gallery',{create:true,kind:'story'})}><span><Avatar p={p} size={58}/><i><Plus size={15}/></i></span><small>Seu story</small></button>
 {!!items.length&&<button className="net-story-own" onClick={()=>setView(items[0])}><span><Avatar p={p} size={56}/><i><Lock size={14}/></i></span><small>Privado</small></button>}
 {eligible(hub)&&<StoryRail hideCreate/>}
 </div>
 {view&&<Modal title="Seu story privado" big onClose={()=>setView(null)}><MediaDisplay item={view}/><small>Somente você pode ver.</small></Modal>}</>
}

export function SocialProfileContent({profileID,own=false,hideTabs=false,initialTab='posts',includePrivate=true}){
 const {id,hub,go}=useApp()
 const auth=eligible(hub),target=profileID||id
 own=own||target===id
 const [tab,setTab]=useState(initialTab),[info,setInfo]=useState(null),[error,fail]=useState('')
 useEffect(()=>{let live=true;setInfo(null);if(auth)profileData(id,target).then(d=>{if(live){setInfo(d);fail('')}}).catch(e=>live&&fail(reason(e)));return()=>{live=false}},[id,target,auth])
 return <section className="net-profile-content">
 {!hideTabs&&<div className="net-profile-tabs">
  <button className={tab==='posts'?'active':''} onClick={()=>setTab('posts')}><Grid2X2 size={18}/> Publicações</button>
  {own&&<button className={tab==='shorts'?'active':''} onClick={()=>setTab('shorts')}><Film size={18}/> Curtos</button>}
  {own&&<button className={tab==='stories'?'active':''} onClick={()=>setTab('stories')}><Image size={18}/> Stories</button>}
  {own&&auth&&<button onClick={()=>go('saved')}><Bookmark size={18}/> Salvos</button>}
 </div>}
 {error&&<p role="alert">{error}</p>}
 {tab==='posts'&&info?.posts.length>0?<div className="net-grid">{info.posts.map(post=><button key={post.id} className="net-grid-cell" onClick={()=>go('social',{postID:post.id})} aria-label={'Abrir publicação: '+post.body}><PostImage post={post} small/>{!post.media&&!post.image&&<span>{post.body}</span>}</button>)}</div>:null}
 {own?<>{includePrivate&&<PrivateMediaGrid key={tab} kind={tab==='shorts'?'short':tab==='stories'?'story':'post'}/>}
 {!auth&&!includePrivate&&<Access compact/>}
 {tab==='posts'&&auth&&<button className="link" onClick={()=>go('social',{create:true})}>Publicar para conexões</button>}</>:auth&&!info?.posts.length&&!error&&<Empty icon={Grid2X2}>Nenhuma publicação visível.</Empty>}
 </section>
}
export function SocialProfile({profileID,own=false}){
 const {id,p,hub,go,notify}=useApp()
 const target=profileID||id
 const auth=eligible(hub)
 const [user,set]=useState(target===id?p:null),[error,fail]=useState(''),[loading,wait]=useState(target!==id)
 useEffect(()=>{let live=true;set(target===id?p:null);fail('');if(target===id){wait(false);return}if(auth){wait(true);profileData(id,target).then(d=>{if(live)set(d.profile)}).catch(e=>live&&fail(reason(e))).finally(()=>live&&wait(false))}else wait(false);return()=>{live=false}},[target,id,auth])
 return <main className="net-shell"><Head title={user?'@'+user.handle:'Perfil'} back/>
 {!user?(loading?<small>Carregando perfil…</small>:<Empty icon={Lock}>{error||'Perfil indisponível para esta conta.'}</Empty>):<>
 <div className="net-profile"><Avatar p={user} size={94}/><SocialStats profileID={target}/></div>
 <h2>{user.name}</h2>{user.bio&&<p className="net-bio">{user.bio}</p>}
 {target===id?<div className="net-profile-actions"><button className="secondary" onClick={()=>go('profile',{edit:true})}>Editar perfil</button><button className="secondary" onClick={()=>go('gallery',{create:true,kind:'post'})}><Plus/> Criar conteúdo</button></div>:<ProfileActions user={user}/>}
 <SocialProfileContent profileID={target} own={own}/>
 </>}
 </main>
}
function Shorts(){
 const {go,hub}=useApp()
 const {items,loading,error,reload,hasMore,more}=useMediaItems({kind:'short'})
 const [view,setView]=useState(0),[create,setCreate]=useState(false),[mode,setMode]=useState(eligible(hub)?'network':'mine')
 const current=items[Math.min(view,items.length-1)]
 if(create)return <main className="net-shell"><MediaCreator overlay kind="short" onSaved={()=>{reload();setMode('mine')}} onClose={()=>{setCreate(false);reload()}}/></main>
 return <main className="net-shell"><Head title="Curtos" action={<Icon icon={Plus} label="Criar vídeo" onClick={()=>setCreate(true)}/>}/>
 <div className="net-feed-tabs" role="group" aria-label="Curtos"><button aria-pressed={mode==='network'} className={mode==='network'?'active':''} onClick={()=>setMode('network')}>Da rede</button><button aria-pressed={mode==='mine'} className={mode==='mine'?'active':''} onClick={()=>setMode('mine')}>Meus vídeos</button></div>
 {mode==='network'?<NetworkVideos/>:<>
 {loading&&!items.length?<div className="net-skeleton tall" role="status" aria-label="Carregando vídeos"/>:error?<p role="alert">{error}<button className="link" onClick={reload}> Tentar novamente</button></p>:current?
 <><PrivateShortPlayer items={items} index={view} onIndex={setView} hasMore={hasMore} onMore={more} loadingMore={loading}/><VideoPublicationStatus key={current.id} item={current}/></>: 
 <div className="net-short-empty"><Film size={36}/><h2>Seus vídeos começam aqui.</h2><p>Escolha um vídeo do aparelho. Assista e revise o resultado no seu espaço privado.</p><button className="primary" onClick={()=>setCreate(true)}>Criar vídeo</button></div>}
 <button className="link" onClick={()=>go('gallery',{kind:'short'})}>Gerenciar meus vídeos</button></>}
 </main>
}
function InboxGate(){
 const {go}=useApp()
 return <main className="net-shell"><Head title="Mensagens"/>
 <section className="card stack"><h2>Mensagens privadas</h2><p>As conversas com perfis identificáveis ainda não estão disponíveis para sua conta.</p><InviteApp/><button className="link" onClick={()=>go('social',{distribution:'community'})}>Explorar comunidade</button><button className="link" onClick={()=>go('support',{category:'Privacidade'})}>Entender o acesso</button></section>
 </main>
}
function PrivatePost({item}){
 const {p,go}=useApp()
 return <article className="net-post net-private-post">
  <header className="net-post-header"><button className="net-person-link" onClick={()=>go('profile')}><Avatar p={p} size={42}/><span><b>{p.name}</b><small>{fmt(item.created_at)} · Só você</small></span></button><Lock size={18} aria-label="Privado"/></header>
  <MediaDisplay item={item}/>
  <div className="net-caption">{item.caption&&<p><b>{p.handle}</b> {item.caption}</p>}<button className="link" onClick={()=>go('gallery',{kind:'post'})}>Gerenciar publicação privada</button></div>
 </article>
}
function PersonalTimeline(){
 const {items,loading,error,reload,hasMore,more}=useMediaItems({kind:'post'})
 const {go}=useApp()
 return <><div className="row spread"><small>Suas fotos e vídeos, mais recentes primeiro. Só você pode ver.</small><button className="link" onClick={reload}>Atualizar</button></div>
 {loading&&!items.length&&<p role="status">Carregando publicações…</p>}
 {error&&<p role="alert">{error}<button className="link" onClick={reload}>Tentar novamente</button></p>}
 {!loading&&!error&&!items.length&&<Empty icon={Image}>Nenhuma publicação privada ainda.<button className="primary" onClick={()=>go('gallery',{create:true,kind:'post'})}>Adicionar fotos e vídeos</button></Empty>}
 {[...items].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).map(item=><PrivatePost item={item} key={item.id}/>)}
 {hasMore&&<button className="secondary" onClick={more}>Mais publicações</button>}</>
}
function PublicationChoice({close,shared}){
 const {hub,go}=useApp()
 return <Modal title="Onde publicar?" onClose={close}>
 <div className="net-audience">
 <button type="button" onClick={()=>{close();go('gallery',{create:true,kind:'post'})}}><Lock/><span><b>Meu espaço privado</b><small>Fotos, vídeos e álbuns. Só você acompanha.</small></span></button>
 <button type="button" onClick={()=>{close();go('social',{distribution:'community',milestone:true})}}><Heart/><span><b>Comunidade PRIME</b><small>Compartilhe uma conquista sem nome ou imagem pessoal.</small></span></button>
 {eligible(hub)&&<button type="button" onClick={()=>{close();shared()}}><UsersRound/><span><b>Minha rede</b><small>Compartilhe texto, foto ou ficha com conexões e seguidores autorizados.</small></span></button>}
 </div></Modal>
}
export function SavedPosts(){return <Feed onlySaved/>}
export function Social(props){
 const {hub,page,go,id}=useApp()
 const tab=props.tab||'feed'
 const auth=eligible(hub)
 const [distribution,setDistribution]=useState(props.distribution||null),[choice,choose]=useState(!auth&&!!props.create),[shareComposer,setShareComposer]=useState(false)
 const [topic,setTopic]=useState(props.topic||''),[topicsOpen,setTopicsOpen]=useState(false)
 const storageKey='prime-topic-preferences.'+id
 const [prefs,setPrefs]=useState(()=>savedTopicPrefs(id))
 function toggleTopic(group,value){const t=topicNormalize(value);if(!t)return;setPrefs(prev=>{const next={...prev,[group]:(prev[group]||[]).includes(t)?prev[group].filter(x=>x!==t):[...(prev[group]||[]),t].slice(-40)};try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{}return next})}
 const current=auth?(distribution||'all'):(distribution==='private'?'private':'community')
 if(page==='people'||tab==='people')return <Explore initialTopic={props.topic||''}/>
 if(page==='socialprofile')return <SocialProfile {...props}/>
 if(page==='shorts'||tab==='shorts')return <Shorts/>
 if(page==='chat'||tab==='chat')return auth?<LegacySocial {...props}/>:<InboxGate/>
 if(page==='saved')return <main className="net-shell"><Head title="Salvos" back/><SavedPosts/></main>
 return <main className="net-shell">
 <Head title={props.postID?'Publicação':'Feed'} back={!!props.postID} action={<div className="row net-top-actions"><Icon icon={Search} label={auth?'Pesquisar pessoas':'Explorar comunidade'} onClick={()=>go('people')}/>{auth&&<Icon icon={MessageCircle} label="Mensagens" onClick={()=>go('chat')}/>}<Icon icon={Plus} label="Nova publicação" onClick={()=>choose(true)}/></div>}/>
 {!props.postID&&<><SocialStoryRail/>{current!=='community'&&<div className="net-quick"><button onClick={()=>go('shorts')}><Film size={18}/> Curtos</button>{auth&&<button onClick={()=>go('clubs')}>Grupos</button>}</div>}
 <div className="net-feed-tabs" role="group" aria-label="Destino do feed">{(auth?[['all','Rede'],['following','Seguindo'],['recommend','Para você']]:[]).concat([['community','Comunidade'],['private','Privado']]).map(([key,label])=><button key={key} aria-pressed={current===key} className={current===key?'active':''} onClick={()=>{setDistribution(key);setTopic('')}}>{label}</button>)}</div>
 </>}
 {props.postID?(auth?<Feed {...props}/>:<Empty>Publicação indisponível para esta conta.</Empty>):current==='community'?<ProtectedCommunity embedded initialCompose={props.milestone} initialTopic={props.topic}/>:current==='private'?<PersonalTimeline/>:auth?<>{current==='recommend'&&<><div className="row spread"><small>Primeiro os assuntos que você escolheu; depois, os mais recentes. Sem usar curtidas nem tempo de tela.</small><button className="secondary" onClick={()=>setTopicsOpen(true)}>Meus interesses</button></div><button className="secondary" onClick={()=>go('people',{topic:topic||'treino'})}><Search size={18}/> Explorar hashtags</button><small>Pesquisa por hashtag nas publicações às quais você tem acesso.</small></>}<small>{current==='following'?'Publicações dos perfis que você segue, mais recentes primeiro.':current==='recommend'?'A seleção não altera quem pode ver suas publicações.':'Publicações às quais você tem acesso, inclusive as suas privadas, em ordem de data.'}</small><Feed key={current} {...props} filter={current} includePrivate={current==='all'} topic={topic} preferences={prefs}/></>:<PersonalTimeline/>}
 {topicsOpen&&<Modal title="Personalizar meu feed" onClose={()=>setTopicsOpen(false)}><p>As escolhas ficam neste aparelho. Ocultar tem precedência sobre interesse.</p><h2>Mostrar primeiro</h2><div className="net-topics">{[...new Set([...topicList,...(prefs.interests||[])])].map(t=><button key={t} className="soft" aria-pressed={prefs.interests?.includes(topicNormalize(t))} onClick={()=>toggleTopic('interests',t)}>#{t}</button>)}</div><h2>Ocultar assuntos</h2><div className="net-topics">{[...new Set([...topicList,'suplementação',...(prefs.muted||[])])].map(t=><button key={t} className="soft" aria-pressed={prefs.muted?.includes(topicNormalize(t))} onClick={()=>toggleTopic('muted',t)}>#{t}</button>)}</div><form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;toggleTopic('muted',new FormData(form).get('topic'));form.reset()}}><label>Outro tema para ocultar<input name="topic" placeholder="Ex. #suplementação" maxLength={48}/></label><button className="secondary" type="submit">Ocultar tema</button></form><button className="primary" onClick={()=>setTopicsOpen(false)}>Concluir</button></Modal>}
 {choice&&<PublicationChoice close={()=>choose(false)} shared={()=>setShareComposer(true)}/>}
 {shareComposer&&auth&&<PostComposer close={()=>setShareComposer(false)} onDone={()=>{setDistribution('all');go('social')}}/>}
 </main>
}
