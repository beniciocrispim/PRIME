import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import manifest from './media.json' with { type: 'json' }

// Only publish reviewed, byte-identical media. Never send workout data to the sources.
const out = 'dist/movimentos/'
await mkdir(out, { recursive: true })
const entries = Object.entries(manifest)
const local = process.env.PRIME_MEDIA_DIR
async function fetchBytes(url) {
  for (let i = 0; ; i++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60000) })
      if (!response.ok) throw Error(url + ' HTTP ' + response.status)
      return new Uint8Array(await response.arrayBuffer())
    } catch (e) {
      if (i >= 2) throw e
      await new Promise((r) => setTimeout(r, (i + 1) * 900))
    }
  }
}
async function save([name, [, hash]], bytes) {
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== hash)
    throw Error('Mídia ausente ou alterada ' + name)
  await writeFile(out + name, bytes)
}
async function archive(id, path) {
  const data = local
    ? await readFile(local + '/' + id + '.zip')
    : await fetchBytes('https://codeload.github.com/' + path)
  const wanted = new Map(
    entries.filter(([, [k]]) => k.startsWith(id + '/')).map((e) => [e[1][0].slice(2), e]),
  )
  const trim = (s) => s.slice(s.indexOf('/') + 1)
  const files = unzipSync(data, { filter: (f) => wanted.has(trim(f.name)) && f.originalSize < 10000000 })
  for (const [k, bytes] of Object.entries(files)) {
    await save(wanted.get(trim(k)), bytes)
    wanted.delete(trim(k))
  }
  if (wanted.size) throw Error('Pacote de mídia incompleto')
}
const photos = entries.filter(([, [k]]) => k.startsWith('p/'))
async function photoWorker() {
  while (photos.length) {
    const e = photos.pop()
    const path = e[1][0].slice(2)
    await save(
      e,
      local
        ? await readFile(local + '/pics/' + e[0].slice(1).padStart(9, '0'))
        : await fetchBytes(
            'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/' + path,
          ),
    )
  }
}
await Promise.all([
  archive('v', 'namnq/workout-free-videos/zip/refs/tags/v2.2.0'),
  archive('f', 'ozansozuozgit/flow-exercise-dataset/zip/961bb2739015da373daa43b960c28ee839fe93e6'),
  ...Array.from({ length: 6 }, photoWorker),
])
console.log(entries.length, 'arquivos de execução verificados')
