import test from 'node:test'
import assert from 'node:assert/strict'
import { begin, exercise } from '../src/core.js'
import { removeExercise, planSlot } from '../src/removeExercise.js'
const plan = {
  id: 'a',
  name: 'A',
  items: ['Supino reto', 'Peck deck', 'Tríceps testa com corda'].map((n) => exercise(n)),
}
const plans = [plan, { ...plan, id: 'b' }]
test('Excluir só de hoje preserva ficha e mantém o próximo exercício correto', () => {
  const a = begin(plan)
  const r = removeExercise(a, plans, false)
  assert.equal(r.plans, undefined)
  assert.equal(r.active.items[0].name, 'Peck deck')
  assert.equal(r.active.i, 0)
  assert.equal(planSlot(r.active, plan), 1)
  const both = removeExercise(r.active, plans, true)
  assert.deepEqual(
    both.plans[0].items.map((x) => x.name),
    ['Supino reto', 'Tríceps testa com corda'],
  )
  assert.equal(both.plans[1], plans[1])
  assert.equal(a.items.length, 3)
  assert.throws(() => removeExercise(both.active, plans, false))
})
test('Duplicatas e séries feitas ficam na ocorrência correta', () => {
  const a = begin(plan)
  a.items[2].sets[0].done = true
  a.items.push(structuredClone(begin(plan).items[2]))
  a.i = 3
  assert.throws(() => removeExercise(a, plans, true))
  const r = removeExercise(a, plans, false).active
  assert.equal(r.items[2].sets[0].done, true)
  assert.equal(r.i, 0)
  assert.equal(r.j, 0)
})
test('Ao excluir o último item da lista completa os índices continuam válidos', () => {
  const a = begin(plan)
  a.i = 2
  for (const x of a.items) for (const s of x.sets) s.done = true
  const r = removeExercise(a, plans, true)
  assert.equal(r.active.i, 1)
  assert.equal(r.active.items.length, 2)
  assert.equal(r.plans[0].items.length, 2)
})
test('Exclusão definitiva reconhece a variante padrão da sessão', () => {
  const a = begin(plan)
  assert.equal(planSlot(a, plan), 0)
  assert.equal(removeExercise(a, plans, true).plans[0].items[0].name, 'Peck deck')
})
test('Transfere o aquecimento ao excluir da ficha e da sessão sem registros', () => {
  const p = {
    ...plan,
    items: plan.items.map((x) => ({ ...x, sets: [10, 8, 6].map((n) => ({ min: n, max: n, note: '' })) })),
  }
  p.items[0].sets.unshift({ min: 15, max: 15, note: '[Aquecimento] Leve' })
  const r = removeExercise(begin(p), [p], true)
  assert.equal(r.active.items[0].sets[0].warm, true)
  assert.equal(r.active.items[0].sets[0].done, false)
  assert.equal(r.plans[0].items[0].sets[0].min, 15)
})
