import { movement, regions } from './movement.js'
import React, { createContext, useContext, useState, useEffect, useRef } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  X,
  Clock3,
  Dumbbell,
  Layers,
  Search,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react'
import torso from './art/art.svg?raw'
import legs from './art/legs.svg?raw'
import { total, estimates, clock, setLabel, identity } from './core.js'
export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)
const highlights = {
  Peito: 'pec',
  Costas: 'lat trap',
  Tríceps: 'tri',
  Bíceps: 'bi',
  Ombros: 'delt',
  Trapézio: 'trap',
  'Ombros posteriores': 'delt',
  Antebraço: 'fore',
  Abdômen: 'abs',
  Glúteos: 'glutes hips',
  Quadríceps: 'quads',
  Posterior: 'ham',
  Panturrilha: 'calves',
  Adutores: 'inner',
  Abdução: 'hips outer',
  Afundo: 'quads inner',
  Cadeia: 'glutes ham',
  Cardio: '',
}
const cache = new Map()
function muscle(group, focus) {
  if (focus) group = focus

  if (cache.has(group)) return cache.get(group)
  const lower =
    ['Glúteos', 'Quadríceps', 'Posterior', 'Panturrilha', 'Adutores', 'Abdução', 'Afundo', 'Cadeia'].includes(
      group,
    ) ||
    [
      'hip',
      'glute',
      'split',
      'sumo',
      'chain',
      'abduct',
      'calf',
      'soleus',
      'shin',
      'ham',
      'quad',
      'inner',
      'squat',
    ].includes(focus)
  const rear =
    [
      'Glúteos',
      'Panturrilha',
      'Posterior',
      'Cadeia',
      'Tríceps',
      'Costas',
      'Trapézio',
      'Ombros posteriores',
    ].includes(group) ||
    [
      'row',
      'lat',
      'scap',
      'spine',
      'lumbar',
      'tri',
      'trilong',
      'rear',
      'trap',
      'cuff',
      'glute',
      'chain',
      'abduct',
      'calf',
      'soleus',
      'ham',
    ].includes(focus)
  const hide = lower ? (rear ? 'frontLegs' : 'rearLegs') : rear ? 'frontside' : 'backside'
  const cols = (focus === 'medial' ? 'medial' : regions[focus]?.[0] || highlights[group] || '').split(' ')
  if (cols.includes('abs')) cols.push('absTop', 'absBase')
  const src = (lower ? legs : torso)
    .replace('class="' + hide + '"', 'display="none"')
    .replace(/var\(--(\w+),(url\(#[a-zA-Z]+\)|#\w+)\)/g, (_, k, value) =>
      cols.includes(k) ? 'url(#' + (lower ? 'limeLeg' : 'active') + ')' : value,
    )
  const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src)
  cache.set(group, uri)
  return uri
}
export function MapPic({ x, group = x?.group, cls = '' }) {
  const name = x?.name || ''
  if (name.startsWith('Abdução') || name === 'Cadeira abdutora') group = 'Abdução'
  if (name.startsWith('Encolhimento')) group = 'Trapézio'
  if (name === 'Afundo lateral') group = 'Afundo'
  if (/Crucifixo inv/.test(name)) group = 'Ombros posteriores'
  if (name === 'Lombar paraquedas') group = 'Costas'
  if (name.startsWith('Bom dia')) group = 'Cadeia'
  const focus = movement(x || {})?.focus
  return (focus ? focus === 'cardio' : group === 'Cardio') ? (
    <svg className={'map ' + cls} viewBox="0 0 360 280" aria-label="Cardio">
      <path
        fill="#364131"
        stroke="#bafa50"
        strokeWidth="4"
        d="M180 245 Q10 140 50 72 Q100 0 180 71Q260 0 310 72Q350 140 180 245Z"
      />
      <path d="M20 132H124L150 94L184 170L210 125H340" fill="none" stroke="#c0fa49" strokeWidth="11" />
    </svg>
  ) : (
    <img
      className={'map ' + cls}
      src={muscle(group, focus)}
      alt={regions[focus]?.[1] || 'Destaque muscular de ' + group}
    />
  )
}
export const Brand = () => (
  <span className="brand">
    <svg viewBox="0 0 49 35">
      <path fill="currentColor" d="M0 31 14 3H24L10 31ZM15 31 29 3H39L25 31ZM30 31 39.5 12H49L39.5 31Z" />
    </svg>
    PRIME
  </span>
)
export function Avatar({ p, size = 44 }) {
  const initials = p?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  const style = {
    width: size,
    height: size,
    fontSize: size * 0.37,
    '--h': ((p?.id?.charCodeAt(0) || 2) * 19) % 360,
  }
  return p?.photo?.startsWith('data:image/jpeg;base64,') ? (
    <img style={style} src={p.photo} alt="" className="avatar" />
  ) : (
    <span className="avatar" style={style}>
      {initials || '?'}
    </span>
  )
}
export const Icon = ({ icon: Glyph, label, onClick, cls = '', ...props }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={onClick}
    className={'icon ' + cls}
    {...props}
  >
    <Glyph />
  </button>
)
export function Head({ title, kicker, action, back = false }) {
  const { pop } = useApp()
  return (
    <div className="head row">
      {back && <Icon icon={ChevronLeft} label="Voltar" onClick={back === true ? pop : back} />}
      <div className="grow">
        {kicker && <span className="eyebrow">{kicker}</span>}
        <h1>{title}</h1>
      </div>
      {action}
    </div>
  )
}
export function Modal({ title, children, onClose, big = false, lock = false }) {
  const ref = useRef(null)
  useEffect(() => {
    let d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={big ? 'large' : ''}
      onCancel={(e) => {
        e.preventDefault()
        if (!lock) onClose()
      }}
      onClick={(e) => {
        if (!lock && e.target === ref.current) onClose()
      }}
    >
      <div className="panel">
        <div className="row spread">
          <h2>{title}</h2>
          {!lock && <Icon icon={X} label="Fechar" onClick={onClose} />}
        </div>
        {children}
      </div>
    </dialog>
  )
}
export const Empty = ({ children, icon: Glyph = Dumbbell }) => (
  <div className="empty">
    <Glyph size={32} />
    <div>{children}</div>
  </div>
)
export function Segments({ options, value, onChange }) {
  return (
    <div className="segments">
      {options.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>
          {label}
        </button>
      ))}
    </div>
  )
}
export const Toggle = ({ value, onChange, label, sub }) => (
  <label className="row switch">
    <span className="grow">
      {label}
      {sub && <small>{sub}</small>}
    </span>
    <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
  </label>
)
export const Finder = ({ value, onChange, placeholder }) => (
  <label className="finder row">
    <Search />
    <input
      aria-label={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      type="search"
      maxLength={80}
    />
  </label>
)
export const Meta = ({ p }) => (
  <div className="meta">
    <span>
      <Dumbbell />
      {p.items.length} exerc.
    </span>
    <span>
      <Layers />
      {total(p)} {total(p) === 1 ? 'série' : 'séries'}
    </span>
    <span>
      <Clock3 />~{estimates(p)} min
    </span>
  </div>
)
export function ExerciseRow({ x, onClick, end, number }) {
  return (
    <button className="erow row" onClick={onClick} type="button">
      {number && <small>{number}</small>}
      <span className="thumb">
        <MapPic x={x} />
      </span>
      <div className="grow">
        <b>
          {x.name}
          {x.variant ? ' · ' + x.variant : ''}
        </b>
        <small>
          {x.sets ? setLabel(x) : x.group + ' · ' + x.gear}
          {x.optional ? ' · Opcional' : ''}
        </small>
      </div>
      {end || <ChevronRight className="muted" />}
    </button>
  )
}
export function useNow(ms = 1000) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    const tick = () => set(Date.now())
    const handle = setInterval(tick, ms)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(handle)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [ms])
  return now
}
export function Stopwatch({ max, onUse }) {
  const [start, set] = useState(0),
    [base, setBase] = useState(0),
    now = useNow(200)
  const seconds = base + (start ? Math.max(0, Math.floor((now - start) / 1000)) : 0)
  return (
    <div className="row center">
      <Icon
        label={start ? 'Pausar' : 'Cronometrar'}
        icon={start ? Pause : Play}
        onClick={() => {
          setBase(seconds)
          set(start ? 0 : Date.now())
        }}
      />
      <b className="clock">{clock(seconds)}</b>
      <Icon
        icon={RotateCcw}
        label="Zerar"
        onClick={() => {
          set(0)
          setBase(0)
        }}
      />
      <button className="soft" disabled={!seconds} onClick={() => onUse(seconds)}>
        Usar tempo
      </button>
    </div>
  )
}
export function download(name, content, type = 'application/json') {
  const href = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 5000)
}

export function MuscleDetail({ x, compact = false }) {
  const [region, setRegion] = useState(null)
  const selected = region?.name === x.name && region.variant === x.variant ? region.focus : null
  const select = (focus) => setRegion({ name: x.name, variant: x.variant, focus })
  const inside = selected === 'medial'
  const m = movement(x)
  if (!m) return null
  const [, primary, other] = regions[m.focus]
  const chest = ['pec', 'upper', 'lower'].includes(m.focus)
  const body = (
    <>
      <div className="mapBox">
        {selected && chest ? (
          <img
            className="map"
            src={muscle('Peito', selected)}
            alt={inside ? 'Borda medial do peitoral, junto ao esterno' : regions[selected][1]}
          />
        ) : (
          <MapPic x={x} />
        )}
        <span className="pill">
          {selected && chest ? 'Referência anatômica' : chest ? 'Peitoral maior' : x.group}
        </span>
      </div>
      <div className="regionInfo">
        <b>
          {inside && chest
            ? 'Borda interna • junto ao esterno'
            : selected && chest
              ? regions[selected][1]
              : primary}
        </b>
        <small>
          {selected && chest ? 'Ênfase do exercício • ' + primary : other}
          {chest && ['press', 'push'].includes(m.kind) ? ' • Tríceps' : ''}
        </small>
        {chest && (
          <>
            <div className="pecKey">
              {['Superior', 'Esternocostal', 'Inferior'].map((label, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={['upper', 'pec', 'lower'][i] === (selected || m.focus)}
                  onClick={() => {
                    const f = ['upper', 'pec', 'lower'][i]
                    select(f === m.focus ? null : f)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="soft"
              aria-pressed={inside}
              onClick={() => select(inside ? null : 'medial')}
            >
              {inside ? 'Voltar à ênfase do exercício' : 'Localizar a borda interna'}
            </button>
            <small>
              Na borda interna, as fibras se prendem ao esterno. Aproximar os braços trabalha o peitoral maior
              em conjunto. Não há um músculo “interno” separado.
            </small>
          </>
        )}
        {!selected && (
          <small>O destaque indica a região de ênfase. A participação varia com a execução.</small>
        )}
      </div>
    </>
  )
  return compact ? (
    <details className="focusDetails">
      <summary>{primary}</summary>
      {body}
    </details>
  ) : (
    body
  )
}
