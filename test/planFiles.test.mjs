import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanPlan,presets} from '../src/core.js'
import {parseWorkout} from '../src/training.js'
import {planText,encodePlans,decodePlans} from '../src/planFiles.js'

test('ABC round trip preserves order, notes, rest and excludes account and session state',()=>{
 const abc=structuredClone(presets.slice(0,3))
 abc[0].profile='private'
 Object.assign(abc[0].items[0].sets[0],{done:true,weight:500,reps:11})
 const file=encodePlans(abc)
 assert.deepEqual(decodePlans(file),abc.map(p=>cleanPlan(p,{privateTargets:true})))
 assert.doesNotMatch(file,/"(id|weight|done|reps|profile)":/)
 const pasted=parseWorkout(planText(abc))
 assert.deepEqual(pasted.errors,[])
 assert.deepEqual(pasted.plans.map(p=>p.name),abc.map(p=>p.name))
})
test('cardio targets and custom exercise survive file import',()=>{
 const p=parseWorkout('Esteira 15 min\nSupino reto 3x8-12').plans[0]
 p.items[0].sets[0].metrics={speed:5.5,incline:3}
 p.items[1].name='Exercício pessoal'
 assert.deepEqual(decodePlans(encodePlans([p]))[0],cleanPlan(p,{privateTargets:true}))
 assert.match(planText([p]),/Velocidade 5.5 km\/h/)
})
test('rejects invalid or unrelated files and partial imports',()=>{
 for(const s of ['','{}','[]','null',JSON.stringify({format:'PRIME-fichas-v1',plans:[presets[0],{}]})])assert.throws(()=>decodePlans(s))
})
