import { anatomy } from './figure.js'
import React, { useEffect, useRef } from 'react'
import * as T from 'three'
import { pose, plus, mul } from './pose.js'
const palette = {
  platform: 0x40536b,
  padRoll: 0x162231,
  gripSleeve: 0x60748d,
  jersey: 0xffffff,
  skin: 0xd69371,
  hair: 0x241e22,
  shirt: 0xd69371,
  frame: 0x52667d,
  grip: 0x132034,
  accent: 0x60748d,
  body: 0x76899f,
  joint: 0x5d7186,
  lime: 0xd52a1c,
  active: 0x87b735,
  dark: 0x202127,
  steel: 0x8096ab,
  pad: 0x1a2533,
  weight: 0x292932,
  white: 0xedf5ff,
}
const V = (a) => new T.Vector3(...a)
const middle = (a, b) => mul(plus(a, b), 0.5)
function model({ H, P, S, head, legs, arms, parts }, { focus }, draw) {
  const color = (c, ...regions) => (regions.includes(focus) ? 'lime' : c)
  const oval = (a, b, r, c = 'skin', z = r) => draw('oval', a, b, r, c, z)
  const ball = (a, r, c) => oval(plus(a, [0, -r, 0]), plus(a, [0, r, 0]), r, c)
  const link = (a, b, r, c = 'skin') => draw('rod', a, b, r, c, r)
  for (const [a, b, r, c] of parts)
    draw(
      c === 'platform' ? 'box' : c === 'pad' ? 'box' : 'rod',
      a,
      b,
      r,
      c,
      c === 'platform' ? 2.5 : c === 'pad' ? r * 0.42 : r,
    )
  const peck = arms.length === 2 && parts.some((part) => part[3] === 'grip')
  const local = (shape, a, b, width, color, depth) =>
    draw(shape, P(0, a, 0), P(0, b, 0), width, color, depth, P(1, a, 0))
  oval(P(0, -10, 0), P(0, 11, 0), 17, 'dark', 11)
  local('torso', 1, 61, 20, 'jersey', 11)
  link(S, head, 5.7, 'skin')
  local('skull', 64, 88, 8.6, 'skin', 9.7)
  local('hair', 78, 89, 8.9, 'hair', 10)
  oval(P(0, 70, 9), P(0, 77, 8), 1.5, 'skin', 1.8)
  link(P(-2, 68.7, 8.8), P(2, 68.7, 8.8), 0.26, 'joint')
  for (const [i, side] of [-1, 1].entries()) {
    const { hip, knee, ankle, toe } = legs[i],
      { shoulder, elbow, hand } = arms[i]
    oval(P(side * 8, 71, 0), P(side * 8, 76, 0), 1.4, 'skin', 1.7)
    link(P(side * 1.6, 76.7, 9.7), P(side * 5.1, 77.1, 8.1), 0.54, 'hair')
    link(P(side * 2.2, 74.8, 9.4), P(side * 4.6, 75, 8.6), 0.39, 'hair')
    oval(P(side * 8, 74, -1), P(side * 8, 81, 0), 1.15, 'hair', 3)
    oval(P(0, 58, 0), P(side * 23, 51, 0), 5.9, color('shirt', 'trap'), 6)
    oval(
      V(shoulder).lerp(V(elbow), -0.24).toArray(),
      V(shoulder).lerp(V(elbow), 0.38).toArray(),
      8.1,
      color('shirt', 'press'),
      8.1,
    )
    if (['front', 'side', 'rear'].includes(focus)) {
      const offset = focus === 'side' ? [side * 5, 0, 0] : [0, 0, focus === 'front' ? 5 : -5]
      ball(plus(shoulder, offset), 5.8, 'lime')
    }
    const at = (a, b, t) => V(a).lerp(V(b), t).toArray()
    const upper = V(elbow).sub(V(shoulder)).normalize()
    const forward = V(P(0, 0, 1)).sub(V(H))
    const axis = upper.clone().cross(forward)
    if (axis.lengthSq() < 0.01) axis.copy(upper).cross(V(P(0, 1, 0)).sub(V(H)))
    draw('upperArm', shoulder, elbow, 6.65, 'jersey', 6.65, axis.normalize().add(V(shoulder)).toArray())
    oval(at(shoulder, elbow, 0.82), at(shoulder, elbow, 1.14), 4.55, 'skin')
    draw('forearm', elbow, hand, 5.55, color('skin', 'fore', 'carry'), 5.55)

    if (peck) {
      oval(plus(hand, [side * 1.65, -4, 0]), plus(hand, [side * 1.65, 5, 0]), 3, 'skin', 3.6)
      for (let j = -3; j <= 3; j += 2)
        link(plus(hand, [side * 2, j, 2]), plus(hand, [-side * 1.65, j, 1.7]), 1, 'skin')
      link(plus(hand, [side * 2, 4, 1]), plus(hand, [-side * 1, 1, -2]), 1.4, 'skin')
    } else {
      oval(at(elbow, hand, 0.87), at(elbow, hand, 1.14), 4.45, 'skin', 4.2)
      if (parts.some((p) => p[3] === 'weight' && p[2] >= 7 && p[2] <= 9)) {
        for (const x of [-3, -1, 1, 3]) link(plus(hand, [x, -1, 3]), plus(hand, [x, 2, 2]), 1, 'skin')
      }
    }
    draw('thigh', hip, knee, 9.8, 'skin', 9.8)
    draw(
      'shorts',
      at(hip, knee, -0.22),
      at(hip, knee, 0.34),
      11.5,
      color('dark', 'glute', 'chain', 'abduct', 'split'),
      11.5,
    )
    const offset = ['inner', 'hip'].includes(focus)
      ? [-side * 6, 0, 0]
      : ['ham', 'chain'].includes(focus)
        ? [0, 0, -6]
        : [0, 0, 6]
    if (['quad', 'inner', 'squat', 'split', 'sumo', 'hip', 'ham', 'chain'].includes(focus)) {
      const u = V(knee).sub(V(hip)).normalize()
      const e = V(offset)
      e.addScaledVector(u, -u.dot(e))
      if (e.length() < 2) e.set(0, offset[2] > 0 ? 1 : -1, 0)
      const point = (t) => V(hip).lerp(V(knee), t).addScaledVector(e.normalize(), 6).toArray()
      oval(point(0.2), point(0.95), 5.6, 'lime')
    }

    const jointAxis = V(ankle).sub(V(hip)).normalize().multiplyScalar(8).toArray()
    oval(plus(knee, mul(jointAxis, -1)), plus(knee, jointAxis), 6.15, 'skin', 6.3)
    draw('calf', knee, ankle, 6.6, color('skin', 'soleus', 'calf', 'shin'), 6.6)
    link(at(knee, ankle, 0.85), ankle, 3.8, 'dark')
    ball(ankle, 4.4, 'dark')
    link(ankle, toe, 4.7, 'dark')
    ball(toe, 4.5, 'dark')
    const sole = V(toe).sub(V(ankle)).normalize()
    const down = [0, -sole.z * 4.1, sole.y * 4.1]
    const heel = plus(ankle, sole.multiplyScalar(-3).toArray())
    const flat = ankle[1] === 7 && toe[1] === 4
    const back = flat ? [heel[0], 1.65, heel[2]] : plus(heel, down)
    const tip = flat ? [toe[0], 1.65, toe[2] + 2] : plus(toe, down)
    if (flat) link(plus(back, [0, 3, 0]), at(ankle, toe, 0.64), 4, 'dark')
    draw('box', back, tip, 4.4, 'joint', 1.15, plus(back, [1, 0, 0]))
    link(at(ankle, toe, 0.38), at(ankle, toe, 0.46), 4.85, 'steel')
  }
}

export default function Stage({ data, clock, view, zoom, onFail }) {
  const node = useRef(null)
  useEffect(() => {
    const canvas = node.current
    let renderer
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch {
      onFail()
      return
    }
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-150, 150, 100, -100, 1, 1600)
    const geo = {
      ...anatomy(data.focus),
      oval: new T.SphereGeometry(1, 20, 14),
      rod: new T.CylinderGeometry(1, 1, 1, 24),
      box: new T.BoxGeometry(2, 1, 2),
    }
    const mats = Object.fromEntries(
      Object.entries(palette).map(([name, color]) => [
        name,
        new T.MeshStandardMaterial({
          color,
          vertexColors: name === 'jersey',
          roughness: 0.65,
          metalness: name === 'steel' ? 0.5 : 0.06,
        }),
      ]),
    )
    const pool = [],
      yAxis = new T.Vector3(0, 1, 0)
    let index = 0
    function draw(shape, a, b, r, c, z, across) {
      let m = pool[index]
      if (!m) {
        m = new T.Mesh(geo[shape], mats[c])
        scene.add(m)
        pool.push(m)
      }
      index++
      m.geometry = geo[shape]
      m.material = mats[c]
      const dir = V(b).sub(V(a))
      m.visible = true
      m.position.copy(V(middle(a, b)))
      m.scale.set(r, Math.max(0.01, dir.length() * (shape === 'oval' ? 0.5 : 1)), z)
      if (across) {
        const x = V(across).sub(V(a)).normalize(),
          y = dir.normalize()
        m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y)))
      } else m.quaternion.setFromUnitVectors(yAxis, dir.normalize())
    }
    scene.add(new T.HemisphereLight(0xfff7f2, 0xb4a19a, 1.65))
    for (const [x, y, z, power] of [
      [120, 240, 170, 2.2],
      [-120, 145, -190, 2.35],
    ]) {
      const light = new T.DirectionalLight(0xffffff, power)
      light.position.set(x, y, z)
      scene.add(light)
    }

    const samples = Array.from({ length: 17 }, (_, i) => pose(data, i / 16))
    let oldView,
      oldZoom,
      last = -1,
      frame
    function resize() {
      const width = canvas.clientWidth,
        height = canvas.clientHeight
      if (!width || !height) return
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(width, height, false)
      const yaw = (view.current * Math.PI) / 180
      const up =
        view.current === 360
          ? 1.65
          : /Peck deck|Crucifixo invertido máquina/.test(data.name)
            ? 0.15
            : ['press', 'fly', 'skull', 'bridge', 'push', 'crunch', 'tuck', 'legraise'].includes(data.kind)
              ? 0.48
              : data.kind === 'curl'
                ? 0.085
                : 0.19
      const dir = new T.Vector3(Math.sin(yaw), up, Math.cos(yaw)).normalize()
      camera.position.copy(dir).multiplyScalar(650)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      const bounds = new T.Box3()
      for (const s of samples) {
        const pts = [
          s.H,
          s.S,
          s.head,
          ...s.arms.flatMap((a) => Object.values(a)),
          ...s.legs.flatMap((l) => Object.values(l)),
        ]
        if (!zoom.current && s.parts.some((p) => p[3] === 'platform')) pts.push([0, 0, 0], [0, 0, 106])
        if (!zoom.current)
          for (const [a, b, , c] of s.parts) if (c === 'weight' || c === 'platform') pts.push(a, b)
        if (!zoom.current && s.parts.some((part) => part[3] === 'grip')) pts.push([0, 167, -40], [0, 165, 55])
        if (zoom.current)
          pts.splice(
            [
              'quad',
              'squat',
              'sumo',
              'chain',
              'glute',
              'ham',
              'abduct',
              'inner',
              'calf',
              'soleus',
              'shin',
              'split',
            ].includes(data.focus)
              ? 1
              : 9,
          )
        if (zoom.current && pts.length === 1) pts.push(...s.legs.flatMap((l) => Object.values(l)))
        for (const a of pts) bounds.expandByPoint(V(a).applyMatrix4(camera.matrixWorldInverse))
      }
      const center = bounds.getCenter(new T.Vector3()),
        size = bounds.getSize(new T.Vector3()),
        aspect = width / height
      const h = Math.max(size.y + 40, (size.x + 51) / aspect) / 2
      Object.assign(camera, {
        left: center.x - h * aspect,
        right: center.x + h * aspect,
        bottom: center.y - h,
        top: center.y + h,
      })
      camera.updateProjectionMatrix()
      last = -1
    }
    const watcher = new ResizeObserver(resize)
    watcher.observe(canvas)
    function render() {
      if (oldView !== view.current || oldZoom !== zoom.current) {
        oldView = view.current
        oldZoom = zoom.current
        resize()
      }
      if (last !== clock.current) {
        index = 0
        last = clock.current
        model(pose(data, last), data, draw)
        for (let j = index; j < pool.length; j++) pool[j].visible = false
        renderer.render(scene, camera)
      }
      frame = requestAnimationFrame(render)
    }
    render()
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
      ;[...Object.values(geo), ...Object.values(mats)].forEach((g) => g.dispose())
      renderer.dispose()
    }
  }, [data.name])
  return <canvas ref={node} aria-label={'Modelo 3D de ' + data.name} role="img" />
}
