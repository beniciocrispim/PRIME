// Preview only. No public links. Each read uses the viewer's live RLS permissions.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { validate } from './validate.js'
const url = Deno.env.get('SUPABASE_URL')!
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const bucket = db.storage.from('prime-journal')
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
}
const reply = (status: number, code: string) => Response.json({ code }, { status, headers })
async function sweep() {
  const cutoff = new Date(Date.now() - 3600000).toISOString(),
    expired = new Date(Date.now() - 86400000).toISOString()
  const { data } = await db
    .from('prime_journal')
    .select('id')
    .or(
      'and(state.eq.pending,created_at.lt.' +
        cutoff +
        '),and(kind.eq.story,created_at.lt.' +
        expired +
        ')',
    )
    .limit(20)
  if (data?.length)
    await db
      .from('prime_journal')
      .delete()
      .in(
        'id',
        data.map((x) => x.id),
      )
      .or('state.eq.pending,and(kind.eq.story,created_at.lt.' + expired + ')')
  const { data: jobs } = await db.from('prime_journal_cleanup').select('id').limit(20)
  if (!jobs?.length) return
  const ids = jobs.map((j) => j.id)
  const { error } = await bucket.remove(ids)
  if (!error) await db.from('prime_journal_cleanup').delete().in('id', ids)
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  try {
    const auth = req.headers.get('authorization') || ''
    if (!auth.startsWith('Bearer ')) return reply(401, 'login')
    const {
      data: { user },
      error,
    } = await db.auth.getUser(auth.slice(7))
    if (error || !user || user.is_anonymous) return reply(401, 'login')
    const peer = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const id = new URL(req.url).searchParams.get('id') || ''
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id))
      return reply(400, 'id')
    const visible = async () => {
      const { data } = await peer.from('prime_journal').select('id').eq('id', id).maybeSingle()
      return !!data
    }
    if (req.method === 'GET') {
      if (!(await visible())) return reply(404, 'missing')
      const { data, error } = await bucket.download(id)
      if (error || !data || !(await visible())) return reply(404, 'missing')
      return new Response(data, {
        headers: { ...headers, 'Content-Type': 'application/octet-stream' },
      })
    }
    if (req.method === 'DELETE') {
      const { error } = await db.from('prime_journal').delete().eq('id', id).eq('owner', user.id)
      if (error) return reply(503, 'retry')
      await sweep()
      return reply(200, 'removed')
    }
    if (req.method !== 'POST') return reply(405, 'method')
    const size = Number(req.headers.get('content-length'))
    if (!(size > 0 && size <= 16777216)) return reply(413, 'size')
    const bytes = await req.arrayBuffer()
    if (bytes.byteLength !== size) return reply(400, 'size')
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join('')
    const { data: prev } = await db
      .from('prime_journal')
      .select('state,digest')
      .eq('id', id)
      .eq('owner', user.id)
      .maybeSingle()
    if (prev)
      return prev.digest === digest && prev.state === 'ready'
        ? reply(200, 'ready')
        : reply(409, 'conflict')
    await sweep()
    let kind
    try {
      kind = await validate(bytes)
    } catch {
      return reply(422, 'media')
    }
    // Shared video stays disabled until metadata removal and moderation are verified.
    const { error: start } = await db
      .from('prime_journal')
      .insert({ id, kind, owner: user.id, bytes: size, digest, audience: 'private' })
    if (start)
      return reply(start.message.includes('journal_limit') ? 429 : 409, 'limit_or_conflict')
    const { error: upload } = await bucket.upload(id, bytes, {
      contentType: 'application/octet-stream',
      upsert: false,
      cacheControl: '0',
    })
    if (upload) {
      await db.from('prime_journal').delete().eq('id', id).eq('state', 'pending')
      return reply(503, 'retry')
    }
    const { data: ready } = await db
      .from('prime_journal')
      .update({ state: 'ready' })
      .eq('id', id)
      .eq('owner', user.id)
      .eq('state', 'pending')
      .select('id')
      .maybeSingle()
    if (!ready) return reply(503, 'retry')
    return reply(201, 'ready')
  } catch {
    return reply(503, 'retry')
  }
})
