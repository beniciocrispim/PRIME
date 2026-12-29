import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize, periodBounds } from '../src/report.js'
import { keyDay } from '../src/core.js'
const at = (day, h = 10) => +new Date(2026, 11, day, h)
const lift = {
  name: 'Supino',
  group: 'Peito',
  unit: 'rep',
  mode: 'pair',
  sets: [
    { weight: 5, reps: 15, warm: true, done: true },
    { weight: 10, reps: 8, done: true, comment: 'privado' },
    { weight: 100, reps: 20, done: false },
  ],
}
const session = (day, id) => ({
  id,
  name: 'A',
  end: at(day),
  start: at(day) - 3600000,
  pauseMs: 300000,
  items: [lift],
})
test('Semana local de segunda a domingo inclui mudança de ano e dias repetidos', () => {
  const history = [session(27, 1), session(28, 2), session(28, 3), session(34, 4), session(35, 5)]
  const r = summarize(history, 'week', at(29))
  assert.equal(r.sessions.length, 3)
  assert.equal(r.days, 2)
  assert.equal(r.minutes, 165)
  assert.equal(r.kg, 480)
  assert.equal(r.work, 3)
  assert.equal(r.warm, 3)
  assert.equal(r.reps, 24)
  assert.deepEqual(r.bars, [['Peito', 3]])
  assert.equal(summarize(history, 'week', at(29), -1).sessions.length, 1)
  assert.equal(summarize(history, 'month', at(31)).sessions.length, 3)
  assert.equal(keyDay(periodBounds('month', at(31), -1).start), '2026-11-01')
})
test('Resumo individual ignora séries em branco, notas e outros treinos', () => {
  const r = summarize([session(28, 1), session(29, 2)], 'session', at(29), 0, 1)
  assert.equal(r.sessions.length, 1)
  assert.match(r.text, /10 kg × 8/)
  assert.doesNotMatch(r.text, /privado|100 kg/)
  assert.equal(r.kg, 160)
})
test('Tempo fica separado e um treino sem séries concluídas não entra', () => {
  const h = session(28, 1)
  h.items = [{ name: 'Esteira', unit: 'min', group: 'Cardio', sets: [{ reps: 12, weight: 10, done: true }] }]
  const r = summarize([h, { ...h, id: 2, items: [] }], 'month', at(28))
  assert.equal(r.sessions.length, 1)
  assert.equal(r.blocks, 1)
  assert.equal(r.seconds, 720)
  assert.equal(r.reps, 0)
  assert.equal(r.work, 0)
  assert.equal(r.kg, 0)
})
