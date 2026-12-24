import React, { useEffect, useRef, useState } from 'react'
import {
  Bell,
  BellRing,
  BellOff,
  CheckCheck,
  RefreshCw,
  CalendarClock,
  MessageCircle,
  ChevronRight,
  UserPlus,
  Heart,
  CalendarCheck,
  MessagesSquare,
} from 'lucide-react'
import { useApp, Head, Icon, Avatar, Empty, Segments, Toggle } from './ui.jsx'
import { demo, sb, ask, getHub, seeAlerts, reason, pushCall, localKey, read, save } from './store.js'
import {
  labels,
  localTime,
  countUnread,
  isLive,
  agendaSort,
  dayMs,
  future,
  startOf,
  routine,
} from './circle.js'
import { dateLabel } from './core.js'
const blank = { profiles: [], peers: [], links: [], alerts: [], events: [], stories: [] }
export function useHub(p, data, plans, notify, page) {
  const [db, update] = useState(blank),
    [rev, bump] = useState(0),
    [error, fail] = useState(''),
    [loaded, setLoaded] = useState(false)
  const id = p?.id
  const ref = useRef(null)
  const refresh = () => bump((x) => x + 1)
  useEffect(() => {
    if (!id) return
    let live = true
    getHub(id)
      .then(async (next) => {
        const community = demo ? [] : await ask(sb.rpc('prime_community_activity')).catch(()=>[])
        if (!live) return
        next.community = Array.isArray(community) ? community : []
        fail('')
        setLoaded(true)
        update(next)
        const arrivals = next.alerts.filter(
          (a) =>
            !a.seen && !ref.current?.has(a.id) && Date.now() - Date.parse(a.created_at) < 120000,
        )
        if (
          ref.current &&
          arrivals.length &&
          data.alertSounds !== false &&
          page !== 'chat' &&
          !document.hidden
        ) {
          const first = arrivals[0],
            u = next.profiles.find((t) => t.id === first.actor)
          notify((u?.name || 'Alguém') + ' ' + labels[first.kind])
          try {
            navigator.vibrate?.(80)
          } catch {}
        }
        ref.current = new Set(next.alerts.map((a) => a.id))
      })
      .catch((e) => {
        if (live) fail(reason(e))
      })
    return () => (live = false)
  }, [id, rev])
  useEffect(() => {
    if (!id) return
    const resume = () => {
      if (!document.hidden) refresh()
    }
    const storage = (e) => {
      if (e.key === 'prime-1.sample') resume()
    }
    window.addEventListener('prime-change', refresh)
    window.addEventListener('prime-social-change', refresh)
    window.addEventListener('storage', storage)
    document.addEventListener('visibilitychange', resume)
    const timer = setInterval(resume, demo ? 20000 : 45000)
    let ch
    if (sb) {
      ch = sb
        .channel('inbox-' + id)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'prime_alerts', filter: 'recipient=eq.' + id },
          refresh,
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'prime_stories' },
          refresh,
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'prime_events' },
          refresh,
        )
        .subscribe()
    }
    return () => {
      clearInterval(timer)
      if (ch) sb.removeChannel(ch)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('storage', storage)
      window.removeEventListener('prime-change', refresh)
      window.removeEventListener('prime-social-change', refresh)
    }
  }, [id])
  const mark = async (list) => {
    const ids = list.filter((a) => !a.seen).map((a) => a.id)
    if (!ids.length) return
    update((v) => ({
      ...v,
      alerts: v.alerts.map((a) => (ids.includes(a.id) ? { ...a, seen: true } : a)),
    }))
    try {
      await seeAlerts(id, ids)
    } catch (e) {
      notify(reason(e))
      refresh()
    }
  }
  const markCommunity = async () => {
    if(demo)return
    try { await ask(sb.rpc('prime_community_activity_seen')); update(v=>({...v,community:(v.community||[]).map(a=>({...a,unread:false}))}));refresh() }
    catch(e){notify(reason(e))}
  }
  const person = (u) => (u === id ? p : db.profiles.find((t) => t.id === u))
  const events = [...db.events, ...routine(data, plans, id)].sort(agendaSort)
  const alerts = db.alerts
  return {
    ...db,
    events,
    alerts,
    refresh,
    mark,
    person,
    stories: db.stories.filter((t) => isLive(t)),
    error,
    loaded,
    markCommunity,
    community: db.community||[],
    unread: alerts.filter((a) => !a.seen).length+(db.community||[]).filter(a=>a.unread).length,
    chats: countUnread(alerts),
    pending: events.filter(
      (e) => e.guest === id && e.status === 'pending' && startOf(e) > Date.now(),
    ).length,
  }
}
export function Count({ n }) {
  return n > 0 ? (
    <span className="count" aria-label={n + (n === 1 ? ' não lida' : ' não lidas')}>
      {n > 99 ? '99+' : n}
    </span>
  ) : null
}
const supported = () =>
  !demo && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window
const pushPref = (id) => localKey(id) + '.push'
export async function disconnectPush(id) {
  if (!supported() || !read(pushPref(id))) return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    await pushCall('disable', sub.toJSON()).catch(() => {})
    await sub.unsubscribe()
  }
  localStorage.removeItem(pushPref(id))
}
export function PushSetting() {
  const { id, notify } = useApp()
  const [key, setKey] = useState(''),
    [enabled, set] = useState(false),
    [busy, wait] = useState(false),
    [availability,setAvailability]=useState('checking')
  useEffect(() => {
    if (!supported()) {setAvailability('unsupported');return}
    let live=true
    fetch('/api/push')
      .then(async res=>({ok:res.ok,body:await res.json()}))
      .then(({ok,body})=>{if(live){setKey(ok&&body.enabled!==false?body.publicKey||'':'');setAvailability(ok&&body.enabled!==false&&body.publicKey?'ready':'disabled')}})
      .catch(()=>live&&setAvailability('unavailable'))
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => set(!!sub && !!read(pushPref(id))))
      .catch(() => {})
    return ()=>{live=false}
  }, [id])
  async function toggle() {
    if (busy) return
    wait(true)
    try {
      if (enabled) {
        await disconnectPush(id)
        set(false)
        return
      }
      if ((await Notification.requestPermission()) !== 'granted')
        return notify('Permissão de notificações não concedida.')
      const reg = await navigator.serviceWorker.ready
      const existing = await reg.pushManager.getSubscription()
      if (existing && !read(pushPref(id))) await existing.unsubscribe()
      const applicationServerKey = Uint8Array.from(
        atob(key.replace(/-/g, '+').replace(/_/g, '/')),
        (s) => s.charCodeAt(0),
      )
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
      await pushCall('enable', sub.toJSON())
      save(pushPref(id), true)
      set(true)
      notify('Notificações ativadas neste aparelho')
    } catch {
      notify('Não foi possível ativar os avisos neste aparelho.')
    } finally {
      wait(false)
    }
  }
  if (!key)
    return (
      <small>
        {demo
          ? 'Nesta demonstração, os avisos aparecem dentro do app.'
          : availability==='checking'?'Verificando notificações do aparelho…':availability==='unsupported'?'Notificações do aparelho não são compatíveis com este navegador. Você continua recebendo avisos dentro do PRIME.':availability==='disabled'?'Notificações do aparelho ainda não estão ativadas pelo PRIME. Os avisos dentro do app continuam disponíveis.':'Não foi possível verificar as notificações do aparelho. Os avisos dentro do app continuam disponíveis.'}
      </small>
    )
  return (
    <button className="secondary" disabled={busy} onClick={toggle}>
      {enabled ? <BellOff /> : <BellRing />}
      {enabled ? 'Desativar avisos neste aparelho' : 'Receber avisos neste aparelho'}
    </button>
  )
}
export function Alerts() {
  const { hub, go, data, patch } = useApp()
  const [filter, set] = useState('all')
  const socialKinds = ['like','comment','invite','friend','follow','follow_request','follow_accepted']
  const list = hub.alerts.filter(
    (x) =>
      filter === 'all' ||
      (filter === 'unread' && !x.seen) ||
      (filter === 'social' && socialKinds.includes(x.kind)) ||
      (filter === 'calendar' && ['meeting', 'accepted', 'declined', 'cancelled'].includes(x.kind)),
  )
  const community=(hub.community||[]).filter(a=>filter==='all'||(filter==='unread'&&a.unread))
  function open(x) {
    hub.mark([x])
    if (x.kind === 'message') go('chat', { peerID: x.actor })
    else if (['invite', 'friend', 'follow_request'].includes(x.kind)) go('people')
    else if (['follow','follow_accepted'].includes(x.kind)) go('socialprofile',{profileID:x.actor})
    else if (['like', 'comment'].includes(x.kind)) go('social', { postID: x.subject })
    else go('agenda', { selected: x.subject })
  }
  return (
    <div className="slim stack">
      <Head
        title="Notificações"
        back
        kicker={hub.unread ? hub.unread + ' por ler' : 'Em dia'}
        action={<Icon icon={RefreshCw} label="Atualizar" onClick={hub.refresh} />}
      />
      <Segments
        value={filter}
        onChange={set}
        options={[
          ['all', 'Todas'],
          ['unread', 'Não lidas'],
          ['social', 'Social'],
          ['calendar', 'Treinos'],
        ]}
      />
      <button className="link" disabled={!hub.unread} onClick={() => {hub.mark(hub.alerts);hub.markCommunity()}}>
        <CheckCheck />
        Marcar todas como lidas
      </button>
      {hub.error && <p>{hub.error}</p>}
      {!!community.length&&<div className="card rows">{community.map(a=><button key={a.id} className={'notice row left '+(a.unread?'new':'')} onClick={()=>{hub.markCommunity();go('protected')}}><div className="communityMember"><Heart/></div><span className="grow"><b>{a.supports} {a.supports===1?'apoio':'apoios'}</b> na sua conquista.<small>{a.day.split('-').reverse().join('/')}</small></span>{a.unread&&<i className="dot lime"/>}<ChevronRight size={18}/></button>)}</div>}
      {!!list.length && (
        <div className="card rows">
          {list.map((x) => {
            const person = hub.person(x.actor),
              G =
                x.kind === 'message'
                  ? MessagesSquare
                  : x.kind === 'like'
                    ? Heart
                    : x.kind === 'comment'
                      ? MessageCircle
                      : ['invite', 'friend','follow','follow_request','follow_accepted'].includes(x.kind)
                        ? UserPlus
                        : CalendarClock
            const e = hub.events.find((t) => t.id === x.subject)
            return (
              <button
                className={'notice row left ' + (!x.seen ? 'new' : '')}
                key={x.id}
                onClick={() => open(x)}
              >
                <div className="relative">
                  <Avatar p={person} size={48} />
                  <i>
                    <G />
                  </i>
                </div>
                <span className="grow">
                  <b>{person?.name || 'Um membro'}</b> {labels[x.kind]}.
                  {e && (
                    <small>
                      {e.title} · {dateLabel(e.starts_at)} às {localTime(e.starts_at)}
                    </small>
                  )}
                  <small>
                    {dateLabel(x.created_at)} · {localTime(x.created_at)}
                  </small>
                </span>
                {!x.seen && <i className="dot lime" />}
                <ChevronRight size={18} />
              </button>
            )
          })}
        </div>
      )}
      {!list.length && !community.length && (
        <Empty icon={Bell}>{hub.loaded ? 'Nenhum aviso por aqui.' : 'Atualizando…'}</Empty>
      )}
      <div className="card stack">
        <h3>Preferências</h3>
        <Toggle
          label="Avisar no app"
          value={data.alertSounds !== false}
          onChange={(alertSounds) => patch({ alertSounds })}
          sub="Mostra um aviso e vibra se o aparelho permitir. Os contadores continuam ativos."
        />
        <PushSetting />
      </div>
    </div>
  )
}

