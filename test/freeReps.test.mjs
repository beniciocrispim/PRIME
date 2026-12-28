import test from 'node:test'
import assert from 'node:assert/strict'
import {exercise,freeSet,freeReps,target,begin,seedSet,cleanPlan,isWarm} from '../src/core.js'
import {parseWorkout} from '../src/training.js'
import {planText,encodePlans,decodePlans} from '../src/planFiles.js'
const x=exercise('Peck deck')
x.sets=[{min:15,max:15,note:'[Aquecimento] Leve'},{min:10,max:10,note:''},{min:8,max:8,note:''},freeSet('Última série')]
const plan=cleanPlan({name:'Treino A',items:[x]})
test('Série livre mantém a carga mas espera o registro de repetições',()=>{
  const a=begin(plan)
  Object.assign(a.items[0].sets[2],{done:true,weight:12,reps:8})
  const sets=seedSet(a,0,3).items[0].sets
  assert.deepEqual(sets.map(target),['15','10','8','Livre'])
  assert.deepEqual(sets.map(isWarm),[true,false,false,false])
  assert.equal(sets[3].reps,'')
  assert.equal(sets[3].weight,12)
  assert.equal(freeReps({min:1,max:9999,note:''}),false)
})
test('Séries livres sobrevivem à exportação e importação',()=>{
  assert.ok(freeReps(decodePlans(encodePlans([plan]))[0].items[0].sets[3]))
  const text=planText([plan])
  assert.ok(!text.includes('9999'))
  const parsed=parseWorkout(text)
  assert.deepEqual(parsed.errors,[])
  assert.ok(freeReps(parsed.items[0].sets[3]))
})
