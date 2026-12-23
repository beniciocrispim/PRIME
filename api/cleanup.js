import { createClient } from '@supabase/supabase-js'
export default async function handler(req, res) {
  const { PRIME_SUPABASE_URL: host, PRIME_SUPABASE_SECRET: secret, CRON_SECRET: cron } = process.env
  res.setHeader('Cache-Control', 'no-store')
  if (
    !host ||
    !secret ||
    !cron ||
    req.method !== 'GET' ||
    req.headers.authorization !== 'Bearer ' + cron
  )
    return res.status(403).end()
  try {
    const db = createClient(host, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data, error } = await db.rpc('prime_orphans')
    if (error) throw error
    const paths = data.map((x) => x.path)
    if (paths.length) {
      const result = await db.storage.from('prime-media').remove(paths)
      if (result.error) throw result.error
    }
    return res.status(200).json({ count: paths.length })
  } catch {
    return res.status(500).json({ error: 'cleanup' })
  }
}
