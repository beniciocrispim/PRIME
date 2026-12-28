import { isTimed } from './cardio.js'

export const supportsProgression = (x) => x.unit === 'rep' && !isTimed(x)
export const stages = ['Leve', 'Moderada', 'Pesada']
export function progression({ targets, warm, note }) {
  if (targets.length !== 3) return null
  const sets = targets.map((raw, i) => {
    const match = raw.trim().match(/^(\d{1,4})(?:\s*(?:[-–—]|a|até)\s*(\d{1,4}))?$/i)
    if (!match) return null
    const min = Number(match[1]),
      max = Number(match[2] ?? match[1])
    if (!min || max < min) return null
    return {
      min,
      max,
      warm: i === 0 && warm,
      note: stages[i] + (i === 2 && note.trim() ? ' · ' + note.trim() : ''),
    }
  })
  return sets.every(Boolean) ? sets : null
}
export function applyProgression(items, indices, sets) {
  return items.map((x, i) =>
    indices.includes(i) && supportsProgression(x) ? { ...x, sets: sets.map((s) => ({ ...s })) } : x,
  )
}
