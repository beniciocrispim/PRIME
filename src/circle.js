import { rotation } from './rotation.js'
import { cleanPlan, presets, dayIndex, dateAt, keyDay, estimates, uid, pad } from './core.js'
export const dayMs = 86400000
export const isLive = (story, now = Date.now()) => Date.parse(story.created_at) > now - dayMs
export const localTime = (t) =>
  new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const startOf = (e) => Date.parse(e.starts_at)
export const endOf = (e) => startOf(e) + e.minutes * 60000
export const future = (e, now = Date.now()) =>
  endOf(e) > now && !['declined', 'cancelled'].includes(e.status)
export const agendaSort = (a, b) => startOf(a) - startOf(b)
export const collision = (events, draft) =>
  events.find(
    (e) => e.id !== draft.id && future(e) && startOf(e) < endOf(draft) && startOf(draft) < endOf(e),
  )
export function routine(data, plans, owner, from = new Date(), days = 28) {
  if (rotation(data)) return []
  const events = []
  for (let i = 0; i < days; i++) {
    const date = dateAt(i, from),
      idx = dayIndex(date),
      time = data.times?.[idx]
    const plan = plans.find((t) => t.id === data.week[idx])
    if (!time || !plan) continue
    const stamp = keyDay(date)
    const exception=data.routineExceptions?.[stamp]
    if(exception?.cancelled)continue
    const selectedTime=exception?.time||time
    if(!/^\d{2}:\d{2}$/.test(selectedTime)||!Number.isFinite(Date.parse(stamp+'T'+selectedTime)))continue
    const entry = {
      id: 'routine-' + stamp,
      author: owner,
      guest: null,
      starts_at: new Date(stamp + 'T' + selectedTime).toISOString(),
      minutes: Math.min(360, estimates(plan)),
      title: plan.name,
      plan,
      place: '',
      status: 'routine',
    }
    events.push(entry)
  }
  return events
}
export const packed = (p) => {
  if (!p) return null
  const v = cleanPlan(p)
  if (!v || new Blob([JSON.stringify(v)]).size > 29000) throw Error('plan_size')
  return v
}
const escapeIcs = (text) =>
  String(text || '')
    .replaceAll('\\', '\\\\')
    .replace(/[\n\r]+/g, '\\n')
    .replace(/[,;]/g, '\\$&')
const icsTime = (t) => new Date(t).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
function fold(line) {
  let out = '',
    bytes = 0
  for (const c of line) {
    const size = new TextEncoder().encode(c).length
    if (bytes + size > 74) {
      out += '\r\n '
      bytes = 1
    }
    out += c
    bytes += size
  }
  return out
}
export function googleCalendarUrl(e,timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const start=startOf(e),end=endOf(e)
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return ''
  const params=new URLSearchParams({action:'TEMPLATE',text:'PRIME | '+String(e.title||'Treino'),dates:icsTime(start)+'/'+icsTime(end),details:'Treino planejado no PRIME.',location:String(e.place||'')})
  if(timeZone){params.set('stz',timeZone);params.set('etz',timeZone)}
  return 'https://calendar.google.com/calendar/r/eventedit?'+params.toString()
}
export function calendarFile(e) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PRIME//Treinos//PT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + escapeIcs(e.id) + '@prime.local',
    'DTSTAMP:' + icsTime(Date.now()),
    'DTSTART:' + icsTime(e.starts_at),
    'DTEND:' + icsTime(endOf(e)),
    'SUMMARY:PRIME · ' + escapeIcs(e.title),
    'LOCATION:' + escapeIcs(e.place),
    'CLASS:PRIVATE',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Treino em 15 minutos',
    'TRIGGER:-PT15M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
  return lines.map(fold).join('\r\n')
}
export const eventNames = {
  pending: 'Aguardando',
  accepted: 'Confirmado',
  declined: 'Recusado',
  solo: 'Individual',
  cancelled: 'Cancelado',
  routine: 'Toda semana',
}
export const labels = {
  message: 'enviou uma mensagem',
  invite: 'enviou um convite de amizade',
  friend: 'aceitou sua amizade',
  follow: 'começou a seguir você',
  follow_request: 'solicitou seguir você',
  follow_accepted: 'aceitou sua solicitação de seguir',
  like: 'curtiu sua publicação',
  comment: 'comentou na sua publicação',
  meeting: 'te chamou para treinar',
  accepted: 'confirmou o treino',
  declined: 'recusou o treino',
  cancelled: 'cancelou o treino',
}
export const countUnread = (alerts, who) =>
  alerts.filter((a) => !a.seen && a.kind === 'message' && (!who || a.actor === who)).length
export const isPair = (x, a, b) =>
  (x.sender === a && x.recipient === b) || (x.sender === b && x.recipient === a)
export const friends = (db, a, b) => db.links.some((l) => l.accepted && isPair(l, a, b))
const isBlocked = (db, a, b) =>
  db.blocks.some((x) => (x.owner === a && x.target === b) || (x.target === a && x.owner === b))
export function prune(db, now = Date.now()) {
  db.stories = db.stories.filter((x) => isLive(x, now))
  return db
}
export function localHub(db, id) {
  const links = db.links.filter((x) => x.sender === id || x.recipient === id)
  const peers = db.profiles.filter((u) => friends(db, id, u.id))
  return {
    peers,
    links,
    events: db.events.filter(
      (e) =>
        (e.author === id && !e.guest) ||
        (e.author === id && friends(db, id, e.guest)) ||
        (e.guest === id && friends(db, id, e.author)),
    ),
    stories: db.stories.filter(
      (t) =>
        isLive(t) &&
        (t.author === id || (friends(db, id, t.author) && (!t.viewer || id === t.viewer))),
    ),
    alerts: db.alerts.filter(
      (x) =>
        x.recipient === id &&
        !isBlocked(db, id, x.actor) &&
        (['invite', 'comment', 'like'].includes(x.kind) || friends(db, id, x.actor)),
    ),
    profiles: db.profiles.filter(
      (u) =>
        u.id === id ||
        (!isBlocked(db, id, u.id) && (u.listed || links.some((l) => isPair(l, u.id, id)))),
    ),
  }
}
export function enrich(db) {
  if (import.meta.env?.PROD && import.meta.env.MODE !== 'review')
    throw Error('Amostras indisponíveis nesta versão.')
  if (db.stories) return prune(db)
  const at = (m) => new Date(Date.now() - m * 60000).toISOString()
  const next = dateAt(1)
  next.setHours(18, 30, 0, 0)
  const later = dateAt(2)
  later.setHours(8, 0, 0, 0)
  const has = (id) => db.profiles.some((p) => p.id === id)
  db.stories = [
    ['lia', 'Dia de pernas com a melhor companhia!', 1, 35, 1],
    ['dan', 'Meta da semana batida. Quem vem amanhã?', 2, 89, 2],
    ['alex', 'Treino de peito concluído!', 0, 170, 0],
    ['gui', 'Hoje foi dia de voltar.', 3, 320, 3],
  ]
    .filter((t) => has(t[0]))
    .map(([author, body, theme, m, i]) => ({
      author,
      body,
      theme,
      created_at: at(m),
      id: uid(),
      shared: cleanPlan(presets[i]),
      image: '',
    }))
  db.alerts = []
  db.events = has('alex')
    ? [
        {
          id: 'solo',
          title: presets[0].name,
          author: 'alex',
          guest: null,
          minutes: 55,
          plan: cleanPlan(presets[0]),
          place: '',
          status: 'solo',
          starts_at: later.toISOString(),
          created_at: at(150),
        },
      ]
    : []
  for (const l of db.links)
    if (!l.accepted) alertRow(db, l.sender, l.recipient, 'invite', l.id, at(61))
  if (friends(db, 'alex', 'lia')) {
    db.events.push({
      id: 'duo',
      title: 'Treino em dupla',
      author: 'lia',
      guest: 'alex',
      minutes: 60,
      plan: cleanPlan(presets[1]),
      place: 'Arena Centro',
      status: 'pending',
      starts_at: next.toISOString(),
      created_at: at(29),
    })
    alertRow(db, 'lia', 'alex', 'meeting', 'duo', at(29))
  }
  for (const m of [...db.messages].reverse().slice(-50))
    alertRow(db, m.sender, m.recipient, 'message', m.id, m.created_at)
  return db
}
function alertRow(db, actor, recipient, kind, subject, created_at = new Date().toISOString()) {
  if (!recipient || actor === recipient || isBlocked(db, actor, recipient)) return
  if (
    kind === 'like' &&
    db.alerts.some((a) => a.kind === kind && a.actor === actor && a.subject === subject)
  )
    return
  db.alerts.unshift({ id: uid(), actor, recipient, subject, kind, seen: false, created_at })
}
export function localWrite(db, user, table, op, fields, where = {}) {
  const matches = (x) => Object.entries(where || {}).every(([k, v]) => x[k] === v)
  let row
  const rows = db[table]
  if (op === 'del') {
    const removed = rows.filter(matches)
    db[table] = rows.filter((x) => !matches(x))
    db.alerts = db.alerts.filter((a) => !removed.some((r) => r.id === a.subject))
    if (table === 'posts')
      for (let k of ['likes', 'comments']) db[k] = db[k].filter((x) => x.post_id !== where.id)
    if (table === 'links') for (let l of removed) disconnect(db, l.sender, l.recipient)
    return
  }
  if (op === 'add') {
    if (table === 'messages' && !friends(db, user, fields.recipient)) throw Error('friend')
    if (table === 'events' && fields.guest && !friends(db, user, fields.guest))
      throw Error('friend')
    if (table === 'blocks') disconnect(db, user, fields.target)
    const who = ['links', 'messages'].includes(table)
      ? { sender: user, accepted: false }
      : table === 'blocks'
        ? { owner: user }
        : { author: user }
    row = { ...who, ...fields, created_at: new Date().toISOString(), id: uid() }
    if (table === 'events') row.status = row.guest ? 'pending' : 'solo'
    rows.unshift(row)
  } else {
    row = rows.find(matches)
    if (!row) throw Error('missing')
    if (table === 'events') {
      if (row.status === 'cancelled') throw Error('missing')
      if (user === row.guest) {
        if (
          Object.keys(fields).length !== 1 ||
          !['accepted', 'declined'].includes(fields.status) ||
          startOf(row) <= Date.now()
        )
          throw Error('forbidden')
      } else if (user !== row.author || (fields.status && fields.status !== 'cancelled'))
        throw Error('forbidden')
      else if (!fields.status) row.status = row.guest ? 'pending' : 'solo'
    }
    Object.assign(row, fields)
    for (const a of db.alerts) if (a.subject === row.id && a.recipient === user) a.seen = true
  }
  if (table === 'messages') alertRow(db, user, row.recipient, 'message', row.id)
  if (table === 'links')
    alertRow(
      db,
      user,
      row.accepted ? row.sender : row.recipient,
      row.accepted ? 'friend' : 'invite',
      row.id,
    )
  if (table === 'events' && row.guest)
    alertRow(
      db,
      user,
      row.author === user ? row.guest : row.author,
      row.status === 'pending' ? 'meeting' : row.status,
      row.id,
    )
  if (['comments', 'likes'].includes(table))
    alertRow(
      db,
      user,
      db.posts.find((t) => t.id === row.post_id)?.author,
      table === 'likes' ? 'like' : 'comment',
      row.post_id,
    )
  return row
}
function disconnect(db, a, b) {
  db.links = db.links.filter((l) => !isPair(l, a, b))
  db.events = db.events.filter(
    (e) => !((e.author === a && e.guest === b) || (e.guest === a && e.author === b)),
  )
  db.alerts = db.alerts.filter(
    (x) => !((x.actor === a && x.recipient === b) || (x.recipient === a && x.actor === b)),
  )
}


export function parseClock(input) {
  const t=String(input??'').trim()
  // A single field accepts typed 16:30, 1630, 9h37 and 00:00.
  const m=t.match(/^(\d{1,2})\s*[:hH]\s*(\d{1,2})$/)||t.match(/^(\d{1,2})(\d{2})$/)
  if(!m||+m[1]>23||+m[2]>59)return ''
  return pad(+m[1])+':'+pad(+m[2])
}
