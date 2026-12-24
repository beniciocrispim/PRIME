import React, { useState } from 'react'
import { Check } from 'lucide-react'
import { Head, Toggle, useApp } from './ui.jsx'
import { colors, useAppearance } from './Appearance.jsx'
export default function Appearance() {
  const { data, patch, pop, notify } = useApp()
  const [a, set] = useState(data.appearance || {})
  useAppearance(a)
  const change = (k, v) => set({ ...a, [k]: v })
  return (
    <main className="stack slim">
      <Head title="Aparência" back />
      <div className="themeSample">
        <b>Leg press horizontal</b>
        <span>93 kg × 12</span>
      </div>
      <h3>Tema</h3>
      <div className="choice3">
        {['Escuro', 'Claro', 'Sistema'].map((v) => (
          <button
            key={v}
            aria-pressed={(a.mode || 'Escuro') === v}
            onClick={() => change('mode', v)}
          >
            {v}
          </button>
        ))}
      </div>
      <h3>Cor de destaque</h3>
      <div className="choice3">
        {Object.keys(colors).map((v) => (
          <button
            key={v}
            aria-label={v}
            aria-pressed={(a.accent || 'Lima') === v}
            onClick={() => change('accent', v)}
          >
            <span style={{ background: colors[v][0] }}>
              {(a.accent || 'Lima') === v && <Check />}
            </span>
          </button>
        ))}
      </div>
      {Object.entries({
        dense: 'Espaçamento compacto',
        large: 'Texto maior',
        still: 'Reduzir movimento',
        hideStories: 'Ocultar stories no início',
      }).map(([k, label]) => (
        <Toggle key={k} label={label} value={!!a[k]} onChange={(v) => change(k, v)} />
      ))}
      <button
        className="primary"
        onClick={() => {
          patch({ appearance: a })
          pop()
          notify('Aparência aplicada')
        }}
      >
        Aplicar
      </button>
      <button className="link" onClick={() => set({})}>
        Restaurar padrão
      </button>
    </main>
  )
}
