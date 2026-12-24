import { migrate } from './sync.js'
import { enrich, localHub, localWrite, prune, isLive } from './circle.js'
import { createClient } from '@supabase/supabase-js'
import { begin, cleanPlan, presets, defaults, uid, dateAt, dayIndex, norm } from './core.js'

const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const demo = import.meta.env.MODE === 'review' || (import.meta.env.DEV && !url && !key)
export const sb = demo || !url || !key ? null : createClient(url, key)
export const read = (key, fallback = null) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
export const save = (key, value) => localStorage.setItem(key, JSON.stringify(value))
export const localKey = (id) => 'prime-1.' + (demo ? 'review' : url) + '.' + id
const socialKey = 'prime-1.sample'
const iso = (m) => new Date(Date.now() - m * 60000).toISOString()
function seed() {
  if (!demo) throw Error('Amostras indisponíveis nesta versão.')
  const profiles = [
    ['alex', 'Alex Dias', 'alexdias', 'Um treino de cada vez.', 'Arena Centro', 'Campinas'],
    ['lia', 'Lia Martins', 'lia.m', 'Apaixonada por esportes.', 'Arena Centro', 'Campinas'],
    ['dan', 'Dani Alves', 'danialves', 'De volta aos treinos!', 'Estação Fitness', 'Curitiba'],
    ['gui', 'Guilherme Lima', 'guilima', 'Treino de força e corrida.', 'Arena Centro', 'Campinas'],
    ['lu', 'Luísa Rocha', 'lurocha', 'Movimento todos os dias.', 'Clube Norte', 'Recife'],
  ].map(([id, name, handle, bio, gym, city]) => ({
    id,
    name,
    handle: handle.replace('.', '_'),
    bio,
    gym,
    city,
    listed: true,
    photo: '',
  }))
  return {
    profiles,
    blocks: [],
    reports: [],
    links: [
      { id: 'l1', sender: 'alex', recipient: 'lia', accepted: true },
      { id: 'l2', sender: 'dan', recipient: 'alex', accepted: true },
      { id: 'l3', sender: 'gui', recipient: 'alex', accepted: false },
    ],
    posts: [
      {
        id: 'p1',
        author: 'lia',
        body: 'Hoje tive pouco tempo e fiz essa sequência em casa. Salva a ficha pra testar também!',
        audience: 'members',
        created_at: iso(22),
        shared: cleanPlan(presets[7]),
      },
      {
        id: 'p2',
        author: 'dan',
        body: 'Consegui completar as três séries de remada com a mesma carga pela primeira vez. Agora é manter a constância!',
        audience: 'friends',
        created_at: iso(85),
      },
      {
        id: 'p3',
        author: 'lu',
        body: 'Alguém mais organiza os treinos da semana no domingo? Deixo a ficha pronta e só aperto iniciar.',
        audience: 'members',
        created_at: iso(345),
      },
    ],
    likes: [
      { post_id: 'p1', author: 'dan' },
      { post_id: 'p2', author: 'lia' },
    ],
    comments: [
      {
        id: 'c1',
        post_id: 'p1',
        author: 'alex',
        body: 'Já salvei pra fazer no fim de semana!',
        created_at: iso(14),
      },
    ],
    messages: [
      {
        id: 'm1',
        sender: 'lia',
        recipient: 'alex',
        body: 'Você viu a ficha de abdômen que postei?',
        created_at: iso(10),
      },
    ],
  }
}
export function sample() {
  if (!demo) throw Error('Amostras indisponíveis nesta versão.')
  let db = read(socialKey)
  if (!db?.stories) {
    db = enrich(db || seed())
    save(socialKey, db)
  }
  return prune(db)
}
export function resetSample() {
  for (const p of sample().profiles) localStorage.removeItem(localKey(p.id))
  localStorage.removeItem(socialKey)
  localStorage.removeItem('prime.demo.user')
  location.reload()
}
function demoData(id, p) {
  let data = defaults()
  if (id === 'alex') {
    for (let k = 0; k < 37; k++) {
      const d = dateAt(-k - 1),
        weekday = dayIndex(d)
      if (weekday >= 5 || [11, 18, 31].includes(k)) continue
      const h = begin(presets[weekday], +new Date(d.setHours(9, 0, 0, 0)))
      h.end = h.start + (39 + ((k * 7) % 14)) * 60000
      h.items.forEach((x, i) =>
        x.sets.forEach((s, j) =>
          Object.assign(s, {
            weight: x.body
              ? 0
              : [10, 12, 20, 7, 20, 10, 5, 8][i] + Math.floor((36 - k) / 9) * 2 + j,
            reps: s.min,
            done: true,
          }),
        ),
      )
      data.history.push(h)
    }
    data.favorites = [
      'Supino inclinado com halter',
      'Leg press horizontal',
      'Puxada frente pronada',
    ]
    data.plans = [{ ...cleanPlan(presets[7]), id: 'sample-core' }]
  }
  return { ...data, gym: p?.gym || '', city: p?.city || '', shareGym: !!p?.gym }
}
export const ask = async (query) => {
  const { data, error } = await query
  if (error) throw error
  return data
}
export const table = (name) => sb.from('prime_' + name)
export function reason(e) {
  const msg = e?.message || ''
  const code=e?.code
  if (['otp_expired','flow_state_expired','bad_code_verifier','refresh_token_not_found'].includes(code)||/expired|invalid otp/i.test(msg))return 'O link expirou ou já foi usado. Solicite um novo e-mail.'
  if (code==='email_not_confirmed')return 'Confirme seu e-mail antes de entrar.'
  if (code==='invalid_credentials')return 'E-mail ou senha incorretos.'
  if (code==='weak_password')return 'Escolha uma senha que cumpra os requisitos de segurança.'
  if (['over_email_send_rate_limit','over_request_rate_limit','over_sms_send_rate_limit'].includes(code))return 'Muitas tentativas. Aguarde antes de tentar novamente.'
  if (typeof navigator!=='undefined'&&navigator.onLine===false)return 'Você está sem conexão. Verifique a internet e tente novamente.'
  if (msg === 'plan_size') return 'A ficha ficou grande demais. Crie uma cópia menor.'
  if (msg === 'friend') return 'Para isso vocês precisam ser amigos.'
  if (e?.code === '23505')
    return 'Já existe um registro igual. Confira o usuário ou atualize a página.'
  if (e?.code === '42501')
    return 'Você não tem acesso a essa ação. Atualize e confira sua conexão com a pessoa.'
  if (msg.includes('prime_rate_limit') || e?.status === 429)
    return 'Muitas tentativas. Aguarde um minuto e tente de novo.'
  if (msg.includes('Invalid login')) return 'E-mail ou senha incorretos.'
  if (msg.includes('Email not confirmed')) return 'Confirme seu e-mail antes de entrar.'
  if (msg.includes('Password') || msg.includes('password'))
    return 'Verifique a senha. Use pelo menos 8 caracteres e uma senha diferente da anterior.'
  if (msg.includes('registered')) return 'Esse e-mail já está cadastrado.'
  if (e?.name === 'QuotaExceededError')
    return 'Armazenamento cheio. Exporte uma cópia antes de liberar espaço.'
  if (e?.name === 'SecurityError') return 'Ative o armazenamento do navegador para usar o PRIME.'
  return 'Não foi possível concluir. Confira a conexão e tente novamente.'
}
export async function loadAccount(id) {
  if (demo) {
    const p = sample().profiles.find((a) => a.id === id)
    return { p, rev: 0, data: migrate(read(localKey(id))?.data || demoData(id, p)) }
  }
  const cache = read(localKey(id))
  try {
    const [p, v] = await Promise.all(
      ['profiles', 'vault'].map((name) => ask(table(name).select('*').eq('id', id).maybeSingle())),
    )
    if (cache?.dirty) return { ...cache, data: migrate(cache.data), p, conflict: false }
    const a = { p, data: migrate({ ...defaults(), ...v?.payload }), rev: v?.rev || 0 }
    save(localKey(id), a)
    return a
  } catch (e) {
    if (cache?.p && (!navigator.onLine || /fetch|network/i.test(e.message)))
      return { ...cache, data: migrate(cache.data), offline: true }
    throw e
  }
}
export async function pushVault(id, rev, payload) {
  if ((await sb.auth.getSession()).data.session?.user.id !== id) throw Error('session')
  const q = table('vault')
  try {
    const v = await ask(
      (rev ? q.update({ payload }).eq('id', id).eq('rev', rev) : q.insert({ payload }))
        .select('rev')
        .maybeSingle(),
    )
    return v?.rev || 0
  } catch (e) {
    if (e.code === '23505') return 0
    throw e
  }
}
export async function profileWrite(id, exists, fields) {
  if (demo) {
    const db = sample()
    if (db.profiles.some((x) => x.id !== id && x.handle === fields.handle)) throw { code: '23505' }
    const p = { ...fields, id }
    db.profiles = db.profiles.filter((x) => x.id !== id).concat(p)
    save(socialKey, db)
    return p
  }
  const q = table('profiles')
  return ask((exists ? q.update(fields).eq('id', id) : q.insert(fields)).select('*').single())
}
export async function erase(id) {
  if (!demo) {
    for (const name of ['prime-media','prime-private-media']) {
      const bucket = sb.storage.from(name)
      for (;;) {
        const paths = await ask(bucket.list(id, { limit: 100 }))
        if (!paths.length) break
        const removed = await ask(bucket.remove(paths.map((f) => id + '/' + f.name)))
        if (!removed?.length) throw Error('storage')
      }
    }
    return ask(sb.rpc('prime_remove_account'))
  }
  const db = sample()
  for (const k in db)
    db[k] = db[k].filter(
      (a) =>
        ![a.author, a.owner, a.id, a.target, a.recipient, a.sender, a.guest, a.actor].includes(id),
    )
  for (let k of ['likes', 'comments'])
    db[k] = db[k].filter((a) => db.posts.some((p) => p.id === a.post_id))
  save(socialKey, db)
}
export async function mutate(user, tableName, op, fields, where = {}) {
  let result
  if (!demo) {
    let key
    if (op === 'add' && ['posts', 'stories'].includes(tableName) && fields.image) {
      key = user + '/' + (tableName === 'posts' ? 'post' : 'story') + '-' + uid() + '.jpg'
      const image = fields.image
      fields = { ...fields, media: key }
      delete fields.image
      const bytes = Uint8Array.from(atob(image.split(',')[1]), (ch) => ch.charCodeAt(0))
      await ask(
        sb.storage
          .from('prime-media')
          .upload(key, bytes, { contentType: 'image/jpeg', cacheControl: '0' }),
      )
    } else if (tableName === 'posts' && fields?.image === '') {
      fields = { ...fields }
      delete fields.image
    }
    const t = table(tableName)
    let old = null
    if (op === 'del' && ['posts', 'stories'].includes(tableName))
      old = await ask(t.select('media').match(where).maybeSingle())

    const q =
      op === 'add'
        ? t.insert(fields)
        : op === 'del'
          ? t.delete().match(where)
          : t.update(fields).match(where)
    try {
      result = await ask(tableName === 'events' && op !== 'del' ? q.select().single() : q)
    } catch (error) {
      if (key) await sb.storage.from('prime-media').remove([key]).catch(() => {})
      throw error
    }
    if (old?.media?.startsWith(user + '/')) await sb.storage.from('prime-media').remove([old.media])
    if (op !== 'del' && ['messages', 'links', 'events'].includes(tableName))
      pushCall('notify').catch(() => {})
  } else {
    const db = sample()
    result = localWrite(db, user, tableName, op, fields, where)
    save(socialKey, db)
  }
  window.dispatchEvent(new Event('prime-change'))
  return result
}
export async function pushCall(op, subscription) {
  if (!sb) throw Error('preview')
  const token = (await sb.auth.getSession()).data.session?.access_token
  if (!token) throw Error('session')
  const res = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ op, subscription }),
    keepalive: true,
  })
  if (!res.ok) throw Error('push')
  return res.json()
}
export async function seeAlerts(id, ids) {
  if (!ids.length) return
  if (demo) {
    const db = sample()
    for (const a of db.alerts) if (a.recipient === id && ids.includes(a.id)) a.seen = true
    save(socialKey, db)
  } else {
    for (let i = 0; i < ids.length; i += 80)
      await ask(
        table('alerts')
          .update({ seen: true })
          .eq('recipient', id)
          .in('id', ids.slice(i, i + 80)),
      )
  }
}
export async function getHub(id) {
  if (demo) return localHub(sample(), id)
  const [permissions, mutes, links, alerts, stories, events] = await Promise.all([
    ask(table('rights').select('*').maybeSingle()),
    ask(table('mutes').select('target')),
    ask(table('links').select('*')),
    ask(table('alerts').select('*').order('created_at', { ascending: false }).limit(250)),
    ask(
      table('stories')
        .select('id,author,created_at,theme')
        .order('created_at', { ascending: false })
        .limit(150),
    ),
    ask(
      table('events')
        .select('*')
        .gte('starts_at', new Date(Date.now() - 31 * 86400000).toISOString())
        .order('starts_at')
        .limit(500),
    ),
  ])
  const ids = [
    ...new Set([
      id,
      ...links.map((l) => peer(l, id)),
      ...alerts.map((a) => a.actor),
      ...stories.map((s) => s.author),
    ]),
  ]
  const profiles = []
  for (let i = 0; i < ids.length; i += 80)
    profiles.push(
      ...(await ask(
        table('profiles')
          .select('*')
          .in('id', ids.slice(i, i + 80)),
      )),
    )
  return {
    permissions,
    mutes,
    profiles,
    links,
    alerts,
    stories,
    events,
    peers: profiles.filter((u) => links.some((l) => l.accepted && peer(l, id) === u.id)),
  }
}
export async function storyByID(id, viewer) {
  const item = demo
    ? localHub(sample(), viewer).stories.find((s) => s.id === id)
    : await ask(table('stories').select('*').eq('id', id).maybeSingle())
  if (!item || !isLive(item)) throw Error('expired')
  if (!demo && item.media)
    item.image = await photoURL(
      item.media,
      Math.max(
        1,
        Math.min(90, Math.floor((Date.parse(item.created_at) + 86400000 - Date.now()) / 1000)),
      ),
    )
  return item
}
export async function photoURL(path, seconds = 120) {
  const x = await ask(sb.storage.from('prime-media').createSignedUrl(path, seconds))
  return x.signedUrl
}
export async function receive(id, rows, read = false) {
  if (demo) return
  const ids = rows
    .filter((t) => t.recipient === id && !(read ? t.read_at : t.delivered_at))
    .map((t) => t.id)
  const field = read ? 'read_at' : 'delivered_at'
  for (let i = 0; i < ids.length; i += 60)
    await ask(
      table('messages')
        .update({ [field]: new Date().toISOString() })
        .in('id', ids.slice(i, i + 60))
        .eq('recipient', id)
        .is(field, null),
    )
}

export const peer = (link, id) => (link.sender === id ? link.recipient : link.sender)
export async function network(id, tab, search = '', chat = '', limit = 20, postID = '') {
  const key = norm(search).replace(/^@/, '')
  const isFeed = tab === 'feed',
    messages = tab === 'chat',
    directory = tab === 'people'
  if (demo) {
    const db = sample()
    const owns = (x) => [x.sender, x.recipient].includes(id)
    const allowed = (u) =>
      !db.blocks.some((x) => [x.owner, x.target].includes(id) && [x.owner, x.target].includes(u))
    const links = db.links.filter(owns)
    const friend = (u) => links.some((x) => x.accepted && peer(x, id) === u)
    const visible = (u) => allowed(u) && db.profiles.some((x) => x.id === u && x.listed)
    const posts = db.posts
      .filter(
        (x) =>
          x.author === id || friend(x.author) || (x.audience === 'members' && visible(x.author)),
      )
      .filter((x) => !postID || x.id === postID)
      .slice(0, limit)
    const profiles = db.profiles.filter(
      (x) => x.id === id || visible(x.id) || links.some((l) => peer(l, id) === x.id),
    )
    return {
      profiles,
      people: profiles.filter(
        (x) => x.id !== id && norm([x.name, x.handle, x.city, x.gym].join(' ')).includes(key),
      ),
      links,
      blocks: db.blocks.filter((x) => x.owner === id),
      posts,
      likes: db.likes.filter((x) => allowed(x.author)),
      comments: db.comments.filter((x) => allowed(x.author)),
      messages: db.messages
        .filter((x) => owns(x) && friend(peer(x, id)) && (!chat || peer(x, id) === chat))
        .slice(0, limit * 3),
    }
  }
  const q = (n) => table(n).select('*')
  const word = search
    .trim()
    .replace(/^@/, '')
    .replace(/[^\p{L}\p{N}_ ]/gu, '')
    .slice(0, 50)
  const filter = '*' + word + '*'
  const [links, blocks, posts, people, msg] = await Promise.all([
    ask(q('links')),
    ask(q('blocks')),
    isFeed
      ? ask(
          (postID ? q('posts').eq('id', postID) : q('posts'))
            .order('created_at', { ascending: false })
            .limit(limit),
        )
      : [],
    directory
      ? ask(
          q('profiles')
            .neq('id', id)
            .or(['handle', 'name', 'gym', 'city'].map((f) => f + '.ilike.' + filter).join(','))
            .limit(60),
        )
      : [],
    messages
      ? ask(
          (chat ? q('messages').or('sender.eq.' + chat + ',recipient.eq.' + chat) : q('messages'))
            .order('created_at', { ascending: false })
            .limit(limit * 3),
        )
      : [],
  ])
  if (messages) receive(id, msg).catch(() => {})
  if (posts.length)
    await Promise.all(
      posts
        .filter((p) => p.media)
        .map(async (p) => {
          try {
            p.image = await photoURL(p.media)
          } catch {
            p.unavailable = true
          }
        }),
    )
  const ids = posts.map((p) => p.id)
  const [likes, comments] = ids.length
    ? await Promise.all([
        ask(q('likes').in('post_id', ids)),
        ask(q('comments').in('post_id', ids).order('created_at', { ascending: false })),
      ])
    : [[], []]
  const users = [
    ...new Set([
      id,
      ...links.map((l) => peer(l, id)),
      ...posts.map((p) => p.author),
      ...comments.map((x) => x.author),
    ]),
  ]
  let profiles = []
  for (let j = 0; j < users.length; j += 80)
    profiles.push(...(await ask(q('profiles').in('id', users.slice(j, j + 80)))))
  return {
    profiles: [...profiles, ...people],
    people,
    links,
    blocks,
    posts,
    likes,
    comments,
    messages: msg,
  }
}

export async function remoteCopy(id) {
  const v = await ask(table('vault').select('*').eq('id', id).single())
  return { data: migrate({ ...defaults(), ...v.payload }), rev: v.rev }
}

