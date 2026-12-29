import { dayIndex, elapsed, isWarm, keyDay, modes, num, performed, workVolume } from './core.js'
import { isTimed, activityLabel, activityTotals } from './cardio.js'

const count = (n, one, many = one + 's') => num(n) + ' ' + (n === 1 ? one : many)
const date = (d, year = false) =>
  new Date(d).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    ...(year ? { year: 'numeric' } : {}),
  })
export function periodBounds(mode, anchor, offset = 0) {
  const start = new Date(anchor)
  start.setHours(0, 0, 0, 0)
  if (mode === 'week') start.setDate(start.getDate() - dayIndex(start) + 7 * offset)
  else start.setMonth(start.getMonth() + offset, 1)
  const end = new Date(start)
  if (mode === 'week') end.setDate(end.getDate() + 7)
  else end.setMonth(end.getMonth() + 1)
  return {
    start,
    end,
    label:
      mode === 'week'
        ? date(start, start.getFullYear() !== new Date(+end - 1).getFullYear()) + ' a ' + date(+end - 1, true)
        : start.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
  }
}
export function durationText(min) {
  return min >= 60 ? Math.floor(min / 60) + 'h' + (min % 60 ? ' ' + (min % 60) + 'min' : '') : min + ' min'
}
export function summarize(history, mode, anchor, offset = 0, selected) {
  const range = periodBounds(mode, anchor, offset)
  const single = mode === 'session'
  const sessions = history
    .filter(
      (h) =>
        h.end &&
        (single ? h.id === selected : h.end >= range.start && h.end < range.end) &&
        h.items.some((x) => performed(x).length),
    )
    .sort((a, b) => a.end - b.end)
  const groups = new Map(),
    days = new Set()
  let work = 0,
    warm = 0,
    reps = 0,
    blocks = 0,
    seconds = 0,
    kg = 0,
    minutes = 0,
    exercises = 0
  const details = []
  const add = (key, count) => groups.set(key, (groups.get(key) || 0) + count)
  for (const h of sessions) {
    const min = Math.max(1, Math.round(elapsed(h) / 60000))
    minutes += min
    kg += workVolume(h)
    days.add(keyDay(h.end))
    if (!single)
      details.push(
        date(h.end) + ' · ' + h.name + ' · ' + durationText(min) + ' · ' + num(workVolume(h)) + ' kg',
      )
    for (const x of h.items) {
      const sets = performed(x)
      if (!sets.length) continue
      exercises++
      const timed = isTimed(x)
      if (timed) {
        blocks += sets.length
        seconds += sets.reduce((v, s) => v + activityTotals(x, s).seconds, 0)
      } else {
        const jobs = sets.filter((s) => !isWarm(s))
        work += jobs.length
        warm += sets.length - jobs.length
        reps += jobs.reduce((v, s) => v + Number(s.reps) * (x.sides ? 2 : 1), 0)
        if (jobs.length) add(x.group || 'Outros', jobs.length)
      }
      if (single) {
        details.push(
          [x.name, x.variant, modes[x.mode], x.sides ? 'reps por lado' : ''].filter(Boolean).join(' · ') +
            '\n' +
            sets
              .map((s) =>
                timed
                  ? activityLabel(x, s)
                  : (isWarm(s) ? 'Aquec. ' : '') + num(s.weight) + ' kg × ' + s.reps,
              )
              .join('  /  '),
        )
      }
    }
  }
  const h = sessions[0]
  const label = single
    ? h
      ? date(h.end, true) +
        ' · ' +
        new Date(h.end).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : 'Treino'
    : range.label
  const title = single ? h?.name || 'Treino' : mode === 'week' ? 'Resumo semanal' : 'Resumo mensal'
  const bars = [...groups].sort((a, b) => b[1] - a[1])
  const text = [
    'PRIME · ' + title,
    label,
    '',
    ...(!single
      ? [count(sessions.length, 'treino') + ' · ' + count(days.size, 'dia ativo', 'dias ativos')]
      : []),
    durationText(minutes) + ' · ' + count(exercises, 'exercício'),
    count(work, 'série') + ' de trabalho · ' + count(warm, 'aquecimento'),
    count(reps, 'repetição', 'repetições') + ' de trabalho · ' + num(kg) + ' kg de volume de trabalho',
    ...(blocks
      ? [count(blocks, 'bloco') + ' por tempo · ' + Math.floor(seconds / 60) + 'min ' + (seconds % 60) + 's']
      : []),
    ...(bars.length
      ? ['', 'Séries de trabalho por grupo', bars.map(([name, n]) => name + ' ' + n).join(' · ')]
      : []),
    '',
    details.join(single ? '\n\n' : '\n'),
  ].join('\n')
  return {
    label,
    title,
    sessions,
    days: days.size,
    work,
    warm,
    blocks,
    seconds,
    minutes,
    kg,
    exercises,
    reps,
    bars,
    text,
  }
}
