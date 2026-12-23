import test from 'node:test'
import assert from 'node:assert/strict'
import {
  presets,
  defaults,
  afterRest,
  begin,
  markSet,
  identity,
  elapsed,
  volume,
  goalPoints,
  keyDay,
  dateAt,
  dayIndex,
} from '../src/core.js'
import { parseWorkout, compare, progress } from '../src/training.js'
import { migrate, mergeRecords } from '../src/sync.js'
import {
  calendarFile,
  localHub,
  localWrite,
  isLive,
  collision,
  dayMs,
  routine,
  packed,
} from '../src/circle.js'
import { supported } from '../api/push.js'
test('Meta em branco, RIR, aquecimento e temporizador específico', () => {
  const a = begin(presets[0], 300)
  const x = a.items[0],
    s = x.sets[0]
  assert.equal(s.reps, '')
  assert.throws(() => markSet(a, 10, ''))
  Object.assign(s, { restOverride: 45, rir: '2', comment: 'Pessoal' })
  const z = markSet(a, 12, 10, 500)
  assert.deepEqual(z.rest, { total: 45, end: 45500 })
  assert.equal(z.items[0].sets[0].min, 15)
  assert.equal(z.items[0].sets[0].reps, 10)
  assert.equal(goalPoints([z], identity(x)).length, 0)
  assert.equal(elapsed({ ...z, pausedAt: 700, pauseMs: 100 }, 1600), 300)
  assert.ok(!JSON.stringify(packed(z)).includes('Pessoal'))
})
test('Tipos de carga, unidade, ajustes e relatório separam comparáveis', () => {
  const h = begin(presets[1])
  const x = h.items[3],
    s = { weight: 10, reps: 5 }
  assert.equal(volume({ ...x, mode: 'pair' }, s), 100)
  assert.equal(volume({ ...x, mode: 'total' }, s), 50)
  assert.equal(volume({ ...x, mode: 'single', sides: true }, s), 100)
  assert.notEqual(identity({ ...x, mode: 'plates' }), identity({ ...x, mode: 'total' }))
  assert.notEqual(identity({ ...x, station: '1' }), identity({ ...x, station: '2' }))
  h.i = 3
  x.mode = 'plates'
  const y = markSet(h, 15, 8)
  y.end = Date.now()
  const [w, l] = compare([y], 7)
  assert.equal(w['Séries de trabalho'], 1)
  assert.equal(w[x.group + ' · kg'], 240)
  assert.equal(l.Treinos, 0)
})
test('Progressão depende de duas sessões consistentes, RIR e faixa', () => {
  const x = begin(presets[1]).items[3]
  x.mode = 'total'
  x.sets.forEach((t) => Object.assign(t, { done: true, weight: 15, reps: t.max, rir: '2' }))
  const a = { items: [x] }
  assert.equal(progress([a], x), '')
  assert.match(progress([a, a], x), /incremento/)
  x.sets[0].rir = '0'
  assert.doesNotMatch(progress([a, a], x), /incremento/)
})
test('Importação exige correspondência e revisão', () => {
  const { items, errors } = parseWorkout(
    'Leg press horizontal 3x12\nCadeira flexora 4x8 a 12\nFlexora misteriosa 3x10\nCadeira extensora 99x12',
  )
  assert.equal(items.length, 2)
  assert.equal(errors.length, 2)
  assert.deepEqual(items[1].sets[0], { min: 8, max: 12, note: '' })
})
test('Migra o rascunho antigo sem transformar a meta em repetições', () => {
  const active = begin(presets[0])
  delete active.format
  const [a, b, c] = active.items[0].sets
  Object.assign(a, { done: true, reps: 15, weight: 10 })
  b.reps = 12
  c.reps = '7'
  const out = migrate({ active })
  assert.deepEqual(
    out.active.items[0].sets.slice(0, 3).map((t) => t.reps),
    [15, '', '7'],
  )
  assert.deepEqual(migrate(out), out)
})
test('Edições distintas são mescladas. Colisão numa série pede decisão', () => {
  const base = { ...defaults(), active: begin(presets[0]) }
  const l = structuredClone(base),
    r = structuredClone(base)
  Object.assign(l.active.items[0].sets[0], { done: true, weight: 10, reps: 12 })
  Object.assign(r.active.items[0].sets[1], { done: true, weight: 12, reps: 11 })
  l.history = [
    { id: '1', end: 1 },
    { id: '2', end: 2 },
  ]
  r.history = [
    { id: '3', end: 3 },
    { end: 2, id: '2' },
  ]
  const result = mergeRecords(base, l, r)
  assert.equal(result.conflicts.length, 0)
  assert.equal(result.data.history.length, 3)
  assert.deepEqual(
    result.data.active.items[0].sets.slice(0, 2).map((t) => t.weight),
    [10, 12],
  )
  assert.deepEqual(mergeRecords(r, result.data, result.data).data, result.data)
  Object.assign(r.active.items[0].sets[0], { done: true, weight: 18, reps: 11 })
  assert.deepEqual(mergeRecords(base, l, r).conflicts, ['/active/items/0/sets/0'])
  assert.equal(mergeRecords(base, l, r, 'remote').data.active.items[0].sets[0].weight, 18)
})
test('Agenda, recorrência, conflitos, arquivo privado e lembrete', () => {
  const d = defaults(),
    today = dayIndex(Date.now())
  d.week[today] = 'A'
  d.times = Array(7).fill('19:00')
  const a = routine(d, presets, 'a', dateAt(7), 1)[0]
  assert.ok(a)
  assert.equal(collision([a], { ...a, id: 'x' }).id, a.id)
  const file = calendarFile({ ...a, place: 'Aqui\nATTENDEE:Teste', title: 'Olá'.repeat(40) })
  assert.match(file, /CLASS:PRIVATE/)
  assert.match(file, /TRIGGER:-PT15M/)
  assert.ok(!file.includes('\nATTENDEE:'))
  assert.ok(file.split('\r\n').every((s) => new TextEncoder().encode(s).length <= 75))
})
test('Story individual, prazo de 24 h, resposta e cancelamento', () => {
  const db = {
    profiles: ['a', 'b', 'c'].map((id) => ({ id })),
    links: ['b', 'c'].map((recipient) => ({ sender: 'a', recipient, accepted: true })),
    messages: [],
    events: [],
    stories: [],
    blocks: [],
    alerts: [],
  }
  const s = localWrite(db, 'a', 'stories', 'add', { body: 'Oi', viewer: 'b' })
  assert.equal(localHub(db, 'c').stories.length, 0)
  assert.equal(localHub(db, 'b').stories.length, 1)
  assert.equal(isLive(s, Date.parse(s.created_at) + dayMs), false)
  const e = localWrite(db, 'a', 'events', 'add', { guest: 'b', starts_at: dateAt(2).toISOString() })
  assert.throws(() => localWrite(db, 'c', 'events', 'update', { status: 'accepted' }, { id: e.id }))
  localWrite(db, 'b', 'events', 'update', { status: 'accepted' }, { id: e.id })
  assert.equal(localHub(db, 'a').alerts[0].kind, 'accepted')
  localWrite(db, 'a', 'events', 'update', { status: 'cancelled' }, { id: e.id })
  assert.throws(() => localWrite(db, 'b', 'events', 'update', { status: 'accepted' }, { id: e.id }))
})
test('Push rejeita destinos fora dos provedores habilitados', () => {
  const sub = {
    keys: { auth: 'x'.repeat(22), p256dh: 'y'.repeat(87) },
    endpoint: 'https://fcm.googleapis.com/fcm/send/test',
  }
  assert.ok(supported(sub))
  assert.equal(supported({ ...sub, endpoint: 'https://example.org/test' }), false)
  assert.equal(supported({ ...sub, endpoint: 'http://fcm.googleapis.com/test' }), false)
})

test('V1 sem base preserva treinos independentes em ambas as escolhas', () => {
  const local = {...defaults(), history:[{id:'local',end:1}]}
  const remote = {...defaults(), history:[{id:'remote',end:2}]}
  for (const choice of ['local','remote']) {
    const result = mergeRecords(undefined,local,remote,choice)
    assert.deepEqual(result.data.history.map(x=>x.id), ['remote','local'])
  }
})
