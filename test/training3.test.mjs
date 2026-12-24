import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseWorkout} from '../src/training.js'
import {begin,exercise,catalog,markSet,afterRest,seedSet,workVolume,completedWorksets,completedWarmsets,worksets,weight,cleanPlan,identity} from '../src/core.js'

const fixture=readFileSync(new URL('./fixtures/ficha-c1.md',import.meta.url),'utf8')
test('C1: a ficha original reconhece todas as linhas sem descartar recuperação e pede confirmação de máquina',()=>{
 const r=parseWorkout(fixture)
 assert.equal(r.items.length,21)
 assert.equal(r.errors.length,5)
 assert.equal(r.recovery.length,1)
 assert.match(r.recovery[0].name,/Sábado e domingo/)
 assert.equal(r.plans.length,5)
 const map=r.rows.filter(x=>x.error)
 assert.ok(map.every(x=>x.name&&x.body&&x.suggestions.length))
 assert.equal(map.filter(x=>x.name==='Rosca Scott na máquina').length,2)
 assert.ok(map.find(x=>x.name==='Rosca Scott na máquina').suggestions.length>1)
 // The person chooses these variants explicitly (fixture only). Another choice remains possible.
 const fixed=fixture.replaceAll('Desenvolvimento articulado |','Desenvolvimento articulado aberto |')
  .replaceAll('Elevação lateral na máquina |','Elevação lateral articulada |')
  .replaceAll('Rosca Scott na máquina |','Bíceps máquina Scott |')
 const out=parseWorkout(fixed)
 assert.deepEqual(out.errors,[])
 assert.equal(out.plans.length,5)
 assert.equal(out.items.length,26)
 assert.equal(out.items.reduce((n,x)=>n+x.sets.length,0),77)
 assert.equal(out.items[0].rest,180)
 assert.ok(out.plans.every(cleanPlan))
})
test('personal exercise resolves repeated name without updating global exercise catalog',()=>{
 const custom={name:'Elevação lateral na máquina',group:'Ombros',gear:'Máquina',unit:'rep'}
 const out=parseWorkout(fixture,[custom])
 assert.equal(out.items.filter(x=>x.name===custom.name).length,2)
 assert.equal(parseWorkout(fixture).items.filter(x=>x.name===custom.name).length,0)
 assert.ok(!catalog.some(x=>x.name===custom.name))
})
test('C2: warming up does not seed the first working set; warm and raw metrics remain distinct',()=>{
 const x=exercise(catalog.find(x=>x.name==='Leg press horizontal'),3)
 x.sets[0].note='aquecimento'
 let a=begin({id:'qa',name:'Pernas',items:[x]},1000)
 a=afterRest(markSet(a,30,15,1000))
 assert.equal(a.items[0].sets[1].weight,'')
 assert.equal(a.items[0].sets[1].reps,'')
 a=afterRest(markSet(a,80,10,2000))
 assert.equal(a.items[0].sets[2].weight,80)
 assert.equal(a.items[0].sets[2].reps,10)
 a=afterRest(markSet(a,80,10,3000))
 assert.equal(weight(a),2050)
 assert.equal(worksets(a).length,3)
 assert.equal(workVolume(a),1600)
 assert.equal(completedWorksets(a).length,2)
 assert.equal(completedWarmsets(a).length,1)
})
test('seed preserves manual values and does not propagate into a different apparatus',()=>{
 const item=exercise(catalog.find(x=>x.name==='Supino reto'),3)
 let a=begin({name:'Supino',items:[item]})
 a=afterRest(markSet(a,0,10))
 assert.equal(a.items[0].sets[1].weight,0)
 a.items[0].sets[1].weight='20';a.items[0].sets[1].reps=6
 assert.equal(seedSet(a).items[0].sets[1].weight,'20')
 a.items[0].variant='Smith'
 a.items[0].sets[1].weight='';a.items[0].sets[1].reps=''
 assert.equal(seedSet(a).items[0].sets[1].weight,'')
 assert.notEqual(identity({...item,unit:'s'}),identity(item))
})
test('explicit effort note is preserved and bare failure target is not invented',()=>{
 let a=parseWorkout('Cadeira flexora 3x10 até a falha')
 assert.equal(a.items[0].sets[0].note,'até a falha')
 assert.equal(a.items[0].sets[0].min,10)
 assert.equal(parseWorkout('Cadeira flexora 3x até a falha').items.length,0)
 assert.equal(parseWorkout('| Exercício | Séries | Descanso |\n| Leg press horizontal | 3 | 90s |').errors.length,1)
})

test('explicit warm-up choice is compatible with shared plan schema, then becomes a raw session boolean',()=>{
 const x=exercise(catalog.find(x=>x.name==='Leg press horizontal'),2)
 x.sets[0].warm=true
 x.sets[1].note='aquecimento antigo';x.sets[1].warm=false
 const plan=cleanPlan({name:'Treino',items:[x]})
 assert.deepEqual(Object.keys(plan.items[0].sets[0]).sort(),['max','min','note'])
 assert.match(plan.items[0].sets[0].note,/Aquecimento/)
 const sem=begin(plan)
 assert.equal(sem.items[0].sets[0].warm,true)
 assert.equal(sem.items[0].sets[1].warm,false)
})
test('automatic carry is cleared if the set changes from work to warm-up, but manual input remains',()=>{
 const x=exercise(catalog.find(x=>x.name==='Leg press horizontal'),3)
 let a=afterRest(markSet(begin({name:'Treino',items:[x]}),66,12))
 const next=a.items[0].sets[1];next.warm=true
 assert.equal(seedSet(a).items[0].sets[1].weight,'')
 next.weight=24;next.autoWeight=false
 assert.equal(seedSet(a).items[0].sets[1].weight,24)
})
test('rescheduling or skipping one recurring session preserves weekly series',async()=>{
 const {routine}=await import('../src/circle.js')
 const data={week:['plan','','','','','',''],times:['16:30','','','','','',''],routineExceptions:{'2026-12-28':{time:'19:37'},'2027-01-04':{cancelled:true}}}
 const plan={id:'plan',name:'Treino',items:[exercise(catalog.find(x=>x.name==='Leg press horizontal'),3)]}
 const rows=routine(data,[plan],'qa',new Date('2026-12-28T12:00:00'),15)
 assert.equal(rows.length,2)
 assert.match(rows[0].id,/2026-12-28/)
 assert.equal(new Date(rows[0].starts_at).getHours(),19)
 assert.equal(new Date(rows[0].starts_at).getMinutes(),37)
 assert.match(rows[1].id,/2027-01-11/)
 assert.equal(new Date(rows[1].starts_at).getHours(),16)
})
test('24h input accepts any minute and rejects invalid boundaries',async()=>{
 const {parseClock}=await import('../src/circle.js')
 assert.equal(parseClock('04:30'),'04:30')
 assert.equal(parseClock('1630'),'16:30')
 assert.equal(parseClock('19h37'),'19:37')
 assert.equal(parseClock('23:59'),'23:59')
 assert.equal(parseClock('00:00'),'00:00')
 for(const invalid of ['24:00','16:60','161','mal formado','']) {
   // Three valid digits form HMM; 161 means 1:61 and is invalid.
   assert.equal(parseClock(invalid),'')
 }
})
