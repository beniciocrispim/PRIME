// Separate object stores keep the media out of the workout vault and out of list queries.
const dbName = 'prime-journal-v1'
function connect() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(dbName, 1)
    r.onupgradeneeded = () => {
      for (const name of ['entries', 'files']) r.result.createObjectStore(name)
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function run(op, mode = 'readonly') {
  const db = await connect()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['entries', 'files'], mode)
      const result = op(tx.objectStore('entries'), tx.objectStore('files'))
      tx.oncomplete = () => resolve(result?.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
export const filesOf = (owner, id) => run((_, f) => f.get([owner, id]))
export const removeEntry = (owner, id) =>
  run((m, f) => {
    m.delete([owner, id])
    f.delete([owner, id])
  }, 'readwrite')
export async function saveEntry(owner, row, files) {
  const key = [owner, row.id]
  await run((m, f) => {
    m.put(row, key)
    if (files) f.put(files, key)
  }, 'readwrite')
}
export async function journal(owner) {
  const rows = await run((m) => m.getAll(IDBKeyRange.bound([owner, ''], [owner, '\uffff'])))
  const live = []
  for (const r of rows) {
    if (r.expires && r.expires <= Date.now()) await removeEntry(owner, r.id)
    else live.push(r)
  }
  return live.sort((a, b) => b.time - a.time)
}
export async function clearJournal(owner) {
  const range = IDBKeyRange.bound([owner, ''], [owner, '\uffff'])
  await run((m, f) => {
    m.delete(range)
    f.delete(range)
  }, 'readwrite')
}
export const accepted = 'image/jpeg,image/png,image/webp,video/webm,video/mp4'
export const videoTypes = 'video/mp4,video/webm'
function canvasOf(element, w, h, limit) {
  const scale = Math.min(1, limit / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * scale))
  c.height = Math.max(1, Math.round(h * scale))
  c.getContext('2d').drawImage(element, 0, 0, c.width, c.height)
  return c
}
function jpeg(c, quality) {
  return new Promise((resolve, reject) =>
    c.toBlob(
      (v) => (v ? resolve(v) : reject(Error('Erro ao preparar a imagem.'))),
      'image/jpeg',
      quality,
    ),
  )
}
export async function prepare(file, kind) {
  const video = file.type.startsWith('video/')
  if (!(kind === 'short' ? videoTypes : accepted).split(',').includes(file.type))
    throw Error(
      'Formato incompatível. ' +
        (kind === 'short' ? 'Escolha MP4 ou WebM.' : 'Escolha JPG, PNG, WebP, MP4 ou WebM.'),
    )
  if (!file.size || file.size > 16 * 1024 ** 2)
    throw Error('Escolha um arquivo de até 16 MB que não esteja vazio.')
  if (!video) {
    let img
    try {
      img = await createImageBitmap(file)
    } catch {
      throw Error('Não consegui abrir a foto. Confira o arquivo.')
    }
    try {
      if (img.width * img.height > 50000000) throw Error('Foto acima de 50 megapixels.')
      const canvas = canvasOf(img, img.width, img.height, 1920)
      return {
        file: await jpeg(canvas, 0.9),
        thumb: await jpeg(canvasOf(canvas, canvas.width, canvas.height, 360), 0.76),
        duration: 0,
      }
    } finally {
      img.close()
    }
  }
  const v = document.createElement('video'),
    url = URL.createObjectURL(file)
  try {
    v.muted = true
    v.playsInline = true
    await new Promise((resolve, reject) => {
      const done = (ok) => {
        clearTimeout(t)
        ok
          ? resolve()
          : reject(Error('Não foi possível reproduzir esse vídeo. Experimente outro MP4 ou WebM.'))
      }
      const t = setTimeout(() => done(false), 14000)
      v.onloadeddata = () => done(true)
      v.onerror = () => done(false)
      v.src = url
    })
    if (!Number.isFinite(v.duration) || v.duration <= 0 || v.duration > 60.1 || !v.videoWidth)
      throw Error('Escolha um vídeo com duração válida de até 60 segundos.')
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Falha ao gerar capa do vídeo.')), 6500)
      v.onseeked = () => {
        clearTimeout(timer)
        resolve()
      }
      v.currentTime = Math.min(0.4, v.duration / 2)
    })
    return {
      file,
      thumb: await jpeg(canvasOf(v, v.videoWidth, v.videoHeight, 360), 0.8),
      duration: v.duration,
    }
  } finally {
    v.removeAttribute('src')
    v.load()
    URL.revokeObjectURL(url)
  }
}
