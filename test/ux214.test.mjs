import { strict as assert } from 'node:assert'
import test from 'node:test'
import {begin,markSet,afterRest,seedSet,exercise,catalog} from '../src/core.js'
import {googleCalendarUrl} from '../src/circle.js'
import {buildWorkoutPrompt} from '../src/workoutPrompt.js'
import {parseWorkout} from '../src/training.js'
const source={name:'Teste',items:[exercise(catalog.find(x=>x.name==='Leg press horizontal'),3),exercise(catalog.find(x=>x.name==='Cadeira extensora'),2)]}
test('Próxima série mantém os valores registrados, sem substituir edições nem copiar para outro exercício',()=>{
 const a=begin(source)
 let b=markSet(a,93,12,1000)
 assert.equal(b.items[0].sets[1].weight,93)
 assert.equal(b.items[0].sets[1].reps,12)
 assert.equal(b.items[0].sets[1].done,false)
 assert.equal(a.items[0].sets[1].weight,'')
 b=afterRest(b)
 assert.equal(b.j,1)
 b.items[0].sets[2].weight=100
 b=markSet(b,92,11,2000)
 assert.equal(b.items[0].sets[2].weight,100)
 assert.equal(b.items[0].sets[2].reps,11)
 b=afterRest(b)
 b=afterRest(markSet(b,100,11,3000))
 assert.equal(b.i,1)
 assert.equal(b.items[1].sets[0].weight,'')
 assert.equal(b.items[1].sets[0].reps,'')
 const old=begin(source)
 old.items[0].sets[0]={...old.items[0].sets[0],done:true,weight:0,reps:12}
 old.j=1
 assert.equal(seedSet(old).items[0].sets[1].weight,0)
})
test('Google Agenda: link de evento com UTC, fuso, duração e caracteres codificados',()=>{
 const url=new URL(googleCalendarUrl({title:'Peito & tríceps',starts_at:'2026-12-24T18:15:00-03:00',minutes:60,place:'Academia São João'},'America/Sao_Paulo'))
 assert.equal(url.hostname,'calendar.google.com')
 assert.equal(url.pathname,'/calendar/r/eventedit')
 assert.equal(url.searchParams.get('dates'),'20261224T211500Z/20261224T221500Z')
 assert.equal(url.searchParams.get('text'),'PRIME | Peito & tríceps')
 assert.equal(url.searchParams.get('location'),'Academia São João')
 assert.equal(url.searchParams.get('stz'),'America/Sao_Paulo')
 assert.equal(googleCalendarUrl({starts_at:'invalid',minutes:60}),'')
})
test('Prompt inclui preferências e nomes de exercícios, saída exigida é compatível com importação',()=>{
 const text=buildWorkoutPrompt({goal:'Força',age:'Até 17 anos',days:['Segunda','Quarta'],minutes:45,equipment:'Academia',machines:'Smith, leg press',notes:'Prefiro máquinas'},[{name:'Exercício pessoal',group:'Quadríceps',unit:'rep'}])
 assert.match(text,/Faixa etária: Até 17 anos/)
 assert.match(text,/Segunda, Quarta/)
 assert.match(text,/45 minutos/)
 assert.match(text,/Leg press horizontal/)
 assert.match(text,/Exercício pessoal/)
 assert.match(text,/Nome exato do exercício 3x8-12 descanso 90 s/)
 const r=parseWorkout('Segunda: Pernas\nLeg press horizontal 3x8-12 descanso 90 s\nQuarta: Pernas\nCadeira extensora 3x12 descanso 90 s')
 assert.equal(r.errors.length,0)
 assert.equal(r.plans.length,2)
 assert.equal(r.items[0].rest,90)
})
