// Este módulo roda somente na Vercel. Nenhuma chave privada pertence ao build Vite.
import { createClient } from '@supabase/supabase-js'
import { sendNotification } from 'web-push'
const pushServices = new Set([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  'push.apple.com',
  'push.services.mozilla.com',
  'wns2-par02p2.wns.windows.com',
])
export function supported(s) {
  try {
    const url = new URL(s.endpoint)
    const ok =
      pushServices.has(url.hostname) ||
      url.hostname.endsWith('.notify.windows.com') ||
      url.hostname.endsWith('.push.apple.com')
    return (
      ok &&
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      s.endpoint.length <= 1800 &&
      /^[a-zA-Z0-9_-]{87}$/.test(s.keys.p256dh) &&
      /^[a-zA-Z0-9_-]{22}$/.test(s.keys.auth)
    )
  } catch {
    return false
  }
}
async function run(q) {
  const r = await q
  if (r.error) throw r.error
  return r.data
}
export default async function handler(req, res) {
  const {
    PRIME_SUPABASE_URL: host,
    PRIME_SUPABASE_SECRET: secret,
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_CONTACT: subject,
  } = process.env
  res.setHeader('Cache-Control', 'private, no-store')
  if (!host || !secret || !publicKey || !privateKey || !subject)
    return res.status(503).json({ enabled: false })
  if (req.method === 'GET') return res.status(200).json({ publicKey })
  if (req.method !== 'POST' || !req.headers.authorization?.startsWith('Bearer '))
    return res.status(401).end()
  const db = createClient(host, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  try {
    const {
      data: { user },
      error,
    } = await db.auth.getUser(req.headers.authorization.slice(7))
    if (error || !user || user.is_anonymous) return res.status(401).end()
    const { op, subscription: s } = req.body || {}
    const devices = () => db.from('prime_devices')
    if (op === 'enable' || op === 'disable') {
      if (!supported(s)) return res.status(400).end()
      if (op === 'disable')
        await run(devices().delete().eq('owner', user.id).eq('endpoint', s.endpoint))
      else {
        const old = await run(
          devices()
            .select('endpoint')
            .eq('owner', user.id)
            .order('created_at', { ascending: false }),
        )
        if (old.length >= 5 && !old.some((d) => d.endpoint === s.endpoint))
          await run(
            devices()
              .delete()
              .eq('owner', user.id)
              .in(
                'endpoint',
                old.slice(4).map((d) => d.endpoint),
              ),
          )
        await run(
          devices().upsert({
            owner: user.id,
            endpoint: s.endpoint,
            keys: { p256dh: s.keys.p256dh, auth: s.keys.auth },
          }),
        )
      }
      return res.json({ ok: true })
    }
    if (op !== 'notify') return res.status(400).end()
    // O remetente autenticado pode despachar somente eventos recentes que o banco já criou.
    const events = await run(
      db
        .from('prime_alerts')
        .update({ dispatched: true })
        .eq('actor', user.id)
        .eq('dispatched', false)
        .eq('seen', false)
        .gte('created_at', new Date(Date.now() - 90000).toISOString())
        .in('kind', ['message', 'meeting', 'friend', 'invite', 'accepted', 'declined', 'cancelled', 'follow', 'follow_request','follow_accepted'])
        .select('recipient,kind'),
    )
    const recipients = [...new Set(events.map((e) => e.recipient))]
    if (recipients.length) {
      const muted = await run(
        db.from('prime_mutes').select('owner').eq('target', user.id).in('owner', recipients),
      )
      const allowed = await run(
        db
          .from('prime_rights')
          .select('owner')
          .eq('social_ok', true)
          .in('owner', [...recipients, user.id]),
      )
      const ok = allowed.map((x) => x.owner)
      if (!ok.includes(user.id)) return res.json({ ok: true })
      const subs = (await run(devices().select('*').in('owner', recipients))).filter(
        (s) => ok.includes(s.owner) && !muted.some((m) => m.owner === s.owner),
      )
      await Promise.allSettled(
        subs.filter(supported).map(async (device) => {
          const chat = events.some((e) => e.recipient === device.owner && e.kind === 'message')
          try {
            await sendNotification(
              { endpoint: device.endpoint, keys: device.keys },
              JSON.stringify({ chat }),
              { TTL: 300, timeout: 5000, vapidDetails: { subject, publicKey, privateKey } },
            )
          } catch (e) {
            if ([404, 410].includes(e.statusCode))
              await run(
                devices().delete().eq('owner', device.owner).eq('endpoint', device.endpoint),
              )
          }
        }),
      )
    }
    return res.json({ ok: true })
  } catch {
    return res.status(500).json({ ok: false })
  }
}
