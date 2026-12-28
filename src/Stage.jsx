import React, { useEffect, useRef } from 'react'
import * as T from 'three'
import { pose, plus, mul } from './pose.js'
const palette = {
  skin: 0xabbac9,
  body: 0x76899f,
  joint: 0x5d7186,
  lime: 0xc2ff50,
  active: 0x87b735,
  dark: 0x23364c,
  steel: 0x8096ab,
  pad: 0x31445a,
  weight: 0x44556d,
  white: 0xedf5ff,
}
const V = (a) => new T.Vector3(...a)
const middle = (a, b) => mul(plus(a, b), 0.5)
function model({ H, P, S, head, legs, arms, parts }, { focus }, draw) {
  const color = (c, ...regions) => (regions.includes(focus) ? 'lime' : c)
  const oval = (a, b, r, c = 'skin', z = r) => draw('oval', a, b, r, c, z)
  const ball = (a, r, c) => oval(plus(a, [0, -r, 0]), plus(a, [0, r, 0]), r, c)
  const link = (a, b, r, c = 'skin') => draw('rod', a, b, r, c, r)
  for (const [a, b, r, c] of parts) draw(c === 'pad' ? 'box' : 'rod', a, b, r, c, c === 'pad' ? r * 0.42 : r)
  oval(P(0, -10, 0), P(0, 22, 0), 17, 'dark', 12)
  oval(P(0, 3, 0), P(0, 58, 0), 16, 'body', 11)
  oval(P(0, 21, 0), P(0, 62, 0), 21, 'body', 12)
  link(S, head, 6)
  oval(P(0, 64, 1), P(0, 88, 0), 9, 'skin', 10)
  oval(P(0, 64, 5), P(0, 78, 7), 7, 'skin', 5)
  oval(P(0, 71, 10), P(0, 77, 10), 2.1, 'skin', 3)
  for (const [i, side] of [-1, 1].entries()) {
    const { hip, knee, ankle, toe } = legs[i],
      { shoulder, elbow, hand } = arms[i]
    oval(P(0, 59, 0), P(side * 23, 51, 0), 7, color('body', 'trap'), 7)
    oval(P(side * 10, 39, 8), P(side * 10, 55, 8), 9.8, color('skin', 'pec'), 5)
    if (focus === 'upper' || focus === 'lower') {
      const y = focus === 'upper' ? 51 : 43
      oval(P(side * 1, y, 12), P(side * 18, y + (focus === 'upper' ? -2 : 4), 11), 3.6, 'lime', 2)
    }
    oval(
      P(side * 14, 25, -5),
      P(side * 12, 53, -6),
      8,
      color('body', 'row', 'lat', 'scap', 'spine', 'cuff'),
      6,
    )
    oval(P(side * 6, 8, -9), P(side * 6, 34, -9), 5, color('body', 'lumbar'), 3)
    for (let j = 0; j < 3; j++)
      oval(
        P(side * 5, 16 + 8 * j, 10),
        P(side * 5, 24 + 8 * j, 10),
        5,
        color('body', 'core', j < 2 ? 'infra' : 'supra'),
        2.7,
      )
    oval(P(side * 13, 15, 5), P(side * 14, 36, 5), 4, color('body', 'oblique'))
    ball(shoulder, 8.5, color('skin', 'press'))
    if (['front', 'side', 'rear'].includes(focus)) {
      const offset = focus === 'side' ? [side * 5, 0, 0] : [0, 0, focus === 'front' ? 5 : -5]
      ball(plus(shoulder, offset), 5.8, 'lime')
    }
    const limb = (a, b, r, c) => {
      link(a, b, r * 0.7, 'joint')
      const v = V(b).sub(V(a))
      const at = (f) => V(a).addScaledVector(v, f).toArray()
      oval(at(-0.05), at(0.95), r, c)
      oval(at(0.22), at(1.04), r * 0.8, c)
    }
    limb(shoulder, elbow, 6.7, color('skin', 'tri', 'trilong', 'biceps', 'long', 'hammer'))
    ball(elbow, 4.7, 'joint')
    limb(elbow, hand, 5.4, color('skin', 'fore', 'carry'))
    ball(hand, 4.7, 'white')
    oval(P(side * 9, -9, -7), P(side * 9, 10, -7), 9, color('dark', 'glute', 'chain', 'abduct', 'split'))
    limb(hip, knee, 9.5, 'body')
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
    oval(plus(hip, [0, 6, 0]), middle(hip, knee), 10, 'dark')
    ball(knee, 6.4, 'joint')
    limb(knee, ankle, 6.3, color('skin', 'soleus', 'calf', 'shin'))
    ball(ankle, 4, 'joint')
    link(ankle, toe, 4.7, 'dark')
    ball(toe, 4.5, 'dark')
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
      oval: new T.SphereGeometry(1, 20, 14),
      rod: new T.CylinderGeometry(1, 1, 1, 24),
      box: new T.BoxGeometry(2, 1, 2),
    }
    const mats = Object.fromEntries(
      Object.entries(palette).map(([name, color]) => [
        name,
        new T.MeshStandardMaterial({ color, roughness: 0.65, metalness: name === 'steel' ? 0.5 : 0.06 }),
      ]),
    )
    const pool = [],
      yAxis = new T.Vector3(0, 1, 0)
    let index = 0
    function draw(shape, a, b, r, c, z) {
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
      m.quaternion.setFromUnitVectors(yAxis, dir.normalize())
    }
    scene.add(new T.HemisphereLight(0xf0f7ff, 0x8799ae, 1.55))
    for (const [x, y, z, power] of [
      [120, 240, 170, 2.2],
      [-120, 145, -190, 2.35],
    ]) {
      const light = new T.DirectionalLight(0xffffff, power)
      light.position.set(x, y, z)
      scene.add(light)
    }
    const grid = new T.GridHelper(500, 20, 0x52657a, 0x394959)
    grid.material.transparent = true
    grid.material.opacity = 0.37
    scene.add(grid)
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
      const up = ['press', 'fly', 'skull', 'bridge', 'push', 'crunch', 'tuck', 'legraise'].includes(data.kind)
        ? 0.48
        : 0.21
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
      const h = Math.max(size.y + 49, (size.x + 51) / aspect) / 2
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
      grid.dispose()
      ;[...Object.values(geo), ...Object.values(mats)].forEach((g) => g.dispose())
      renderer.dispose()
    }
  }, [data.name])
  return <canvas ref={node} aria-label={'Modelo 3D de ' + data.name} role="img" />
}
