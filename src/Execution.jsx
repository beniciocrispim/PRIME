import React, { useState, useEffect, useRef, Suspense, lazy } from 'react'
import { CirclePlay, Pause, Play, X, ZoomIn, RotateCcw } from 'lucide-react'
import { variants } from './core.js'
import { movement, regions, details } from './movement.js'
import './execution.css'
const Stage = lazy(() => import('./Stage.jsx'))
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
          <Player key={data.name} data={data} />
        </>
      )}
    </div>
  )
}
function Player({ data }) {
  const still =
    ['hollow', 'pallof', 'sideplank'].includes(data.kind) || data.name === 'Prancha isométrica frontal'
  const [playing, play] = useState(
    () => !still && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [slow, speed] = useState(false),
    [failed, fail] = useState(false)
  const [angle, turn] = useState(
    data.kind === 'legpress' || /leg press/i.test(data.name)
      ? 76
      : data.name.startsWith('Peck deck')
        ? 14
        : ['row', 'pull', 'chin', 'reverse', 'kick', 'donkey'].includes(data.kind)
          ? 135
          : data.kind === 'curl'
            ? 320
            : 35,
  )
  const [close, enlarge] = useState(false)
  const view = useRef(angle),
    zoom = useRef(false),
    clock = useRef(0),
    slider = useRef(null)
  const drag = useRef(null)
  view.current = angle
  zoom.current = close
  useEffect(() => {
    if (!playing || failed) return
    let id,
      prev = performance.now()
    const step = (now) => {
      clock.current = (clock.current + Math.max(0, Math.min(100, now - prev)) / (slow ? 9600 : 4800)) % 1
      if (slider.current) slider.current.value = clock.current * 1000
      prev = now
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    const hide = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [playing, slow, failed])
  if (failed)
    return (
      <div role="status">
        O 3D precisa de aceleração gráfica neste navegador.{' '}
        <button className="soft" onClick={() => fail(false)}>
          Tentar novamente
        </button>
      </div>
    )
  function seek(x) {
    play(false)
    clock.current = x
    slider.current.value = x * 1000
  }
  return (
    <>
      <div
        className="motionStage"
        onPointerDown={(e) => {
          drag.current = [e.clientX, angle]
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (drag.current) turn(Math.round((drag.current[1] + drag.current[0] - e.clientX + 3600) % 360))
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <Suspense fallback={<small>Carregando modelo…</small>}>
          <Stage data={data} view={view} zoom={zoom} clock={clock} onFail={() => fail(true)} />
        </Suspense>
        <span>3D • {still ? 'Posição estática' : 'Arraste para girar'}</span>
      </div>
      <div className="wrap cameraViews">
        {[
          ['Frente', 0],
          ['Lado', 90],
          ['Costas', 180],
          ['Alta', 360],
        ].map(([label, a]) => (
          <button type="button" className="soft" key={a} aria-pressed={angle === a} onClick={() => turn(a)}>
            {label}
          </button>
        ))}
        <button
          type="button"
          className="soft"
          aria-label="Ampliar região"
          aria-pressed={close}
          onClick={() => enlarge(!close)}
        >
          <ZoomIn size={18} />
        </button>
      </div>
      {!still && (
        <>
          <div className="cycle">
            <input
              ref={slider}
              type="range"
              min="0"
              max="1000"
              defaultValue="0"
              aria-label="Posição na repetição"
              onChange={(e) => seek(Number(e.target.value) / 1000)}
            />
            <div className="moments">
              {['Início', '¼', 'Meio', '¾', 'Fim'].map((label, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={'Ir para ' + i * 25 + '% da repetição'}
                  onClick={() => seek(i / 4)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="wrap transport">
            <button type="button" className="soft" onClick={() => play(!playing)}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? 'Pausar' : 'Reproduzir'}
            </button>
            <button
              type="button"
              className="soft"
              aria-label="Câmera lenta"
              aria-pressed={slow}
              onClick={() => speed(!slow)}
            >
              0,5×
            </button>
            <button type="button" className="soft" aria-label="Voltar ao início" onClick={() => seek(0)}>
              <RotateCcw size={16} />
            </button>
          </div>
        </>
      )}
      <b>{regions[data.focus][1]}</b>
      {details(data) && <small>{details(data)}</small>}
      <small>
        Modelo ilustrativo com aparelhos simplificados. Confira a pegada e os ajustes com o professor.
      </small>
    </>
  )
}
