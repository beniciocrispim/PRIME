import { readFileSync } from 'node:fs'
import { validateRelease } from './tools/release.mjs'
import { defineConfig, loadEnv } from 'vite'
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const config = JSON.parse(readFileSync(new URL('./prime-public.json', import.meta.url), 'utf8'))
  // A revisão local continua sem conexão. Builds usam o projeto dedicado por padrão.
  if (mode !== 'review' && (command === 'build' || env.VITE_SUPABASE_URL || env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
    if (!env.VITE_SUPABASE_URL && !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
      env.VITE_SUPABASE_URL = config.url
      env.VITE_SUPABASE_PUBLISHABLE_KEY = config.publishableKey
    }
  }
  if (command === 'build' && process.env.VERCEL_ENV === 'production') validateRelease(env)
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (mode !== 'review' && (key || url || (process.env.VERCEL && command === 'build'))) {
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url || ''))
      throw Error('Confira VITE_SUPABASE_URL. Use a URL HTTPS do projeto Supabase.')
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || ''))
      throw Error('Use somente a chave pública sb_publishable_ em VITE_SUPABASE_PUBLISHABLE_KEY.')
  }
  return {
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(mode === 'review' ? '' : url || ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(mode === 'review' ? '' : key || ''),
    },
    build: {
      chunkSizeWarningLimit: 680,
      rolldownOptions: {
        output:{
          manualChunks(id){
            if(id.includes('/node_modules/@supabase/')||id.includes('/node_modules/iceberg-js/'))return 'supabase'
            if(id.includes('/node_modules/react/')||id.includes('/node_modules/react-dom/')||id.includes('/node_modules/scheduler/'))return 'react'
            if(id.includes('/node_modules/lucide-react/'))return 'icons'
          }
        },
        onwarn(w, defaultHandler) {
          if (w.code !== 'MODULE_LEVEL_DIRECTIVE') defaultHandler(w)
        },
      },
    },
  }
})
