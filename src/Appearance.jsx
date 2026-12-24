import React, { useLayoutEffect } from 'react'
import { useApp } from './ui.jsx'
export const colors = {
  Lima: ['#c0fa49', '#426900'],
  Céu: ['#80d3ff', '#005884'],
  Violeta: ['#c9adff', '#663bad'],
  Âmbar: ['#ffca67', '#844a00'],
  Neve: ['#f5f7fb', '#252936'],
}
export function useAppearance(prefs = {}) {
  const str = JSON.stringify(prefs)
  useLayoutEffect(() => {
    const root = document.documentElement,
      m = matchMedia('(prefers-color-scheme: light)')
    function apply() {
      const light = prefs.mode === 'Claro' || (prefs.mode === 'Sistema' && m.matches)
      root.dataset.skin = light ? 'light' : 'dark'
      root.dataset.dense = prefs.dense ? '1' : '0'
      root.dataset.still = prefs.still ? '1' : '0'
      const [tone, ink] = Object.hasOwn(colors, prefs.accent) ? colors[prefs.accent] : colors.Lima
      root.style.setProperty('--tone', tone)
      root.style.setProperty('--lime', light ? ink : tone)
      root.style.fontSize = prefs.large ? '18px' : ''
    }
    apply()
    m.addEventListener('change', apply)
    return () => {
      m.removeEventListener('change', apply)
      for (const k of ['skin', 'still', 'dense']) delete root.dataset[k]
      for (const v of ['--lime', '--tone', 'font-size']) root.style.removeProperty(v)
    }
  }, [str])
}
export function TrainingLinks() {
  const { go } = useApp()
  return (
    <div className="choice3 trainingLinks">
      {[
        ['plans', 'Treinos'],
        ['agenda', 'Agenda'],
        ['stats', 'Evolução'],
      ].map(([k, v]) => (
        <button key={k} onClick={() => go(k)}>
          {v}
        </button>
      ))}
    </div>
  )
}
