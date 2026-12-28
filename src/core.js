import {measure,isTimed,isCardio,activityTotals,cleanActivity,cleanMetrics} from './cardio.js'
import db from './catalogo.json' with { type: 'json' }
import base from './base.json' with { type: 'json' }
export const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
export const uid = () =>
  globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)
export const days = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
export const dateAt = (day = 0, origin = Date.now()) => {
  let d = new Date(origin)
  d.setDate(d.getDate() + day)
  return d
}
export const dayIndex = (d) => (new Date(d).getDay() + 6) % 7
export const keyDay = (d) => new Date(d).toLocaleDateString('sv-SE')
export const dateLabel = (d, year = false) =>
  new Date(d)
    .toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: year ? 'numeric' : undefined,
    })
    .replaceAll(' de ', ' ')
    .replaceAll('.', '')
export const num = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
export const pad = (n) => String(n).padStart(2, '0')
export const clock = (s) =>
  [...(s >= 3600 ? [Math.floor(s / 3600)] : []), Math.floor((s % 3600) / 60), Math.floor(s % 60)]
    .map(pad)
    .join(':')
export const duration = (s) =>
  s < 60 ? s + 's' : Math.floor(s / 60) + 'min' + (s % 60 ? ' ' + (s % 60) + 's' : '')
export const kg = (x) => Number(String(x).replace(',', '.'))
export const groups = Object.keys(db)
export const equipment = (n) => {
  const t = norm(n)
  for (let [re, e] of [
    [/smith/, 'Smith'],
    [/mini band/, 'Miniband'],
    [/caneleira/, 'Caneleira'],
    [/roda abdominal/, 'Roda'],
    [
      /dead bug|corrida estacionaria|abdominal suspenso|canoinha|lombar paraquedas|agachamento no banco|agachamento banco com salto/,
      'Peso corporal',
    ],
    [/flexora em pe/, 'Máquina'],
    [/zottman/, 'Halteres'],
    [/graviton|panturrilha em pe/, 'Máquina'],
    [/testa com corda/, 'Polia'],
    [/halter|arnold/, 'Halteres'],
    [/polia|cross|corda na |tr[ií]angulo|pull down|puxada(?! articulada)/, 'Polia'],
    [
      /barra fixa|flexao de braco|mobilidade|prancha|solo|chao|parede|afundo lateral$|abdominal (infra|canivete|alternado|tesoura|remador|supra)|alongamento|polichinelo|mergulho/,
      'Peso corporal',
    ],
    [/barra|agachamento livre/, 'Barra'],
    [
      /maquina|leg press|mesa flexora|cadeira|graviton|articulad|peck deck|hack squat|scott|esteira|eliptico|bicicleta|panturrilha sentado|escada$|remada guiada/,
      'Máquina',
    ],
  ])
    if (re.test(t)) return e
  return 'Outros'
}
export const catalog = Object.entries(db).flatMap(([group, items]) =>
  items.map((name) => {
    const gear =
      name === 'Elevação lateral'
        ? 'Halteres'
        : name === 'Supino reto' || name === 'Desenvolvimento de ombro'
          ? 'Máquina'
          : equipment(name)
    return {
      group,
      name,
      gear,
      body: gear === 'Peso corporal' || group === 'Cardio' || name.includes('isométrica'),
      unit: group === 'Cardio' ? 'min' : /isométrica|estático|Alongamento|Corda naval/.test(name) ? 's' : 'rep',
    }
  }),
)
export const variants = {
  __proto__: null,
  'Supino reto': ['Máquina', 'Halter', 'Smith'],
  'Panturrilha em pé': ['Máquina', 'Smith'],
}
export const initialSet = (min = 12, max = min, note = '') => ({ min, max, note })
export function exercise(x, n = 3, min, max) {
  const item = typeof x === 'string' ? catalog.find((y) => y.name === x) : x
  if (!item) throw Error(x)
  const rep = min ?? (item.unit === 's' ? 30 : item.unit === 'min' ? 10 : 12)
  return { ...item, rest: isCardio(item)?0:90, sets: Array.from({ length: n }, () => initialSet(rep, max)) }
}
const make = (id, name, tag, specs) => ({
  id,
  name,
  tag,
  items: specs.map((x) =>
    Array.isArray(x) ? exercise(...x) : { ...catalog.find((y) => y.name === x.name), ...x },
  ),
})
export const presets = [
  make('A', 'Peito, tríceps e ombro', 'Superiores', base[0]),
  make('B', 'Pernas e abdômen', 'Inferiores', base[1]),
  make('C', 'Costas e bíceps', 'Puxada', [
    ['Puxada frente pronada', 3, 8, 12],
    ['Remada máquina neutra', 3, 8, 12],
    ['Crucifixo invertido máquina', 3, 12, 15],
    ['Bíceps máquina Scott', 3, 10, 12],
    ['Rosca martelo com halteres', 3, 10, 15],
  ]),
  make('D', 'Posterior e glúteos', 'Inferiores', [
    ['Elevação pélvica na máquina', 3, 8, 12],
    ['Cadeira flexora', 3, 8, 12],
    ['Leg press horizontal', 3, 10, 15],
    ['Panturrilha sentado', 3, 12, 20],
    ['Abdômen máquina', 3, 10, 15],
  ]),
  make('E', 'Superiores completo', 'Superiores', [
    ['Supino máquina vertical', 3, 8, 12],
    ['Remada máquina neutra', 3, 8, 12],
    ['Puxada frente pronada', 3, 8, 12],
    ['Elevação lateral articulada', 2, 12, 15],
    ['Tríceps corda na polia', 3, 10, 15],
    ['Bíceps máquina Scott', 3, 10, 12],
  ]),
  make('F', 'Corpo inteiro', 'Academia', [
    ['Leg press horizontal', 3, 10, 12],
    ['Supino máquina vertical', 3, 10, 12],
    ['Remada máquina neutra', 3, 10, 12],
    ['Cadeira flexora', 3, 12],
    ['Elevação lateral halteres', 3, 12],
    ['Prancha isométrica frontal', 3, 20, 30],
  ]),
  make('G', 'Sem aparelhos', 'Em casa', [
    ['Agachamento no banco', 3, 10],
    ['Flexão de braço com joelhos apoiados', 3, 8, 12],
    ['Elevação pélvica solo', 3, 12],
    ['Abdominal dead bug', 3, 8],
    ['Prancha isométrica frontal', 2, 20, 30],
  ]),
  make('H', 'Abdômen expresso', 'Em casa', [
    ['Abdominal no chão', 3, 12],
    ['Abdominal infra solo', 3, 10],
    ['Prancha isométrica frontal', 3, 20, 30],
  ]),
  make('I', 'Ombros e braços', 'Superiores', [
    ['Desenvolvimento com halteres', 3, 10, 12],
    ['Elevação lateral halteres', 3, 12],
    ['Crucifixo invertido máquina', 3, 12],
    ['Tríceps corda na polia', 3, 12],
    ['Rosca alternada com halteres', 3, 10],
    ['Rosca martelo com halteres', 3, 10],
  ]),
  make('J', 'Cardio e mobilidade', 'Movimento', [
    ['Bicicleta', 1, 10],
    ['Esteira', 1, 10],
    ['Mobilidade ombro borboleta em pé', 2, 10],
    ['Mobilidade dorsal solo 4 apoios', 2, 10],
  ]),
]
export const defaults = () => ({
  goal: 5,
  focus: 'Massa e força',
  gym: '',
  city: '',
  shareGym: false,
  week: ['A', 'B', 'C', 'D', 'E', '', ''],
  custom: [],
  favorites: [],
  favoritePlans: [],
  routineExceptions: {},
  plans: [],
  history: [],
  active: null,
  sound: true,
  step: 1,
})
// The existing plan schema requires positive bounds. Reserve the full input
// range only when the plan also carries an explicit free-repetition marker.
export const freeReps = s => s.min===1 && s.max===9999 && /^\[Livre\]/i.test(s.note || '')
export const freeSet = note => ({min:1,max:9999,note:('[Livre] '+note).trim()})
export const setNote = s => freeReps(s) ? s.note.slice(7).trim() : s.note
export const target = (s) => freeReps(s) ? 'Livre' : (s.min === s.max ? String(s.min) : s.min + ' a ' + s.max)
export const unit = (x) =>
  x.unit === 'min' ? 'min' : x.unit === 's' ? 's' : x.sides ? 'reps por lado' : 'reps'
export const setLabel = (x) => {
  let a = x.sets.map(target)
  return (new Set(a).size === 1 ? x.sets.length + ' × ' + a[0] : a.join(' · ')) + ' ' + unit(x)
}
export const total = (p) => p.items.reduce((sum, x) => sum + x.sets.length, 0)
export const performed = (x) => x.sets.filter((s) => s.done)
export const complete = (x) => x.sets.every((s) => s.done)
export const worksets = (p) => p.items.flatMap(performed)
export const modes = {
  total: 'kg no total',
  pair: 'kg por halter',
  plates: 'kg por lado',
  single: 'kg unilateral',
}
export const isWarm = (s) => s.warm ?? (!/^\[trabalho\]/i.test(s.note || '') && /aquecimento/i.test(s.note || ''))
// Preserve raw summaries for compatibility; use these explicit metrics where
// labels promise working sets rather than all recorded sets.
export const completedWorksets = p => p.items.flatMap(x=>isTimed(x)?[]:performed(x).filter(s=>!isWarm(s)))
export const completedWarmsets = p => p.items.flatMap(x=>isTimed(x)?[]:performed(x).filter(isWarm))
export const workVolume = p => p.items.reduce((sum,x)=>sum+performed(x).filter(s=>!isWarm(s)).reduce((a,s)=>a+volume(x,s),0),0)
export const elapsed = (a, t = Date.now()) =>
  Math.max(0, (a.pausedAt || a.end || t) - a.start - (a.pauseMs || 0))
export const volume = (x, s) =>
  !isTimed(x)
    ? s.weight * s.reps * (x.sides ? 2 : 1) * (['pair', 'plates'].includes(x.mode) ? 2 : 1)
    : 0
export const weight = (p) =>
  p.items.reduce((sum, x) => sum + performed(x).reduce((a, s) => a + volume(x, s), 0), 0)
export const identity = (x) =>
  [
    x.name,
    x.variant || x.gear,
    x.station,
    isTimed(x)?'':x.mode ? modes[x.mode] : 'kg sem tipo',
    x.sides ? 'por lado' : '',
    isTimed(x) ? 'tempo' : '',
  ]
    .filter(Boolean)
    .join(' · ')
export const findLast = (history, x) =>
  history.flatMap((h) => h.items).find((y) => identity(y) === identity(x) && performed(y).length)
export const goalPoints = (history, name) =>
  history
    .map((h) => {
      const items = h.items.filter((x) => identity(x) === name)
      const sets = items.flatMap(performed).filter((s) => !isWarm(s))
      if (!sets.length) return
      return {
        date: h.end,
        weight: Math.max(...sets.map((s) => s.weight)),
        seconds: items.reduce((sum,x)=>sum+performed(x).filter(s=>!isWarm(s)).reduce((a,s)=>a+activityTotals(x,s).seconds,0),0),
        distance: items.reduce((sum,x)=>sum+performed(x).filter(s=>!isWarm(s)).reduce((a,s)=>a+(activityTotals(x,s).distance??0),0),0),
        timed:isTimed(items[0]),
        distanceKnown:items.some(x=>performed(x).some(s=>!isWarm(s)&&activityTotals(x,s).distance!=null)),
        reps: Math.max(...sets.map((s) => s.reps)),
        volume: weight({
          items: items.map((y) => ({ ...y, sets: y.sets.filter((t) => !isWarm(t)) })),
        }),
        unit: unit(items[0]),
        sets,
      }
    })
    .filter(Boolean)
    .reverse()
export const estimates = (p) =>
  Math.max(
    1,
    Math.round(
      (p.items.reduce(
        (a, x) =>
          a +
          x.sets.reduce(
            (s, t) => s + (x.unit === 's' ? t.min : x.unit === 'min' ? t.min * 60 : 40) + x.rest,
            0,
          ),
        0,
      ) -
        p.items.at(-1).rest) /
        60,
    ),
  )
export const begin = (plan, now = Date.now()) => ({
  id: uid(),
  format: 2,
  planId: plan.id,
  eventId: plan.eventId,
  name: plan.name,
  start: now,
  i: 0,
  j: 0,
  rest: null,
  items: plan.items.map((x) => ({
    ...x,
    variant: x.variant || variants[x.name]?.[0] || '',
    sets: x.sets.map((t) => ({ ...t, warm:isWarm(t), weight: '', reps: '', done: false })),
  })),
})
export function nextOpen(a, i = a.i, j = a.j) {
  const all = a.items.flatMap((x, i) => x.sets.map((s, j) => ({ s, i, j, skip: x.skipped })))
  const k = all.findIndex((t) => t.i === i && t.j === j)
  const r = [...all.slice(k + 1), ...all.slice(0, k + 1)].find((t) => !t.s.done && !t.skip)
  return r ? { i: r.i, j: r.j } : null
}
export function seedSet(a, i=a.i, j=a.j) {
  const x=a.items[i],s=x?.sets[j]
  if(!s||s.done||x.skipped||isTimed(x))return a
  const key=identity(x)+'|'+(isWarm(s)?'warm':'work')
  const previous=x.sets.slice(0,j).filter(t=>t.done&&isWarm(t)===isWarm(s)&&(!t.prefillIdentity||t.prefillIdentity===identity(x))).at(-1)
  const stale=s.prefilledFor && s.prefilledFor!==key
  const oldWeight=stale&&s.autoWeight?'':s.weight
  const oldReps=stale&&s.autoReps?'':s.reps
  const autoWeight=!!previous&&(oldWeight===''||oldWeight==null)
  const autoReps=!freeReps(s)&&!!previous&&(oldReps===''||oldReps==null)
  const weight=autoWeight?previous.weight:oldWeight
  const reps=autoReps?previous.reps:oldReps
  if(weight===s.weight&&reps===s.reps&&!stale)return a
  const updated={...s,weight,reps,autoWeight:autoWeight||(!stale&&s.autoWeight),autoReps:autoReps||(!stale&&s.autoReps),prefilledFor:key}
  return {...a,items:a.items.map((t,idx)=>idx===i?{...t,sets:t.sets.map((v,k)=>k===j?updated:v)}:t)}
}
export function markActivity(a,raw, now=Date.now()){
 const x=a.items[a.i],s=x.sets[a.j],activity=cleanActivity(x,raw),z=structuredClone(a);const t=z.items[a.i].sets[a.j];Object.assign(t,{activity,activityDraft:null,weight:0,reps:x.unit==='min'?Math.ceil(activity.seconds/60):activity.seconds,done:true,rir:null});z.items[a.i].skipped=false;const next=!s.done&&nextOpen(z);if(next)Object.assign(z,next);return z
}
export function markSet(a, weight, reps, now = Date.now()) {
  const x = a.items[a.i],
    s = x.sets[a.j]
  if (!/^\d{1,4}([,.]\d{1,2})?$/.test(String(weight).trim()) || kg(weight) > 5000)
    throw Error('Informe a carga em kg. Use 0 para o peso do corpo.')
  if (!/^\d{1,4}$/.test(String(reps)) || +reps < 1)
    throw Error('Informe um valor inteiro de 1 a 9999.')
  let z = structuredClone(a)
  Object.assign(z.items[a.i].sets[a.j], { weight: kg(weight), reps: +reps, done: true, autoWeight:false,autoReps:false,prefillIdentity:identity(x) })
  z.items[a.i].skipped = false
  const seconds = s.restOverride ?? x.rest
  const next = !s.done && nextOpen(z)
  // Only the current exercise can inherit a prior set; no completed values or manual edits are changed.
  if(next && next.i===a.i && next.j>a.j) z=seedSet(z,next.i,next.j)
  if (!s.done && seconds > 0) z.rest = { end: now + seconds * 1000, total: seconds }
  else if (!s.done && next) Object.assign(z,next)
  return z
}
export function afterRest(a) {
  if (!a.rest) return a
  const next=nextOpen(a);const z={...a,rest:null,...next};return next&&next.i===a.i?seedSet(z,next.i,next.j):z
}
export const textOk = (t, m) => typeof t === 'string' && t.trim() && t.length <= m
export const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max
// Limita o formato de fichas recebidas pela comunidade e remove dados de sessões.
export function cleanPlan(p,{privateTargets=false}={}) {
  try {
    if (!textOk(p.name, 60) || !Array.isArray(p.items) || !int(p.items.length, 1, 35)) return null
    return {
      name: p.name.trim(),
      items: p.items.map((x) => {
        if (
          !textOk(x.name, 80) ||
          !groups.includes(x.group) ||
          !Array.isArray(x.sets) ||
          !int(x.sets.length, 1, 15) ||
          !int(x.rest, 0, 600)
        )
          throw Error()
        const sets = x.sets.map((s) => {
          if (!int(s.min, 1, 9999) || !int(s.max, s.min, 9999)) throw Error()
          // Shared plan constraints allow only min/max/note, so persist the
          // explicit type using a human-readable prefix. No private logs escape.
          let note=String(s.note??'')
          if(typeof s.warm==='boolean'){
            note=note.replace(/^\[(?:aquecimento|trabalho)\]\s*/ig,'').trim()
            if(s.warm&&!/aquecimento/i.test(note))note='[Aquecimento] '+note
            if(!s.warm&&/aquecimento/i.test(note))note='[Trabalho] '+note
          }
          return { min: s.min, max: s.max, note: note.trim().slice(0,120), ...(privateTargets&&isTimed(x)&&s.metrics?{metrics:cleanMetrics(x,s.metrics)}:{}) }
        })
        return {
          name: x.name.trim(),
          group: x.group,
          gear: String(x.gear || equipment(x.name)).slice(0, 30),
          unit: ['min', 's'].includes(x.unit) ? x.unit : 'rep',
          body: !!x.body,
          sides: !!x.sides,
          cue: String(x.cue || '').slice(0, 210),
          optional: !!x.optional,
          sets,
          rest: x.rest,
          variant: variants[x.name]?.includes?.(x.variant) ? x.variant : '',
        }
      }),
    }
  } catch {
    return null
  }
}

