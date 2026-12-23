import React, { useEffect, useState } from 'react'
import { Head, Empty, useApp, download } from './ui.jsx'
import { sb, reason, ask } from './store.js'
import { compress } from './Stories.jsx'
import { uid, dateLabel } from './core.js'
export function Gallery() {
  const { id, notify, confirm } = useApp()
  const [rows, load] = useState(null),
    [busy, wait] = useState(false),
    [error, say] = useState(''),
    [page, change] = useState(0)
  const bucket = sb?.storage.from('prime-media')
  async function refresh() {
    if (!bucket) return
    try {
      say('')
      const files = await ask(
        bucket.list(id, {
          search: 'progress-',
          limit: 12,
          offset: page * 12,
          sortBy: { column: 'created_at', order: 'desc' },
        }),
      )
      const items = await Promise.all(
        files
          .filter((f) => f.name.startsWith('progress-'))
          .map(async (f) => {
            const path = id + '/' + f.name
            return { path, when: f.created_at, blob: await ask(bucket.download(path)) }
          }),
      )
      load(items)
    } catch (e) {
      say(reason(e))
    }
  }
  useEffect(() => {
    refresh()
  }, [page])
  const upload = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    wait(true)
    try {
      const data = await compress(f)
      const bytes = Uint8Array.from(atob(data.split(',')[1]), (ch) => ch.charCodeAt(0))
      await ask(
        bucket.upload(id + '/progress-' + uid() + '.jpg', bytes, {
          contentType: 'image/jpeg',
          cacheControl: '0',
        }),
      )
      notify('Foto privada salva')
      if (page) change(0)
      else await refresh()
    } catch (e) {
      say(e?.message ? reason(e) : 'Escolha JPG, PNG ou WebP até 15 MB.')
    } finally {
      wait(false)
      e.target.value = ''
    }
  }
  return (
    <div className="stack slim">
      <Head back title="Minhas fotos" />
      <small>
        Galeria privada de evolução. Só você tem acesso. Fotos desta galeria não entram no feed.
      </small>
      <label className="primary file">
        {busy ? 'Salvando…' : 'Adicionar foto privada'}
        <input
          type="file"
          disabled={busy}
          accept="image/png,image/jpeg,image/webp"
          onChange={upload}
        />
      </label>
      {error ? (
        <button className="link" onClick={refresh}>
          {error} Atualizar
        </button>
      ) : !rows ? (
        <Empty>Abrindo galeria…</Empty>
      ) : !rows.length ? (
        <Empty>Nenhuma foto nesta página.</Empty>
      ) : (
        <div className="grid2">
          {rows.map((f) => (
            <Photo
              f={f}
              key={f.path}
              erase={() =>
                confirm('Excluir foto?', 'Ela será removida da sua galeria.', async () => {
                  try {
                    await ask(bucket.remove([f.path]))
                    await refresh()
                  } catch (e) {
                    say(reason(e))
                  }
                })
              }
            />
          ))}
        </div>
      )}
      <div className="row even">
        {page > 0 && (
          <button className="secondary" onClick={() => change(page - 1)}>
            Anterior
          </button>
        )}
        {rows?.length === 12 && (
          <button className="secondary" onClick={() => change(page + 1)}>
            Mais fotos
          </button>
        )}
      </div>
    </div>
  )
}
function Photo({ f, erase }) {
  const [url, set] = useState('')
  useEffect(() => {
    const path = URL.createObjectURL(f.blob)
    set(path)
    return () => URL.revokeObjectURL(path)
  }, [f])
  return (
    <article className="card stack">
      <b>{dateLabel(f.when, true)}</b>
      {url && <img alt="Registro de evolução" className="postPic" src={url} />}
      <button
        className="secondary"
        onClick={() => download(f.path.split('/')[1], f.blob, 'image/jpeg')}
      >
        Baixar
      </button>
      <button className="link danger" onClick={erase}>
        Excluir foto
      </button>
    </article>
  )
}
