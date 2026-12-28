import test from 'node:test'
import assert from 'node:assert/strict'
import { begin, cleanPlan, presets, markSet, afterRest, exercise } from '../src/core.js'
import { restartSource, refreshSession, replacement } from '../src/sessionPlan.js'
const plan={...cleanPlan(presets[0]),id:'a'}
const swap={...plan,items:[exercise('Leg press horizontal'),...plan.items.slice(1)]}
test('changing A updates the pending session, never B, and respects order and time',()=>{
 const a=begin(plan,120)
 const next=refreshSession(a,swap)
 assert.equal(next.items[0].name,'Leg press horizontal')
 assert.equal(next.start,120)
 assert.equal(next.id,a.id)
 assert.equal(refreshSession(a,{...swap,id:'b'}),null)
 assert.equal(a.items[0].name,plan.items[0].name)
})
test('no logs move to another exercise, even when a prior set prefilled the next',()=>{
 const a=afterRest(markSet(afterRest(markSet(begin(plan),5,15)),10,12))
 const b=refreshSession(a,swap)
 assert.equal(b.items[0].sets[0].weight,'')
 assert.equal(b.items.at(-1).sets[1].weight,10)
 assert.equal(b.items.at(-1).skipped,true)
 const sorted=refreshSession(a,{...plan,items:plan.items.slice().reverse()})
 assert.equal(sorted.i,plan.items.length-1)
 assert.equal(sorted.items[sorted.i].sets[1].weight,10)
})
test('unsubmitted manual input and cardio drafts are never silently erased',()=>{
 for(const edits of [{weight:'22'},{comment:'nota'},{activityDraft:{ms:100}}]){
  const a=begin(plan)
  Object.assign(a.items[0].sets[0],edits)
  assert.equal(refreshSession(a,swap),null)
 }
})
test('restart clears session-only fields and uses latest saved prescription',()=>{
 const a={...markSet(begin(plan),12,15),eventId:'event',pausedAt:123}
 for(const source of [[swap],[]]){
  const b=begin(restartSource(a,source))
  assert.notEqual(a.id,b.id)
  assert.equal(b.planId,a.planId)
  assert.equal(b.eventId,'event')
  assert.equal(b.items[0].name,(source[0]||plan).items[0].name)
  assert.equal(b.rest,null)
  assert.equal(b.pausedAt,undefined)
  assert.equal(b.items[0].sets[0].done,false)
  assert.equal(b.items[0].sets[0].weight,'')
 }
})
test('switching exercise retains compatible targets but not recorded weight',()=>{
 const a=markSet(begin(plan),12,15)
 const x=replacement(a.items[0],exercise('Leg press horizontal'))
 assert.equal(x.sets[0].min,15)
 assert.equal(x.sets[0].weight,undefined)
 assert.equal(replacement(x,exercise('Esteira')).sets[0].min,10)
})
