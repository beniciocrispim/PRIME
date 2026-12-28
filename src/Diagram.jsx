// Joint positions in the sagittal or frontal plane. Resolve elbows and knees
// from both endpoints so a supported hand or foot stays on its support.
export function Diagram({ kind, t }) {
  const ink = '#f0f5fa',
    accent = '#c3fb5d',
    dim = '#8294a8',
    steel = '#536478'
  const parts = []
  const point = ([x, y], dx, dy) => [x + dx, y + dy]
  const line = (a, b, w = 6, c = ink) =>
    parts.push(<line key={parts.length} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} />)
  const dot = (a, r, c = ink) => parts.push(<circle key={parts.length} cx={a[0]} cy={a[1]} r={r} fill={c} />)
  function limb(a, b, len, sign = 1, c = ink) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      d = Math.hypot(x, y) || 1
    const k = (sign * Math.sqrt(Math.max(0, len * len - (d * d) / 4))) / d
    const mid = point(a, x / 2 + y * k, y / 2 - x * k)
    line(a, mid, 6, c)
    line(mid, b, 5, c)
    dot(mid, 2, steel)
  }
  const bar = (a, b) => line(a, b, 3, steel)
  function body(h, s, head) {
    line(h, s, 11)
    dot(head, 8)
    line(s, head, 5)
  }
  const foot = (a, side = 1) => line(a, point(a, side * 10, 1), 5, accent)
  const is = (...names) => names.includes(kind)
  bar([14, 135], [226, 135])
  if (is('inclineFly', 'pallof')) {
    const fly = is('inclineFly')
    if (fly) line([120, 84], [120, 22], 34, steel)
    body([120, 87], [120, 48], [120, 32])
    if (!fly) {
      bar([33, 12], [33, 132])
      line([33, 55], [120, 55], 2, dim)
    }
    for (const side of [-1, 1]) {
      const x = 120 + side * 15
      line([120, 48], [x, 48], 7)
      const e = [120 + side * (fly ? 45 - 35 * t : 17), fly ? 53 - 17 * t : 66]
      const hand = [120 + side * (fly ? 70 - 65 * t : 2), fly ? 42 - 28 * t : 55]
      line([x, 48], e, 6, accent)
      line(e, hand, 5, accent)
      dot(hand, fly ? 6 : 3)
      const a = [120 + side * 29, 130]
      limb([120 + side * 6, 85], a, fly ? 29 : 25, side)
      foot(a, side)
    }
  } else if (is('stretch')) {
    line([23, 129], [89, 91], 6)
    line([89, 91], [156, 94], 7)
    line([156, 94], [154, 129], 6)
    foot([154, 129])
    body([89, 91], [126, 76], [142, 68])
    line([126, 76], [128, 129], 5, dim)
    const a = 2.9 * t
    line([126, 76], [126 + 49 * Math.sin(a), 76 + 49 * Math.cos(a)], 5, accent)
  } else if (is('benchRow')) {
    line([74, 104], [177, 104], 7, steel)
    bar([84, 104], [84, 135])
    bar([168, 104], [168, 135])
    body([96, 54], [147, 52], [163, 49])
    line([96, 54], [97, 99], 7, dim)
    line([97, 99], [63, 99], 5, dim)
    line([96, 54], [74, 130], 7)
    foot([74, 130])
    line([147, 52], [164, 99], 6, dim)
    const hand = [141 - 22 * t, 112 - 48 * t]
    limb([147, 52], hand, 30, -1, accent)
    dot(hand, 8)
  } else if (is('plank')) {
    body([94, 107], [148, 89], [166, 87])
    line([94, 107], [24, 130], 7, accent)
    line([148, 89], [148, 130], 6)
    line([148, 130], [181, 130], 5)
  } else if (is('elliptical', 'stairs')) {
    const stairs = is('stairs')
    body([106, 64], [115, 23], [118, 8])
    bar([175, 32], [191, 130])
    if (stairs) bar([121, 28], [175, 32])
    for (const side of [-1, 1]) {
      const q = side === 1 ? t : 1 - t
      const a = [
        stairs ? 90 + 55 * q : 78 + 57 * q,
        stairs ? 129 - 30 * q : 119 + side * 7 * Math.sin(Math.PI * t),
      ]
      const hand = [stairs ? 154 : 137 + 27 * q, 43]
      if (!stairs) bar(hand, a)
      bar(point(a, -9, 4), point(a, 27, 4))
      limb([106, 64], a, 34, 1, side === 1 ? accent : dim)
      foot(a)
      limb([115, 23], hand, 28, -1, side === 1 ? ink : dim)
    }
  } else if (is('box')) {
    bar([52, 101], [104, 101])
    bar([65, 101], [65, 133])
    const h = [118 - 37 * t, 63 + 31 * t]
    body(h, point(h, 5 + 13 * t, -39), point(h, 9 + 13 * t, -53))
    limb(h, [123, 130], 34, 1, accent)
    foot([123, 130])
    line(point(h, 5 + 13 * t, -39), point(h, 51 + 13 * t, -32), 5, dim)
  } else if (is('jack', 'cableRaise', 'holdPress')) {
    const jack = is('jack'),
      press = is('holdPress')
    const y = jack ? 80 + 7 * t : 78
    body([120, y], [120, y - 40], [120, y - 55])
    for (const side of [-1, 1]) {
      const x = 120 + side * 14
      const a = [120 + side * (15 + (jack ? 22 * t : 0)), 130]
      line([120 + side * 6, y], a, 6, jack ? accent : ink)
      foot(a, side)
      line([120, y - 40], [x, y - 40], 7)
      if (press) {
        const hand = [x + side * (side === 1 ? 23 - 17 * t : 6), side === 1 ? 44 - 52 * t : -8]
        limb([x, 38], hand, 24, -side, side === 1 ? accent : dim)
        line(point(hand, -7, 0), point(hand, 7, 0), 7)
      } else {
        const ang = jack ? 2.74 * t + 0.12 : side === 1 ? 1.42 * t + 0.14 : 0.12
        const hand = [x + side * 47 * Math.sin(ang), y - 40 + 47 * Math.cos(ang)]
        if (!jack && side === 1) {
          bar([61, 19], [61, 130])
          line([61, 124], hand, 1.5, dim)
        }
        line([x, y - 40], hand, 5, accent)
        dot(hand, 3)
      }
    }
  } else if (is('dip')) {
    bar([84, 30], [84, 87])
    bar([84, 87], [133, 87])
    body([98, 79], [99, 35], [100, 20])
    limb([98, 79], [132, 130], 38, 1)
    foot([132, 130])
    const hand = [119, 53 + 30 * t]
    limb([99, 35], hand, 27, -1, accent)
    bar(hand, [74, 110])
    dot(hand, 4)
  } else if (is('horizontal')) {
    bar([32, 52], [45, 106])
    bar([45, 106], [94, 106])
    bar([40, 123], [208, 123])
    const x = 108 + 38 * t
    line([x + 6, 53], [x + 6, 101], 6, dim)
    bar([x + 6, 101], [x + 6, 122])
    body([62, 97], [46, 57], [40, 42])
    limb([46, 57], [80, 99], 28, -1, dim)
    limb([62, 97], [x, 80], 43, 1, accent)
    line([x, 80], [x, 68], 5, accent)
    bar([76, 93], [76, 106])
  } else if (is('sumo', 'lateral', 'abduction', 'cross', 'highFly', 'rearFly', 'butterfly')) {
    const x = 120 + (is('lateral') ? 37 * t : 0),
      y = 78 + (is('lateral', 'sumo') ? 22 * t : 0)
    body([x, y], [x, y - 40], [x, y - 55])
    const wide = is('sumo', 'lateral')
    for (const side of [-1, 1]) {
      const raised = is('abduction') && side === 1
      const a = raised ? [139 + 30 * t, 130 - 19 * t] : [120 + side * (wide ? 55 : 18), 130]
      if (raised) line([x + 7, y], a, 6, accent)
      else if (is('lateral') && side === -1) line([x - 7, y], a, 6, dim)
      else limb([x + side * 7, y], a, wide ? 35 : 26, side, wide ? accent : ink)
      foot(a, side)
      if (raised) dot(a, 5, steel)
      const s = [x + side * 12, y - 40]
      line([x, y - 40], s, 7)
      if (is('cross', 'highFly', 'rearFly') && side === 1) {
        const hand = is('cross')
          ? [110 + 40 * t, 57 + 29 * t]
          : [105 + 78 * t, (is('highFly') ? 16 : 43) + 18 * t]
        bar([48, 14], [48, 130])
        line([48, is('rearFly') ? 42 : 14], hand, 1.5, dim)
        if (is('cross')) {
          line(s, [133, 62], 6, accent)
          line([133, 62], hand, 5, accent)
        } else line(s, hand, 6, accent)
        dot(hand, 4, ink)
      } else if (is('butterfly')) {
        const e = [x + side * (7 + 30 * t), 38]
        line(s, e, 6, accent)
        line(e, [x + side * 13, 16], 5, accent)
      } else line(s, [x + side * (wide ? 4 : 20), y - (wide ? 32 : 0)], 5, dim)
    }
  } else if (is('machineThrust', 'stepThrust', 'dumbbellThrust')) {
    const rise = is('stepThrust') ? 12 : 0
    bar([32, 78], [83, 78])
    bar([61, 78], [61, 133])
    const h = [100 + 12 * t, 98 - 30 * t]
    body(h, [69, 69], [54, 62])
    limb(h, [151, 130 - rise], 37, 1, accent)
    foot([151, 130 - rise])
    if (rise) line([141, 127], [175, 127], 12, steel)
    line([69, 69], point(h, 0, -6), 5, dim)
    if (is('machineThrust')) bar([51, 111], h)
    if (!rise) dot(point(h, 0, -6), 9, accent)
  } else if (is('cat', 'kick', 'reverse', 'cobra', 'sidePlank', 'plankPress')) {
    const bench = is('kick', 'reverse') ? 31 : 0
    if (bench) line([97, 105], [191, 105], 7, steel)
    const y = 130 - bench + (is('reverse') ? 42 : 0)
    const s = [151, y - (is('cobra') ? 19 + 31 * t : is('plankPress') ? 27 + 24 * t : 49)]
    const h = is('cobra')
      ? [106, 121]
      : is('sidePlank', 'plankPress')
        ? [107, (s[1] + 130) / 2]
        : [104, y - 46]
    if (is('cat')) {
      const m = [127, y - 42 - 17 * t]
      line(h, m, 10, accent)
      line(m, s, 10, accent)
      line(s, [166, s[1] + 10 * t], 5)
      dot([166, s[1] + 10 * t], 8)
    } else body(h, s, [166, s[1] - 4])
    if (is('reverse')) {
      line(s, [177, 100], 5)
    } else if (is('sidePlank')) {
      line(s, [151, 130])
      line([151, 130], [178, 130])
      line(s, [151, 30], 5, accent)
    } else
      limb(s, [is('cobra', 'plankPress') ? 178 - 18 * t : 162, y], 26, -1, is('plankPress') ? accent : ink)
    if (is('kick', 'cat')) {
      line(h, [104, y], 6, dim)
      line([104, y], [67, y], 6, dim)
      if (is('kick')) {
        const a = t * 1.5,
          k = point(h, -34 * Math.sin(a), 34 * Math.cos(a))
        line(h, k, 7, accent)
        line(k, point(k, -30 * Math.cos(a), -30 * Math.sin(a)), 5, accent)
      }
    } else {
      if (is('reverse')) bar([114, 104], [114, 134])
      line(h, is('reverse') ? [56 - 26 * t, 123 - 30 * t] : [32, 129], 7, accent)
    }
  } else if (is('tuck', 'hollow')) {
    const a = is('hollow') ? 0.4 : 0.26 + 0.8 * t
    const s = [110 + 48 * Math.cos(a), 120 - 48 * Math.sin(a)]
    body([110, 120], s, point(s, 12, -9))
    if (is('hollow')) line([110, 120], [33, 95], 7, accent)
    else limb([110, 120], [38 + 22 * t, 105 - 2 * t], 38, -1, accent)
    line(s, is('hollow') ? [202, 76] : [s[0] - 49, s[1] + 20], 5, accent)
  } else if (is('rail', 'ball', 'wall')) {
    const h = [74, 74],
      s = [107 + 11 * t, 40 + 29 * t]
    if (is('ball')) dot([173, 101], 31, steel)
    else bar([163, 12], [163, 133])
    body(h, s, point(s, 15, -4))
    line(s, [159, is('wall') ? 36 : 67], 6, accent)
    limb(h, [80, 130], 30)
    foot([80, 130])
  } else if (is('ladder')) {
    for (const y of [45, 108]) bar([15, y], [225, y])
    for (let x = 20; x < 225; x += 40) bar([x, 45], [x, 108])
    for (const i of [0, 1]) {
      const x = 43 + 80 * i + 80 * t
      line([x, 64 + 26 * i], [x + 12, 64 + 26 * i], 9, i ? ink : accent)
    }
  } else if (is('preacher')) {
    bar([113, 52], [155, 103])
    bar([134, 80], [134, 133])
    body([78, 78], [107, 43], [112, 27])
    limb([78, 78], [90, 130], 28)
    line([107, 43], [133, 72])
    const a = 1 - 2.9 * t,
      hand = point([133, 72], 31 * Math.cos(a), 31 * Math.sin(a))
    line([133, 72], hand, 6, accent)
    dot(hand, 6)
  } else {
    const split = is('split'),
      step = is('step'),
      jump = is('jump'),
      run = is('run')
    let h = [102, 75],
      s = [103, 34],
      a = [110, 130]
    if (split) {
      h = [102, 71 + 32 * t]
      a = [151, 119]
      line([140, 127], [173, 127], 10, steel)
      bar([34, 94], [67, 94])
      limb(h, [52, 91], 35, 1, dim)
    }
    if (step) {
      bar([136, 104], [180, 104])
      h = [107 + 44 * t, 79 - 42 * t]
      a = [151, 100]
      limb(h, [91 + 45 * t, 130 - 30 * t], 33, 1, dim)
    }
    if (jump) {
      bar([46, 99], [99, 99])
      h = [80 + 30 * t, 91 - 32 * t - 6 * t * t]
      a = [114, 130 - 15 * t ** 5]
    }
    if (run) {
      h = [111, 73 - 3 * Math.sin(t * Math.PI)]
      for (const side of [-1, 1]) {
        const q = side === 1 ? t : 1 - t
        limb(h, [108 - 29 * q, 130 - 35 * q], 31, 1, side === 1 ? accent : dim)
      }
    }
    if (is('hinge')) {
      h = [85 + 21 * t, 86 - 12 * t]
      const ang = 0.3 + 1.24 * t
      s = point(h, 43 * Math.cos(ang), -43 * Math.sin(ang))
    } else s = point(h, jump ? 18 * (1 - t) : 3, -40)
    if (is('shin')) {
      bar([91, 14], [91, 132])
      a = [134, 130]
      line(h, a, 6)
      line(a, [149, 130 - 13 * t], 5, accent)
    } else if (!run) {
      limb(h, a, split ? 35 : step ? 32 : jump ? 31 : 28, 1, accent)
      foot(a)
    }
    body(h, s, point(s, (s[0] - h[0]) * 0.3, -13))
    if (run) {
      for (const side of [-1, 1]) {
        const e = point(s, side * (t - 0.5) * 40, 21)
        line(s, e, 5, dim)
        line(e, point(e, 21, side * (0.5 - t) * 40), 5, accent)
      }
    } else line(s, point(s, 9, 38), 5, dim)
  }
  return (
    <svg viewBox="0 -28 240 178" strokeLinecap="round" aria-hidden="true">
      {parts}
    </svg>
  )
}
