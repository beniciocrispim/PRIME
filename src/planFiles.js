import { cleanPlan, unit, target } from './core.js'
import { measure } from './cardio.js'

export const maxBytes = 4 * 1024 * 1024
const format = 'PRIME-fichas-v1'
function sanitize(plans) {
  if (!Array.isArray(plans) || !plans.length) throw Error('Selecione pelo menos uma ficha.')
  return plans.map(plan => {
    const clean = cleanPlan(plan, {privateTargets:true})
    if (!clean) throw Error('Ficha inválida. Confira os exercícios, as metas e os intervalos.')
    return clean
  })
}

export function encodePlans(plans) {
  const file=JSON.stringify({format, plans:sanitize(plans)}, null, 2)
  if (new Blob([file]).size>maxBytes) throw Error('Selecione menos fichas por arquivo. O limite é 4 MB.')
  return file
}

export function decodePlans(text) {
  if (new Blob([text]).size>maxBytes) throw Error('O limite por arquivo é 4 MB.')
  let file
  try { file=JSON.parse(text.replace(/^\uFEFF/,'')) } catch {}
  if (file?.format!==format) throw Error('Selecione um arquivo .json exportado em Treinos.')
  return sanitize(file.plans)
}

export function planText(plans) {
  return sanitize(plans).map(p=>['## '+p.name,...p.items.map(x=>{
    const fields=measure(x).fields
    const sets=x.sets.map(s=>{
      const m=s.metrics || {}
      const details=[s.note,({walk:'caminhada',run:'corrida',mixed:'misto'})[m.mode],
        ...fields.filter(f=>m[f.key]!=null).map(f=>f.label+' '+m[f.key]+' '+f.unit)]
        .filter(Boolean).join('; ').replace(/[\r\n]+/g,' ')
      return target(s)+(details?' ('+details+')':'')
    })
    const goals=new Set(sets).size===1?sets[0]:sets.join(' / ')
    const notes=[x.variant,x.optional?'opcional':''].filter(Boolean)
    return '- '+x.name+' '+sets.length+'×'+goals+' '+unit(x)+' (descanso '+x.rest+' s)'+(notes.length?' Obs: '+notes.join('; '):'')
  })].join('\n')).join('\n\n')
}
