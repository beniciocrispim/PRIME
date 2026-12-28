import { isWarm, nextOpen } from './core.js'
import { hasProgress } from './sessionPlan.js'

// Match occurrences, never use a shifted session index as a plan index.
export function planSlot(active, plan) {
  const x = active.items[active.i]
  if (!plan || plan.id !== active.planId || x.replacedBy) return -1
  const same = (y) => !y.replacedBy && y.name === x.name && y.unit === x.unit
  const live = active.items.filter(same)
  const slots = plan.items.flatMap((y, k) => (same(y) ? [k] : []))
  return slots.length === live.length ? slots[live.indexOf(x)] : -1
}

function without(items, i) {
  const source = items[i]
  const rest = items.filter((_, k) => k !== i)
  const warm = source.sets[0]
  // Transfer only an unused standard ABC warm-up, never a workout log.
  if (
    source.unit !== 'rep' ||
    source.replacedBy ||
    source.sets.length !== 4 ||
    !isWarm(warm) ||
    warm.min !== 15 ||
    warm.max !== 15 ||
    !/^(?:\[Aquecimento\] )?Leve$/i.test(warm.note) ||
    hasProgress(source)
  )
    return rest
  const first = rest.findIndex(
    (x) => !x.replacedBy && !x.skipped && x.group === source.group && x.unit === 'rep',
  )
  const x = rest[first]
  if (
    !x ||
    hasProgress(x) ||
    x.sets.length !== 3 ||
    x.sets.some(isWarm) ||
    x.sets[0].min !== 10 ||
    x.sets[1].min !== 8
  )
    return rest
  const start = { min: 15, max: 15, note: warm.note, warm: true }
  if ('done' in warm) Object.assign(start, { done: false, weight: '', reps: '' })
  rest[first] = { ...x, sets: [start, ...x.sets] }
  return rest
}

export function removeExercise(active, plans, permanent) {
  const { items, i } = active
  const x = items[i]
  if (!x || items.length <= 1) throw Error('Para remover o último exercício, descarte o treino pelo menu.')
  if (x.sets.some((s) => s.activityDraft?.startedAt)) throw Error('Pause a atividade antes de excluir.')
  const remaining = without(items, i)
  const next = { ...active, items: remaining, i: Math.min(i, remaining.length - 1), j: 0, rest: null }
  if (!remaining.some((y) => !y.replacedBy || y.sets.some((s) => s.done)))
    throw Error('Não há outro exercício disponível. Use o menu do treino.')
  const previous = (i + remaining.length - 1) % remaining.length
  const position = nextOpen(next, previous, remaining[previous].sets.length - 1)
  if (position) Object.assign(next, position)
  if (!permanent) return { active: next }
  const plan = plans.find((p) => p.id === active.planId)
  const slot = planSlot(active, plan)
  if (slot < 0 || plan.items.length <= 1) throw Error('Confira a ficha antes de excluir em definitivo.')
  return { active: next, plans: plans.map((p) => (p === plan ? { ...p, items: without(p.items, slot) } : p)) }
}
