import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const files = [
  '/',
  '/app.webmanifest',
  '/prime.svg',
  '/icon-192.png',
  '/icon-512.png',
  ...readdirSync('dist')
    .filter((s) => s.endsWith('.woff'))
    .map((s) => '/' + s),
  ...readdirSync('dist/assets').map((s) => '/assets/' + s),
]
const version = createHash('sha256')
for (const path of files.filter((p) => p.endsWith('.js'))) {
  const js = readFileSync('dist' + path, 'utf8')
  if (
    /Alex Dias|Lia Martins|sb_secret_[a-zA-Z0-9_-]{12,}|VAPID_PRIVATE_KEY|PRIME_SUPABASE_SECRET/.test(
      js,
    )
  )
    throw Error('Confira o bundle antes de publicar.')
}
for (const f of files) version.update(readFileSync('dist' + (f === '/' ? '/index.html' : f)))
// Apenas arquivos públicos do próprio aplicativo entram no cache.
function worker(version, staticPaths) {
  const name = 'prime-app-' + version
  self.addEventListener('message', (event) => {
    if (event.data === 'prime-upgrade') event.waitUntil(self.skipWaiting())
  })
  self.addEventListener('push', (event) => {
    let chat = false
    try {
      chat = !!event.data?.json().chat
    } catch {}
    event.waitUntil(
      self.registration.showNotification('PRIME', {
        body: chat ? 'Você recebeu uma nova mensagem.' : 'Há um novo aviso para você.',
        tag: chat ? 'prime-chat' : 'prime-alert',
        icon: '/icon-192.png',
        data: { page: chat ? 'chat' : 'alerts' },
      }),
    )
  })
  self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const page = event.notification.data?.page === 'chat' ? 'chat' : 'alerts'
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
        const tab = list.find((c) => new URL(c.url).origin === self.location.origin)
        if (tab) {
          tab.postMessage({ type: 'prime-open', page })
          return tab.focus()
        }
        return self.clients.openWindow('/#' + page)
      }),
    )
  })
  self.addEventListener('install', (event) =>
    event.waitUntil(caches.open(name).then((cache) => cache.addAll(staticPaths))),
  )
  self.addEventListener('activate', (event) =>
    event.waitUntil(
      caches
        .keys()
        .then((old) =>
          Promise.all(
            old
              .filter((k) => k.startsWith('prime-app-') && k !== name)
              .map((k) => caches.delete(k)),
          ),
        )
        .then(() => self.clients.claim()),
    ),
  )
  self.addEventListener('fetch', (event) => {
    const req = event.request,
      u = new URL(req.url)
    if (
      req.method !== 'GET' ||
      u.origin !== self.location.origin ||
      !staticPaths.includes(u.pathname) && !(req.mode==='navigate' && ['/app','/conheca','/entrar','/cadastro'].includes(u.pathname))
    )
      return
    const range = req.headers?.get('range')
    if (range && u.pathname.startsWith('/audio/')) {
      event.respondWith(caches.match(u.pathname).then(async hit => {
        if (!hit) return fetch(req)
        const m = /^bytes=(\d*)-(\d*)$/.exec(range)
        if (!m || (!m[1] && !m[2])) return fetch(req)
        const bytes = await hit.arrayBuffer(), len = bytes.byteLength
        const start = m[1] ? Number(m[1]) : Math.max(0, len - Number(m[2]))
        const end = m[1] ? Math.min(len - 1, m[2] ? Number(m[2]) : len - 1) : len - 1
        if (start >= len || end < start) return new Response(null, {status:416,headers:{'Content-Range':'bytes */'+len}})
        return new Response(bytes.slice(start,end+1), {status:206,headers:{
          'Content-Type':hit.headers.get('content-type') || 'audio/mpeg',
          'Content-Range':'bytes '+start+'-'+end+'/'+len,
          'Content-Length':String(end-start+1), 'Accept-Ranges':'bytes'
        }})
      }))
      return
    }
    if (req.mode === 'navigate') {
      event.respondWith(fetch(req).catch(() => caches.match('/')))
    } else event.respondWith(caches.match(req).then((hit) => hit || fetch(req)))
  })
}
writeFileSync(
  'dist/sw.js',
  '(' +
    worker.toString() +
    ')("' +
    version.digest('hex').slice(0, 14) +
    '",' +
    JSON.stringify(files) +
    ')',
)
