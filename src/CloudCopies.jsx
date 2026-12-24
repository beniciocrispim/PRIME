import React, { useState, useRef, useEffect } from 'react'
import { sb, ask } from './store.js'
import { useApp } from './ui.jsx'
import { types } from './QuickCreate.jsx'
import { prepare, filesOf, saveEntry } from './journalStore.js'
import { packet, readPacket } from '../supabase/functions/prime-journal/packet.js'
export default function CloudCopies({ rows }) {
  const { id, notify, confirm } = useApp()
  const [cloud, set] = useState([]),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [progress, update] = useState(0)
  const request = useRef(),
    alive = useRef(true)
  const eligible = rows.filter((r) => !r.draft && !r.expires)
  const refresh = async () => {
    const list = await ask(
      sb
        .from('prime_journal')
        .select('id,owner,created_at,kind,bytes')
        .eq('owner', id)
        .order('created_at', { ascending: false })
        .limit(100),
    )
    if (alive.current) set(list)
  }
  useEffect(() => {
    alive.current = true
    refresh().catch(() => fail('Não foi possível consultar suas cópias.'))
    return () => {
      alive.current = false
      request.current?.abort()
    }
  }, [id])
  async function perform(row, method) {
    if (request.current) return
    const xhr = new XMLHttpRequest()
    request.current = xhr
    wait(true)
    fail('')
    update(0)
    try {
      const session = (await sb.auth.getSession()).data.session
      if (session?.user?.id !== id) throw Error('Entre novamente para continuar.')
      const upload = method === 'POST'
      const body = upload ? packet(row, await filesOf(id, row.id)) : null
      if (body && body.size > 16777216)
        throw Error('A publicação completa ultrapassa o limite de 16 MB.')
      if (!alive.current) return
      xhr.open(
        method,
        import.meta.env.VITE_SUPABASE_URL +
          '/functions/v1/prime-journal?id=' +
          encodeURIComponent(row.id),
      )
      xhr.setRequestHeader('Authorization', 'Bearer ' + session.access_token)
      xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
      xhr.responseType = 'arraybuffer'
      xhr.timeout = 90000
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) update(Math.round((100 * e.loaded) / e.total))
      }
      await new Promise((resolve, reject) => {
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300
            ? resolve()
            : reject(
                Error(
                  {
                    409: 'Já existe outra versão deste item. Confira a cópia antes de tentar novamente.',
                    413: 'Arquivo grande demais.',
                    422: 'Mídia inválida ou formato incompatível.',
                    429: 'Limite de envios ou espaço atingido.',
                  }[xhr.status] || 'Falha na transferência. Confira a conexão e tente novamente.',
                ),
              )
        xhr.ontimeout = xhr.onerror = () =>
          reject(Error('Falha de rede. Sua cópia local foi preservada.'))
        xhr.onabort = () =>
          reject(Error('Transferência interrompida. Atualize para conferir a cópia.'))
        xhr.send(body)
      })
      if (method === 'GET') {
        const { meta, files } = readPacket(xhr.response)
        const assets = []
        for (const [i, data] of files.entries()) {
          const asset = await prepare(new Blob([data], { type: meta.assets[i].type }), meta.kind)
          assets.push({ ...meta.assets[i], thumb: asset.thumb })
        }
        if (!alive.current) return
        await saveEntry(
          id,
          {
            id: row.id,
            kind: meta.kind,
            caption: meta.caption,
            assets,
            time: Date.parse(row.created_at),
          },
          files.map((f, i) => new Blob([f], { type: meta.assets[i].type })),
        )
        window.dispatchEvent(new Event('prime-journal'))
      }
      if (alive.current) {
        await refresh()
        notify(
          {
            GET: 'Salvo neste aparelho',
            POST: 'Cópia privada confirmada',
            DELETE: 'Cópia da nuvem removida',
          }[method],
        )
      }
    } catch (e) {
      if (alive.current) fail(e.message)
    } finally {
      request.current = null
      wait(false)
    }
  }
  return (
    <details>
      <summary>Cópias privadas na nuvem</summary>
      <div className="stack">
        <p>
          Envie somente o que deseja abrir em outros aparelhos. Inclui o arquivo completo e as
          edições. Stories e rascunhos ficam neste aparelho.
        </p>
        {error && <p role="alert">{error}</p>}
        {busy ? (
          <>
            <progress max="100" value={progress} />
            <button className="link" onClick={() => request.current?.abort()}>
              Cancelar
            </button>
          </>
        ) : (
          <button className="link" onClick={() => refresh().catch(() => fail('Sem conexão'))}>
            Atualizar lista
          </button>
        )}
        {cloud.map((r) => (
          <div key={r.id} className="row spread">
            <b>
              {types[r.kind]} · {new Date(r.created_at).toLocaleDateString('pt-BR')}
            </b>
            {!rows.some((x) => x.id === r.id) && (
              <button className="soft" disabled={busy} onClick={() => perform(r, 'GET')}>
                Baixar
              </button>
            )}
            <button
              className="link"
              disabled={busy}
              onClick={() =>
                confirm(
                  'Excluir cópia remota?',
                  'As cópias em outros aparelhos são independentes.',
                  () => perform(r, 'DELETE'),
                  'Excluir',
                )
              }
            >
              Excluir da nuvem
            </button>
          </div>
        ))}
        {eligible
          .filter((r) => !cloud.some((x) => x.id === r.id))
          .map((r) => (
            <button
              key={r.id}
              disabled={busy}
              className="secondary"
              onClick={() => perform(r, 'POST')}
            >
              Enviar {types[r.kind].toLowerCase()} ·{' '}
              {r.caption.slice(0, 32) || new Date(r.time).toLocaleString('pt-BR')}
            </button>
          ))}
      </div>
    </details>
  )
}
