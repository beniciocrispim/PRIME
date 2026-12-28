import demos from './demos.json' with { type: 'json' }
import { variants } from './core.js'

export function movement({ name, variant }) {
  if (!Object.hasOwn(demos, name)) return null
  const options = variants[name]
  if (options && variant && !options.includes(variant)) return null
  if (name === 'Supino reto')
    name =
      variant === 'Smith'
        ? 'Supino reto no Smith'
        : variant === 'Halter'
          ? 'Supino reto com halteres'
          : 'Supino máquina vertical'
  if (name === 'Panturrilha em pé' && variant === 'Smith') name = 'Panturrilha Smith'
  const [kind, focus] = demos[name]
  return { name, kind, focus }
}

// Graphic region, anatomical emphasis, other muscles involved.
export const regions = {
  pec: ['pec', 'Peitoral maior • região esternocostal', 'Deltoide anterior'],
  upper: ['pecTop', 'Peitoral superior • porção clavicular', 'Fibras esternocostais e deltoide anterior'],
  lower: [
    'pecBase',
    'Peitoral inferior • fibras esternocostais inferiores',
    'Restante do peitoral maior e deltoide anterior',
  ],
  row: [
    'trap lat',
    'Meio das costas • trapézio médio e romboides',
    'Grande dorsal, deltoide posterior e bíceps',
  ],
  lat: ['lat', 'Laterais das costas • grande dorsal', 'Redondo maior e estabilizadores da escápula'],
  scap: ['trap', 'Estabilizadores das escápulas', 'Grande dorsal e serrátil anterior'],
  spine: ['trap', 'Mobilidade da coluna torácica', 'Musculatura ao redor da coluna'],
  lumbar: ['lumbar', 'Região lombar • eretores da coluna', 'Glúteo máximo e posteriores de coxa'],
  hip: ['inner', 'Mobilidade de quadril e tórax', 'Adutores e flexores do quadril'],
  tri: ['tri', 'Parte posterior do braço • tríceps', 'As três cabeças participam da extensão do cotovelo'],
  trilong: ['tri', 'Tríceps • cabeça longa em posição alongada', 'Cabeças lateral e medial'],
  biceps: ['bi', 'Frente do braço • bíceps braquial', 'Braquial e braquiorradial'],
  long: ['bi', 'Bíceps em posição alongada • cabeça longa e curta', 'Braquial e braquiorradial'],
  hammer: ['bi fore', 'Braquial e braquiorradial • lado do polegar', 'Bíceps braquial'],
  front: ['deltFront', 'Frente do ombro • deltoide anterior', 'Serrátil anterior e trapézio'],
  side: ['deltSide', 'Lateral do ombro • deltoide médio', 'Supraespinal e trapézio'],
  rear: ['delt', 'Atrás do ombro • deltoide posterior', 'Romboides e trapézio médio'],
  press: ['delt', 'Deltoides anterior e médio', 'Tríceps, serrátil e trapézio'],
  trap: ['neck', 'Parte alta do trapézio', 'Elevador da escápula'],
  cuff: ['cuff', 'Manguito rotador • infraespinal e redondo menor', 'Deltoide posterior'],
  core: ['abs', 'Parede abdominal • reto e transverso', 'Oblíquos e estabilizadores do tronco'],
  oblique: ['oblique', 'Laterais do abdômen • oblíquos', 'Transverso e reto abdominal'],
  supra: ['absTop', 'Reto abdominal • flexão do tronco', 'O reto abdominal trabalha em conjunto'],
  infra: ['absBase', 'Reto abdominal • controle da pelve', 'Flexores do quadril e oblíquos'],
  abduct: ['hips', 'Lateral do quadril • glúteos médio e mínimo', 'Tensor da fáscia lata'],
  glute: ['glutes', 'Glúteo máximo • extensão do quadril', 'Posteriores da coxa'],
  split: ['quads', 'Frente da coxa e glúteo máximo', 'Glúteo médio, adutores e posteriores'],
  sumo: ['inner quads', 'Adutor magno, quadríceps e glúteo máximo', 'Estabilizadores do tronco'],
  chain: ['ham glutes', 'Cadeia posterior • isquiotibiais e glúteo máximo', 'Eretores da coluna'],
  fore: ['fore', 'Antebraço • musculatura do punho', 'Estabilizadores da mão'],
  calf: ['calves', 'Panturrilha • gastrocnêmio e sóleo', 'Estabilizadores do tornozelo'],
  soleus: ['calves', 'Panturrilha profunda • ênfase no sóleo', 'Gastrocnêmio'],
  shin: ['shin', 'Frente da canela • tibial anterior', 'Extensores dos dedos'],
  cardio: ['', 'Condicionamento cardiovascular', 'A participação muscular varia com o ritmo'],
  carry: ['fore', 'Pegada • flexores dos dedos', 'Trapézio, abdômen e pernas'],
  ham: ['ham', 'Posterior da coxa • isquiotibiais', 'Bíceps femoral, semitendíneo e semimembranáceo'],
  quad: ['quads', 'Quadríceps • reto femoral e vastos', 'Vasto medial, lateral e intermédio'],
  inner: ['inner', 'Parte interna da coxa • adutores', 'Estabilizadores do quadril'],
  squat: ['quads', 'Frente da coxa • quadríceps', 'Glúteo máximo e adutor magno'],
}
export function details({ name, kind, focus }) {
  const labels = []
  if (/inclinado/.test(name) && ['fly', 'press'].includes(kind)) labels.push('Banco inclinado')
  if (/declinado/.test(name)) labels.push('Banco declinado')
  if (/Smith/.test(name)) labels.push('Barra guiada')
  if (/supinad|inverso na polia/.test(name)) labels.push('Pegada supinada')
  if (/pronad/.test(name)) labels.push('Pegada pronada')
  if (/neutra|martelo|triângulo/.test(name)) labels.push('Pegada neutra')
  if (/unilateral/.test(name)) labels.push('Um lado por vez')
  if (/alternad|alternando/.test(name)) labels.push('Lados alternados')
  if (/com corda|corda na polia/.test(name)) labels.push('Corda')
  if (/barra W/.test(name)) labels.push('Barra W')
  const cue = {
    press: 'Compare o ângulo do banco com o caminho das mãos. De lado, observe os punhos sobre os cotovelos.',
    reverse:
      'Na vista alta, acompanhe a abertura dos braços. De costas, compare o movimento dos dois ombros.',
    dip: 'Observe de lado a flexão dos cotovelos e a distância entre as mãos e o tronco.',
    overhead: 'De lado, acompanhe o arco das mãos atrás da cabeça e o movimento dos antebraços.',
    abduct: 'Observe de frente como as pernas se afastam da linha central do corpo.',
    adduct: 'Observe de frente o retorno das pernas em direção ao centro.',
    crunch: 'De lado, compare a posição dos ombros e da pelve ao longo do movimento.',
    fly: /Peck deck/.test(name)
      ? 'Use a vista alta para seguir o arco das manoplas. De frente, compare a altura das mãos com a dos ombros.'
      : 'Observe o arco dos braços e a pequena flexão dos cotovelos quando as mãos se aproximam.',
    push: 'Na vista lateral, acompanhe o alinhamento do tronco e a flexão dos cotovelos.',
    row: 'Veja como os cotovelos se deslocam para trás em relação ao tronco.',
    pull: 'Observe os cotovelos descendo em direção às laterais do tronco.',
    chin: 'Veja a relação entre os ombros e a barra durante a subida.',
    pushdown: 'De lado, compare o movimento dos antebraços com a posição dos cotovelos.',
    skull: 'Observe o arco dos antebraços em direção à testa e a volta pela extensão dos cotovelos.',
    curl: 'Observe a flexão dos cotovelos e o caminho das mãos em direção aos ombros.',
    shoulder: 'Acompanhe a subida das mãos e a extensão dos cotovelos.',
    front: 'De lado, observe o arco dos braços à frente do tronco.',
    lateral: 'De frente, siga a abertura dos braços para os lados.',
    legpress: 'Observe a flexão dos joelhos e do quadril em relação ao encosto e à plataforma.',
    hinge: 'De lado, acompanhe o quadril indo para trás enquanto o tronco inclina.',
    squat: 'Compare a flexão do quadril e dos joelhos nas vistas frontal e lateral.',
    split: 'Observe como os dois joelhos se flexionam e a posição do pé de apoio.',
    bridge: 'De lado, acompanhe a subida da pelve em relação aos ombros.',
    flex: 'Acompanhe os calcanhares na flexão dos joelhos.',
    extend: 'Veja a extensão do joelho e o deslocamento do apoio da canela.',
    calf: 'Observe o movimento do tornozelo e a elevação dos calcanhares.',
  }[kind]
  if (cue) labels.push(cue)
  return labels.join(' • ')
}
