import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseWorkout } from '../src/training.js'
import {
  begin,
  markSet,
  afterRest,
  weight,
  worksets,
  workVolume,
  effectiveSets,
  cleanPlan,
  seedSet,
} from '../src/core.js'
test('C1 • 26 exercícios, 5 fichas, descanso separado e variantes confirmadas', () => {
  const source = readFileSync('test/fixtures/c1.md', 'utf8')
  const first = parseWorkout(source)
  assert.equal(first.items.length, 21)
  assert.equal(first.recovery.length, 1)
  assert.match(first.recovery[0].notes[0], /alimentação/)
  const lines = source.split('\n')
  for (const r of first.rows.filter((x) => x.error)) {
    assert.ok(r.suggestions.length)
    lines[r.index] = r.raw.replace(r.unknown, r.suggestions[0])
  }
  for (const s of [lines.join('\n'), lines.join('\n').replaceAll('Séries', 'Séries x reps')]) {
    const result = parseWorkout(s)
    assert.deepEqual(result.errors, [])
    assert.equal(result.items.length, 26)
    assert.deepEqual(
      result.plans.map((p) => p.items.length),
      [5, 5, 5, 5, 6],
    )
    assert.ok(result.plans.every(cleanPlan))
    assert.equal(result.items[0].rest, 180)
    assert.equal(result.items[3].rest, 90)
    assert.equal(result.items[23].sets.length, 2)
  }
  assert.equal(
    parseWorkout('Cadeira flexora 3x10 até a falha').items[0].sets[2].note,
    'até a falha',
  )
  assert.equal(parseWorkout('Cadeira flexora 3x até a falha').items.length, 0)
})
test('C2 • série comparável e volume líquido sem apagar o aquecimento', () => {
  const plan = parseWorkout('Cadeira flexora 3 séries: 15 (aquecimento), 12, 10').plans[0]
  let a = begin(plan)
  a = afterRest(markSet(a, 30, 15))
  assert.equal(a.items[0].sets[1].weight, '')
  assert.equal(a.items[0].sets[1].reps, '')
  a = afterRest(markSet(a, 80, 10))
  assert.equal(a.items[0].sets[2].weight, 80)
  const s = a.items[0].sets[2]
  s.weight = ''
  s.manualWeight = true
  assert.equal(seedSet(a).items[0].sets[2].weight, '')
  a = afterRest(markSet(a, 80, 10))
  assert.deepEqual(
    [weight(a), worksets(a).length, workVolume(a), effectiveSets(a).length],
    [2050, 3, 1600, 2],
  )
})
import { packet, readPacket } from '../supabase/functions/prime-journal/packet.js'
test('Pacote privado • ordem estável, rejeita tipo trocado, truncamento e campos fora da faixa', async () => {
  const file = (n) =>
    new Blob([Uint8Array.of(255, 216, 255, n, 1, 1, 1, 1, 1, 255, 217)], { type: 'image/jpeg' })
  const meta = {
    kind: 'post',
    assets: Array.from({ length: 3 }, () => ({ zoom: 1, duration: 0, layers: [] })),
    caption: 'Teste',
  }
  const files = [file(3), file(1), file(2)]
  const bytes = await packet(meta, files).arrayBuffer()
  assert.deepEqual(
    readPacket(bytes).files.map((f) => f[3]),
    [3, 1, 2],
  )
  assert.throws(() => readPacket(bytes.slice(0, -1)))
  const invalid = await packet({ ...meta, kind: 'short' }, files).arrayBuffer()
  assert.throws(() => readPacket(invalid))
  meta.assets[0].zoom = 900
  const zoom = await packet(meta, files).arrayBuffer()
  assert.throws(() => readPacket(zoom))
})
