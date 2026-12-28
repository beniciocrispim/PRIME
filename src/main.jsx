import { restartSource, refreshSession } from './sessionPlan.js'
import { CommunityChat } from './CommunityChannels.jsx'
import { ProtectedCommunity } from './ProtectedCommunity.jsx'

import { useAppearance } from './Appearance.jsx'
import { routeHash, parseRoute, entryMode, initialAppRoute } from './navigation.js'
import { clearMediaDrafts } from './MediaCache.js'
import { Clubs, Room, Support, PublicInfo } from './Community.jsx'
import { mergeRecords } from './sync.js'
import { remoteCopy, table, ask } from './store.js'
import { Search } from 'lucide-react'
import { SearchAll, Updates, reviewed } from './Extras.jsx'
import React, { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  Dumbbell,
  ChartNoAxesCombined,
  UsersRound,
  UserRound,
  MessagesSquare,
  AlertTriangle, PlusSquare, Plus, Film, Images, Bookmark, ChevronLeft, Camera, SquarePen,
} from 'lucide-react'
import { Home } from './Home.jsx'
import { Plans, Editor, Detail, Library, ExerciseInfo } from './Plans.jsx'
import { Workout, Summary } from './Workout.jsx'

import { Social } from './Social.jsx'
import { Profile, EditProfile, Accounts, Login, Welcome } from './Account.jsx'
import { StartScreen } from './StartScreen.jsx'
import { Modal, AppContext, Brand, Icon, Avatar, download } from './ui.jsx'
import { demo, sb, localKey, loadAccount, read, save, pushVault, reason } from './store.js'
import { uid, presets, begin, cleanPlan } from './core.js'
import { Bell, CalendarDays, HeartPulse } from 'lucide-react'
import { useHub, Alerts, Count, disconnectPush } from './Alerts.jsx'
import { Agenda } from './Agenda.jsx'
import { Viewer, ShareSheet, StoryEditor } from './Stories.jsx'

import { Health } from './Health.jsx'
import './style.css'
import './social.css'
import './version.css'
import './polish.css'
import './shell.css'
import './prime.css'
const Gallery=lazy(()=>import('./Gallery.jsx').then(m=>({default:m.Gallery})))
const Stats=lazy(()=>import('./Stats.jsx').then(m=>({default:m.Stats})))

const pages = {
  protected: ProtectedCommunity,
  communitychat: CommunityChat,
  gallery: Gallery,
  clubs: Clubs,
  room: Room,
  support: Support,
  search: SearchAll,
  home: Home,
  plans: Plans,
  detail: Detail,
  editor: Editor,
  library: Library,
  active: Workout,
  summary: Summary,
  stats: Stats,
  social: Social,
  chat: Social,
  people: Social,
  shorts: Social,
  socialprofile: Social,
  saved: Social,
  alerts: Alerts,
  agenda: Agenda,
  health: Health,
  profile: Profile,
}
const mobileTabs = [
  ['home','Início',House],
  ['social','Feed',UsersRound],
  ['plans','Treinos',Dumbbell],
  ['chat','Mensagens',MessagesSquare],
  ['profile','Perfil',UserRound],
]
const desktopTabs = [
  ['home','Início',House],['social','Feed',UsersRound],['people','Pesquisar',Search],
  ['create','Criar',PlusSquare],['shorts','Curtos',Film],['chat','Mensagens',MessagesSquare],
  ['alerts','Notificações',Bell],['profile','Perfil',UserRound],
  ['plans','Treinos',Dumbbell],['agenda','Agenda',CalendarDays],['stats','Evolução',ChartNoAxesCombined],
  ['gallery','Meu diário',Images],
]
const demoKey = 'prime.demo.user'
const entryPath = location.pathname.replace(/\/$/,'') || '/'
const entryFromURL = () => entryMode(entryPath)
const initialRecovery = location.hash.includes('type=recovery')
const initialRecoveryError = location.hash.includes('error=') || location.hash.includes('error_description=')
function Main() {
  const [id, setUser] = useState(() => (demo ? read(demoKey, 'alex') : undefined)),
    [recovery, recover] = useState(false),
    [entry, setEntry] = useState(entryFromURL),
    [publicPage,setPublicPage]=useState(()=>['#termos','#ajuda'].includes(location.hash)?location.hash.slice(1):''),
    [error, fail] = useState('')
  function switchUser(u) {
    if (demo) save(demoKey, u || '')
    setUser(u || '')
    setEntry('welcome')
    if(!u)history.replaceState(null,'','/')
  }
  useEffect(()=>{const update=()=>setPublicPage(['#termos','#ajuda'].includes(location.hash)?location.hash.slice(1):'');window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[])
  useEffect(() => {
    if (!sb) return
    let recoveryVerified=false
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY' && s?.user) { recoveryVerified=true; recover(true) }
      if (event === 'SIGNED_OUT') { recover(false); setEntry('welcome') }
      else if (event === 'SIGNED_IN') setEntry('welcome')
      setUser(s?.user?.id || '')
    })
    sb.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) fail(reason(error))
        else {setUser(data.session?.user.id || ''); if((initialRecovery||initialRecoveryError)&&!recoveryVerified){setEntry('login');history.replaceState(null,'',location.pathname+location.search)}}
      })
      .catch((e) => fail(reason(e)))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!demo && !sb)
    return (
      <Welcome>
        <h2>Conexão pendente</h2>
        <p>
          Configure as duas variáveis do Supabase antes de publicar o PRIME. Consulte o arquivo
          LEIA-ME.md.
        </p>
      </Welcome>
    )
  if (error) return <Oops what={error} />
  if (id === undefined) return <Loading />
  const backPublic=()=>{history.replaceState(null,'',location.pathname+location.search);setPublicPage('')}
  if(recovery)return <Login key="recovery" recovery={true} initialMode={entry} onRecover={()=>{recover(false);history.replaceState(null,'',location.pathname+location.search)}} close={()=>setEntry('welcome')}/>
  if(entryPath==='/conheca') {
    return <><div hidden={!!publicPage}><StartScreen onSignUp={()=>location.assign(id?'/app':'/cadastro')} onSignIn={()=>location.assign(id?'/app':'/entrar')} signedIn={!!id}/></div>{publicPage&&<PublicInfo page={publicPage} onBack={backPublic}/>}</>
  }
  if(!id) {
    let content
    if(demo&&entry==='demo')content=<Welcome><h2>Perfis de teste</h2><Accounts onSelect={switchUser} onCreate={()=>switchUser(uid())} login={()=>setEntry('login')}/><button className="link" onClick={()=>setEntry('welcome')}>Voltar à tela inicial</button></Welcome>
    else if(['login','criar'].includes(entry))content=<Login key={entry} initialMode={entry} onRecover={()=>recover(false)} close={()=>{history.replaceState(null,'','/');setEntry('welcome')}}/>
    else content=<StartScreen onSignUp={()=>{history.replaceState(null,'','/cadastro');setEntry('criar')}} onSignIn={()=>{history.replaceState(null,'','/entrar');setEntry('login')}} onDemo={demo?()=>setEntry('demo'):undefined}/>
    return <><div hidden={!!publicPage}>{content}</div>{publicPage&&<PublicInfo page={publicPage} onBack={backPublic}/>}</>
  }
  if(entryPath==='/entrar'||entryPath==='/cadastro'){history.replaceState(null,'','/app'+location.hash)}
  return <><div hidden={!!publicPage}><Loader key={id} id={id} switchUser={switchUser}/></div>{publicPage&&<PublicInfo page={publicPage} onBack={backPublic}/>}</>

}
function Loading() {
  return (
    <div className="loading">
      <Brand />
      <small>Abrindo seus treinos…</small>
    </div>
  )
}
function Oops({ what }) {
  return (
    <Welcome>
      <h2>Não foi possível abrir</h2>
      <p>{what}</p>
      <button className="secondary" onClick={() => location.reload()}>
        Tentar de novo
      </button>
      {sb && (
        <button
          className="link"
          onClick={() => sb.auth.signOut({ scope: 'local' }).then(() => location.reload())}
        >
          Sair da conta
        </button>
      )}
    </Welcome>
  )
}
function Loader(props) {
  const [account, load] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    let live = true
    loadAccount(props.id)
      .then((v) => {
        if (live) load(v)
      })
      .catch((e) => fail(reason(e)))
    return () => (live = false)
  }, [props.id])
  if (error) return <Oops what={error} />
  return account ? <App {...props} initial={account} /> : <Loading />
}
function App({ id, switchUser, initial }) {
  const [p, setProfile] = useState(initial.p),
    [data, setData] = useState(initial.data)
  const [stack, nav] = useState(() => [{page:'home',params:{},key:uid()}]),
    [dialog, modal] = useState(null),
    [toast, say] = useState(''),
    [status, statusSet] = useState(
      demo
        ? 'Dados locais'
        : initial.conflict
          ? 'Conflito'
          : initial.offline
            ? 'Sem conexão'
            : 'Sincronizado',
    )
  const record = useRef(initial),
    timers = useRef({}),
    active = useRef(true),
    pending = useRef(false)
  const routeHistory=useRef(new Map()), scrollHistory=useRef(new Map()), currentStack=useRef(stack)
  currentStack.current=stack
  useAppearance(data?.appearance)
  const { page, params } = stack.at(-1),
    Screen = pages[page],
    r = record.current
  const plans = [...data.plans.filter(p=>!p.archived), ...(reviewed ? presets : [])]
  const hub = useHub(p, data, plans, notify, page)
  useEffect(() => {
    if (!data.active && page === 'active') root()
  }, [page, !!data.active])
  function notify(msg) {
    say(msg)
    clearTimeout(timers.current.toast)
    timers.current.toast = setTimeout(() => say(''), 4000)
  }
  useEffect(() => {
    if (!p) return
    const restore=(entry,replace=false)=>{
      if(!entry)return
      if(entry.page==='active'&&!record.current.data.active)entry={page:'home',params:{}}
      if(entry.page==='sharedplan'){
        if(!sb)return
        ask(table('messages').select('shared').eq('id',entry.params.messageID).single())
          .then(m=>{const plan=cleanPlan(m.shared);if(plan)go('editor',{plan});else notify('Ficha indisponível')})
          .catch(()=>notify('Esta ficha não está disponível para sua conta.'))
        return
      }
      if(!pages[entry.page])return
      const next=[{...entry,key:uid()}]
      routeHistory.current.set(next[0].key,next)
      if(replace)history.replaceState({primeKey:next[0].key},'',routeHash(entry.page,entry.params))
      nav(next);modal(null)
    }
    const nativeBack=(event)=>{
      scrollHistory.current.set(currentStack.current.at(-1).key,window.scrollY||0)
      const key=event.state?.primeKey
      const prior=routeHistory.current.get(key)
      if(prior){nav(prior);modal(null)}
      else restore(parseRoute(location.hash)||{page:'home',params:{}})
    }
    // Fresh entry is Home even when a workout is pending. Explicit deep links still work.
    if(!['#termos','#ajuda'].includes(location.hash))
      restore(initialAppRoute(location.hash,!!record.current.data.active),true)
    const cb=e=>{
      if(e.data?.type!=='prime-open')return
      const target=e.data.page
      if(!['chat','alerts'].includes(target))return
      if(['active','editor','gallery'].includes(currentStack.current.at(-1).page)){notify('Confira as notificações quando terminar.');return}
      root(target)
    }
    window.addEventListener('popstate',nativeBack)
    navigator.serviceWorker?.addEventListener('message',cb)
    return()=>{window.removeEventListener('popstate',nativeBack);navigator.serviceWorker?.removeEventListener('message',cb)}
  }, [!!p,id])
  useEffect(()=>{
    const key=stack.at(-1).key
    requestAnimationFrame(()=>window.scrollTo(0,scrollHistory.current.get(key)||0))
  },[stack.at(-1).key])
  function cache() {
    try {
      save(localKey(id), record.current)
      return true
    } catch (e) {
      notify(reason(e))
      statusSet('Sem espaço')
      return false
    }
  }
  function queue(delay = 600) {
    clearTimeout(timers.current.sync)
    timers.current.sync = setTimeout(sync, delay)
  }
  async function sync() {
    if (!active.current || demo || pending.current || r.conflict || !r.dirty) return
    pending.current = true
    const current = r.data
    try {
      const rev = await pushVault(id, r.rev, current)
      if (!active.current) return
      if (!rev) {
        const server = await remoteCopy(id)
        if (!active.current) return
        const result = mergeRecords(r.base, r.data, server.data)
        if (result.conflicts.length) {
          r.conflict = server
          statusSet('Conflito')
        } else {
          r.rev = server.rev
          r.base = server.data
          r.data = result.data
          setData(r.data)
          queue(100)
        }
        cache()
      } else {
        r.rev = rev
        r.dirty = current !== r.data
        r.base = r.dirty ? current : undefined
        statusSet(r.dirty ? 'Salvando' : 'Sincronizado')
        cache()
        if (r.dirty) queue()
      }
    } catch (e) {
      if (active.current) {
        statusSet(navigator.onLine ? 'Pendente' : 'Sem conexão')
        queue(12000)
      }
    } finally {
      pending.current = false
    }
  }
  useEffect(() => {
    active.current = true
    const show = () => {
      if (document.visibilityState === 'hidden' && r.dirty) sync()
    }
    const online = () => {
      if (r.dirty) sync()
      else if (!demo) statusSet('Online · Atualize quando puder')
    }
    const check = (e) => {
      if (e.key === localKey(id) && !demo && e.newValue && JSON.parse(e.newValue).rev !== r.rev)
        statusSet('Outra aba aberta')
    }
    window.addEventListener('online', online)
    window.addEventListener('storage', check)
    document.addEventListener('visibilitychange', show)
    if (r.dirty) sync()

    return () => {
      active.current = false
      clearTimeout(timers.current.sync)
      window.removeEventListener('online', online)
      window.removeEventListener('storage', check)
      document.removeEventListener('visibilitychange', show)
    }
  }, [])
  function patch(v) {
    if (!demo && !r.dirty) r.base = r.data
    r.data = { ...r.data, ...v }
    r.dirty = !demo
    setData(r.data)
    const stored = cache()
    if (!demo && !r.conflict) {
      if (stored) statusSet('Salvando')
      queue()
    }
  }
  function choose(choice) {
    const server = r.conflict
    const result = mergeRecords(r.base, r.data, server.data, choice)
    download(
      'PRIME-conflito.json',
      JSON.stringify({ local: r.data, remoto: server.data, conflitos: result.conflicts }),
    )
    Object.assign(r, {
      rev: server.rev,
      base: server.data,
      data: result.data,
      conflict: false,
      dirty: true,
    })
    setData(r.data)
    cache()
    root()
    statusSet('Salvando')
    queue(50)
  }
  function profile(saved) {
    setProfile(saved)
    r.p = saved
    cache()
  }
  function changeRoute(page, params={}, replace=false, isRoot=false){
    const current=currentStack.current
    if(page==='create'){modal({type:'createMenu'});return}
    if(!pages[page])return notify('Esta tela não está disponível.')
    scrollHistory.current.set(current.at(-1).key,window.scrollY||0)
    const entry={page,params,key:uid()}
    const next=isRoot?[entry]:[...current,entry]
    routeHistory.current.set(entry.key,next)
    // Keep private data only in the existing in-memory stack; history stores opaque key and safe route.
    const method=replace?'replaceState':'pushState'
    history[method]({primeKey:entry.key},'',routeHash(page,params))
    currentStack.current=next
    nav(next);modal(null)
  }
  function root(page='home',params={}){changeRoute(page,params,false,true)}
  function go(page,params={}){changeRoute(page,params)}
  function pop(){
    const current=currentStack.current
    if(current.length>1){history.back();return}
    if(current.at(-1).page==='home'){modal(null);return}
    changeRoute('home',{},true,true)
  }
  function show(type, props) {
    if(type==='createStory'&&!demo&&!hub.permissions?.social_ok){go('gallery',{create:true,kind:'story'});return}
    if(type==='createMenu'){modal({type:'createMenu'});return}
    modal({ type, ...props })
  }
  const confirm = (title, msg, ok, label = 'Confirmar') =>
    show('confirm', { title, msg, ok, label })
  function start(plan) {
    const previous = r.data.active
    if (!previous) return startSession(plan)
    if (plan.id && previous.planId === plan.id && previous.eventId === plan.eventId)
      return root('active')
    const done = previous.items.flatMap(x => x.sets).filter(s => s.done).length
    return confirm(
      'Iniciar ' + plan.name + '?',
      'Isso descarta a sessão aberta “' + previous.name + '” e os dados dela (' +
        done + (done === 1 ? ' série concluída' : ' séries concluídas') +
        '). A ficha e o histórico serão mantidos.',
      () => {
        if (r.data.active !== previous || r.conflict)
          return notify('A sessão mudou ou há conflito de sincronização. Confira antes de trocar.')
        startSession(plan)
      },
      'Descartar anterior e iniciar',
    )
  }
  function restart() {
    const previous=r.data.active
    if(!previous)return
    const plan=restartSource(previous,plans)
    if(!plan)return notify('Não foi possível preparar a ficha. A sessão foi mantida.')
    confirm('Reiniciar treino?', 'Você vai começar “'+plan.name+'” do zero. As séries, as trocas temporárias e o tempo desta sessão serão apagados. O histórico e a sequência ABC serão mantidos.',()=>{
      if(r.data.active!==previous || r.data.plans!==data.plans || r.conflict)
        return notify('A sessão mudou. Confira os dados antes de reiniciar.')
      startSession(plan)
      notify('Treino reiniciado')
    },'Reiniciar treino')
  }
  function updateToday(plan) {
    if(r.conflict||data.active!==r.data.active)return notify('Confira a sincronização antes de atualizar.')
    const active=refreshSession(r.data.active,plan)
    if(!active)return notify('Há dados pendentes. Conclua as séries em edição ou reinicie o treino.')
    patch({active})
    notify('Sessão atualizada com a ficha salva')
  }
  function startSession(plan) {
    const active = begin(plan)
    active.items.forEach((x) => {
      const old = r.data.history
        .flatMap((h) => h.items)
        .find((t) => t.name === x.name && (t.variant || t.gear) === (x.variant || x.gear))
      if (old) {
        x.mode = old.mode
        x.station = old.station
        x.setup = old.setup
      }
    })
    patch({ active })
    root('active')
  }
  async function logout(deleted = false) {
    if (!demo) {
      if (deleted !== true && (r.dirty || pending.current))
        return notify('Espere a sincronização antes de sair. Confira o aviso no topo.')
      await disconnectPush(id).catch(() => {})
      if(deleted===true)await clearMediaDrafts(id).catch(()=>{})
      if (deleted !== true) localStorage.removeItem(localKey(id))
      const { error } = await sb.auth.signOut({ scope: 'local' })
      if (error && deleted !== true) return notify(reason(error))
      if (deleted === true) localStorage.removeItem(localKey(id))
    } else if (deleted === true) localStorage.removeItem(localKey(id))
    switchUser('')
  }
  const info = {
    hub,
    page,
    data,
    p,
    patch,
    setProfile: profile,
    id,
    switchUser,
    status,
    notify,
    show,
    confirm,
    go,
    root,
    pop,
    plans,
    start,
    restart,
    updateToday,
    logout,
  }
  const selected = ['people','search','shorts','socialprofile','saved'].includes(page) ? (page==='socialprofile'?'profile':page==='search'||page==='people'?'people':page==='shorts'?'shorts':'social') : ['library', 'editor', 'detail'].includes(page)
    ? 'plans'
    : page === 'communitychat' ? 'chat'
    : page === 'protected' ? 'social'
    : page === 'summary'
      ? 'stats'
      : page
  useEffect(() => {
    const titles = {editor:'Editar treino',detail:'Ficha',active:'Treino em andamento',summary:'Resumo',library:'Biblioteca',health:'Saúde',saved:'Salvos',support:'Ajuda',search:'Pesquisar',room:'Grupo',clubs:'Grupos',communitychat:'Salas',protected:'Conquistas',socialprofile:'Perfil'}
    document.title = (p ? titles[page] || desktopTabs.find(([key])=>key===page)?.[1] || 'Início' : 'Seu perfil')+' · PRIME'
  },[page,!!p])
  const close = () => modal(null)
  const navTo = (k) => {
    if (k === page && page === 'home') return root()
    if (page === 'editor')
      return confirm('Sair da edição?', 'Seu rascunho fica nesta aba. Você pode retomá-lo antes de fechar o navegador.', () => root(k))
    root(k)
  }
  const navButtons = (tabs) => (
    <>
      {tabs.map(([k, label, Glyph]) => (
        <button
          key={k}
          className={'nav-' + k + (selected === k ? ' selected' : '')}
          aria-current={(selected===k||(k==='social'&&['people','shorts','saved'].includes(page)&&tabs===mobileTabs)) ? 'page' : undefined}
          onClick={() => navTo(k)}
        >
          <span className="navSymbol">
            {k==='profile'?<Avatar p={p} size={26}/>:<Glyph />}
            {k === 'chat' && <Count n={hub.chats} />}
            {k === 'agenda' && <Count n={hub.pending} />}
            {k === 'alerts' && <Count n={hub.unread} />}
          </span>
          {label}
        </button>
      ))}
    </>
  )
  return (
    <AppContext.Provider value={info}>
      <div className={'prime-shell '+(p&&page!=='active'?'with-nav':'bare-shell')} data-page={page}>
      <Updates />
      {p && page !== 'active' && (
        <header className="top">
          <div className="row">
            <button onClick={() => navTo('home')} aria-label="PRIME início">
              <Brand />
            </button>

            <div className="row tools">
              {demo && (
                <button className="badge" onClick={() => navTo('profile')}>
                  Demonstração
                </button>
              )}
              {page!=='social'&&<Icon label="Pesquisar pessoas"  icon={Search} onClick={() => navTo('people')} />}
              <button className="quickCreate" aria-label="Criar" onClick={() => navTo("create")}><Plus/></button>
              <button
                aria-label="Agenda"
                className="icon bell mobileAgenda"
                onClick={() => navTo('agenda')}
              >
                <CalendarDays />
                <Count n={hub.pending} />
              </button>
              <button
                aria-label="Notificações"
                className="icon bell"
                onClick={() => navTo('alerts')}
              >
                <Bell />
                <Count n={hub.unread} />
              </button>

            </div>
          </div>
        </header>
      )}
      {p&&page!=='active'&&<aside className="prime-sidebar"><button className="sidebar-brand" onClick={()=>navTo('home')} aria-label="PRIME início"><Brand/></button><nav aria-label="Navegação principal" className="prime-desktop-nav">{navButtons(desktopTabs)}</nav><small className="sidebar-footer">PRIME · Seu espaço de treino</small></aside>}
      <section className="prime-content">
      {status === 'Salvando' && (
        <div className="saveState" role="status">
          Salvando…
        </div>
      )}
      {!['Sincronizado', 'Dados locais', 'Salvando'].includes(status) && (
        <button className="warning" onClick={() => show('sync')}>
          <AlertTriangle />
          {status} · Ver detalhes
        </button>
      )}
      <div className={'container ' + (page === 'active' ? 'training' : '')}>
        {p ? (
          page === 'active' && !data.active ? null : (
            <Suspense fallback={<div className="prime-route-loading" role="status">Abrindo…</div>}><Screen key={stack.at(-1).key || page} {...params} /></Suspense>
          )
        ) : (
          <EditProfile initial />
        )}
      </div>
      </section>
      {p && page !== 'active' && <nav className="prime-mobile-nav" aria-label="Navegação principal">{navButtons(mobileTabs)}</nav>}
      {dialog?.type==='createMenu'&&<Modal title="Criar conteúdo" onClose={close}><div className="create-menu">{[['post','Publicação',Images,'Fotos, vídeos ou texto'],['story','Story',Camera,'Foto ou vídeo vertical'],['short','Curto',Film,'Vídeo vertical']].map(([kind,label,Glyph,desc])=><button key={kind} onClick={()=>{if(kind==='post'){go('social',{create:true});return}go('gallery',{create:true,kind})}}><Glyph/><span><b>{label}</b><small>{desc}</small></span></button>)}<button onClick={()=>go('plans')}><Dumbbell/><span><b>Treino</b><small>Crie ou compartilhe uma ficha</small></span></button></div><small>Você escolhe a audiência antes de publicar. O diário permanece privado.</small></Modal>}
      {dialog?.type === 'createStory' && <StoryEditor {...dialog} close={close} />}
      {dialog?.type === 'story' && <Viewer {...dialog} close={close} />}
      {dialog?.type === 'share' && <ShareSheet {...dialog} close={close} />}
      {dialog?.type === 'findFriends' && (
        <Modal title="Treine com amigos" onClose={close}>
          <p>Compartilhe stories com seus amigos e combine o próximo treino.</p>
          <button className="primary" onClick={() => go('people')}>
            Buscar pessoas
          </button>
        </Modal>
      )}
      {dialog?.type === 'exercise' && <ExerciseInfo x={dialog.x} close={close} />}
      {dialog?.type === 'confirm' && (
        <Modal title={dialog.title} onClose={close}>
          <p>{dialog.msg}</p>
          <button
            className="primary"
            onClick={() => {
              close()
              dialog.ok()
            }}
          >
            {dialog.label}
          </button>
          <button className="secondary" onClick={close}>
            Cancelar
          </button>
        </Modal>
      )}
      {dialog?.type === 'sync' && (
        <Modal title={status} onClose={close}>
          <p>
            {r.conflict
              ? 'As duas versões mudaram o mesmo registro.'
              : 'Seus dados podem estar pendentes. Verifique a conexão e evite editar em outra aba.'}
          </p>
          <button
            className="secondary"
            onClick={() => download('PRIME-local.json', JSON.stringify(data))}
          >
            Baixar cópia local
          </button>
          {r.conflict ? (
            <>
              <p>
                Campos em conflito ·{' '}
                {mergeRecords(r.base, r.data, r.conflict.data).conflicts.join(', ') ||
                  'registro inteiro'}
                . Vou juntar as outras mudanças e baixar as duas cópias antes de aplicar sua
                escolha.
              </p>
              <button className="primary" onClick={() => choose('local')}>
                Manter meus campos
              </button>
              <button className="secondary" onClick={() => choose('remote')}>
                Preferir campos da nuvem
              </button>
            </>
          ) : (
            <button className="primary" onClick={() => location.reload()}>
              Recarregar
            </button>
          )}
        </Modal>
      )}
      {toast && <Toast message={toast} />}
      </div>
    </AppContext.Provider>
  )
}
function Toast({ message }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    if (el.showPopover) el.showPopover()
  }, [message])
  return (
    <div popover="manual" ref={ref} className="toast" role="status">
      {message}
    </div>
  )
}
class Boundary extends React.Component {
  state = { failed: false }
  componentDidCatch() {
    if (sb)
      sb.auth.getSession().then(({ data }) => {
        const token = data.session?.access_token
        if (token)
          fetch('/api/error', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token },
            keepalive: true,
          }).catch(() => {})
      })
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <Oops what="Confira se o navegador aceita armazenamento local e recarregue o PRIME." />
    ) : (
      this.props.children
    )
  }
}
if (sb && import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      function check() {
        if (reg.waiting && navigator.serviceWorker.controller)
          window.dispatchEvent(new Event('prime-upgrade'))
      }
      check()
      reg.addEventListener('updatefound', () => {
        reg.installing?.addEventListener('statechange', check)
      })
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          reg.update().catch(() => {})
          check()
        }
      })
    })
    .catch(() => {})
createRoot(document.getElementById('root')).render(
  <Boundary>
    <Main />
  </Boundary>,
)

