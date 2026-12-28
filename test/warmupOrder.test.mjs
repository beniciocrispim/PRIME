import test from 'node:test'
import assert from 'node:assert/strict'
import { begin, exercise, freeSet, isWarm, total } from '../src/core.js'
import { reorderExercises, refreshSession } from '../src/sessionPlan.js'

function item(name,warm) {
  const x = exercise(name)
  x.sets = [10,8].map(n=>({min:n,max:n,note:''}))
  x.sets.push(freeSet('Pesada'))
  if (warm) x.sets.unshift({min:15,max:15,note:'[Aquecimento] Leve'})
  return x
}
const plan={id:'A',name:'A',items:[item('Supino inclinado com halteres',true),item('Supino máquina vertical'),item('Desenvolvimento de ombro',true),item('Peck deck')]}
const moved={...plan,items:reorderExercises(plan.items,1,0)}
test('Setas e arraste transferem uma única série por grupo, inclusive intercalado',()=>{
  assert.deepEqual(moved.items.map(x=>x.sets.length),[4,3,4,3])
  assert.ok(isWarm(moved.items[0].sets[0]))
  assert.equal(moved.items[1].sets[0].min,10)
  assert.equal(total(moved),total(plan))
  assert.deepEqual(reorderExercises(moved.items,0,1),plan.items)
  const dragged=reorderExercises(plan.items,3,0)
  assert.equal(dragged[0].name,'Peck deck')
  assert.deepEqual(dragged.map(x=>x.sets.length),[4,3,3,4])
  const s=refreshSession(begin(plan),moved)
  assert.equal(s.i,0)
  assert.equal(s.items[0].sets[0].min,15)
})
test('Preserva aquecimento já registrado e campos digitados na sessão',()=>{
  for(const values of [{done:true,reps:15,weight:8},{weight:'10'}]){
    const s=begin(plan)
    Object.assign(s.items[0].sets[0],values)
    const r=refreshSession(s,moved)
    assert.equal(r.i,1)
    assert.deepEqual(r.items[1].sets,s.items[0].sets)
    assert.equal(r.items[0].sets.length,3)
    assert.equal(total(r),total(plan))
  }
})
test('Preserva séries personalizadas e aquecimentos independentes',()=>{
  const a=structuredClone(plan.items)
  a[0].sets[0].note='[Aquecimento] Específico'
  assert.equal(reorderExercises(a,1,0)[1].sets.length,4)
  assert.equal(reorderExercises([plan.items[0],item('Peck deck',true)],1,0)[1].sets.length,4)
})
