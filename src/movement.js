import demos from './demos.json' with { type: 'json' }
import { norm, variants } from './core.js'
const byName = new Map(Object.entries(demos).map(([name, data]) => [norm(name), data]))
export function movement({ name, variant }) {
  if (!name) return null
  const choices = variants[name]
  const selected = variant || choices?.[0]
  if (choices && !choices.includes(selected)) return null
  let key = name
  if (name === 'Supino reto' && selected !== 'Máquina')
    key = selected === 'Smith' ? 'Supino reto no Smith' : 'Supino reto com halteres'
  if (name === 'Panturrilha em pé' && selected === 'Smith') key = 'Panturrilha Smith'
  const row = byName.get(norm(key))
  if (!row) return null
  const [media, note] = row
  const type =
    typeof media === 'string'
      ? 'Esquema'
      : media[0].endsWith('.mp4')
        ? 'Vídeo'
        : media[0].endsWith('.svg')
          ? 'Ilustração'
          : 'Fotos'
  return { media, note, type }
}
