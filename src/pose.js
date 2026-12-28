// Centimetres. X across the shoulders, Y vertical, Z forward.
export const plus = ([x, y, z], [i, j, k]) => [x + i, y + j, z + k]
export const mul = (a, n) => a.map((v) => v * n)
const minus = (a, b) => plus(a, mul(b, -1))
const length = (a) => Math.hypot(...a)
const unit = (a) => mul(a, 1 / (length(a) || 1))
const { sin, cos, PI, sqrt } = Math
const mix = (a, b, t) => a + (b - a) * t
function joint(a, b, pole, l, r) {
  const v = minus(b, a),
    d = length(v) || 0.01,
    n = unit(v)
  const dir = unit(
    minus(
      pole,
      mul(
        n,
        pole.reduce((s, x, i) => s + x * n[i], 0),
      ),
    ),
  )
  const x = (d * d + l * l - r * r) / (2 * d)
  return plus(plus(a, mul(n, x)), mul(dir, sqrt(Math.max(0, l * l - x * x))))
}
export function pose({ name, kind: k, focus }, phase) {
  const angle = phase * 2 * PI,
    t = (1 - cos(angle)) / 2
  const has = (re) => re.test(name),
    is = (...values) => values.includes(k)
  const machine = has(/máquina|articulad|graviton|cadeira|peck|guiada/i),
    smith = has(/Smith|guiada/),
    cable = has(/polia|cross|corda|pull down/i)
  const bar = has(/barra|Smith|guiada|terra romeno|cavalinho/i),
    db =
      has(
        /halter|apoiado no banco reto|Arnold|Zottman|fazendeiro|elevação lateral$|Scott barra|inclinado$|desenvolvimento de ombro/i,
      ) && !bar
  const one = has(/unilateral|concentrada|patada unilateral/i)
  const bent = has(/curvada|unilateral halter|apoiado no banco reto|cavalinho|inverso com halter|patada/i)
  const hang = is('chin', 'hang'),
    wide = has(/aberta|pronada|anatômico/),
    alt = has(/alternad|alternando/)
  const seat =
    is('pull', 'shoulder', 'extend') ||
    (is('row') && !bent && !has(/Barra fixa/)) ||
    (is('curl') && has(/inclinado|45 graus|Scott|concentrada/) && !has(/em pé/)) ||
    (is('dip') && machine && !has(/graviton/)) ||
    (is('calf') && has(/sentado/)) ||
    (is('adduct', 'abduct') && machine) ||
    has(/Cadeira flexora|Abdômen máquina|elev.*articulada|invertido máquina|Bicicleta/i)
  const vertical = is('press', 'fly') && machine && !has(/inclinado/)
  const lying = is('press', 'fly', 'skull', 'pullover') && !vertical && !(is('fly') && cable)
  const low = has(/baixa/),
    high = has(/alta/)
  const parts = []
  const rod = (a, b, w = 2, c = 'steel') => parts.push([a, b, w, c])
  const pad = (a, b, w = 14) => rod(a, b, w, 'pad')
  const base = (h, z = 0) => {
    pad([0, h - 12, z - 8], [0, h - 12, z + 19], 11)
    rod([0, 0, z], [0, h - 10, z], 4)
    rod([-26, 3, z], [26, 3, z], 3, 'frame')
    rod([0, 3, z - 21], [0, 3, z + 18], 3, 'frame')
    rod([0, h - 25, z], [0, h - 22, z], 4.5, 'accent')
  }
  let H = [0, 94, 0],
    tilt = 0,
    twist = 0,
    roll = 0
  const squat = is('squat', 'split', 'sideStep', 'step')
  const peck = is('fly', 'reverse') && machine
  if (peck) {
    // Rigid frame and two independent levers above shoulder level.
    const back = is('reverse') ? 1 : -1
    const z = back < 0 ? -39 : 82
    rod([-37, 3, z], [37, 3, z], 3, 'frame')
    rod([-26, 3, 22], [26, 3, 22], 3, 'frame')
    rod([0, 3, z], [0, 3, 22], 3, 'frame')
    rod([0, 3, 0], [0, 40, 0], 4, 'steel')
    rod([0, 38, 0], [0, 46, 0], 4, 'accent')
    rod([0, 40, z], [0, 40, 0], 3, 'frame')
    rod([0, 43, -9], [0, 43, 22], 12, 'pad')
    rod([0, 54, back * 17], [0, 117, back * 17], 13, 'pad')
    rod([0, 50, back * 24], [0, 115, back * 24], 3, 'frame')
    rod([0, 76, z], [0, 76, back * 24], 3, 'frame')
    rod([0, 3, z], [0, 160, z], 5, 'frame')
    rod([0, 157, z], [0, 157, 0], 4, 'frame')
    rod([-22, 157, 0], [22, 157, 0], 3, 'frame')
    for (const side of [-1, 1]) {
      const x = side * 21
      rod([x, 154, 0], [x, 163, 0], 5, 'steel')
      rod([x, 163, 0], [x, 165, 0], 4, 'accent')
      rod([side * 14, 6, z], [side * 14, 150, z], 1.2)
    }
    for (let j = 0; j < 13; j++) {
      const y = 10 + j * 4 + (j > 7 ? 13 * (is('reverse') ? 1 - t : t) : 0)
      rod([-12, y, z], [12, y, z], 1.7, j === 8 ? 'accent' : 'frame')
    }
  }
  if (seat || vertical) {
    H = [0, 54, 0]
    if (!(machine && is('fly', 'reverse'))) {
      base(54)
      if (!is('row', 'curl')) pad([0, 52, -14], [0, 104, -14], 10)
    }
  }
  if (lying) {
    const slope = has(/inclinado/) ? 0.52 : has(/declinado/) ? -0.24 : 0
    tilt = slope - PI / 2
    H = [0, slope < 0 ? 66 : 52, 0]
    pad([0, H[1] - 14, 21], [0, H[1] - 14, -5], 12)
    pad([0, H[1] - 14, 0], [0, H[1] - 14 + 83 * sin(slope), -83 * cos(slope)], 12)
    rod([0, 4, 12], [0, 4, -57], 3, 'frame')
    for (const z of [12, -57]) {
      rod([-23, 3, z], [23, 3, z], 3, 'frame')
      rod([0, 0, z], [0, H[1] - 15 - z * Math.tan(slope), z], 3)
    }
  }
  if (is('curl') && has(/inclinado|45 graus/) && seat) {
    tilt = -0.62
    pad([0, 47, -12], [0, 98, -49], 10)
  }
  if (is('curl') && has(/concentrada/)) tilt = 0.45
  if (is('row', 'reverse', 'kickback') && bent) {
    H = [0, 84, -22]
    tilt = 1.12
  }
  if (is('row') && has(/Barra fixa/)) {
    H = [0, 32 + 24 * t, -12 * t]
    tilt = -1.18 + 0.34 * t
  }
  if (is('straight')) tilt = 0.28
  if (hang) {
    H = [0, 111 + (is('chin') ? (focus === 'scap' ? 6 : 48) * t : 0), 0]
    if (!has(/paralela/)) rod([-64, 226, 0], [64, 226, 0])
  }
  if (is('shrug')) H[1] = 94
  if (has(/Bicicleta/)) {
    H = [0, 66, 0]
    tilt = 0.28
    rod([0, 0, 0], [0, 60, 0], 4)
    rod([-20, 104, 56], [20, 104, 56])
    rod([0, 104, 56], [0, 0, 40], 4)
  }
  if (is('row') && (has(/triângulo|Remo/) || cable)) {
    rod([0, 72, 108], [0, 0, 108], 3)
  }
  if (is('row') && seat) {
    for (const s of [-1, 1]) pad([s * 13, 8, 76], [s * 13, 28, 84], 6)
  }
  if (has(/graviton/)) {
    pad([-21, H[1] - 43, 3], [21, H[1] - 43, 3], 4)
    rod([-46, H[1] - 43, 0], [-20, H[1] - 43, 3], 3, 'frame')
    rod([-46, 0, 0], [-46, 223, 0], 3)
  }
  if (has(/panturrilha em pé/i)) {
    rod([-40, 0, -16], [-40, 188, -16], 4)
    pad([-30, H[1] + 64, 0], [30, H[1] + 64, 0], 5)
  }
  if (is('calf') && seat) pad([-28, 67 + 8 * t, 37], [28, 67 + 8 * t, 37], 5)
  if (has(/banco com salto/)) base(54, -45)
  if (has(/corda naval/i)) tilt = 0.18
  if (is('flex', 'extend') && seat) rod([-35, 0, 0], [35, 0, 0], 3)
  if (is('pull')) {
    rod([0, 3, -56], [0, 3, 0], 3, 'frame')
    rod([-24, 3, -56], [24, 3, -56], 3, 'frame')
    rod([0, 69, 25], [0, 37, 25], 2)
    rod([0, 37, 25], [0, 37, 0], 2)
    rod([0, 200, 21], [0, 200, -56], 3)
    rod([0, 200, -56], [0, 0, -56], 3)
    pad([-24, 69, 25], [24, 69, 25], 5)
  }
  if (lying && cable && is('press')) {
    for (const u of [-1, 1]) rod([u * 86, 5, -67], [u * 86, 55, -67], 2)
  }
  if (is('legpress') || (is('calf') && has(/leg press/)))
    for (const u of [-1, 1]) rod([u * 23, 37, -7], [u * 23, 37, 21], 2)
  if (is('squat') && machine && !smith) for (const u of [-1, 1]) rod([u * 49, 0, 0], [u * 49, 168, 0], 2)

  if (is('hang') && has(/paralela/)) {
    H = [0, 108, 0]
    for (const u of [-1, 1]) {
      pad([u * 25, 125, 0], [u * 25, 125, 34], 5)
      rod([u * 25, 0, 0], [u * 25, 125, 0], 3)
    }
  }
  if (is('dip') && !seat) H = [0, has(/graviton/) ? 87 + 24 * t : 27 + 27 * t, 0]
  if (is('dip') && has(/banco/)) {
    base(57, -34)
    pad([-34, 46, -22], [34, 46, -22], 6)
  }
  if (squat) {
    H = [is('sideStep') ? 37 * t : 0, 92 - 38 * t, -(is('split') ? 3 : 28) * t]
    tilt = 0.12 + 0.47 * t
    if (smith) H[2] = -5 - 54 * sin(tilt) + 11 * cos(tilt)
    if (is('step')) {
      H = [0, 89 + 31 * t, -26 + 44 * t]
      pad([-30, 28, 28], [30, 28, 28], 6)
    }
    if (has(/banco/)) base(53, -44)
    if (is('step') || has(/búlgaro/))
      for (const x of [-19, 19]) {
        const z = is('step') ? 28 : -65
        rod([x, 2, z], [x, is('step') ? 28 : 36, z], 3, 'frame')
        rod([x, 2, z - 12], [x, 2, z + 12], 2, 'frame')
      }
    if (has(/búlgaro/)) pad([-25, 36, -65], [25, 36, -65], 5)
  }
  if (is('legpress') || (is('calf') && has(/leg press/))) {
    H = [0, 50, 0]
    tilt = has(/horizontal/) ? -0.22 : -0.75
    base(50)
    pad([0, 40, -13], [0, 98, has(/horizontal/) ? -25 : -62], 11)
    if (has(/Hack/)) {
      H = [0, 48 + 38 * t, -30 * t]
      tilt = -0.45
      pad([0, 28, 2], [0, 127, -51], 9)
      pad([-30, H[1] + 56, H[2] - 23], [30, H[1] + 56, H[2] - 23], 5)
    }
  }
  if (is('hinge')) {
    H = [0, 93 - 12 * t, -25 * t]
    tilt = 1.18 * t
  }
  if (is('bridge')) {
    const floor = has(/solo/)
    H = [0, 14 + (floor ? 26 : 39) * t, 0]
    tilt = -1.57 + (floor ? -0.52 * t : 0.58 - 0.65 * t)
    if (!floor) pad([-36, 33, -52], [36, 33, -52], 9)
  }
  if (is('flex') && has(/Mesa/)) {
    H = [0, 54, 0]
    tilt = PI / 2
    pad([0, 41, -28], [0, 41, 76], 10)
  }
  if (is('calf') && !seat && !has(/leg press/)) H[1] += 9 * t
  if (is('kick')) tilt = 0.24
  if (is('push', 'plank', 'sideplank')) {
    H = [0, is('push') ? 22 + 23 * t : 30 + (has(/dinâmica/) ? 14 * t : 0), 0]
    tilt = PI / 2 - (H[1] - 8) / 86
    if (is('sideplank')) roll = PI / 2
  }
  if (is('quad', 'stretch', 'donkey', 'wheel')) {
    H = [0, 49, 0]
    tilt = 1.57
    if (is('donkey')) {
      H[1] += 36
      pad([0, 35, -19], [0, 35, 75], 9)
    }
    if (is('wheel')) {
      H = [0, 44 - 20 * t, 13 + 24 * t]
      tilt = 0.95 + 0.52 * t
    }
    if (is('quad')) tilt += 0.15 * sin(angle)
    if (is('stretch') || has(/tórax/)) roll = -1.33 * t
  }
  if (is('super', 'cobra')) {
    H = [0, 13, 0]
    tilt = 1.57 - t * (is('cobra') ? 0.88 : 0.28)
  }
  if (is('crunch', 'bug', 'legraise', 'tuck', 'hollow') && !seat && !cable) {
    H = [0, 14, 0]
    tilt = -1.57 + (is('tuck') ? 0.18 + 0.91 * t : is('crunch') ? 0.54 * t : is('hollow') ? 0.39 : 0.14)
    if (has(/declinado/)) {
      H[1] = 46
      tilt -= 0.29
      pad([0, 10, -75], [0, 41, 24], 10)
    }
    if (has(/oblíquo/)) roll = 0.45 * sin(angle)
  }
  if (is('crunch') && (seat || cable)) {
    tilt = 0.2 + 0.86 * t
    if (cable) H = [0, 49, 0]
  }
  if (is('reach')) tilt = has(/isquiotibiais/) ? 1.12 * t : 0.65 + 0.8 * t
  if (is('wall')) tilt = has(/calcanhar/) ? 0.3 * t : 0
  if (is('wall') && focus === 'pec') {
    twist = -0.6 * t
    rod([71, 0, 0], [71, 190, 0], 3)
  }
  if (is('chop')) twist = 1.5 * t - 0.75
  if (is('cardio', 'walk') && !seat) {
    H[1] += has(/Polichinelo/)
      ? -4 * t
      : has(/Pular/)
        ? 9 * t
        : has(/salto/)
          ? -36 + 53 * t
          : 3 * Math.sin(2 * angle)
  }
  if (has(/mini band/)) H = [22 * t, 81, -12]
  const up = [sin(tilt) * sin(twist), cos(tilt), sin(tilt) * cos(twist)],
    right = [cos(twist), 0, -sin(twist)],
    front = [cos(tilt) * sin(twist), -sin(tilt), cos(tilt) * cos(twist)]
  const P = (x, y, z) =>
    plus(
      plus(plus(H, mul(up, y)), mul(right, x * cos(roll) + z * sin(roll))),
      mul(front, z * cos(roll) - x * sin(roll)),
    )
  const S = P(0, 53, 0),
    head = P(0, 76, 1)
  const hands = [],
    legs = [],
    arms = []
  for (const side of [-1, 1]) {
    const l = side === -1,
      wave = angle + (l ? PI : 0),
      q = alt ? (l ? Math.max(0, sin(angle)) : Math.max(0, -sin(angle))) : t
    const hip = P(side * 10, 0, 0),
      shoulder = P(side * 21, 53 + (is('shrug') ? 7 * t : 0), 0)
    let ankle = [side * 16, 7, 0],
      kp = [0, 0, 1],
      toe = [0, -3, 15]
    if (seat || vertical || lying) ankle = [side * 20, 7, 47]
    if (is('row') && seat) ankle = [side * 14, 18, 74]
    if (hang || (is('dip') && has(/graviton/))) ankle = [side * 10, H[1] - 87, 3]
    if (is('dip') && has(/banco/)) ankle = [side * 12, 6, has(/estendidas/) ? 81 : 48]
    if (has(/graviton/)) ankle = [side * 11, H[1] - 40, -42]
    if (is('hang', 'legraise', 'hollow')) {
      const a = is('hang')
        ? t * 1.48
        : -1.39 + (is('hollow') ? 0.18 : has(/tesoura/) ? 0.25 + 0.22 * sin(wave) : 1.33 * t)
      ankle = plus(hip, [0, is('hang') ? -86 * cos(a) : 86 * cos(a), is('hang') ? 86 * sin(a) : -86 * sin(a)])
      if (!is('hang')) kp = [0, 1, 0]
    }
    if (is('bug', 'tuck', 'crunch') && !seat && !cable) {
      ankle = [side * 13, 7, 61]
      if (is('tuck')) ankle = [side * 10, 25 + 9 * t, 84 - 40 * t]
      if (is('bug')) ankle = [side * 12, 52 + 21 * sin(wave), 60 - 16 * sin(wave)]
      kp = [0, 1, 0]
    }
    if (
      is('push', 'plank', 'sideplank', 'super', 'cobra', 'quad', 'wheel', 'stretch', 'donkey') ||
      (is('crunch') && cable)
    ) {
      ankle = [side * 11, 7, -79]
      kp = [0, -1, 0]
      toe = [0, -4, -11]
      if (is('super')) ankle[1] += 24 * t
      if (is('sideplank')) ankle = [0, 13 + side * 7, -78]
      if (is('quad', 'wheel', 'stretch', 'donkey') || has(/joelhos/) || is('crunch'))
        ankle = [side * 10, is('donkey') ? 51 : 7, -43]
      if (is('donkey') && (!l || has(/Extensão/))) ankle = [side * 10, 58 + 50 * t, -48 - 22 * t]
      if (is('stretch') && !l) ankle = [34, 7, 56]
    }
    if (is('sideplank')) kp = [0, 1, 0]
    if (is('bridge')) {
      ankle = [side * 15, has(/step/) ? 20 : 7, 55]
      kp = [0, 1, 0]
      if (has(/step/)) pad([-30, 8, 58], [30, 8, 58], 6)
    }
    if (is('split')) {
      ankle = [side * 14, l && has(/búlgaro/) ? 46 : 7, l ? (has(/búlgaro/) ? -61 : -21 - 28 * t) : 34]
      if (l && has(/búlgaro/)) toe = [0, -5, -14]
      if (!l && has(/step/)) {
        ankle[1] += 9
        pad([0, 5, 39], [26, 5, 39], 5)
      }
    }
    if (is('sideStep') && l) ankle[0] = -44 + 12 * t
    if ((is('sideStep') && !l) || focus === 'sumo') ankle = [side * 47, 7, 0]
    if (is('step')) ankle = l ? [side * 12, 7 + 31 * t, -39 + 44 * t] : [side * 12, 41, 29]
    if (is('hinge') || bent) ankle = [side * 14, 7, 1]
    if (has(/apoiado no banco reto/) && l) {
      ankle = [-13, 51, -63]
      pad([-13, 35, -61], [-13, 35, 45], 9)
      kp = [0, -1, 0]
    }
    if (is('adduct', 'abduct')) {
      const u = is('adduct') ? 1 - t : t
      if (seat) {
        ankle = [side * (14 + 36 * u), 13, 50 - 27 * u]
        rod([side * 19, 36, 6], plus(ankle, [0, 23, 0]), 3)
      } else if (has(/mini band/)) {
        ankle = [side * (21 + 9 * sin(wave)) + H[0], 7, 0]
        rod([-22 + H[0], 15, 0], [22 + H[0], 15, 0], 2, 'lime')
      } else if (!l) ankle = [13 + 49 * u, 8 + 16 * u, 4]
    }
    if (is('kick') && !l) ankle = [has(/cruzado/) ? 17 - 22 * t : 13, 7 + 20 * t, -58 * t]
    if (is('kick', 'adduct', 'abduct') && cable && !l) rod(ankle, is('kick') ? [0, 9, 85] : [-92, 8, 0], 0.85)
    if (is('extend') || (is('flex') && seat)) {
      const a = (one && l ? 0 : is('extend') ? t : 1 - t) * 1.47
      ankle = [side * 12, 53 - 43 * cos(a), 44 + 43 * sin(a)]
      if (!one || !l) {
        const pivot = [side * 26, 53, 44],
          shift = is('extend') ? 8 : -8
        const y = 53 - 38 * cos(a) + shift * sin(a),
          z = 44 + 38 * sin(a) + shift * cos(a)
        rod([side * 4, y, z], [side * 21, y, z], 5, 'padRoll')
        rod([side * 21, y, z], [side * 26, y, z], 2)
        rod(pivot, [side * 26, y, z], 2.6, 'frame')
        rod([side * 26, 3, 0], pivot, 3, 'frame')
        rod([side * 23, 53, 44], [side * 29, 53, 44], 4, 'accent')
      }
    }
    if (is('flex') && !seat) {
      const prone = has(/Mesa/),
        a = prone || !l ? 1.65 * t : 0
      ankle = [
        side * 11,
        prone ? 54 + 43 * sin(a) : 50 - 43 * cos(a),
        prone ? -44 - 43 * cos(a) : -43 * sin(a),
      ]
      kp = prone ? [0, -1, 0] : [0, 0, 1]
      if (prone) toe = [0, -14, 0]
    }
    if (is('legpress') || (is('calf') && has(/leg press/))) {
      if (has(/Hack/)) ankle = [side * 17, 7, 7]
      else {
        const a = has(/horizontal/) ? 0 : PI / 4,
          d = is('calf') ? 83 - 6 * t : 48 + 37 * t
        ankle = [side * 16, 50 + d * sin(a), d * cos(a)]
        kp = [0, 1, -0.3]
        toe = [0, 13 * cos(a), -13 * sin(a)]
        const end = [0, 50 + (d + 8) * sin(a), (d + 8) * cos(a)]
        const normal = [0, cos(a), -sin(a)]
        if (l) rod(plus(end, mul(normal, -16)), plus(end, mul(normal, 24)), 34, 'platform')
        const rail = (d) => [side * 32, 50 + d * sin(a) - 24 * cos(a), d * cos(a) + 24 * sin(a)]
        const far = rail(108),
          near = rail(15)
        rod(near, far, 2)
        rod([side * 32, 3, far[2]], far, 3, 'frame')
        rod([side * 32, 3, near[2]], near, 3, 'frame')
        rod([side * 32, 3, far[2]], [side * 32, 3, 0], 3, 'frame')
        rod(rail(d + 3), rail(d + 13), 3.5, 'gripSleeve')
        rod(rail(d + 8), plus(end, [side * 32, 0, 0]), 2.3, 'frame')
      }
    }
    if (is('calf') && !has(/leg press/)) {
      ankle[1] += 9 * t
      toe = [0, -3 - 9 * t, 15 - 4 * t]
    }
    if (is('shin')) {
      ankle[2] = 27
      toe = [0, -3 + 12 * t, 15]
    }
    if (is('wall') && focus === 'calf') ankle[2] = l ? -35 : 34
    if (is('cardio', 'walk')) {
      if (has(/Bicicleta/)) ankle = [side * 13, 27 + 17 * sin(wave), 43 + 17 * cos(wave)]
      else if (has(/Polichinelo/)) ankle = [side * (12 + 25 * t), 7, 0]
      else if (has(/salto|Pular/)) ankle[1] += has(/Pular/) ? 9 * t : 17 * t ** 5
      else
        ankle = [
          side * 12,
          8 + (has(/Escada|estacionária/) ? 32 : 14) * Math.max(0, sin(wave)),
          29 * cos(wave),
        ]
      if (has(/Esteira|Elíptico/)) pad([0, -11, -59], [0, -11, 69], 11)
      if (has(/Escada$/)) rod(plus(ankle, [-12, -6, 0]), plus(ankle, [12, -6, 0]), 2)
    }
    const knee = joint(hip, ankle, kp, 44, 43)
    legs.push({ hip, knee, ankle, toe: plus(ankle, toe) })
    let hand = plus(shoulder, [side * 6, -60, 7]),
      pole = [side * 0.32, 0, -1],
      elbow
    const axis = (x, y, z) => P(side * x, y, z)
    const fixed = (x, y, z) => [side * x, y, z]
    const inactive = one && l
    function lever(x, y, z) {
      const hinge = fixed(x, y, z),
        end = fixed(x, hand[1], hand[2])
      rod(fixed(x, 3, z), hinge, 3, 'frame')
      rod(fixed(x, 3, z), fixed(0, 3, 0), 3, 'frame')
      rod(hinge, end, 2.7, 'frame')
      rod(fixed(x - 4, y, z), fixed(x + 4, y, z), 4, 'accent')
      rod(end, hand, 2)
    }
    if (is('press')) {
      const span = bar ? 36 : 36 - 20 * t
      hand = vertical
        ? axis(span, 45 + 6 * t, 22 + 39 * t)
        : plus(shoulder, [
            side * (span - 21),
            20 + 39 * t,
            smith ? 7 : has(/inclinado/) ? 12 - 11 * t : 10 - 10 * t,
          ])
      if (cable) rod(hand, fixed(86, 5, -67), 1)
      pole = minus(axis(47, 22, -5), shoulder)
      if (machine && vertical && !smith) {
        const a = -0.28 + 0.55 * t
        hand = fixed(32, 28 + 74 * cos(a), 42 + 74 * sin(a))
      }
      if (machine && !smith) {
        rod(plus(hand, [-7, 0, 0]), plus(hand, [7, 0, 0]), 2)
      }
      if (machine && !smith) lever(44, 28, vertical ? 42 : -40)
    }
    if (peck) {
      const open = is('reverse') ? t : 1 - t
      const theta = -0.245 + 1.49 * open
      const x = 21 + 59 * sin(theta),
        z = 59 * cos(theta)
      hand = fixed(x, 104, z)
      pole = [side * cos(theta), -0.45, -sin(theta)]
      // The handle rotates with the lever, around a fixed vertical axis.
      rod(fixed(21, 161, 0), fixed(x, 161, z), 2.5, 'frame')
      rod(fixed(x, 161, z), fixed(x, 117, z), 2, 'steel')
      rod(fixed(x, 117, z), fixed(x, 91, z), 1.9, 'grip')
      for (const y of [91, 117]) rod(fixed(x, y - 1, z), fixed(x, y + 1, z), 2.4, 'accent')
    } else if (is('fly', 'reverse')) {
      const a = 1.48 * (is('reverse') ? t : 1 - t),
        x = 7 + 68 * sin(a),
        z = 58 * cos(a)
      hand = bent
        ? plus(shoulder, [side * (x - 21), -z, -2])
        : axis(x, 49 + (high ? -26 : low ? 26 : 0) * t, z)
      pole = minus(axis(50, 22, 0), shoulder)
      if (cable && is('fly')) hand[1] = shoulder[1] + (high ? 1 : low ? -1 : 0) * (21 - 46 * t)
      if (cable) rod(hand, [is('reverse') ? -99 : side * 110, high ? 202 : low ? 5 : 140, 0], 0.9)
    }
    if (is('push', 'plank', 'sideplank')) {
      hand = fixed(34, 5, 53)
      if (is('sideplank')) {
        hand = l ? fixed(0, 5, 78) : [0, 109, 52]
        if (l) elbow = [0, 5, 52]
      } else if (is('plank')) {
        const u = has(/dinâmica/) ? t : 0
        hand = fixed(22, 5, 81 - 30 * u)
        elbow = fixed(22, 10 + 28 * u, 52)
      } else pole = [side * 0.8, 0, -1]
    }
    if (is('row')) {
      if (has(/Barra fixa/)) {
        hand = fixed(33, 99, -46)
        if (l) rod([-64, 99, -46], [64, 99, -46])
      } else {
        hand = bent
          ? plus(shoulder, [side * 7, -61 + 40 * t, 4 - 29 * t])
          : axis(has(/triângulo|neutra/) ? 11 : 27, 37, 58 - 38 * t)
        if (has(/triângulo|neutra/)) rod(hand, plus(hand, [0, 0, 12]), 1.7)
        pole = bent ? [side * 0.3, 0.2, -1] : [side * 0.35, -0.85, -1]
        if (cable || has(/Remo|triângulo/)) rod(hand, [0, bent ? 6 : 72, 108], 0.9)
        if (machine && !smith && !has(/Remo/)) {
          const a = 0.28 - 0.56 * t
          hand = fixed(has(/neutra/) ? 11 : 27, 20 + 71 * cos(a), 39 + 71 * sin(a))
          lever(41, 20, 39)
        }
        if (has(/cavalinho/)) rod(hand, [0, 0, -96], 2)
      }
    }
    if (is('pull', 'chin', 'hang') && !has(/paralela/)) {
      hand = fixed(wide ? 47 : has(/triângulo/) ? 9 : 21, hang ? 226 : 165 - 65 * t, hang ? 0 : 21)
      pole = [side * 0.6, -1, -0.45]
      if (is('pull')) {
        if (!one) rod([-hand[0], hand[1], 21], hand, 1.7)
        rod(one ? hand : [0, hand[1], 21], [0, 203, 21], 1)
      }
    }
    if (has(/paralela/)) {
      elbow = fixed(25, 130, 0)
      hand = fixed(25, 132, 29)
    }
    if (is('straight', 'pullover')) {
      const a = 1.48 * (1 - t)
      hand = is('straight')
        ? plus(shoulder, [side * -7, -57 * cos(a), 56 * sin(a) + 13])
        : axis(8, 53 + 56 * sin(a), 60 * cos(a))
      if (cable) rod(hand, [0, 212, 121], 0.9)
    }
    if (is('legpress') || (is('calf') && has(/leg press/))) {
      hand = has(/Hack/) ? axis(28, 46, 9) : fixed(23, 37, 0)
      pole = [side * 0.4, 0, -1]
    }
    if (is('pushdown', 'overhead', 'skull', 'kickback', 'curl', 'rotate')) {
      const a = 0.12 + 2.16 * q
      if (is('curl')) {
        elbow = plus(shoulder, [0, -31, has(/Scott|concentrada|unilateral no banco/) ? 18 : 3])
        hand = plus(elbow, [0, -29 * cos(a), 29 * sin(a) + 5])
        if (name === 'Rosca direta halter') {
          const angle = 0.2 + 2.2 * q
          elbow = plus(shoulder, [side * 4, -Math.sqrt(32 ** 2 - 4 ** 2 - 2 ** 2), 2])
          hand = plus(elbow, [
            side * (4 - 8 * q),
            -Math.sqrt(900 - (4 - 8 * q) ** 2) * cos(angle),
            Math.sqrt(900 - (4 - 8 * q) ** 2) * sin(angle),
          ])
        }
        if (has(/Scott|unilateral no banco/))
          pad(fixed(23, elbow[1] - 6, elbow[2]), fixed(23, elbow[1] - 21, elbow[2] + 19), 6)
        if (has(/Hércules/)) {
          elbow = axis(52, 53, 0)
          hand = plus(elbow, [side * 29 * cos(a), 29 * sin(a), 0])
        }
      } else if (is('rotate')) {
        elbow = axis(23, 21, 1)
        hand = plus(elbow, [side * 29 * sin(1.42 * t - 0.55), 0, 29 * cos(1.42 * t - 0.55)])
      } else if (is('pushdown')) {
        elbow = axis(19, 22, 7)
        hand = plus(elbow, [
          side * (has(/cruzado/) ? -20 * (1 - t) : has(/corda/) ? -8 + 10 * t : -4),
          -29 * sin(1.38 * t - 0.24),
          (has(/cruzado/) ? 21 : 29) * cos(1.38 * t - 0.24),
        ])
      } else if (is('kickback')) {
        elbow = axis(24, 23, -11)
        hand = plus(elbow, [0, -29 * cos(1.5 * t), -29 * sin(1.5 * t)])
      } else if (is('overhead')) {
        elbow = axis(16, 84, -3)
        hand = plus(elbow, [-side * 9, 29 * sin(2.23 * t - 0.76), -29 * cos(2.23 * t - 0.76)])
      } else {
        elbow = axis(17, 59, 31)
        hand = axis(17, 59 + 29 * cos(1.46 * q), 31 + 29 * sin(1.46 * q))
      }
      if (cable && !inactive)
        rod(
          hand,
          is('skull')
            ? [0, 7, -132]
            : is('rotate')
              ? [-89, 120, 36]
              : is('overhead')
                ? [0, 15, -78]
                : has(/Hércules/)
                  ? [112, 170, 0]
                  : is('curl', 'kickback')
                    ? [0, 6, 78]
                    : [0, 207, 74],
          0.85,
        )
    }
    if (is('dip')) {
      hand = fixed(31, seat ? 91 - 40 * t : has(/graviton/) ? 104 : 53, -14)
      rod(plus(hand, [0, 0, -17]), plus(hand, [0, 0, 17]), 2)
    }
    if (is('shoulder')) {
      hand = fixed(
        has(/Arnold/) ? 12 + 21 * q : 36,
        119 + 46 * (has(/isometria/) && l ? 1 : q),
        has(/Arnold/) ? 29 - 26 * q : 6,
      )
      pole = [side * 0.75, -1, 0]
      if (machine) lever(50, 81, -28)
    }
    if (is('front', 'lateral', 'upright', 'butterfly')) {
      const a = 1.4 * q + 0.14
      hand = is('front')
        ? plus(shoulder, [0, -60 * cos(a), 60 * sin(a) + 5])
        : is('upright')
          ? axis(21, -7 + 50 * t, 16)
          : axis(22 + 59 * sin(a), 53 - 59 * cos(a), 6)
      if (has(/látero/)) hand = axis(14 + 64 * cos(a), 53, 60 * sin(a))
      if (is('butterfly')) {
        elbow = axis(7 + 43 * t, 49, 23 * (1 - t))
        hand = plus(elbow, [0, 28, 0])
      }
      if (cable && !inactive) rod(hand, [is('lateral') ? -side * 33 : 0, 5, 24], 1)
      if (is('upright')) pole = [side, 1, 0]
    }
    if (is('wrist')) {
      elbow = axis(21, 21, 0)
      hand = axis(21, 17 + 9 * t, 29)
      rod(hand, plus(hand, [0, 12 * t - 6, 8]), 4, 'lime')
    }
    if (is('wall', 'reach')) {
      hand = fixed(
        23,
        has(/isquiotibiais/) ? S[1] - 55 : focus === 'calf' ? 130 : 148,
        S[2] + (has(/isquiotibiais/) ? 12 : 52),
      )
      if (!has(/isquiotibiais/) && focus !== 'pec') rod(fixed(23, 0, hand[2]), fixed(23, 192, hand[2]), 2)
    }
    if (is('wall') && focus === 'pec') hand = l ? [-22, 93, 0] : [70, 146, 0]
    if (is('quad', 'wheel', 'donkey', 'cobra', 'stretch')) {
      hand = fixed(22, is('wheel') ? 11 : is('donkey') ? 46 : 5, is('wheel') ? 67 + 67 * t : 60)
      if (is('wheel')) rod([-4, 11, hand[2]], [4, 11, hand[2]], 11, 'lime')
      if ((is('stretch') || has(/tórax/)) && !l) hand = axis(79, 52, 0)
    }
    if (is('legraise', 'hollow', 'bridge', 'super', 'bug', 'tuck', 'crunch')) {
      hand = axis(26, -5, 0)
      if (is('super', 'hollow')) hand = axis(24, 111, 1)
      if (is('tuck')) hand = axis(23, 25, 50)
      if (is('bug'))
        hand = axis(19, 53 + 57 * sin(0.76 + 0.76 * sin(wave)), 57 * cos(0.76 + 0.76 * sin(wave)))
      if (is('crunch')) {
        hand = axis(13, 59, 16)
        pole = [side, -1, 1]
        if (cable) rod(hand, [0, 190, 85], 1)
      }
      if (is('bridge') && db) hand = axis(12, 2, 12)
    }
    if (is('chop', 'pallof')) {
      hand = axis(5, 44 + (low ? 1 : -1) * (t - 0.5) * 66 * (is('pallof') ? 0 : 1), 52)
      rod(hand, [-108, is('pallof') ? 135 : low ? 7 : 197, 27], 1)
    }
    if (is('squat', 'split', 'hinge', 'step', 'sideStep')) {
      if (smith || has(/livre|Bom dia/)) hand = axis(37, 54, -11)
      else if (has(/Swing/)) hand = plus(shoulder, [-side * 14, -57 * sin(t * 1.85), 57 * cos(t * 1.85)])
      else if (is('squat', 'sideStep')) hand = axis(9, 42, 26)
      else hand = plus(shoulder, [side * 4, -60, 5])
    }
    if (is('shoulder') && has(/isometria/)) {
      const d = plus(hand, [11, 0, 0])
      rod(plus(hand, [-11, 0, 0]), d, 2)
      for (const a of [-1, 1]) rod(plus(hand, [8 * a, 0, 0]), plus(hand, [12 * a, 0, 0]), 6, 'weight')
    }
    if (is('calf') && smith) hand = axis(36, 54, -11)
    if (is('calf') && seat) hand = fixed(18, 71 + 7 * t, 33)
    if (is('calf') && has(/em pé/)) hand = axis(28, 59, 13)
    if (is('flex', 'extend', 'adduct', 'abduct') && seat) {
      hand = fixed(24, 49, 8)
      rod(fixed(24, 49, -10), fixed(24, 49, 22), 1.7)
    }
    if (is('hinge') && has(/Bom dia/)) {
      rod([-43, hand[1], hand[2]], [43, hand[1], hand[2]], 3)
      rod(hand, fixed(51, 99, 61), 2)
    }
    if (is('hinge') && has(/Swing/) && !l) rod(hand, plus(hand, [0, -14, 0]), 8, 'weight')
    if (has(/Pular/)) {
      hand = axis(39, 4, 6)
      let a = hand
      for (let j = 1; j <= 10; j++) {
        let u = j / 10,
          b = [
            side * 39 * cos((u * PI) / 2),
            98 - 95 * sin((u * PI) / 2) * cos(angle),
            6 + 95 * sin((u * PI) / 2) * sin(angle),
          ]
        rod(a, b, 0.75)
        a = b
      }
    }
    if (has(/Elíptico/)) {
      rod(hand, ankle, 1.5)
      rod(plus(ankle, [0, -6, -12]), plus(ankle, [0, -6, 18]), 3)
    }
    if (has(/Bicicleta/)) {
      rod(ankle, [0, 27, 43], 2)
      rod([-4, 24, 0], [4, 24, 0], 21, 'weight')
    }
    if (has(/Escada de agilidade/)) {
      for (let i = -2; i <= 2; i++) rod([-33, 0, i * 36], [33, 0, i * 36], 1)
      rod(fixed(33, 0, -72), fixed(33, 0, 72), 1)
    }
    if (is('row') && has(/guiada/)) hand[2] = 25
    if (is('curl') && has(/máquina/)) rod(hand, axis(25, 14, 40), 2)
    if (is('curl') && has(/Zottman/)) rod(hand, plus(hand, [0, 5 * sin(angle), 5 * cos(angle)]), 2, 'lime')
    if (is('squat') && has(/halter/)) {
      hand = axis(6, 41, 22)
      if (!l) rod(axis(0, 29, 22), axis(0, 48, 22), 8, 'weight')
    }

    if (is('cardio', 'walk', 'waves')) {
      if (is('waves')) {
        hand = axis(22, 30 + 19 * sin(wave), 43)
        let a = hand
        for (let j = 1; j <= 16; j++) {
          const b = fixed(22, 6 + (0.5 + 0.5 * sin(wave - j)) * (17 - j), 43 + 9 * j)
          rod(a, b, 2)
          a = b
        }
      } else if (has(/Polichinelo/))
        hand = axis(21 + 59 * sin(0.14 + t * 2.76), 53 - 59 * cos(0.14 + t * 2.76), 0)
      else if (has(/Bicicleta|Elíptico/))
        hand = fixed(22, has(/Bicicleta/) ? 104 : 134, has(/Bicicleta/) ? 56 : 44 + 10 * sin(wave))
      else if (!is('walk') && !has(/Pular/)) hand = axis(25, 20 + 20 * cos(wave), 23 + 21 * cos(wave))
    }
    if (inactive) {
      hand = has(/apoiado no banco/) ? [-13, 43, 39] : plus(shoulder, [-4, -59, 4])
      elbow = null
    }
    if (is('press') && !vertical) {
      // The forearm is close to vertical at the bottom of a free press.
      const lowElbow = plus(hand, [0, -29, 0])
      const natural = joint(shoulder, hand, pole, 32, 30)
      const u = 0.32 * (1 - t)
      elbow = plus(mul(lowElbow, u), mul(natural, 1 - u))
    }
    if (!elbow) elbow = joint(shoulder, hand, pole, 32, 30)
    arms.push({ shoulder, elbow, hand })
    hands.push(hand)
    if (has(/step/) && is('split') && !l) rod([-40, 0, -65], [40, 0, -65], 2)
    if (is('chin') || is('row', 'pull', 'curl', 'front', 'pushdown')) {
      const palm = has(/supinada|inverso/) || (is('curl') && !has(/inversa|martelo|corda/))
      const neutral = has(/neutra|martelo|triângulo|corda/)
      if (!inactive) rod(hand, plus(hand, neutral ? [0, 5, 0] : [-side * 4, palm ? 4 : -4, 2]), 2.1, 'body')
    }
    if (!inactive && db && !is('squat') && !(is('overhead', 'pullover') && l)) {
      const neutral = has(/neutra|martelo|crucifixo|fazendeiro/i)
      const a = has(/Arnold/)
        ? PI * t
        : has(/Zottman/)
          ? (PI * (1 - Math.tanh(6 * sin(angle)))) / 2
          : neutral
            ? PI / 2
            : 0
      const size = name === 'Rosca direta halter' ? 15 : 12
      const d = [size * cos(a), 0, size * sin(a)]
      rod(minus(hand, d), plus(hand, d), 1.6)
      for (const s of [-1, 1]) rod(plus(hand, mul(d, s * 0.63)), plus(hand, mul(d, s)), size * 0.59, 'weight')
    }
  }
  if (
    (bar && !is('chin', 'pull', 'hang', 'wrist') && !has(/Barra fixa/)) ||
    has(/terra romeno|Agachamento livre/)
  ) {
    const [a, b] = hands,
      r = cable ? 27 : 70
    rod([-r, a[1], a[2]], [r, b[1], b[2]], 1.55)
    if (!cable)
      for (const s of [-1, 1]) {
        rod([s * 54, a[1], a[2]], [s * 62, a[1], a[2]], is('curl', 'skull') ? 10 : 16, 'weight')
        if (smith) {
          const x = s * 48,
            z = a[2]
          rod([x, 0, z], [x, 197, z], 2)
          rod([x, 3, z - 37], [x, 3, z + 37], 3, 'frame')
          rod([x, a[1] - 6, z], [x, a[1] + 6, z], 3.5, 'frame')
          if (s === 1) rod([-48, 197, z], [48, 197, z], 3, 'frame')
        }
      }
  }
  const anchors = new Set()
  for (const [a, b, r, c] of [...parts]) {
    if (c === 'weight' && r >= 7 && r <= 16) {
      const u = unit(minus(b, a))
      rod(b, plus(b, mul(u, 1)), r * 0.74, 'dark')
      rod(b, plus(b, mul(u, 1.5)), r * 0.3, 'steel')
    }
    if (c !== 'steel' || r > 1 || anchors.has(String(b))) continue
    anchors.add(String(b))
    const [x, y, z] = b
    const dz = z < 0 ? -10 : 10
    if (!is('pull', 'row') && Math.abs(x) + Math.abs(z) > 45) {
      rod([x, 3, z + dz], [x, Math.max(y, 42), z + dz], 2.7, 'frame')
      rod([x, 3, z + dz - 13], [x, 3, z + dz + 13], 3, 'frame')
      rod([x, y, z + dz], b, 2.5, 'frame')
    }
    rod([x - 2, y, z], [x + 2, y, z], 4.3, 'padRoll')
    rod([x - 3, y, z], [x + 3, y, z], 1.6, 'accent')
  }
  return { H, P, S, head, legs, arms, parts }
}
