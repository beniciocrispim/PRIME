// Exercise-specific measurement semantics. Historic values are never recast as
// speed, distance or resistance; only legacy timed values are interpreted.
const normalize = n => String(n || '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
const field = (key,label,unit,max,step=1,min=0) => ({key,label,unit,max,step,min})
const speed=field('speed','Velocidade','km/h',40,.1)
const incline=field('incline','Inclinação','%',45,.5,-15)
const resistance=field('resistance','Resistência','nível',100,.5)
const cadence=field('cadence','Cadência','rpm',250,1)
const strokes=field('strokes','Remadas','por min',100,1)
const steps=field('steps','Passos','por min',300,1)
const count=field('count','Quantidade','reps',9999,1)
export function measure(x){
 const n=normalize(x?.name),g=x?.group
 if(/caminhada do fazendeiro/.test(n))return {kind:'carry',fields:[field('load','Carga','kg',5000,.5)],distance:true}
 if(/esteira|caminhada|corrida(?! estacionaria)/.test(n)&& (g==='Cardio'||/esteira/.test(n)))return {kind:'treadmill',fields:[speed,incline],distance:true,mode:true}
 if(/bicicleta|bike|spinning/.test(n))return {kind:'bike',fields:[speed,resistance,cadence],distance:true}
 if(/eliptic/.test(n))return {kind:'elliptical',fields:[resistance,cadence],distance:true}
 if(/remo maquina|remo indoor|rowing/.test(n))return {kind:'row',fields:[resistance,strokes],distance:true}
 if(/escada$/.test(n))return {kind:'stairs',fields:[resistance,steps],distance:false}
 if(g==='Cardio'||/corda naval/.test(n))return {kind:'conditioning',fields:[count],distance:/escada de agilidade/.test(n)}
 if(x.unit==='s'||x.unit==='min'||/isometric[oa]|estatic[oa]|alongamento/.test(n)){
  const weighted = /polia|halter|barra|anilha|caneleira|com peso/.test(n)||x.weighted===true
  return {kind:'timed',fields:weighted?[field('load','Carga','kg',5000,.5)]:[],distance:false}
 }
 return {kind:'strength',fields:[],distance:false}
}
export const isCardio=x=>!['strength','timed'].includes(measure(x).kind)
export const isTimed=x=>measure(x).kind!=='strength'
export function metricValue(raw,f){
 if(raw==null||String(raw).trim()==='')return undefined
 const val=Number(String(raw).replace(',','.'))
 if(!Number.isFinite(val)||val<f.min||val>f.max)throw Error(f.label+': informe um valor entre '+f.min+' e '+f.max+'.')
 return val
}
export function cleanMetrics(x,input={}){
 const m=measure(x),out={}
 for(const f of m.fields){const v=metricValue(input[f.key],f);if(v!==undefined)out[f.key]=v}
 if(m.mode&&['walk','run','mixed'].includes(input.mode))out.mode=input.mode
 return out
}
export function validSeconds(raw){const v=Number(raw); if(!Number.isInteger(v)||v<1||v>359999)throw Error('Informe uma duração entre 1 segundo e 99h59min59s.');return v}
export function cardioRecord(x,s){
 if(Array.isArray(s.activity?.segments))return s.activity
 const seconds=x.unit==='min'?Number(s.reps)*60:x.unit==='s'?Number(s.reps):0
 if(!Number.isFinite(seconds)||seconds<=0)return {segments:[]}
 const metrics={}
 if(measure(x).fields.some(f=>f.key==='load')&&s.weight!==''&&Number.isFinite(Number(s.weight)))metrics.load=Number(s.weight)
 return {segments:[{seconds,metrics}],legacy:true}
}
export function cleanActivity(x,raw){
 if(!raw||!Array.isArray(raw.segments)||raw.segments.length<1||raw.segments.length>100)throw Error('Registre de 1 a 100 etapas com duração.')
 const segments=raw.segments.map(s=>({seconds:validSeconds(s.seconds),metrics:cleanMetrics(x,s.metrics)}))
 const seconds=validSeconds(segments.reduce((sum,s)=>sum+s.seconds,0))
 const distance=measure(x).distance?metricValue(raw.actualDistance,field('actualDistance','Distância real','km',1000,.001)):undefined
 return {segments,seconds,...(distance!==undefined?{actualDistance:distance}:{})}
}
export function activityTotals(x,s){
 const r=cardioRecord(x,s),segments=r.segments||[]
 const seconds=segments.reduce((a,v)=>a+Number(v.seconds||0),0)
 const speedDuration=segments.filter(v=>Number.isFinite(v.metrics?.speed)).reduce((a,v)=>a+v.seconds,0)
 const estimate=speedDuration>0&&speedDuration===seconds?segments.reduce((a,v)=>a+v.metrics.speed*v.seconds/3600,0):null
 return {seconds,distance:r.actualDistance??estimate,estimated:r.actualDistance==null&&estimate!==null,segments:segments.length}
}
export const activityLabel=(x,s)=>{const t=activityTotals(x,s);const sec=t.seconds;const tm=[Math.floor(sec/3600),Math.floor(sec%3600/60),sec%60].map(v=>String(v).padStart(2,'0')).join(':');return tm+(t.distance!=null?' · '+Number(t.distance.toFixed(3)).toLocaleString('pt-BR')+' km'+(t.estimated?' (estim.)':''):'')}
export const activityDetails=(x,s)=>{const r=cardioRecord(x,s),m=measure(x);return r.segments.map((v,i)=>'Etapa '+(i+1)+' · '+v.seconds+' s'+m.fields.filter(f=>v.metrics?.[f.key]!=null).map(f=>' · '+f.label+': '+v.metrics[f.key]+' '+f.unit).join('')+(v.metrics?.mode?' · '+({walk:'Caminhada',run:'Corrida',mixed:'Misto'}[v.metrics.mode]||''):'')).join('\n')}
