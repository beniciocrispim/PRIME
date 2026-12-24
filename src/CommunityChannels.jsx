import React,{useEffect,useRef,useState} from 'react'
import { Bolt, Check, ChevronRight, Dumbbell, EyeOff, Heart, Leaf, MessageCircle, Plus, RefreshCw, Sparkles, Star, Trash2, UsersRound } from 'lucide-react'
import { Choice } from './Choice.jsx'
import { Head, Icon, Modal, Segments, useApp } from './ui.jsx'
import { ask,demo,reason,sb } from './store.js'
import './community.css'
export const milestones={workout:'Treino concluído',first:'Meu primeiro treino',return:'Voltei a me movimentar',rest:'Dia de recuperação',mobility:'Cuidei da mobilidade'}
const themes=[['lime','Verde PRIME'],['violet','Violeta'],['sunset','Pôr do sol'],['ocean','Oceano']]
const stickers=[['bolt','Energia',Bolt],['star','Estrela',Star],['heart','Coração',Heart],['leaf','Recuperação',Leaf],['check','Conquista',Check]]
const rooms=[
 {id:'training',title:'Treino',desc:'Exercícios, técnica e aprendizado', icon:Dumbbell, messages:{trained:'Treino concluído!',learning:'Aprendendo novos exercícios.',encourage:'Boa sessão para todos!',technique:'Hoje foquei na técnica.'}},
 {id:'habits',title:'Hábitos',desc:'Rotina e pequenos passos',icon:Star,messages:{started:'Começando uma nova rotina.',routine:'Consegui manter minha rotina.',smallsteps:'Um passo de cada vez.',back:'Voltei depois de uma pausa.'}},
 {id:'recovery',title:'Recuperação',desc:'Descanso, sono e mobilidade',icon:Leaf,messages:{rest:'Hoje foi dia de descanso.',mobility:'Reservei um tempo para mobilidade.',sleep:'Priorizei meu sono.',balance:'Respeitar meus limites faz parte.'}},
]
function useCards(kind,room){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true)
 const epoch=useRef(0), valid=useRef(false), lock=useRef(false)
 const load=async (silent=false)=>{
  const n=++epoch.current
  if(!silent)setLoading(true)
  try{ const d=demo?{today:'',published:false,sent:[],cards:[]}:await ask(sb.rpc('prime_community_cards',{card_kind:kind,room})); if(valid.current&&n===epoch.current){setData(d);setError('')} }
  catch(e){if(valid.current&&n===epoch.current)setError(reason(e))}
  finally{if(valid.current&&n===epoch.current)setLoading(false)}
 }
 useEffect(()=>{valid.current=true;setData(null);setError('');load();const t=setInterval(()=>{if(!document.hidden&&!lock.current)load(true)},20000);return()=>{valid.current=false;epoch.current++;clearInterval(t)}},[kind,room])
 const write=async (name,params,onDone)=>{
  if(lock.current||demo)return
  lock.current=true;setBusy(true);setError('')
  try{await ask(sb.rpc('prime_community_'+name,params));if(valid.current){onDone?.();await load()}}
  catch(e){if(valid.current)setError(e?.code==='23505'?'Você já publicou esta opção hoje. Atualize para conferir.':reason(e))}
  finally{lock.current=false;if(valid.current)setBusy(false)}
 }
 return {data,error,busy,loading,load,write}
}
const displayDay=(day,today)=>day===today?'Hoje':new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'short'})
function StoryCard({card}){
 const selected=stickers.find(s=>s[0]===card.sticker)||stickers[0],Glyph=selected[2]
 return <div className={'primeStoryCard storyTheme-'+card.theme}><div className="storyBrand">PRIME</div><Glyph className="storySticker"/><h2>{milestones[card.phrase]}</h2><div className="storyFoot">{card.mine?'Seu story':'Membro PRIME'}</div></div>
}
function CommunityStoryFields({api,phrase,setPhrase,theme,setTheme,sticker,setSticker,publish}){
 return <div className="stack community-story-fields">
    <StoryCard card={{phrase,theme,sticker,mine:true}}/>
    <div className="storyPresetRail" aria-label="Conquista">{Object.entries(milestones).map(([k,v])=><button type="button" key={k} aria-pressed={phrase===k} onClick={()=>setPhrase(k)}>{v}</button>)}</div>
    <details className="storyCustomize"><summary>Personalizar tema e figurinha</summary><div><b>Tema</b><div className="storyThemes">{themes.map(([id,label])=><button key={id} aria-label={label} aria-pressed={theme===id} className={'storyTheme-'+id} onClick={()=>setTheme(id)}>{theme===id&&<Check/>}</button>)}</div></div>
    <div><b>Figurinha</b><div className="storyStickers">{stickers.map(([id,label,Glyph])=><button key={id} className={sticker===id?'chosen':''} aria-label={label} aria-pressed={sticker===id} onClick={()=>setSticker(id)}><Glyph/></button>)}</div></div>
    </details><small>Cartão visível por 24 horas para membros da comunidade, sem dados do seu perfil.</small>
    {api.error&&<p role="alert">{api.error}</p>}
    <button className="primary" disabled={demo||api.busy||api.loading||!api.data||api.data.published} onClick={publish}>{api.busy?'Publicando…':'Publicar story'}</button>
 </div>
}
export function CommunityStoryComposer({onDone,onBack}){
 const {notify}=useApp()
 const api=useCards('story','')
 const [phrase,setPhrase]=useState('workout'),[theme,setTheme]=useState('lime'),[sticker,setSticker]=useState('bolt')
 const publish=()=>api.write('card_publish',{card_kind:'story',room:'',preset:phrase,card_theme:theme,card_sticker:sticker},()=>{notify('Cartão publicado na comunidade por 24 horas.');onDone?.()})
 return <section className="stack slim prime-story-community"><Head title="Story da comunidade" kicker="Cartão anônimo" back={api.busy?false:onBack}/><p>Escolha uma conquista e personalize o cartão. Seu nome, foto e perfil não serão exibidos.</p>
 {api.loading&&!api.data&&<small role="status">Verificando disponibilidade…</small>}
 {api.data?.published&&<div className="card"><b>Você já publicou um cartão hoje.</b><p>Confira seu story na comunidade.</p></div>}
 {api.error&&<button type="button" className="link" onClick={()=>api.load()} disabled={api.busy}>Atualizar disponibilidade</button>}
 <CommunityStoryFields {...{api,phrase,setPhrase,theme,setTheme,sticker,setSticker,publish}}/>
 </section>
}
export function CommunityStories({variant='rail'}){
 const {notify,confirm,go}=useApp()
 const api=useCards('story','')
 const [view,setView]=useState(null)
 const cards=api.data?.cards||[]
 const dismiss=card=>confirm(card.mine?'Excluir story?':'Ocultar story?',card.mine?'Ele deixará de aparecer para todos.':'Ele não aparecerá mais nos seus stories.',()=>api.write('card_dismiss',{card_id:card.id},()=>setView(null)),card.mine?'Excluir':'Ocultar')
 const own=cards.find(c=>c.mine)
 const launch=()=>own?setView(own):go('gallery',{create:true,kind:'story'})
 return <div className='stack communityStories primeStoryRail'>
  {variant==='reels'?<>
    <div className="row spread"><h2>Vídeos</h2><button className="soft" onClick={()=>go('shorts')}><Plus/> Ver curtos reais</button></div>
    <p>Os cartões de conquista não são vídeos. Crie seus vídeos em Curtos.</p>
  </>:<>
    <div className="row spread storyRailHead"><h2>Cartões de conquista</h2><button className="link" onClick={()=>api.load()} disabled={api.loading||api.busy}><RefreshCw size={15}/></button></div>
    <div className="primeStoryScroll" aria-label="Stories da comunidade">
      <button className="primeStoryThumb ownStory" aria-label={own?'Ver seu story':'Criar story'} disabled={demo||!api.data||api.busy||(!own&&api.data.published)} onClick={launch}>
        <span className={own?'storyMini storyTheme-'+own.theme:'createStoryMini'}>{own?<Check/>:<Plus/>}</span><small>Seu story</small>
      </button>
      {cards.filter(card=>!card.mine).map(card=>{const selected=stickers.find(s=>s[0]===card.sticker)||stickers[0],Glyph=selected[2];return <button key={card.id} className="primeStoryThumb" onClick={()=>setView(card)} aria-label={'Abrir story: '+milestones[card.phrase]}><span className={'storyMini storyTheme-'+card.theme}><Glyph/></span><small>{milestones[card.phrase]}</small></button>})}
      {!cards.length&&!api.loading&&!api.error&&<div className="storyRailEmpty">Seja o primeiro a publicar.</div>}
    </div>
    {api.error&&<button className="link" role="alert" onClick={()=>api.load()}>Não foi possível carregar stories. Tentar de novo.</button>}
  </>}
  {view&&<Modal title="Story" lock={api.busy} onClose={()=>setView(null)}>
    <StoryCard card={view}/><button className="secondary" disabled={api.busy} onClick={()=>{setView(null);dismiss(view)}}>{view.mine?<Trash2/>:<EyeOff/>}{view.mine?'Excluir story':'Ocultar story'}</button>
  </Modal>}
 </div>
}
export function CommunityChat(){
 const {go,confirm,hub}=useApp()
 const [room,setRoom]=useState('training')
 return <main className="slim stack communitySafe">
  <Head title="Salas e conquistas" action={<Icon icon={MessageCircle} label="Abrir comunidade" onClick={()=>go('social')}/>}/>
  <div className="communityRooms">{rooms.map(r=><button key={r.id} aria-pressed={room===r.id} className={'communityRoom '+(room===r.id?'chosen':'')} onClick={()=>setRoom(r.id)}><r.icon/><span><b>{r.title}</b><small>{r.desc}</small></span><ChevronRight/></button>)}</div>
  <CommunityRoom key={room} room={rooms.find(r=>r.id===room)} confirm={confirm}/>
  {hub.permissions?.social_ok&&<button className="secondary" onClick={()=>go('chat')}>Abrir mensagens</button>}
 </main>
}
function CommunityRoom({room,confirm}){
 const api=useCards('room',room.id),cards=api.data?.cards||[],sent=api.data?.sent||[]
 const send=preset=>api.write('card_publish',{card_kind:'room',room:room.id,preset,card_theme:'',card_sticker:''})
 const dismiss=card=>confirm(card.mine?'Excluir mensagem?':'Ocultar mensagem?','A mensagem deixará de aparecer '+(card.mine?'para todos.':'para você.'),()=>api.write('card_dismiss',{card_id:card.id}),card.mine?'Excluir':'Ocultar')
 return <section className="card stack roomPanel">
  <div className="row spread"><div><h2>Conversa: {room.title}</h2><small>Mensagens rápidas da comunidade</small></div><Icon icon={RefreshCw} label="Atualizar conversa" onClick={()=>api.load()} disabled={api.loading||api.busy}/></div>
  <div className="roomMessages" aria-live="polite">
   {api.error?<p role="alert">{api.error}</p>:api.loading&&!api.data?<p>Carregando conversa…</p>:!cards.length?<p>Sem mensagens neste tema. Compartilhe a primeira.</p>:cards.map(card=><div key={card.id} className={'roomBubble '+(card.mine?'mine':'')}><div className="row spread"><small>{card.mine?'Você':'Membro PRIME'} · {displayDay(card.day,api.data.today)}</small><Icon icon={card.mine?Trash2:EyeOff} label={card.mine?'Excluir mensagem':'Ocultar mensagem'} disabled={api.busy} onClick={()=>dismiss(card)}/></div><b>{room.messages[card.phrase]}</b></div>)}
  </div>
  <div className="quickMessages"><h3>Enviar mensagem</h3><small>Escolha uma das frases. Ninguém vê seus dados de contato.</small>{Object.entries(room.messages).map(([id,msg])=><button key={id} disabled={demo||!api.data||api.busy||sent.includes(id)} onClick={()=>send(id)}>{msg}{sent.includes(id)?<Check/>:<ChevronRight/>}</button>)}</div>
 </section>
}

