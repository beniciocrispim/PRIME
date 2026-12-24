import { strict as assert } from 'node:assert'
import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { validateRelease } from '../tools/release.mjs'
test('Manifesto instalável, ícones, versões e produção bloqueada até validação', () => {
  const file = JSON.parse(readFileSync('public/app.webmanifest'))
  assert.equal(file.display, 'standalone')
  for (const icon of file.icons) {
    const png = readFileSync('public' + icon.src)
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes)
  }
  assert.throws(() => validateRelease({}))
  const config = JSON.parse(readFileSync('prime-public.json'))
  assert.doesNotThrow(() => validateRelease({ VITE_SUPABASE_URL: config.url, VITE_RELEASE_SCOPE: 'training' }))
  assert.throws(() => validateRelease({ VITE_SUPABASE_URL: config.url, VITE_RELEASE_SCOPE: 'training', VITE_CONTENT_REVIEWED: 'yes' }))
  const scripts = readdirSync('supabase/migrations').sort()
  assert.equal(new Set(scripts.map((s) => s.slice(0, 3))).size, scripts.length)
  for (const sql of scripts)
    assert.doesNotMatch(readFileSync('supabase/migrations/' + sql, 'utf8'), /\b(?:truncate|drop\s+(?:table|schema|database|column|owned|view|materialized\s+view|type))\b/i)
})
test('Worker de atualização ignora APIs, mídia privada e pedidos POST', async () => {
  const code = readFileSync('tools/cache.mjs', 'utf8')
  const events = {},
    origin = 'https://prime.invalid',
    self = {
      location: { origin },
      addEventListener: (k, f) => (events[k] = f),
      skipWaiting: async () => {
        self.approved = true
      },
    }
  const saved = []
  const caches = {
    open: async () => ({ addAll: async (files) => saved.push(...files) }),
    match: async (path) => 'cache ' + path,
  }
  const worker = code.slice(code.indexOf('function worker('), code.lastIndexOf('writeFileSync('))
  runInNewContext(worker + ";worker('123',['/','/assets/app.js'])", {
    self,
    caches,
    URL,
    fetch: async () => {
      throw Error('offline')
    },
  })
  let request
  await events.install({
    waitUntil: async (x) => {
      request = x
    },
  })
  await request
  assert.deepEqual(saved, ['/', '/assets/app.js'])
  for (const [url, method] of [
    [origin + '/api/push', 'GET'],
    [origin + '/', 'POST'],
    ['https://example.supabase.co/storage/v1/object/sign/private', 'GET'],
  ]) {
    let used = false
    events.fetch({
      request: { url, method },
      respondWith: () => {
        used = true
      },
    })
    assert.equal(used, false)
  }
  events.fetch({
    request: { url: origin + '/', method: 'GET', mode: 'navigate' },
    respondWith: (x) => {
      request = x
    },
  })
  assert.equal(await request, 'cache /')
  assert.ok(!self.approved)
  events.message({
    data: 'prime-upgrade',
    waitUntil: (x) => {
      request = x
    },
  })
  await request
  assert.ok(self.approved)
})
