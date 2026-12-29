import React, { useState, useRef, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Copy, ImageDown } from 'lucide-react'
import { useApp, Segments } from './ui.jsx'
import { num, keyDay } from './core.js'
import { summarize, durationText, periodBounds } from './report.js'
import './report.css'

function paint(canvas, r, single) {
  const c = canvas.getContext('2d')
  const lime = '#c0fa49',
    muted = '#bbc2bf',
    white = '#ffffff'
  const font = (size, weight = 600) => {
    c.font = weight + ' ' + size + 'px Arial, sans-serif'
  }
  const write = (s, x, y, size, color = white, weight = 600, width = 660) => {
    font(size, weight)
    c.fillStyle = color
    c.fillText(String(s), x, y, width)
  }
  const box = (x, y, w, h, color, radius = 10) => {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, w, h, radius)
    c.fill()
  }
  font(44, 700)
  const lines = ['']
  for (const word of r.title.split(/\s+/)) {
    const last = lines.length - 1
    if (lines[last] && c.measureText(lines[last] + ' ' + word).width > 630) lines.push(word)
    else lines[last] = (lines[last] + ' ' + word).trim()
  }
  const extra = 50 * (lines.length - 1)
  const y = 494 + extra + (r.blocks ? 52 : 0)
  canvas.width = 1080
  canvas.height = Math.ceil((y + (r.bars.length ? 68 + r.bars.length * 50 : 0) + 30) * 1.5)
  c.scale(1.5, 1.5)
  c.fillStyle = '#101515'
  c.fillRect(0, 0, 720, canvas.height)
  for (let i = 0; i < 3; i++) box(42 + 16 * i, 35, 10, 28, lime, 4)
  write('PRIME', 100, 61, 32, lime, 800)
  c.textAlign = 'right'
  write(r.label, 678, 61, 27, muted, 500, 440)
  c.textAlign = 'left'
  lines.forEach((s, i) => write(s, 42, 132 + 50 * i, 44, white, 700, 636))
  const stats = [
    [
      single ? r.exercises : r.sessions.length,
      single
        ? 'Exercícios'
        : (r.sessions.length === 1 ? 'Treino' : 'Treinos') +
          ' · ' +
          r.days +
          (r.days === 1 ? ' dia ativo' : ' dias ativos'),
    ],
    [durationText(r.minutes), 'Duração'],
    [num(r.kg) + ' kg', 'Volume de trabalho'],
    [r.work, 'Séries de trabalho'],
    [r.warm, r.warm === 1 ? 'Aquecimento' : 'Aquecimentos'],
    [num(r.reps), 'Reps de trabalho'],
  ]
  stats.forEach(([value, label], i) => {
    const x = 42 + (i % 2) * 324,
      top = 166 + extra + Math.floor(i / 2) * 106
    box(x, top, 312, 96, '#1e2626', 15)
    write(value, x + 17, top + 43, 37, i === 2 ? lime : white, 700, 278)
    write(label, x + 17, top + 77, 25, muted, 500, 280)
  })
  if (r.blocks)
    write(
      r.blocks +
        (r.blocks === 1 ? ' bloco' : ' blocos') +
        ' por tempo · ' +
        Math.floor(r.seconds / 60) +
        'min ' +
        (r.seconds % 60) +
        's',
      42,
      y - 18,
      27,
      muted,
    )
  if (r.bars.length) {
    write('Séries de trabalho por grupo', 42, y + 36, 30, white, 700)
    r.bars.forEach(([group, n], i) => {
      const top = y + 72 + i * 50
      write(group, 42, top + 17, 26, muted, 500, 226)
      box(280, top, 340, 17, '#303939')
      box(280, top, Math.max(8, (340 * n) / r.bars[0][1]), 17, lime)
      c.textAlign = 'right'
      write(n, 678, top + 17, 26, white, 700, 52)
      c.textAlign = 'left'
    })
  }
}
export function Report({ session }) {
  const { data, notify } = useApp()
  const [mode, setMode] = useState(session ? 'session' : 'week')
  const [offset, shift] = useState(0)
  const [show, preview] = useState(false)
  const canvas = useRef(null),
    area = useRef(null)
  const history = data.history
    .filter((h) => h.end && h.items.some((x) => x.sets.some((s) => s.done)))
    .sort((a, b) => b.end - a.end)
  const base = session || history[0]
  const single = mode === 'session'
  const index =
    Math.max(
      0,
      history.findIndex((h) => h.id === base?.id),
    ) - offset
  const selected = history[index]
  const anchor = session?.end || Date.now()
  const r = summarize(history, mode, anchor, offset, selected?.id)
  const filled = r.sessions.length > 0
  useEffect(() => {
    if (canvas.current && filled) paint(canvas.current, r, single)
  }, [r.text, filled, single])
  if (!base) return null
  const change = (n) => {
    shift(n)
    preview(false)
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(r.text)
      notify('Resumo copiado')
    } catch {
      preview(true)
      setTimeout(() => {
        area.current?.focus()
        area.current?.select()
      }, 50)
      notify('Texto selecionado. Use Copiar no seu dispositivo.')
    }
  }
  function save() {
    const link = document.createElement('a')
    link.download =
      'PRIME-' +
      { session: 'treino', week: 'semana', month: 'mes' }[mode] +
      '-' +
      keyDay(r.sessions[0].end) +
      '.png'
    link.href = canvas.current.toDataURL('image/png')
    document.body.appendChild(link)
    link.click()
    link.remove()
  }
  return (
    <section className="primeReport" aria-label="Resumos">
      <Segments
        options={[
          ['session', 'Treino'],
          ['week', 'Semana'],
          ['month', 'Mês'],
        ]}
        value={mode}
        onChange={(v) => {
          setMode(v)
          change(0)
        }}
      />
      {(!single || !session) && (
        <div className="reportRange">
          <button
            type="button"
            aria-label="Período anterior"
            disabled={single && index >= history.length - 1}
            onClick={() => change(offset - 1)}
          >
            <ChevronLeft />
          </button>
          <b aria-live="polite">{r.label}</b>
          <button
            type="button"
            aria-label="Próximo período"
            disabled={single ? index <= 0 : periodBounds(mode, anchor, offset).end > Date.now()}
            onClick={() => change(offset + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {filled ? (
        <>
          <canvas ref={canvas} role="img" aria-label={r.text} />
          <div className="reportActions">
            <button className="primary" onClick={copy}>
              <Copy size={17} />
              Copiar resumo
            </button>
            <button className="secondary" onClick={save}>
              <ImageDown size={17} />
              Salvar imagem
            </button>
          </div>
          <button className="link" aria-expanded={show} onClick={() => preview(!show)}>
            {show ? 'Ocultar texto' : single ? 'Ver cargas e repetições em texto' : 'Ver treinos em texto'}
          </button>
          {show && (
            <textarea
              ref={area}
              aria-label="Texto do resumo"
              readOnly
              value={r.text}
              onFocus={(e) => e.target.select()}
            />
          )}
        </>
      ) : (
        <p role="status">Nenhum treino finalizado neste período.</p>
      )}
    </section>
  )
}
