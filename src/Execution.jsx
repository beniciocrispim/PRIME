import { useState, useEffect, useRef } from 'react'
import { CirclePlay, Pause, Play, X } from 'lucide-react'
import { variants } from './core.js'
import { movement } from './movement.js'
import { Diagram } from './Diagram.jsx'
import './execution.css'

export function Execution({ x, library = false }) {
  const [expanded, setExpanded] = useState(false)
  const [choice, choose] = useState('')
  const options = variants[x.name]
  const variant = choice || x.variant || options?.[0]
  const data = movement({ name: x.name, variant })
  if (!data) return null
  return (
    <div className="execution">
      <button type="button" className="soft" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X size={18} /> : <CirclePlay size={19} />}
        {expanded ? 'Fechar execução' : 'Ver execução'}
      </button>
      {expanded && (
        <>
          {library && options && (
            <div className="wrap">
              {options.map((v) => (
                <button
                  type="button"
                  className="soft"
                  key={v}
                  aria-pressed={variant === v}
                  onClick={() => choose(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          )}
          <Player key={x.name + variant} data={data} name={x.name} />
        </>
      )}
    </div>
  )
}

function Player({ data: { media, note, type }, name }) {
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [playing, play] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [slow, speed] = useState(false)
  const [elapsed, tick] = useState(0)
  const [loaded, load] = useState(0)
  const ref = useRef(null)
  const video = type === 'Vídeo',
    diagram = type === 'Esquema'
  const ready = diagram || loaded >= media.length
  const still =
    media === 'sidePlank' || media === 'hollow' || (type === 'Fotos' && media[0].startsWith('p551-'))
  useEffect(() => {
    const node = ref.current
    if (!node) return
    node.playbackRate = slow ? 0.5 : 1
    if (playing)
      node.play().catch((e) => {
        if (e.name !== 'AbortError') play(false)
      })
    else node.pause()
  }, [playing, slow, attempt])
  useEffect(() => {
    if (video || !playing || !ready || still || failed) return
    const step = diagram ? 40 : 100
    const id = setInterval(() => tick((v) => (v + step * (slow ? 0.5 : 1)) % 3200), step)
    return () => clearInterval(id)
  }, [playing, ready, video, slow, diagram, still, failed])
  useEffect(() => {
    const hide = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
  const index = media.length === 3 ? [0, 1, 2, 1][Math.floor(elapsed / 800)] : Math.floor(elapsed / 1600)
  const error = () => fail(true)
  if (failed)
    return (
      <div role="status">
        Não foi possível carregar a execução.
        <button
          type="button"
          className="soft"
          onClick={() => {
            load(0)
            fail(false)
            retry(attempt + 1)
          }}
        >
          Tentar novamente
        </button>
      </div>
    )
  return (
    <>
      <div className="motionStage" key={attempt} aria-label={'Execução de ' + name} role="group">
        {video ? (
          <video
            ref={ref}
            aria-label={name}
            loop
            playsInline
            muted
            controls
            preload="auto"
            onLoadedData={() => load(1)}
            onPlay={() => play(true)}
            onPause={() => play(false)}
            onError={error}
            src={'/movimentos/' + media[0]}
          />
        ) : diagram ? (
          <Diagram kind={media} t={(1 - Math.cos((elapsed * Math.PI) / 1600)) / 2} />
        ) : (
          media.map((file, i) => (
            <img
              key={file}
              style={{ visibility: ready && index === i ? 'visible' : 'hidden' }}
              src={'/movimentos/' + file}
              onLoad={() => load((n) => n + 1)}
              onError={error}
              alt={name + ' • posição ' + (i + 1)}
            />
          ))
        )}
        {!ready && <small role="status">Carregando…</small>}
      </div>
      <div className="wrap">
        <small>
          {type}
          {still ? ' · posição estática' : ' · em loop'}
        </small>
        {!still && (
          <>
            <button type="button" className="soft" onClick={() => play(!playing)}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? 'Pausar' : 'Reproduzir'}
            </button>
            <button
              type="button"
              aria-label="Câmera lenta"
              aria-pressed={slow}
              className="soft"
              onClick={() => speed(!slow)}
            >
              0,5×
            </button>
          </>
        )}
      </div>
      {note && !still && <b>{note}</b>}
      <small>Referência visual. Confirme a técnica com seu professor.</small>
    </>
  )
}
