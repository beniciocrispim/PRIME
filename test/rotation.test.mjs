import test from 'node:test'
import assert from 'node:assert/strict'
import {rotation, validOrder} from '../src/rotation.js'
import {routine} from '../src/circle.js'
const data={rotation:{ids:['x','y','z'],first:0,since:100,enabled:true},history:[]}
test('ABC only advances on the expected finished workout, even across weeks',()=>{
 const d=structuredClone(data)
 d.history=[{planId:'x',end:99},{planId:'y',end:110}]
 d.active={planId:'x',pausedAt:113}
 assert.equal(rotation(d).letter,'A')
 for(const [planId,end,letter] of [['x',120,'B'],['x',140,'B'],['extra',180,'B'],['y',864000000,'C'],['z',864000001,'A']]){
   d.history.unshift({planId,end})
   assert.equal(rotation(d).letter,letter)
 }
 d.history.shift()
 assert.equal(rotation(d).letter,'C')
})
test('ABC can start at C, suppresses weekly slots and preserves stored days',()=>{
 const d={...data,rotation:{...data.rotation,first:2},week:Array(7).fill('x'),times:Array(7).fill('12:00')}
 assert.equal(rotation(d).letter,'C')
 assert.deepEqual(routine(d,[{id:'x'}],'test'),[])
 d.rotation.enabled=false
 assert.equal(rotation(d),null)
 assert.equal(d.week[0],'x')
 assert.equal(rotation({}),null)
 assert.equal(validOrder(['x','x','z']),false)
 assert.equal(validOrder(['','y','z']),false)
})
