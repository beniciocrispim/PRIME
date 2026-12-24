import React, { useState, useRef, useEffect } from 'react'
import {
  ImagePlus,
  Clapperboard,
  Camera,
  Plus,
  Dumbbell,
  ChevronRight,
  Lock,
  BookOpen,
} from 'lucide-react'
import { useApp, Head, Avatar } from './ui.jsx'
import { accepted, journal, videoTypes } from './journalStore.js'
export const types = { post: 'Publicação', story: 'Story', short: 'Curto' }
export function Pick({ kind, children, cls = '', label, record = false }) {
  const { go } = useApp(),
    input = useRef()
  return (
    <>
      <button aria-label={label} className={cls} onClick={() => input.current.click()}>
        {children}
      </button>
      <input
        hidden
        ref={input}
        type="file"
        data-pick={kind}
        accept={record ? 'video/*' : kind === 'short' ? videoTypes : accepted}
        capture={record ? 'environment' : undefined}
        multiple={kind === 'post'}
        onChange={(e) => {
          const files = [...e.target.files]
          e.target.value = ''
          if (files.length) go('compose', { kind, files })
        }}
      />
    </>
  )
}
export function useJournal() {
  const { id } = useApp(),
    [rows, set] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    let alive = true
    const load = () =>
      journal(id)
        .then((list) => {
          if (alive) set(list)
        })
        .catch(() => {
          if (alive) fail('Armazenamento indisponível. Confira as permissões deste navegador.')
        })
    load()
    const timer = setInterval(load, 30000)
    window.addEventListener('prime-journal', load)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('prime-journal', load)
    }
  }, [id])
  return { rows: rows || [], ready: !!rows, error }
}
export function MediaRail() {
  const { p, go } = useApp(),
    { rows } = useJournal()
  const active = rows.filter((r) => r.kind === 'story' && !r.draft)
  return (
    <>
      <Pick label="Criar story" kind="story" cls="mediaRing">
        <span>
          <Avatar p={p} size={54} />
          <i>
            <Plus size={16} />
          </i>
        </span>
        <small>Seu story</small>
      </Pick>
      {active.length > 0 && (
        <button className="mediaRing" onClick={() => go('watch', { entry: active.at(-1).id })}>
          <span className="activeRing">
            <Lock />
          </span>
          <small>Privados</small>
        </button>
      )}
    </>
  )
}
export function QuickCreate() {
  const { go, data } = useApp()
  return (
    <main className="slim stack">
      <Head back title="Criar" />
      <div className="createList">
        {Object.entries(types).map(([kind, label], i) => {
          const Symbol = [ImagePlus, Camera, Clapperboard][i]
          return (
            <Pick key={kind} kind={kind} label={label}>
              <Symbol />
              <b>{label}</b>
              <ChevronRight />
            </Pick>
          )
        })}
        <button onClick={() => go('compose', { kind: 'story' })}>
          <Camera />
          <b>Abrir câmera</b>
          <ChevronRight />
        </button>
        <button
          onClick={() =>
            data.history.length ? go('summary', { id: data.history[0].id }) : go('plans')
          }
        >
          <Dumbbell />
          <b>{data.history.length ? 'Compartilhar último treino' : 'Criar treino'}</b>
          <ChevronRight />
        </button>
        <button onClick={() => go('diary')}>
          <BookOpen />
          <b>Diário e rascunhos</b>
          <ChevronRight />
        </button>
      </div>
      <small>As fotos e os vídeos começam privados.</small>
    </main>
  )
}
