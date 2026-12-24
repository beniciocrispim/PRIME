import { CommunityChat } from './CommunityChannels.jsx'
import { ProtectedCommunity } from './ProtectedCommunity.jsx'
const Gallery=React.lazy(()=>import('./Gallery.jsx').then(m=>({default:m.Gallery})))
import { Clubs, Room, Support, PublicInfo } from './Community.jsx'
import { mergeRecords } from './sync.js'
import { remoteCopy, table, ask } from './store.js'
import { useAppearance } from './Appearance.jsx'
import {QuickCreate} from './QuickCreate.jsx'
import { Plus, Clapperboard, Search } from 'lucide-react'
import { SearchAll, Updates, reviewed } from './Extras.jsx'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  Dumbbell,
  ChartNoAxesCombined,
  UsersRound,
  UserRound,
  MessagesSquare,
  AlertTriangle,
} from 'lucide-react'
import { Home } from './Home.jsx'
import { Plans, Editor, Detail, Library, ExerciseInfo } from './Plans.jsx'
import { Workout, Summary } from './Workout.jsx'
const Stats=React.lazy(()=>import('./Stats.jsx').then(m=>({default:m.Stats})))
const Social=React.lazy(()=>import('./Social.jsx').then(m=>({default:m.Social})))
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
import './prime3.css'
const Appearance=React.lazy(()=>import('./AppearanceSettings.jsx'))
const pages = {
  appearance:Appearance,create:QuickCreate,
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
  alerts: Alerts,
  agenda: Agenda,
  health: Health,
  profile: Profile,
}
const tabs = [
  ['home','Início',House], ['social','Feed',UsersRound], ['create','Criar',Plus],
  ['shorts','Curtos',Clapperboard], ['profile','Perfil',UserRound],
]
const desktops = [...tabs.slice(0,1),['plans','Treinos',Dumbbell],['agenda','Agenda',CalendarDays],['stats','Evolução',ChartNoAxesCombined],...tabs.slice(1,-1)]
const routes={home:'home',social:'feed',chat:'messages',alerts:'alerts',profile:'me',plans:'plans',agenda:'calendar',stats:'stats',library:'library',shorts:'shorts',diary:'diary',appearance:'settings/appearance',search:'search',health:'health',create:'create',active:'workout'}
const route=()=>Object.keys(routes).find(k=>routes[k]===location.hash.slice(2))
const Media=React.lazy(()=>import('./Journal.jsx'))
const demoKey = 'prime.demo.user'
const initialRecovery = location.hash.includes('type=recovery')
function Main() {
  const [id, setUser] = useState(() => (demo ? read(demoKey, 'alex') : undefined)),
    [recovery, recover] = useState(initialRecovery),
    [entry, setEntry] = useState('welcome'),
    [publicPage,setPublicPage]=useState(()=>['#termos','#ajuda'].includes(location.hash)?location.hash.slice(1):''),
    [error, fail] = useState('')
  function switchUser(u) {
    if (demo) save(demoKey, u || '')
    setUser(u || '')
    setEntry('welcome')
  }
  useEffect(()=>{const update=()=>setPublicPage(['#termos','#ajuda'].includes(location.hash)?location.hash.slice(1):'');window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[])
  useEffect(() => {
    if (!sb) return
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') recover(true)
      if (event === 'SIGNED_OUT') { recover(false); setEntry('welcome') }
      else if (event === 'SIGNED_IN') setEntry('welcome')
      setUser(s?.user?.id || '')
    })
    sb.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) fail(reason(error))
        else setUser(data.session?.user.id || '')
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
  if(recovery)return <Login key="recovery" recovery={true} initialMode={entry} onRecover={()=>recover(false)} close={()=>setEntry('welcome')}/>
  if(!id) {
    let content
    if(demo&&entry==='demo')content=<Welcome><h2>Perfis de teste</h2><Accounts onSelect={switchUser} onCreate={()=>switchUser(uid())} login={()=>setEntry('login')}/><button className="link" onClick={()=>setEntry('welcome')}>Voltar à tela inicial</button></Welcome>
    else if(['login','criar'].includes(entry))content=<Login key={entry} initialMode={entry} onRecover={()=>recover(false)} close={()=>setEntry('welcome')}/>
    else content=<StartScreen onSignUp={()=>setEntry('criar')} onSignIn={()=>setEntry('login')} onDemo={demo?()=>setEntry('demo'):undefined}/>
    return <><div hidden={!!publicPage}>{content}</div>{publicPage&&<PublicInfo page={publicPage} onBack={backPublic}/>}</>
  }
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
  const [stack, nav] = useState([{ page: route() || (initial.data.active?'active':'home') }]),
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
  useAppearance(data.appearance)
  const record = useRef(initial),
    timers = useRef({}),
    active = useRef(true),
    pending = useRef(false)
  const { page, params } = stack.at(-1),
    Screen = pages[page],
    r = record.current
  const plans = [...data.plans, ...(reviewed ? presets : [])]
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
    if (!p || demo) return
    function openPage(target) {
      if (['chat', 'alerts'].includes(target)) {
        if (page === 'editor' || page === 'active') {
          notify('Confira as notificações quando terminar.')
          return
        }
        root(target)
      }
    }
    const target = location.hash.slice(1)
    const deep = target.match(/^(agenda|post|ficha)\/([a-f0-9-]{36})$/i)
    if (deep && page !== 'active' && page !== 'editor') {
      history.replaceState(null, '', location.pathname)
      if (deep[1] === 'ficha')
        ask(table('messages').select('shared').eq('id', deep[2]).single())
          .then((m) => {
            const plan = cleanPlan(m.shared)
            if (plan) go('editor', { plan })
            else notify('Ficha indisponível')
          })
          .catch(() => notify('Esta ficha não está disponível para sua conta.'))
      else if (deep[1] === 'agenda') go('agenda', { selected: deep[2] })
      else go('social', { postID: deep[2] })
    }
    if (['chat', 'alerts'].includes(target)) {
      history.replaceState(null, '', location.pathname)
      openPage(target)
    }
    const cb = (e) => {
      if (e.data?.type === 'prime-open') openPage(e.data.page)
    }
    navigator.serviceWorker?.addEventListener('message', cb)
    return () => navigator.serviceWorker?.removeEventListener('message', cb)
  }, [!!p, page])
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
  const positions=useRef({}),session=useRef(uid()),paths=useRef(new Map()),seq=useRef(0)
  const remember=()=>{positions.current[stack.at(-1).key||page]=window.scrollY}
  const restore=(item)=>{const y=positions.current[item.key||item.page]||0;requestAnimationFrame(()=>window.scrollTo(0,y))}
  const urlFor=k=>'#/'+(routes[k]||'home')
  useEffect(()=>{
    const token=session.current
    paths.current.set(0,stack)
    const initial=location.hash
    if(!initial||initial.startsWith('#/'))history.replaceState({token,n:0},'',urlFor(page))
    const back=e=>{
      if(['#termos','#ajuda'].includes(location.hash))return
      const hit=e.state?.token===token&&paths.current.get(e.state.n)
      const dest=hit||[{page:route()||'home'}]
      modal(null);nav(dest);restore(dest.at(-1))
    }
    const old=history.scrollRestoration;history.scrollRestoration='manual'
    window.addEventListener('popstate',back)
    return()=>{history.scrollRestoration=old;window.removeEventListener('popstate',back)}
  },[])
  function visit(next,replace=false){
    remember()
    const item=next.at(-1),n=++seq.current
    paths.current.set(n,next)
    if(paths.current.size>50)paths.current.delete(paths.current.keys().next().value)
    history[replace?'replaceState':'pushState']({token:session.current,n},'',urlFor(item.page))
    modal(null);nav(next);restore(item)
  }
  function root(page='home',params={}){visit([{page,params}],page===stack.at(-1).page||['active','editor','create'].includes(stack.at(-1).page))}
  function go(page,params={}){visit([...stack,{page,params,key:uid()}])}
  function pop(){if(history.state?.token===session.current&&stack.length>1)history.back();else visit([{page:'home'}],true)}
  function show(type, props) {
    modal({ type, ...props })
  }
  const confirm = (title, msg, ok, label = 'Confirmar') =>
    show('confirm', { title, msg, ok, label })
  function start(plan) {
    if (data.active)
      return confirm(
        'Treino em andamento',
        'Você já começou ' + data.active.name + '. Volte ao treino para concluir ou descartar.',
        () => root('active'),
        'Continuar',
      )
    const active = begin(plan)
    active.items.forEach((x) => {
      const old = data.history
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
      if (deleted !== true) localStorage.removeItem(localKey(id))
      const { error } = await sb.auth.signOut({ scope: 'local' })
      if (error && deleted !== true) return notify(reason(error))
      if (deleted === true) localStorage.removeItem(localKey(id))
    } else if (deleted === true) localStorage.removeItem(localKey(id))
    history.replaceState(null,'',location.pathname);switchUser('')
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
    logout,
  }
  const selected = ['library', 'editor', 'detail'].includes(page)
    ? 'plans'
    : page === 'communitychat' ? 'chat'
    : page === 'protected' ? 'social'
    : page === 'summary'
      ? 'stats'
      : page
  const close = () => modal(null)
  const navTo = (k) => {
    if(k==='create'&&page!=='editor')return go('create')
    if (k === page && page === 'home') return root()
    if (page === 'editor')
      return confirm('Sair da edição?', 'Os ajustes sem salvar serão perdidos.', () => root(k))
    root(k)
  }
  const navButtons = (list) => (
    <>
      {list.map(([k, label, Glyph]) => (
        <button
          key={k}
          className={'nav-' + k + (selected === k ? ' selected' : '')}
          aria-current={selected === k ? 'page' : undefined}
          onClick={() => navTo(k)}
        >
          <span className="navSymbol">
            <Glyph />
            {k === 'chat' && <Count n={hub.chats} />}
            {k === 'agenda' && <Count n={hub.pending} />}
          </span>
          {label}
        </button>
      ))}
    </>
  )
  return (
    <AppContext.Provider value={info}>
      <Updates />
      {p && page !== 'active' && (
        <header className="top">
          <div className="row">
            <button onClick={() => navTo('home')} aria-label="PRIME início">
              <Brand />
            </button>
            <nav className="desktopNav">{navButtons(desktops)}</nav>
            <div className="row tools">
              {demo && (
                <button className="badge" onClick={() => navTo('profile')}>
                  Demonstração
                </button>
              )}
              <button className="icon bell" aria-label="Mensagens" onClick={()=>navTo('chat')}><MessagesSquare/><Count n={hub.chats}/></button>
              <Icon label="Pesquisa global"  icon={Search} onClick={() => navTo('search')} />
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
              <button className="row" aria-label="Meu perfil" onClick={() => navTo('profile')}>
                <Avatar size={38} p={p} />
              </button>
            </div>
          </div>
        </header>
      )}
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
          ['compose','shorts','diary','watch'].includes(page)? <React.Suspense fallback={<Loading/>}><Media key={stack.at(-1).key||page} {...params}/></React.Suspense> :
          !demo && ['chat','social'].includes(page)&&!hub.loaded ? hub.error ? <section role="alert"><p>{hub.error}</p><button className="secondary" onClick={hub.refresh}>Tentar novamente</button></section> : <Loading/> :
          !demo && page === 'social' && !hub.permissions?.social_ok ? (
            <ProtectedCommunity key={stack.at(-1).key || page}/>
          ) : !demo && page === 'chat' && !hub.permissions?.social_ok ? (
            <CommunityChat key={stack.at(-1).key || page}/>
          ) : page === 'active' && !data.active ? null : (
            <React.Suspense fallback={<Loading/>}><Screen key={stack.at(-1).key || page} {...params} /></React.Suspense>
          )
        ) : (
          <EditProfile initial />
        )}
      </div>
      {p && page !== 'active' && <nav className="mobileNav">{navButtons(tabs)}</nav>}
      {dialog?.type === 'createStory' && <StoryEditor {...dialog} close={close} />}
      {dialog?.type === 'story' && <Viewer {...dialog} close={close} />}
      {dialog?.type === 'share' && <ShareSheet {...dialog} close={close} />}
      {dialog?.type === 'findFriends' && (
        <Modal title="Treine com amigos" onClose={close}>
          <p>Compartilhe stories com seus amigos e combine o próximo treino.</p>
          <button className="primary" onClick={() => go('social', { tab: 'people' })}>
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
