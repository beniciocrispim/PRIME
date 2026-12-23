import test from 'node:test'
import assert from 'node:assert/strict'
import {
  catalog,
  presets,
  defaults,
  begin,
  cleanPlan,
  markSet,
  nextOpen,
  afterRest,
  total,
  performed,
  worksets,
  complete,
  findLast,
  weight,
  clock,
  goalPoints,
  identity,
  exercise,
} from '../src/core.js'
import { readFileSync } from 'node:fs'
test('Catálogo e modelos têm nomes, grupos, metas e séries válidos', () => {
  assert.equal(catalog.length, 219)
  assert.equal(new Set(catalog.map((x) => x.name)).size, 219)
  assert.equal(presets.length, 10)
  for (const p of presets) {
    assert.ok(cleanPlan(p))
    assert.ok(p.items.every((x) => catalog.some((y) => y.name === x.name)))
  }
  assert.deepEqual(defaults().history, [])
})
test('Segunda mantém a sequência, intervalos e observações da ficha', () => {
  const a = presets[0].items
  assert.equal(total(presets[0]), 25)
  assert.deepEqual(
    a.map((x) => x.sets.map((s) => s.min)),
    [
      [15, 12, 8, 6],
      [15, 12, 8, 6],
      [12, 12, 12],
      [15, 8, 6],
      [12, 12, 12],
      [10, 10, 10, 10],
      [10, 10, 10, 10],
    ],
  )
  assert.equal(a[5].sets[0].max, 12)
  for (let i of [0, 1]) {
    assert.match(a[i].sets[2].note, /2 reps antes da falha/)
    assert.equal(a[i].sets[3].note, 'Até a falha')
  }
  assert.equal(a[0].sets[0].note, 'Aquecimento')
})
test('Terça inclui oito exercícios e 29 séries, com afundo por lado e sem stiff', () => {
  const p = presets[1]
  assert.deepEqual(
    p.items.map((x) => x.name),
    [
      'Panturrilha em pé',
      'Abdução na máquina',
      'Afundo lateral',
      'Leg press horizontal',
      'Cadeira flexora',
      'Cadeira extensora',
      'Bom dia articulado invertido',
      'Abdominal no chão',
    ],
  )
  assert.equal(total(p), 29)
  assert.equal(p.items[2].sides, true)
  assert.equal(p.items[6].sets.length, 4)
})
test('Carga brasileira, cronômetro, persistência, passagem de série, referência', () => {
  const a = begin(presets[0], 100)
  const z = markSet(a, '27,5', 9, 300)
  assert.equal(z.rest.end, 90300)
  assert.equal(clock((z.rest.end - 300) / 1000), '01:30')
  assert.equal(weight(z), 247.5)
  const r = afterRest(JSON.parse(JSON.stringify(z)))
  assert.equal(r.j, 1)
  assert.equal(r.rest, null)
  assert.equal(performed(r.items[0])[0].weight, 27.5)
  assert.equal(findLast([z], a.items[0]).name, a.items[0].name)
  assert.deepEqual(worksets(a), [])
})
test('Percorre todas as séries das dez fichas, sem repetir nem bloquear', () => {
  for (const p of presets) {
    let z = begin(p)
    for (let n = 0; n < total(p); n++) {
      assert.ok(nextOpen(z))
      assert.equal(worksets(z).length, n)
      z = afterRest(markSet(z, 0, 12))
    }
    assert.equal(nextOpen(z), null)
    assert.ok(z.items.every(complete))
    assert.equal(worksets(z).length, total(p))
  }
})
test('Pular uma opção preserva a contagem de exercícios completos', () => {
  let a = begin(presets[1])
  a.items[1].skipped = true
  for (let j = 0; j < 4; j++) a = afterRest(markSet(a, 10, 12))
  assert.equal(a.i, 2)
  assert.equal(a.items.filter(complete).length, 1)
  a = markSet(a, 5, 8)
  assert.equal(weight(a), 560)
})
test('Não mistura as cargas das variantes do supino', () => {
  const a = begin(presets[0])
  a.i = 2
  const h = markSet(a, 40, 10)
  const x = h.items[2]
  assert.equal(x.variant, 'Máquina')
  assert.equal(findLast([h], { ...x, variant: 'Smith' }), undefined)
  assert.equal(goalPoints([h], identity(x))[0].volume, 400)
})
test('Validações impedem números incorretos e observações enormes', () => {
  const a = begin(presets[0])
  for (const [w, r] of [
    ['', 10],
    [-2, 4],
    [9, 0],
    [5, 1.5],
    ['2.3.1', 9],
    [8, 10000],
    [9999, 3],
  ])
    assert.throws(() => markSet(a, w, r))
  const p = structuredClone(presets[2])
  p.items[0].sets[0].max = 0
  assert.equal(cleanPlan(p), null)
  assert.equal(cleanPlan({ name: 'Oi', items: 'objeto' }), null)
  assert.equal(cleanPlan({ name: 'Oi', items: [{}] }), null)
})
test('Compartilhamento da ficha não envia registros, códigos, datas ou cargas', () => {
  const a = markSet(begin(presets[2]), 80, 12)
  const p = cleanPlan(a)
  assert.equal('start' in p, false)
  assert.equal('planId' in p, false)
  assert.deepEqual(Object.keys(p.items[0].sets[0]), ['min', 'max', 'note'])
})
test('Séries por tempo não entram no volume de musculação', () => {
  const x = exercise('Esteira', 1, 10)
  x.rest = 0
  const a = markSet(begin({ name: 'T', items: [x] }), 70, 15)
  assert.equal(a.rest, null)
  assert.equal(weight(a), 0)
})
test('Arquivo de avaliação sem links para recursos externos nem credenciais', () => {
  const html = readFileSync('ABRIR-PRIME.html', 'utf8')
  assert.match(html, /data:font\/woff;base64,/)
  assert.doesNotMatch(
    html,
    /<script [^>]*src=|<link [^>]*href=|sb_secret_|sb_publishable_|service_role|src="\/assets\//i,
  )
})
