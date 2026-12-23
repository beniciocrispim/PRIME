// Teste na nuvem para contas de QA já criadas e verificadas, em projeto isolado.
// Usa a chave pública. Não cria, remove ou modifica contas.
import { createClient } from '@supabase/supabase-js'
import { strict as assert } from 'node:assert'
const env = process.env,
  url = env.VITE_SUPABASE_URL,
  key = env.VITE_SUPABASE_PUBLISHABLE_KEY
if (
  !env.PRIME_QA_REF ||
  url !== 'https://' + env.PRIME_QA_REF + '.supabase.co' ||
  !key?.startsWith('sb_publishable_')
)
  throw Error('Confirme o projeto QA isolado em PRIME_QA_REF')
const clients = []
const read = async (q) => {
  const r = await q
  if (r.error) throw Error('Falha Supabase · ' + (r.error.code || r.error.status || 'conexão'))
  return r.data
}
try {
  for (const role of ['A', 'B', 'C']) {
    const email = env['QA_EMAIL_' + role],
      password = env['QA_PASSWORD_' + role]
    if (!email || !password) throw Error('Falta conta de teste ' + role)
    const client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    })
    const { user, session } = await read(client.auth.signInWithPassword({ email, password }))
    assert.ok(user.email_confirmed_at && session)
    clients.push({ user: user.id, db: (t) => client.from('prime_' + t), client })
  }
  const [a, b, c] = clients
  assert.equal(new Set(clients.map((t) => t.user)).size, 3)
  for (const user of clients) {
    const rights = await read(user.db('rights').select('*').single())
    assert.ok(rights.social_ok && !rights.moderator, 'Use contas adultas de QA sem privilégios')
    const rows = await read(user.db('vault').select('id'))
    assert.ok(rows.every((r) => r.id === user.user))
    for (const table of ['sets', 'sessions', 'members', 'support', 'planning']) {
      const rows = await read(user.db(table).select('*').limit(50))
      if (table !== 'members') assert.ok(rows.every((r) => (r.owner || r.author) === user.user))
    }
  }
  const link = await read(
    a
      .db('links')
      .select('id,accepted')
      .or('sender.eq.' + b.user + ',recipient.eq.' + b.user)
      .eq('accepted', true)
      .single(),
  )
  const msg = await read(
    a
      .db('messages')
      .select('id')
      .eq('recipient', b.user)
      .order('created_at', { ascending: false })
      .limit(1)
      .single(),
  )
  const meeting = await read(a.db('events').select('id').eq('guest', b.user).limit(1).single())
  for (const [table, item] of [
    ['links', link],
    ['messages', msg],
    ['events', meeting],
  ]) {
    const lookup = (u) => read(u.db(table).select('id').eq('id', item.id))
    assert.equal((await lookup(b)).length, 1)
    assert.equal((await lookup(c)).length, 0)
  }
  const photo = await read(
    a
      .db('posts')
      .select('media')
      .eq('audience', 'friends')
      .not('media', 'is', null)
      .limit(1)
      .single(),
  )
  assert.ok(
    (await b.client.storage.from('prime-media').createSignedUrl(photo.media, 15)).data?.signedUrl,
  )
  assert.ok(
    !(await c.client.storage.from('prime-media').createSignedUrl(photo.media, 15)).data?.signedUrl,
  )
  console.log(
    'Leituras de QA aprovadas · 3 contas, perfis, vínculo, conversa, convite, dados privados e foto.',
  )
} finally {
  await Promise.allSettled(clients.map((c) => c.client.auth.signOut({ scope: 'local' })))
}
