import { begin, cleanPlan, exercise, variants, isWarm } from './core.js'
import { isTimed } from './cardio.js'

export function replacement(original, item) {
  const next=exercise(item,original.sets.length)
  if (original.unit===item.unit && !isTimed(original) && !isTimed(item)) {
    next.rest=original.rest
    next.sets=original.sets.map(({min,max,note,warm})=>({min,max,note,warm}))
  }
  return next
}

const key=x=>JSON.stringify([x.name,x.variant||variants[x.name]?.[0]||'',x.gear,x.unit,!!x.sides])
const filled=v=>v!=null && v!==''
const entered=s=>s.done || s.activityDraft || s.activity || filled(s.rir) || s.comment || s.restOverride!=null ||
  (!s.autoWeight&&filled(s.weight)) || (!s.autoReps&&filled(s.reps))
export function hasProgress(x) {
  return x.sets.some(entered)
}

export function restartSource(active,plans) {
  const latest=plans.find(p=>p.id===active.planId)
  const source=latest||{name:active.name,items:active.items.filter(x=>!x.replacedBy)}
  const clean=cleanPlan(source,{privateTargets:true})
  return clean && {...clean,id:active.planId,eventId:active.eventId}
}

// Only the ABC progression has one shared warm-up per muscle group.
function progression(x) {
  if (x.unit !== 'rep' || isTimed(x) || x.replacedBy) return false
  const work = x.sets.slice(isWarm(x.sets[0]) ? 1 : 0)
  return work.length === 3 && work[0].min === 10 && work[1].min === 8 && !work.some(isWarm)
}

export function reorderExercises(items, from, to) {
  const next = items.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  if (!progression(moved)) return next
  const group = next.filter(x => x.group === moved.group && progression(x))
  const warm = group.filter(x => isWarm(x.sets[0]))
  const first = group[0]
  if (warm.length !== 1 || first === warm[0]) return next
  const source = warm[0]
  const set = source.sets[0]
  if (set.min !== 15 || set.max !== 15 || !/^(?:\[Aquecimento\] )?Leve$/i.test(set.note)) return next
  next[next.indexOf(source)] = {...source, sets:source.sets.slice(1)}
  next[next.indexOf(first)] = {...first, sets:[set, ...first.sets]}
  return next
}

// Keep a started group's warm-up on the original exercise for this session.
function preserveStartedWarmups(active, fresh) {
  for (const prior of active.items) {
    if (!progression(prior) || !isWarm(prior.sets[0])) continue
    const source = fresh.find(x => key(x) === key(prior) && progression(x))
    if (!source || isWarm(source.sets[0])) continue
    const target = fresh.find(x => x.group === prior.group && progression(x) && isWarm(x.sets[0]))
    if (!target || !active.items.some(x => (key(x) === key(prior) || key(x) === key(target)) && hasProgress(x))) continue
    source.sets.unshift(target.sets.shift())
  }
}

// Reconcile by exercise, not its position. Never relabel a completed set.
export function refreshSession(active,plan) {
  if(!active || active.planId!==plan.id)return null
  const fresh=begin(plan).items
  preserveStartedWarmups(active,fresh)
  const used=new Set()
  let i=-1
  const items=fresh.map((next,index)=>{
    const k=active.items.findIndex((x,n)=>!used.has(n)&&!x.replacedBy&&key(x)===key(next))
    if(k<0)return next
    used.add(k)
    if(k===active.i)i=index
    const old=active.items[k]
    const sets=next.sets.map((s,j)=>{
      const prior=old.sets[j]
      if(!prior)return s
      if(entered(prior))return prior
      if(prior.autoWeight||prior.autoReps)return {...prior,...s,weight:prior.weight,reps:prior.reps}
      return s
    })
    sets.push(...old.sets.slice(sets.length).filter(entered))
    return {...old,...next,sets}
  })
  for (const [n,x] of active.items.entries()) {
    if(used.has(n)||!hasProgress(x))continue
    // Leave unsaved typing and live cardio intact until explicitly resolved.
    if(x.sets.some(s=>!s.done&&entered(s))||items.length>=35)return null
    items.push({...x,skipped:true,replacedBy:x.replacedBy||'Ficha atualizada'})
  }
  if (!active.items.some(hasProgress) && !active.rest && active.i===0 && active.j===0) i=0
  const same=i>=0
  if(!same)i=Math.min(active.i,fresh.length-1)
  return {...active,name:plan.name,items,i,j:same?Math.min(active.j,items[i].sets.length-1):0,
    rest:same?active.rest:null}
}
