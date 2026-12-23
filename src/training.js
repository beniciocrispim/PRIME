import {
  norm,
  catalog,
  exercise,
  performed,
  isWarm,
  identity,
  dateAt,
  keyDay,
  volume,
} from './core.js'
export function parseWorkout(text, extra = []) {
  const errors = [],
    items = []
  for (const line of text
    .trim()
    .split('\n')
    .filter((x) => x.trim())) {
    const m = line.trim().match(/^(.+?)\s+(\d+)\s*[x×]\s*(\d+)(?:\s*(?:a|-)\s*(\d+))?$/i)
    const x = m && [...catalog, ...extra].find((t) => norm(t.name) === norm(m[1]))
    if (
      !x ||
      +m[2] < 1 ||
      +m[2] > 15 ||
      +m[3] < 1 ||
      +(m[4] || m[3]) > 9999 ||
      +m[4] < +m[3] ||
      items.length >= 35
    )
      errors.push(line)
    else items.push(exercise(x, +m[2], +m[3], +(m[4] || m[3])))
  }
  return { items, errors }
}
export function progress(history, x) {
  const pair = history
    .flatMap((h) => h.items.filter((y) => identity(y) === identity(x)))
    .slice(0, 2)
  if (pair.length < 2 || x.unit !== 'rep' || !x.mode) return ''
  const work = (y) => y.sets.filter((t) => !isWarm(t))
  const a = work(pair[0]),
    b = work(pair[1])
  const ready =
    a.length > 0 &&
    a.length === b.length &&
    a.every(
      (t, i) =>
        t.weight === b[i].weight &&
        t.max === b[i].max &&
        [t, b[i]].every((s) => s.done && s.reps >= s.max && +s.rir >= 2),
    )
  return ready
    ? 'Você atingiu o topo da meta com pelo menos 2 repetições em reserva nas duas sessões. Se a execução ficou boa, converse com o professor sobre o menor incremento disponível.'
    : 'Ainda não há duas sessões com todas as metas e esforço registrados nas mesmas condições. Use o histórico como referência.'
}
export function compare(history, days, now = Date.now()) {
  const tomorrow = dateAt(1, now)
  tomorrow.setHours(0, 0, 0, 0)
  return [0, 1].map((i) => {
    const start = dateAt(-days * (i + 1), tomorrow),
      end = dateAt(-days * i, tomorrow)
    const rows = history.filter((h) => h.end >= +start && h.end < +end)
    const stats = {
      Treinos: rows.length,
      Dias: new Set(rows.map((h) => keyDay(h.end))).size,
      'Séries de trabalho': 0,
    }
    for (const h of rows)
      for (const x of h.items)
        for (const s of performed(x))
          if (!isWarm(s)) {
            stats['Séries de trabalho']++
            if (x.unit === 'rep')
              stats[x.group + ' · kg'] = (stats[x.group + ' · kg'] || 0) + volume(x, s)
          }
    return stats
  })
}
export const objective = (x) =>
  /mobilidade|alongamento/.test(norm(x.name))
    ? 'Mobilidade'
    : x.group === 'Cardio'
      ? 'Condicionamento'
      : x.unit === 's'
        ? 'Resistência'
        : 'Força'
export function guidance(x) {
  const n = norm(x.name)
  for (const [pattern, secondary, note] of [
    [
      /supino|flexao de braco/,
      'Tríceps e deltoide anterior',
      'Apoie os pés. Flexione os cotovelos com controle e empurre sem perder o apoio.',
    ],
    [
      /peck deck|crucifixo(?! invertido)|crossover/,
      'Deltoide anterior',
      'Mantenha os cotovelos levemente flexionados e aproxime os braços sem elevar os ombros.',
    ],
    [
      /remada/,
      'Bíceps e deltoide posterior',
      'Estabilize o tronco, conduza os cotovelos para trás e volte devagar.',
    ],
    [
      /puxada|barra fixa/,
      'Bíceps e antebraços',
      'Conduza os cotovelos para baixo e controle a volta, sem embalar o tronco.',
    ],
    [
      /agachamento|leg press|afundo/,
      'Glúteos e adutores',
      'Mantenha os pés apoiados e os joelhos acompanhando a direção dos pés.',
    ],
    [
      /desenvolvimento/,
      'Tríceps',
      'Apoie o tronco, eleve a carga sem arquear a lombar e desça com controle.',
    ],
    [
      /rosca|biceps/,
      'Braquial e antebraços',
      'Mantenha o cotovelo estável. Flexione e estenda sem usar impulso do tronco.',
    ],
    [/triceps/, 'Ancôneo', 'Estabilize o braço e mova o antebraço sem levantar os ombros.'],
    [
      /panturrilha/,
      'Estabilizadores do tornozelo',
      'Apoie a frente dos pés, eleve os calcanhares e desça sem quicar.',
    ],
    [
      /extensora|flexora/,
      'Estabilizadores do quadril',
      'Alinhe o eixo do aparelho com o joelho e mantenha o quadril apoiado.',
    ],
    [
      /elevacao lateral/,
      'Supraespinal e trapézio',
      'Eleve os braços para os lados sem balanço e desça devagar.',
    ],
    [
      /prancha/,
      'Glúteos e cintura escapular',
      'Mantenha o tronco alinhado e respire durante a sustentação.',
    ],
  ])
    if (pattern.test(n)) return { secondary, note }
  return {
    secondary: 'Varia com a execução',
    note: x.cue || 'Peça uma demonstração da variante e do ajuste ao profissional da academia.',
  }
}
