import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, variants } from '../src/core.js'
import { movement, regions } from '../src/movement.js'
import { pose } from '../src/pose.js'
import { readFileSync } from 'node:fs'
const dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
test('Catálogo e variantes com trajetórias contínuas e coordenadas válidas', () => {
  const code = readFileSync('src/pose.js', 'utf8')
  for (const { name } of catalog) {
    const ids = new Set()
    for (const variant of variants[name] || ['']) {
      const m = movement({ name, variant })
      assert.ok(m, name)
      assert.ok(regions[m.focus]?.[1], name)
      assert.ok(code.includes("'" + m.kind + "'"), m.kind)
      ids.add(m.name)
      const start = pose(m, 0)
      let motion = 0
      for (let j = 0; j <= 24; j++) {
        const v = pose(m, j / 24)
        const points = (a) => [
          a.head,
          a.H,
          ...a.arms.flatMap((o) => Object.values(o)),
          ...a.legs.flatMap((o) => Object.values(o)),
        ]
        const lengths = points(v).map((p, i) => dist(p, points(start)[i]))
        assert.ok(lengths.every(Number.isFinite), name)
        if (j === 24) assert.ok(Math.max(...lengths) < 0.01, name)
        motion = Math.max(motion, ...lengths)
        for (const { elbow, hand, shoulder } of v.arms) {
          assert.ok(dist(elbow, hand) < 36 && dist(elbow, shoulder) < 37, name)
        }
        for (const { hip, knee, ankle } of v.legs)
          assert.ok(dist(hip, knee) < 49 && dist(knee, ankle) < 49, name)
        for (const [a, b] of v.parts) assert.ok([...a, ...b].every(Number.isFinite), name)
      }
      if (!['pallof', 'hollow', 'sideplank'].includes(m.kind) && !name.includes('Prancha isométrica'))
        assert.ok(motion > 1, name)
    }
    assert.equal(ids.size, (variants[name] || ['']).length)
  }
})
test('Ênfase do peitoral e variações de aparelho', () => {
  const get = (name, variant) => movement({ name, variant })
  assert.equal(get('Supino reto', 'Exclusivo'), null)
  assert.equal(get('Supino reto adaptado'), null)
  assert.equal(get('Supino reto', 'Halter').name, 'Supino reto com halteres')
  assert.equal(get('Supino inclinado no Smith').focus, 'upper')
  assert.equal(get('Banco supino declinado barra').focus, 'lower')
  assert.equal(get('Supino reto').focus, 'pec')
  assert.ok(
    pose(get('Leg press 45 graus'), 0.5).legs[0].ankle[1] >
      pose(get('Leg press horizontal'), 0.5).legs[0].ankle[1] + 20,
  )
})
