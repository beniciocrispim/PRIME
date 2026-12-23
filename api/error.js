import { createClient } from '@supabase/supabase-js'
import config from '../prime-public.json' with { type: 'json' }
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const host = process.env.VITE_SUPABASE_URL || config.url,
    key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || config.publishableKey
  if (!host || !key || req.method !== 'POST' || !req.headers.authorization?.startsWith('Bearer '))
    return res.status(403).end()
  const db = createClient(host, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.auth.getUser(req.headers.authorization.slice(7))
  if (error || !data.user || data.user.is_anonymous) return res.status(401).end()
  console.error('PRIME 2.1.0 | Falha de renderização')
  return res.status(204).end()
}
