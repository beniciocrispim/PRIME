import * as T from 'three'

// Smooth cross sections from the proximal end to the distal end.
// Each ring describes height, width, depth and forward displacement.
function surface(rings, sides = 32) {
  const geometry = new T.BufferGeometry(),
    positions = [],
    indices = []

  rings.forEach(([height, width, depth, offset = 0], j) => {
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides
      positions.push(width * Math.sin(a), height - 0.5, offset + depth * Math.cos(a))
      const b = j * sides + i,
        c = j * sides + ((i + 1) % sides)
      if (j) indices.push(b - sides, c - sides, b, b, c - sides, c)
    }
  })
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
export function anatomy(focus) {
  return {
    torso: jersey(
      [
        [0, 0.01, 0.01],
        [0.03, 0.76, 0.84],
        [0.12, 0.79, 0.9],
        [0.23, 0.73, 0.83],
        [0.33, 0.71, 0.8],
        [0.48, 0.77, 0.84],
        [0.62, 0.89, 0.96],
        [0.73, 0.98, 1.03],
        [0.82, 1, 1],
        [0.88, 0.97, 0.86],
        [0.92, 0.84, 0.71],
        [0.965, 0.53, 0.56],
        [1, 0.29, 0.45],
      ],
      focus,
    ),
    skull: surface([
      [0, 0.16, 0.23, 0.56],
      [0.04, 0.45, 0.45, 0.36],
      [0.14, 0.68, 0.73, 0.14],
      [0.29, 0.87, 0.91, 0.01],
      [0.47, 0.96, 0.97],
      [0.63, 1, 1],
      [0.77, 0.91, 0.95],
      [0.87, 0.76, 0.84],
      [0.95, 0.5, 0.58],
      [1, 0.03, 0.05],
    ]),
    hair: surface([
      [0, 1, 0.98],
      [0.25, 1, 0.99],
      [0.54, 0.94, 0.93],
      [0.77, 0.76, 0.8],
      [0.94, 0.42, 0.46],
      [1, 0.02, 0.01],
    ]),
    upperArm: arm(focus, [
      [0, 0.06, 0.06],
      [0.08, 0.82, 0.82],
      [0.21, 1.02, 1.02],
      [0.36, 0.94, 0.94],
      [0.51, 0.97, 0.97],
      [0.66, 0.96, 0.96],
      [0.8, 0.76, 0.76],
      [0.92, 0.66, 0.66],
      [1, 0.49, 0.49],
    ]),
    forearm: surface([
      [0, 0.75, 0.75],
      [0.13, 0.98, 0.98],
      [0.25, 1, 1],
      [0.46, 0.85, 0.85],
      [0.72, 0.63, 0.63],
      [0.91, 0.55, 0.55],
      [1, 0.53, 0.53],
    ]),
    thigh: surface([
      [0, 0.66, 0.66],
      [0.17, 1.07, 1.07],
      [0.38, 1, 1],
      [0.6, 0.92, 0.92],
      [0.8, 0.77, 0.77],
      [0.98, 0.61, 0.61],
      [1, 0.25, 0.25],
    ]),
    calf: surface([
      [0, 0.87, 0.87],
      [0.15, 0.87, 0.87],
      [0.33, 1, 1],
      [0.49, 0.89, 0.89],
      [0.67, 0.62, 0.62],
      [0.84, 0.49, 0.49],
      [1, 0.5, 0.5],
    ]),
    shorts: surface([
      [0, 0.1, 0.1],
      [0.12, 0.91, 0.91],
      [0.36, 1, 1],
      [0.95, 0.92, 0.92],
      [1, 0.96, 0.96],
      [1, 0.01, 0.01],
    ]),
  }
}

// Shape and color the same surface so highlights follow the torso.
function jersey(profile, focus) {
  const dense = profile.flatMap((ring, i) => {
    if (!i) return [ring]
    const prev = profile[i - 1]
    const count = Math.ceil((ring[0] - prev[0]) * 112)
    return Array.from({ length: count }, (_, k) =>
      ring.map((v, j) => prev[j] + ((v - prev[j]) * (k + 1)) / count),
    )
  })
  const geo = surface(dense, 112)
  const points = geo.getAttribute('position'),
    colors = []
  const base = new T.Color(0xd69371),
    active = new T.Color(0xd62c21)
  for (let i = 0; i < points.count; i++) {
    const x = Math.abs(points.getX(i)),
      y = points.getY(i) + 0.5,
      z = points.getZ(i)
    const chest =
      z > 0.32 && x > 0.034 && x < 0.91 && y < 0.83 + 0.055 * x && y > 0.615 + 0.19 * (x - 0.36) ** 2
    const band =
      focus === 'upper' ? y > 0.76 + 0.042 * x : focus === 'lower' ? y < 0.68 + 0.1 * x : focus === 'pec'
    const core = z > 0.42 && x < 0.47 && y > 0.19 && y < 0.59
    const back = z < -0.22 && x > 0.04
    const dorsal = back && x > 0.12 && y > 0.28 + 0.35 * x && y < 0.7
    const middle = back && x < 0.62 && y > 0.47 + 0.35 * x && y < 0.86 - 0.16 * x
    const lit =
      (focus === 'lat' && dorsal) ||
      (['row', 'scap', 'spine'].includes(focus) && middle) ||
      (focus === 'lumbar' && back && x < 0.36 && y > 0.1 && y < 0.44) ||
      (focus === 'cuff' && back && x > 0.41 && y > 0.64 && y < 0.81) ||
      (chest && band) ||
      (core && (focus === 'core' || (focus === 'supra' && y > 0.39) || (focus === 'infra' && y < 0.39))) ||
      (focus === 'oblique' && z > 0 && x > 0.46 && y > 0.21 && y < 0.57)
    const bump = (a, b, w, h) => Math.exp(-(((x - a) / w) ** 2 + ((y - b) / h) ** 2))
    const pec = bump(0.43, 0.73, 0.41, 0.124) * (1 - Math.exp(-((x / 0.08) ** 2)))
    const abs = [0.24, 0.35, 0.46, 0.56].reduce((v, y) => v + bump(0.19, y, 0.17, 0.059), 0)
    const depth =
      z > 0
        ? 0.205 * pec + 0.092 * abs + 0.055 * bump(0.55, 0.4, 0.15, 0.22)
        : -0.095 * bump(0.38, 0.65, 0.3, 0.2) - 0.065 * bump(0.16, 0.34, 0.13, 0.27)
    points.setZ(i, z + depth * Math.min(1, Math.abs(z) * 2))
    const groove =
      z > 0
        ? 0.16 * bump(0, 0.55, 0.032, 0.34) + 0.13 * bump(0.37, 0.62, 0.34, 0.02)
        : 0.2 * bump(0, 0.48, 0.04, 0.35)
    colors.push(
      ...(lit ? active : base)
        .clone()
        .multiplyScalar(1 - groove)
        .toArray(),
    )
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

function arm(focus, profile) {
  const geo = surface(
    profile.flatMap((ring, i) => {
      if (!i) return [ring]
      return Array.from({ length: 5 }, (_, j) =>
        ring.map((x, k) => profile[i - 1][k] + ((x - profile[i - 1][k]) * (j + 1)) / 5),
      )
    }),
    48,
  )
  const points = geo.getAttribute('position'),
    colors = []
  const tri = ['tri', 'trilong'].includes(focus)
  const bi = ['biceps', 'long', 'hammer'].includes(focus)
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i) + 0.5,
      z = points.getZ(i),
      x = points.getX(i)
    const muscle = Math.exp(-(((y - 0.53) / 0.29) ** 2 + (x / 0.74) ** 2))
    points.setZ(i, z * (1 + 0.19 * muscle))
    const lit = (tri && z < -0.12 && y > 0.17 && y < 0.94) || (bi && z > 0.1 && muscle > 0.28)
    const color = new T.Color(0xd69371).lerp(
      new T.Color(0xd52a1c),
      lit ? Math.min(1, tri ? (-z - 0.12) * 4 : (muscle - 0.28) * 7) : 0,
    )
    colors.push(...color.multiplyScalar(0.9 + 0.14 * muscle).toArray())
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}
