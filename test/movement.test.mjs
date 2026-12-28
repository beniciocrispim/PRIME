import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, variants } from '../src/core.js'
import { movement } from '../src/movement.js'
import manifest from '../tools/media.json' with { type: 'json' }
import { readFileSync } from 'node:fs'

test('Catálogo e variantes possuem referência explícita e arquivos verificados', () => {
  const diagrams = readFileSync('src/Diagram.jsx', 'utf8')
  const used = new Set()
  for (const { name } of catalog) {
    const options = variants[name] || ['']
    const ids = new Set()
    for (const variant of options) {
      const m = movement({ name, variant })
      assert.ok(m, name)
      ids.add(JSON.stringify(m.media))
      if (m.type === 'Esquema') assert.ok(diagrams.includes("'" + m.media + "'"), m.media)
      else
        for (const file of m.media) {
          assert.match(file, /^[a-z0-9-]+\.(mp4|jpg|svg)$/)
          assert.match(manifest[file][1], /^[a-f0-9]{64}$/)
          used.add(file)
        }
    }
    assert.equal(ids.size, options.length)
  }
  assert.equal(used.size, Object.keys(manifest).length)
})
test('Sem sugestões por aproximação para exercícios pessoais ou variantes desconhecidas', () => {
  assert.equal(movement({ name: 'Supino reto', variant: 'Exclusivo' }), null)
  assert.equal(movement({ name: 'Supino reto adaptado' }), null)
  assert.equal(movement({ name: 'Leg press horizontal' }).media, 'horizontal')
  assert.equal(movement({ name: 'Supino reto', variant: 'Halter' }).media[0], 'dumbbell-bench-press.mp4')
})
