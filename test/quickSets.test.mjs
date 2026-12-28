import test from 'node:test'
import assert from 'node:assert/strict'
import { exercise, begin, cleanPlan, isWarm } from '../src/core.js'
import { refreshSession } from '../src/sessionPlan.js'
import { progression, applyProgression } from '../src/quickSets.js'

const draft = { targets: ['15', '8–10', '6 a 8'], warm: true, note: 'Teste' }
const sets = progression(draft)
test('Séries rápidas aceitam faixas e rejeitam metas inválidas', () => {
  assert.deepEqual(
    sets.map(({ min, max }) => [min, max]),
    [
      [15, 15],
      [8, 10],
      [6, 8],
    ],
  )
  for (const raw of ['', '0', '8-2', '10000', 'a', '1.5', '-2'])
    assert.equal(progression({ ...draft, targets: ['12', raw, '8'] }), null)
  assert.equal(isWarm(progression({ ...draft, warm: false })[0]), false)
})
test('Preenchimento em grupo preserva descanso, exercícios fora da seleção e blocos de tempo', () => {
  const items = [
    exercise('Peck deck', 4),
    exercise('Supino reto'),
    exercise('Peck deck'),
    { ...exercise('Peck deck'), unit: 's' },
  ]
  items[0].rest = 135
  const after = applyProgression(items, [0, 1, 3], sets)
  assert.equal(after[0].rest, 135)
  assert.equal(items[0].sets.length, 4)
  assert.equal(after[0].sets.length, 3)
  assert.notEqual(after[0].sets[0], after[1].sets[0])
  assert.equal(after[2], items[2])
  assert.equal(after[3], items[3])
})
test('Salvar e atualizar o treino aberto mantém os registros já feitos', () => {
  const plan = { id: 'A', name: 'Teste', items: [exercise('Peck deck')] }
  const active = begin(plan)
  Object.assign(active.items[0].sets[0], { done: true, reps: 11, weight: 12 })
  const fresh = { ...cleanPlan({ ...plan, items: applyProgression(plan.items, [0], sets) }), id: 'A' }
  const next = refreshSession(active, fresh)
  assert.deepEqual(next.items[0].sets[0], active.items[0].sets[0])
  assert.equal(next.items[0].sets[1].min, 8)
  assert.equal(next.items[0].sets[2].note, 'Pesada · Teste')
  assert.deepEqual(begin(fresh).items[0].sets.map(isWarm), [true, false, false])
})
