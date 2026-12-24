import test from 'node:test'
import assert from 'node:assert/strict'
import {parseWorkout} from '../src/training.js'
import {cleanPlan} from '../src/core.js'

test('Markdown real: bullets, 3×8–12, dias, tabelas e descanso',()=>{
  const r=parseWorkout('## Segunda: Peito\n- **Supino reto** — 3×8–12 (3 min)\n## Terça: Pernas\n| Exercício | Séries | Repetições | Descanso | Observações |\n|---|---|---|---|---|\n| Leg press horizontal | 3 | 8–12 | 2m30s | ajustar banco |\n| Cadeira flexora | 4 | 10 | 90 s | controle |')
  assert.deepEqual(r.errors,[])
  assert.equal(r.plans.length,2)
  assert.equal(r.plans[0].items[0].rest,180)
  const [leg,flex]=r.plans[1].items
  assert.equal(leg.rest,150)
  assert.deepEqual(leg.sets[0],{min:8,max:12,note:'ajustar banco'})
  assert.equal(flex.sets.length,4)
  assert.ok(r.plans.every(p=>cleanPlan(p)))
})
test('Metas individuais preservam notas das séries, sem inventar uma repetição',()=>{
  const r=parseWorkout('Tríceps testa com corda 3 séries: 15 (aquecimento), 8, 6 (controle)')
  assert.deepEqual(r.errors,[])
  assert.deepEqual(r.items[0].sets,[{min:15,max:15,note:'aquecimento'},{min:8,max:8,note:''},{min:6,max:6,note:'controle'}])
  assert.equal(r.items[0].rest,90)
  assert.equal(r.rows[0].defaultRest,true)
  assert.equal(parseWorkout('Tríceps testa com corda 4 séries: 15/8/6').errors.length,1)
})
test('Reps por lado, tempo, nomes com acentos e sinônimos explícitos',()=>{
  const r=parseWorkout('Afundo lateral 3x10 por lado (90s)\nEsteira 15 min\nPrancha frontal 3x30s\nTriceps barra polia 4X12')
  assert.deepEqual(r.errors,[])
  assert.equal(r.items[0].sides,true)
  assert.equal(r.items[1].unit,'min')
  assert.equal(r.items[2].unit,'s')
  assert.equal(r.items[3].name,'Tríceps na polia com barra')
  assert.equal(r.rows[3].alias,true)
})
test('Erros, ambiguidade e limites nunca somem do resultado',()=>{
  const t=['Flexora 3x10','Cadeira flexora 99x12','Cadeira flexora 3x12 descanso 700s','Esteira 3x12 reps','Leg press horizontal 3x6-2','Cadeira flexora 3x10','Cadeira flexora 3x15 (8)']
  const r=parseWorkout(t.join('\n'))
  assert.equal(r.errors.length,5)
  assert.equal(r.rows.length,t.length)
  assert.ok(r.rows[0].suggestions.includes('Cadeira flexora'))
  assert.equal(r.items[1].sets[0].note,'8')
  assert.equal(r.items[1].rest,90)
  assert.equal(parseWorkout(Array(36).fill('Cadeira flexora 3x10').join('\n')).errors.length,1)
})
test('Colunas extras nunca viram carga registrada ou desaparecem',()=>{
  const r=parseWorkout('| Nº | Exercício | Séries | Reps | Carga |\n|---|---|---|---|---|\n| 1 | Flexora | 3 | 12 | 50 kg |')
  assert.equal(r.rows[0].nameColumn,1)
  const a=parseWorkout('| Nº | Exercício | Séries | Reps | Carga |\n|---|---|---|---|---|\n| 1 | Cadeira flexora | 3 | 12 | 50 kg |')
  assert.equal(a.items[0].sets[0].note,'Carga: 50 kg')
  assert.equal(a.items[0].sets[0].weight,undefined)
})
