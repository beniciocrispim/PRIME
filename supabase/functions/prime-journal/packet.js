// One framed object per publication. Metadata is only decoded after access checks.
function check(v) {
  if (!v) throw Error('invalid_media')
}
const bounded = (n, a, b) => Number.isFinite(n) && n >= a && n <= b
export function packet(row, files) {
  const meta = {
    caption: row.caption,
    kind: row.kind,
    assets: row.assets.map((m, i) => ({
      type: files[i].type,
      bytes: files[i].size,
      zoom: m.zoom,
      mono: !!m.mono,
      from: m.from,
      to: m.to,
      duration: m.duration,
      layers: m.layers,
    })),
  }
  const header = new TextEncoder().encode(JSON.stringify(meta)),
    len = new Uint8Array(4)
  new DataView(len.buffer).setUint32(0, header.length)
  return new Blob([len, header, ...files], { type: 'application/octet-stream' })
}
export function readPacket(bytes) {
  check(bounded(bytes.byteLength, 8, 16777216))
  const n = new DataView(bytes).getUint32(0)
  check(bounded(n, 1, 32768))
  const meta = JSON.parse(
    new TextDecoder('utf8', { fatal: true }).decode(new Uint8Array(bytes, 4, n)),
  )
  check(
    ['short', 'post', 'story'].includes(meta.kind) &&
      typeof meta.caption === 'string' &&
      meta.caption.length <= 450,
  )
  check(Array.isArray(meta.assets) && bounded(meta.assets.length, 1, meta.kind === 'post' ? 5 : 1))
  let offset = n + 4
  const files = meta.assets.map((m) => {
    const photo = m.type === 'image/jpeg'
    check(
      photo
        ? meta.kind !== 'short' && m.duration === 0
        : ['video/mp4', 'video/webm'].includes(m.type) &&
            meta.assets.length === 1 &&
            bounded(m.duration, 0.1, 60.1) &&
            bounded(m.from, 0, m.to - 0.09) &&
            bounded(m.to, 0.1, m.duration),
    )
    check(Number.isInteger(m.bytes) && m.bytes > 10 && offset + m.bytes <= bytes.byteLength)
    check(bounded(m.zoom, 1, 3) && Array.isArray(m.layers) && m.layers.length <= 6)
    for (const l of m.layers)
      check(
        typeof l.value === 'string' &&
          l.value.length <= 110 &&
          /^#[a-f0-9]{6}$/i.test(l.color) &&
          bounded(l.x, 0, 100) &&
          bounded(l.y, 0, 100) &&
          bounded(l.size, 4, 22) &&
          bounded(l.angle, -180, 180),
      )
    const body = new Uint8Array(bytes, offset, m.bytes)
    offset += m.bytes
    const marker = String.fromCharCode(...body.slice(4, 8))
    check(
      photo
        ? body[0] === 255 &&
            body[1] === 216 &&
            body[2] === 255 &&
            body.at(-2) === 255 &&
            body.at(-1) === 217
        : m.type === 'video/mp4'
          ? marker === 'ftyp'
          : body[0] === 26 && body[1] === 69 && body[2] === 223 && body[3] === 163,
    )
    return body
  })
  check(offset === bytes.byteLength)
  return { meta, files }
}
