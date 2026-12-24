import CloudCopies from './CloudCopies.jsx'
import React, { useEffect, useState, useRef } from 'react'
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Undo2,
  Redo2,
  Trash2,
  ImagePlus,
  ArrowLeft,
  ArrowRight,
  Lock,
  Check,
  Download,
  Bookmark,
  Clapperboard,
  Camera,
  X,
  PenLine,
  ChevronRight,
} from 'lucide-react'
import { Head, useApp, Icon } from './ui.jsx'
import { PhotoPicker } from './PhotoPicker.jsx'
import { Pick, types, useJournal } from './QuickCreate.jsx'
import { accepted, videoTypes, prepare, filesOf, saveEntry, removeEntry } from './journalStore.js'
import './journal.css'

function useURL(blob) {
  const [src, set] = useState()
  useEffect(() => {
    if (!blob) {
      set(undefined)
      return
    }
    const u = URL.createObjectURL(blob)
    set(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return src
}
function Photo({ blob, alt = '' }) {
  const src = useURL(blob)
  return <img src={src} alt={alt} />
}
function Frame({
  asset,
  meta,
  active = true,
  editing = false,
  move,
  select,
  selected,
  ended,
  progress,
  paused = false,
  stop,
}) {
  const v = useRef(),
    stage = useRef(),
    drag = useRef()
  const src = useURL(asset?.file),
    cover = useURL(meta.thumb)
  const [mute, setMute] = useState(true),
    [playing, setPlaying] = useState(false)
  useEffect(() => {
    const el = v.current
    if (!el || !src) return
    if (active && !paused && !editing) el.play().catch(() => setPlaying(false))
    else el.pause()
    const hide = () => {
      if (document.hidden) el.pause()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      el.pause()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [active, src, paused, editing])
  useEffect(() => {
    if (editing && v.current) v.current.currentTime = meta.from || 0
  }, [meta.from, editing])
  function finish(el) {
    if (ended) ended()
    else {
      el.currentTime = meta.from || 0
      if (!editing) el.play().catch(() => {})
    }
  }
  return (
    <div
      className="journalFrame"
      ref={stage}
      onPointerDown={(e) => {
        if (!editing && e.target.tagName !== 'BUTTON') stop?.(true)
      }}
      onPointerUp={() => stop?.(false)}
      onPointerCancel={() => stop?.(false)}
    >
      {!src ? (
        <img src={cover} alt="Carregando mídia" />
      ) : meta.duration ? (
        <video
          ref={v}
          src={src}
          muted={mute}
          playsInline
          poster={cover}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => {
            e.target.currentTime = meta.from || 0
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget,
              from = meta.from || 0,
              to = meta.to || meta.duration
            if (el.currentTime < from - 0.1) el.currentTime = from
            if (el.currentTime >= to && !el.ended) {
              el.pause()
              finish(el)
            }
            progress?.((el.currentTime - from) / (to - from))
          }}
          onEnded={(e) => finish(e.currentTarget)}
        />
      ) : (
        <img
          alt="Foto do diário"
          style={{
            transform: 'scale(' + (meta.zoom || 1) + ')',
            filter: meta.mono ? 'grayscale(1)' : undefined,
          }}
          src={src}
        />
      )}
      {meta.layers.map((l, i) => (
        <span
          key={i}
          className={'journalLayer ' + (i === selected ? 'editing' : '')}
          style={{
            left: l.x + '%',
            top: l.y + '%',
            color: l.color,
            fontSize: l.size + 'cqw',
            transform: 'translate(-50%,-50%) rotate(' + l.angle + 'deg)',
          }}
          onPointerDown={(e) => {
            if (!editing) return
            select(i)
            drag.current = i
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current !== i || !editing) return
            const r = stage.current.getBoundingClientRect(),
              pos = (x) => Math.max(8, Math.min(92, x * 100))
            move(i, {
              x: pos((e.clientX - r.left) / r.width),
              y: pos((e.clientY - r.top) / r.height),
            })
          }}
          onLostPointerCapture={() => (drag.current = null)}
        >
          {l.value}
        </span>
      ))}
      {!!meta.duration && src && (
        <div className="journalPlayer" onPointerDown={(e) => e.stopPropagation()}>
          <Icon
            label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}
            icon={playing ? Pause : Play}
            onClick={() => (playing ? v.current.pause() : v.current.play().catch(() => {}))}
          />
          <Icon
            label={mute ? 'Ativar som' : 'Silenciar'}
            icon={mute ? VolumeX : Volume2}
            onClick={() => setMute(!mute)}
          />
        </div>
      )}
    </div>
  )
}
const updated = () => window.dispatchEvent(new Event('prime-journal'))
function Editor({ kind, files, record }) {
  const { id, root, pop, notify, confirm } = useApp()
  const [items, setItems] = useState([]),
    [idx, pick] = useState(0),
    [caption, write] = useState(record?.caption || ''),
    [busy, wait] = useState(''),
    [error, fail] = useState(''),
    [selected, select] = useState(-1)
  const [past, undo] = useState([]),
    [future, redo] = useState([])
  const active = useRef(true),
    lock = useRef(false),
    key = useRef(record?.id || crypto.randomUUID()),
    input = useRef()
  const item = items[idx],
    layer = item?.layers[selected]
  function removeCurrent() {
    const remaining = items.filter((_, i) => i !== idx)
    if (!remaining.length && (!record || record.draft))
      removeEntry(id, key.current).catch(() => fail('Não foi possível apagar o rascunho.'))
    change(remaining)
    switchTo(0)
  }
  const committed = useRef(false),
    latest = useRef()
  latest.current = () => {
    if (!committed.current && items.length && (!record || record.draft))
      saveEntry(
        id,
        entry(true),
        items.map((x) => x.file),
      ).catch(() => {})
  }
  function change(next, track = true) {
    if (track) {
      undo((p) => [...p.slice(-14), items])
      redo([])
    }
    setItems(next)
  }
  function modify(fields, track = true) {
    change(
      items.map((it, i) => (i === idx ? { ...it, ...fields } : it)),
      track,
    )
  }
  function addLayer(value) {
    select(item.layers.length)
    modify({
      layers: [
        ...item.layers,
        { value, x: 50, y: 30 + item.layers.length * 8, color: '#ffffff', size: 8, angle: 0 },
      ],
    })
  }
  function move(k, fields, track = false) {
    modify({ layers: item.layers.map((l, i) => (k === i ? { ...l, ...fields } : l)) }, track)
  }
  async function add(list) {
    if (lock.current || !list.length) return
    lock.current = true
    fail('')
    try {
      if (list.length + items.length > (kind === 'post' ? 5 : 1))
        throw Error('Use até cinco fotos por publicação ou um único vídeo.')
      const next = [...items]
      for (const f of list) {
        wait('Preparando ' + (next.length + 1) + ' de ' + (items.length + list.length))
        const a = await prepare(f, kind)
        if (!active.current) return
        next.push({ ...a, layers: [], zoom: 1, from: 0, to: a.duration })
      }
      if (next.length > 1 && next.some((x) => x.duration))
        throw Error('Use uma sequência de fotos ou um vídeo por vez.')
      change(next, false)
      pick(items.length)
      select(-1)
    } catch (e) {
      fail(e.message)
    } finally {
      lock.current = false
      wait('')
    }
  }
  useEffect(() => {
    active.current = true
    if (record) {
      wait('Abrindo…')
      filesOf(id, key.current)
        .then((blobs) => setItems(record.assets.map((m, i) => ({ ...m, file: blobs[i] }))))
        .catch(() => fail('Não consegui recuperar esta mídia.'))
        .finally(() => wait(''))
    } else if (files) add(files)
    return () => {
      active.current = false
      latest.current?.()
    }
  }, [])
  function entry(draft) {
    const time = record && !record.draft ? record.time : Date.now()
    return {
      id: key.current,
      kind,
      caption,
      time,
      draft,
      expires: !draft && kind === 'story' ? time + 86400000 : null,
      assets: items.map(({ file, ...m }) => m),
    }
  }
  async function save(draft) {
    if (lock.current || !items.length) return
    lock.current = true
    wait('Salvando…')
    fail('')
    try {
      await saveEntry(
        id,
        entry(draft),
        items.map((x) => x.file),
      )
      committed.current = true
      updated()
      if (active.current) {
        root('diary')
        notify(draft ? 'Rascunho salvo neste aparelho' : 'Salvo no diário deste aparelho')
      }
    } catch {
      fail('Sem espaço para salvar. Libere espaço e tente novamente.')
    } finally {
      wait('')
      lock.current = false
    }
  }
  useEffect(() => {
    if (!items.length || (record && !record.draft)) return
    const persist = () =>
      saveEntry(
        id,
        entry(true),
        items.map((x) => x.file),
      ).catch(() => fail('Não foi possível guardar o rascunho.'))
    const timer = setTimeout(() => {
      if (!lock.current) persist()
    }, 250)
    const onHide = () => {
      if (!lock.current) persist()
    }
    window.addEventListener('pagehide', onHide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', onHide)
    }
  }, [items, caption])
  function switchTo(i) {
    select(-1)
    pick(i)
  }
  function reorder(d) {
    const copy = [...items]
    ;[copy[idx], copy[idx + d]] = [copy[idx + d], copy[idx]]
    change(copy)
    switchTo(idx + d)
  }
  const open = () => input.current.click()
  return (
    <main className="editJournal">
      <div className="row spread">
        <Icon
          label="Fechar editor"
          icon={X}
          disabled={!!busy}
          onClick={() =>
            !items.length
              ? pop()
              : confirm(
                  'Sair da edição?',
                  record && !record.draft
                    ? 'As mudanças não serão salvas.'
                    : 'Seu rascunho ficará no diário deste aparelho.',
                  () => (record && !record.draft ? pop() : save(true)),
                  'Sair',
                )
          }
        />
        <h2>{types[kind]}</h2>
        <div className="row">
          <Icon
            icon={Undo2}
            label="Desfazer"
            disabled={!past.length}
            onClick={() => {
              redo([...future, items])
              setItems(past.at(-1))
              undo(past.slice(0, -1))
              switchTo(0)
            }}
          />
          <Icon
            icon={Redo2}
            label="Refazer"
            disabled={!future.length}
            onClick={() => {
              undo([...past, items])
              setItems(future.at(-1))
              redo(future.slice(0, -1))
              switchTo(0)
            }}
          />
        </div>
      </div>
      <input
        type="file"
        hidden
        ref={input}
        accept={kind === 'short' ? videoTypes : accepted}
        multiple={kind === 'post'}
        onChange={(e) => {
          add([...e.target.files])
          e.target.value = ''
        }}
      />
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
      {!item && !busy && (
        <div className="createList">
          <button onClick={open}>
            <ImagePlus />
            Galeria
          </button>
          {kind !== 'short' && (
            <PhotoPicker label="Tirar foto" onPhoto={(file) => add([file])} onError={fail} />
          )}
          <Pick kind={kind} record>
            <Camera />
            Gravar com o aparelho
          </Pick>
          <small>JPG, PNG, WebP, MP4 e WebM. Até 16 MB e 60 segundos.</small>
        </div>
      )}
      {item && (
        <>
          <div className="previewWrap">
            <Frame
              key={idx}
              editing
              asset={item}
              meta={item}
              selected={selected}
              select={(i) => {
                select(i)
                undo((p) => [...p.slice(-14), items])
                redo([])
              }}
              move={move}
            />
          </div>
          <div className="editTools">
            {items.length > 1 && (
              <div className="choice3">
                {items.map((x, i) => (
                  <button
                    key={i}
                    aria-label={'Foto ' + (i + 1)}
                    aria-pressed={idx === i}
                    onClick={() => switchTo(i)}
                  >
                    <Photo blob={x.thumb} />
                  </button>
                ))}
              </div>
            )}
            <div className="wrap">
              {idx > 0 && (
                <Icon label="Mover para antes" icon={ArrowLeft} onClick={() => reorder(-1)} />
              )}
              {idx < items.length - 1 && (
                <Icon label="Mover para depois" icon={ArrowRight} onClick={() => reorder(1)} />
              )}
              <Icon label="Remover mídia" icon={Trash2} onClick={removeCurrent} />
              {kind === 'post' && items.length < 5 && !item.duration && (
                <Icon icon={ImagePlus} label="Adicionar foto" onClick={open} />
              )}
              <button
                className="soft"
                disabled={item.layers.length >= 6}
                onClick={() => addLayer('Texto')}
              >
                Aa
              </button>
              {['⚡', '🔥', '💪', '🏁', '🏆', '⭐'].map((s) => (
                <button
                  className="sticker3"
                  disabled={item.layers.length >= 6}
                  onClick={() => addLayer(s)}
                  key={s}
                >
                  {s}
                </button>
              ))}
            </div>
            {layer && (
              <>
                <textarea
                  rows="2"
                  maxLength={110}
                  aria-label="Texto da camada"
                  value={layer.value}
                  onChange={(e) => move(selected, { value: e.target.value })}
                />
                <div className="row">
                  <input
                    type="color"
                    aria-label="Cor"
                    value={layer.color}
                    onChange={(e) => move(selected, { color: e.target.value })}
                  />
                  <label>
                    Tamanho
                    <input
                      type="range"
                      min="4"
                      max="22"
                      value={layer.size}
                      onChange={(e) => move(selected, { size: +e.target.value })}
                    />
                  </label>
                  <label>
                    Giro
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      value={layer.angle}
                      onChange={(e) => move(selected, { angle: +e.target.value })}
                    />
                  </label>
                  <Icon
                    icon={Trash2}
                    label="Excluir camada"
                    onClick={() => {
                      modify({ layers: item.layers.filter((_, i) => i !== selected) })
                      select(-1)
                    }}
                  />
                </div>
              </>
            )}
            {item.duration ? (
              <div className="row">
                <label>
                  Início {item.from.toFixed(1)} s
                  <input
                    type="range"
                    min="0"
                    max={Math.max(0, item.to - 0.5)}
                    step=".1"
                    value={item.from}
                    onChange={(e) => modify({ from: +e.target.value }, false)}
                  />
                </label>
                <label>
                  Fim {item.to.toFixed(1)} s
                  <input
                    type="range"
                    min={Math.min(item.duration, item.from + 0.5)}
                    max={item.duration}
                    step=".1"
                    value={item.to}
                    onChange={(e) => modify({ to: +e.target.value }, false)}
                  />
                </label>
              </div>
            ) : (
              <div className="row">
                <label className="grow">
                  Zoom
                  <input
                    type="range"
                    min="1"
                    max="3"
                    step=".05"
                    value={item.zoom}
                    onChange={(e) => modify({ zoom: +e.target.value }, false)}
                  />
                </label>
                <button
                  className="soft"
                  aria-pressed={!!item.mono}
                  onClick={() => modify({ mono: !item.mono })}
                >
                  Preto e branco
                </button>
              </div>
            )}
            <input
              aria-label="Legenda"
              placeholder="Escreva uma legenda"
              maxLength={450}
              value={caption}
              onChange={(e) => write(e.target.value)}
            />
            <small>
              <Lock size={14} /> Só você neste navegador{kind === 'story' ? ' · 24 horas' : ''}.{' '}
              {item.duration ? 'O corte ajusta a reprodução e mantém o vídeo original.' : ''}
            </small>
            <div className="row">
              {(!record || record.draft) && (
                <button className="link" onClick={() => save(true)} disabled={!!busy}>
                  Rascunho
                </button>
              )}
              <button className="primary grow" disabled={!!busy} onClick={() => save(false)}>
                <Check />
                Salvar no diário
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
function Player({ row, active, story, next, held, hold }) {
  const { id } = useApp(),
    [files, set] = useState(null),
    [idx, pick] = useState(0),
    [pct, progress] = useState(0),
    [err, fail] = useState(false)
  const meta = row.assets[idx],
    advance = useRef(next)
  advance.current = next
  useEffect(() => {
    let live = true
    if (active)
      filesOf(id, row.id)
        .then((f) => {
          if (live) {
            if (!f) fail(true)
            else set(f)
          }
        })
        .catch(() => fail(true))
    else set(null)
    return () => {
      live = false
    }
  }, [row.id, id, active])
  useEffect(() => {
    if (!story || held || meta.duration || !files) return
    const t = setInterval(() => {
      if (!document.hidden) progress((x) => x + 1 / 100)
    }, 60)
    return () => clearInterval(t)
  }, [held, meta, files, story])
  useEffect(() => {
    if (story && !meta.duration && pct >= 1) advance.current()
  }, [pct, story, meta])
  if (err) return <p role="alert">Esta mídia não está disponível.</p>
  return (
    <div className="journalPlayerWrap">
      <Frame
        asset={files && { file: files[idx] }}
        active={active}
        meta={meta}
        ended={story ? next : undefined}
        progress={progress}
        paused={held}
        stop={hold}
      />
      {(story || !!meta.duration) && (
        <progress max="1" value={Math.max(0, pct)} aria-label="Progresso" />
      )}
      {files && row.assets.length > 1 && (
        <div className="row spread slideButtons">
          <Icon icon={ArrowLeft} label="Anterior" disabled={!idx} onClick={() => pick(idx - 1)} />
          <b>
            {idx + 1} / {files.length}
          </b>
          <Icon
            icon={ArrowRight}
            label="Próxima"
            disabled={idx === files.length - 1}
            onClick={() => pick(idx + 1)}
          />
        </div>
      )}
      <div className="journalCaption">
        <small>
          <Lock size={14} /> Só você
        </small>
        <p>{row.caption}</p>
      </div>
    </div>
  )
}
function Viewer({ rows, entry }) {
  const { pop } = useApp(),
    [key, set] = useState(entry),
    [held, hold] = useState(false)
  const idx = rows.findIndex((r) => r.id === key),
    current = rows[idx],
    story = current?.kind === 'story'
  function shift(step) {
    const r = rows[idx + step]
    if (!r || !story) return pop()
    set(r.id)
    hold(false)
  }
  useEffect(() => {
    const event = (e) => {
      if (e.key === 'Escape') pop()
      if (story && e.key === 'ArrowRight') shift(1)
      if (story && e.key === 'ArrowLeft') shift(-1)
    }
    window.addEventListener('keydown', event)
    return () => window.removeEventListener('keydown', event)
  })
  return (
    <section className="journalWatch">
      <div className="row spread">
        <Icon icon={X} label="Fechar" onClick={pop} />
        {story && (
          <>
            <Icon icon={ArrowLeft} label="Story anterior" onClick={() => shift(-1)} />
            <b>
              {idx + 1} / {rows.length}
            </b>
            <Icon
              icon={held ? Play : Pause}
              label={held ? 'Retomar' : 'Pausar'}
              onClick={() => hold(!held)}
            />
            <Icon icon={ArrowRight} label="Próximo story" onClick={() => shift(1)} />
          </>
        )}
      </div>
      {current ? (
        <Player
          key={key}
          active
          row={current}
          story={story}
          next={() => shift(1)}
          hold={story ? hold : null}
          held={held}
        />
      ) : (
        <p>Esta publicação expirou ou foi removida.</p>
      )}
    </section>
  )
}
function Shorts({ rows }) {
  const { id } = useApp(),
    cache = 'prime-short-' + id
  const ref = useRef(),
    [active, set] = useState(
      () => rows.find((r) => r.id === sessionStorage.getItem(cache))?.id || rows[0]?.id,
    )
  useEffect(() => {
    if (!ref.current) return
    const list = [...ref.current.children]
    const obs = new IntersectionObserver(
      (entries) => {
        for (const item of entries)
          if (item.isIntersecting && item.intersectionRatio >= 0.6) {
            const k = item.target.dataset.key
            set(k)
            sessionStorage.setItem(cache, k)
          }
      },
      { root: ref.current, threshold: 0.6 },
    )
    list.forEach((el) => obs.observe(el))
    const hit = list.find((el) => el.dataset.key === active)
    if (hit) ref.current.scrollTop = hit.offsetTop
    return () => obs.disconnect()
  }, [rows.length])
  return (
    <main className="shortSpace">
      <div className="row spread">
        <h2>Curtos</h2>
        <Pick label="Importar vídeo" kind="short" cls="soft">
          <Clapperboard />
          Importar vídeo
        </Pick>
      </div>
      {rows.length ? (
        <div className="shortTrack" ref={ref}>
          {rows.map((r) => (
            <article key={r.id} data-key={r.id}>
              <Player row={r} active={active === r.id} />
            </article>
          ))}
        </div>
      ) : (
        <div className="shortBlank">
          <Clapperboard size={44} />
          <h2>Seu primeiro vídeo</h2>
          <p>Escolha um vídeo de até 60 segundos. Só você poderá vê-lo neste aparelho.</p>
          <Pick cls="primary" kind="short">
            Escolher vídeo
          </Pick>
          <Pick kind="short" record cls="secondary">
            <Camera />
            Gravar vídeo
          </Pick>
        </div>
      )}
    </main>
  )
}
function Library({ rows }) {
  const { go, id, confirm, notify } = useApp(),
    [filter, set] = useState('Tudo')
  const filtered = rows.filter(
    (r) =>
      filter === 'Tudo' ||
      (filter === 'Rascunhos'
        ? r.draft
        : filter === 'Salvos'
          ? r.saved
          : types[r.kind] === filter && !r.draft),
  )
  const handle = async (promise) => {
    try {
      await promise
      updated()
    } catch {
      notify('Não foi possível concluir. Tente novamente.')
    }
  }
  async function download(row) {
    const files = await filesOf(id, row.id)
    for (const f of files) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(f)
      a.download = 'PRIME-' + (files.indexOf(f) + 1) + '.' + f.type.split('/')[1]
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    }
  }
  return (
    <main className="stack slim">
      <Head
        title="Meu diário"
        back
        action={
          <button className="soft" onClick={() => go('create')}>
            Criar
          </button>
        }
      />
      <small>Privado neste navegador. Limpar os dados do site também apaga o diário local.</small>
      {import.meta.env.VITE_JOURNAL_CLOUD === 'enabled' && import.meta.env.MODE !== 'review' && (
        <CloudCopies rows={rows} />
      )}
      <div className="filterJournal">
        {['Tudo', ...Object.values(types), 'Salvos', 'Rascunhos'].map((f) => (
          <button className="soft" aria-pressed={filter === f} key={f} onClick={() => set(f)}>
            {f}
          </button>
        ))}
      </div>
      {!filtered.length && <p>Nenhum item aqui ainda.</p>}
      <div className="journalGrid">
        {filtered.map((row) => (
          <article key={row.id}>
            <button
              onClick={() =>
                row.draft
                  ? go('compose', { record: row, kind: row.kind })
                  : go('watch', { entry: row.id })
              }
            >
              <Photo blob={row.assets[0].thumb} alt={row.caption || types[row.kind]} />
              <small>
                {row.draft ? 'Rascunho' : types[row.kind]}
                {row.assets.length > 1 ? ' · ' + row.assets.length : ''}
              </small>
            </button>
            <details>
              <summary>Opções</summary>
              <div className="wrap">
                <Icon
                  label="Editar"
                  icon={PenLine}
                  onClick={() => go('compose', { record: row, kind: row.kind })}
                />
                <Icon
                  label={row.saved ? 'Tirar dos salvos' : 'Favoritar'}
                  icon={Bookmark}
                  onClick={() => handle(saveEntry(id, { ...row, saved: !row.saved }))}
                />
                <Icon
                  label="Baixar originais sem edições"
                  icon={Download}
                  onClick={() => handle(download(row))}
                />
                <Icon
                  label="Excluir"
                  icon={Trash2}
                  onClick={() =>
                    confirm(
                      'Excluir do diário?',
                      'As mídias deste item serão removidas do aparelho.',
                      () => handle(removeEntry(id, row.id)),
                      'Excluir',
                    )
                  }
                />
              </div>
            </details>
          </article>
        ))}
      </div>
    </main>
  )
}
function Browse({ entry }) {
  const { page } = useApp(),
    { rows, ready, error } = useJournal()
  if (error) return <p role="alert">{error}</p>
  if (!ready) return <p role="status">Abrindo diário…</p>
  if (page === 'shorts') return <Shorts rows={rows.filter((r) => r.kind === 'short' && !r.draft)} />
  if (page === 'watch')
    return (
      <Viewer
        entry={entry}
        rows={rows.filter((r) => !r.draft && (r.kind === 'story' || r.id === entry)).reverse()}
      />
    )
  return <Library rows={rows} />
}
export default function Journal(props) {
  return useApp().page === 'compose' ? <Editor {...props} /> : <Browse {...props} />
}
