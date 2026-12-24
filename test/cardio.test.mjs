import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,exercise,begin,markActivity,goalPoints,identity,cleanPlan,workVolume} from '../src/core.js'
import {measure,cleanActivity,activityTotals,cardioRecord,isTimed} from '../src/cardio.js'
const get=n=>catalog.find(x=>x.name===n)
test('catalog has complete measurement type and equipment-specific metrics',()=>{
 for(const x of catalog){const m=measure(x);assert.ok(m.kind);assert.ok(Array.isArray(m.fields));for(const f of m.fields){assert.ok(f.label&&f.unit);assert.ok(f.max>=f.min)}}
 const checks=[['Esteira','treadmill',['speed','incline']],['Bicicleta','bike',['speed','resistance','cadence']],['Elíptico','elliptical',['resistance','cadence']],['Escada','stairs',['resistance','steps']],['Remo máquina','row',['resistance','strokes']],['Caminhada do fazendeiro','carry',['load']],['Prancha isométrica frontal','timed',[]],['Abdômen na polia média estático','timed',['load']],['Supino reto','strength',[]],['Corda naval','conditioning',['count']]]
 for(const [name,kind,fields] of checks){const m=measure(get(name));assert.equal(m.kind,kind,name);assert.deepEqual(m.fields.map(f=>f.key),fields,name)}
})
test('treadmill intervals preserve exact elapsed time and distance or actual distance',()=>{
 const x=get('Esteira'),raw={segments:[{seconds:121,metrics:{speed:'5,5',incline:'8',mode:'walk',load:77}},{seconds:179,metrics:{speed:10,incline:0,mode:'run'}}]}
 const activity=cleanActivity(x,raw);assert.equal(activity.seconds,300);assert.equal(activity.segments[0].metrics.load,undefined)
 const total=activityTotals(x,{activity});assert.equal(total.seconds,300);assert.equal(total.estimated,true);assert.equal(total.distance,(121*5.5+179*10)/3600)
 assert.equal(activityTotals(x,{activity:cleanActivity(x,{...raw,actualDistance:'0,75'})}).distance,.75)
 assert.throws(()=>cleanActivity(x,{segments:[{seconds:30,metrics:{speed:45}}]}),/Velocidade/)
 assert.equal(activityTotals(x,{activity:cleanActivity(x,{segments:[{seconds:30,metrics:{speed:5}},{seconds:30,metrics:{}}]})}).distance,null)
})
test('legacy treadmill nonzero load not invented as speed; previous duration preserved',()=>{
 const x=get('Esteira');assert.deepEqual(cardioRecord(x,{weight:10,reps:15}),{segments:[{seconds:900,metrics:{}}],legacy:true})
 assert.equal(activityTotals(x,{weight:10,reps:15}).distance,null)
})
test('activity completion is exact and volume excludes cardio; plans retain only private targets',()=>{
 const p={name:'Teste',items:[exercise('Esteira',1),exercise('Prancha isométrica frontal',1)]};p.items[0].sets[0].metrics={speed:4.5,incline:3}
 assert.equal(cleanPlan(p).items[0].sets[0].metrics,undefined)
 assert.equal(cleanPlan(p,{privateTargets:true}).items[0].sets[0].metrics.speed,4.5)
 const a=begin(p),z=markActivity(a,{segments:[{seconds:61,metrics:{speed:4.5}}]})
 assert.equal(z.items[0].sets[0].activity.seconds,61);assert.equal(z.i,1);assert.equal(workVolume(z),0)
 assert.equal(goalPoints([{...z,end:123}],identity(z.items[0]))[0].seconds,61)
})
