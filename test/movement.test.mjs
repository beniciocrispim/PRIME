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

test('Manoplas permanecem nas mãos e as alavancas giram sem mudar de tamanho', () => {
  for (const name of ['Peck deck', 'Peck deck na máquina', 'Crucifixo invertido máquina']) {
    for (let i = 0; i <= 48; i++) {
      const { parts, arms } = pose(movement({ name }), i / 48)
      const grips = parts.filter((p) => p[3] === 'grip')
      assert.equal(grips.length, 2)
      for (const [j, [a, b]] of grips.entries()) {
        const { hand, shoulder, elbow } = arms[j]
        assert.ok(
          dist(
            hand,
            a.map((x, k) => (x + b[k]) / 2),
          ) < 1e-6,
        )
        assert.ok(Math.abs(dist(hand, elbow) - 30) < 1e-6)
        assert.ok(Math.abs(dist(shoulder, elbow) - 32) < 1e-6)
        const pivot = [j ? 21 : -21, 161, 0]
        const top = [a[0], 161, a[2]]
        assert.ok(parts.some(([u, v]) => dist(u, pivot) < 1e-6 && dist(v, top) < 1e-6))
        assert.ok(Math.abs(dist(pivot, top) - 59) < 1e-6)
      }
    }
  }
})
test('A plataforma mantém a distância dos pés e as guias do Smith ficam fixas', () => {
  for (const name of [
    'Leg press horizontal',
    'Leg press 45 graus',
    'Agachamento no Smith',
    'Agachamento búlgaro no Smith',
  ]) {
    for (let i = 0; i <= 24; i++) {
      const { parts, legs, arms } = pose(movement({ name }), i / 24)
      if (name.includes('Smith')) {
        for (const arm of arms) assert.ok(Math.abs(arm.hand[2] + 5) < 1e-6)
      } else {
        const [a, b] = parts.find((p) => p[3] === 'platform')
        assert.ok(Math.abs(dist(a, b) - 40) < 1e-6)
        for (const { ankle } of legs)
          assert.ok(
            Math.abs(((ankle[1] - a[1]) * (b[2] - a[2]) - (ankle[2] - a[2]) * (b[1] - a[1])) / 40 - 8) < 1e-6,
          )
      }
    }
  }
})

test('Rosca direta com halteres mantém pegada transversal e flexão simultânea', () => {
  const data = movement({ name: 'Rosca direta halter' })
  const initial = pose(data, 0)
  for (let i = 0; i <= 32; i++) {
    const { arms, parts } = pose(data, i / 32)
    const plates = parts.filter((p) => p[3] === 'weight')
    assert.equal(plates.length, 4)
    for (const [a, b] of plates) assert.equal(a[2], b[2])
    assert.equal(arms[0].hand[1], arms[1].hand[1])
    for (const [index, { elbow, hand }] of arms.entries()) {
      assert.deepEqual(elbow, initial.arms[index].elbow)
      assert.ok(Math.abs(dist(elbow, hand) - 30) < 1e-6)
    }
  }
  assert.ok(pose(data, 0.5).arms[0].hand[1] > initial.arms[0].hand[1] + 45)
})
