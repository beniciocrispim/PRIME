export const APPEARANCE_DEFAULTS = Object.freeze({
  theme: 'system', accent: 'lime', density: 'comfortable', fontScale: 'system', reduceMotion: false,
})
export const ACCENTS = Object.freeze({
  lime: { label: 'Verde PRIME', dark: '#c0fa49', light: '#487600', onDark: '#131b06', onLight: '#ffffff' },
  blue: { label: 'Azul', dark: '#9ac7ff', light: '#225fae', onDark: '#0d2041', onLight: '#ffffff' },
  purple: { label: 'Roxo', dark: '#d0b6ff', light: '#6441a6', onDark: '#251341', onLight: '#ffffff' },
  amber: { label: 'Âmbar', dark: '#ffc775', light: '#8b5100', onDark: '#322000', onLight: '#ffffff' },
  graphite: { label: 'Grafite', dark: '#cbd4dc', light: '#48525b', onDark: '#171c20', onLight: '#ffffff' },
})
export const normalizeAppearance = input => {
  const v = input && typeof input === 'object' ? input : {}
  return {
    theme: ['dark', 'light', 'system'].includes(v.theme) ? v.theme : APPEARANCE_DEFAULTS.theme,
    accent: Object.hasOwn(ACCENTS,v.accent) ? v.accent : APPEARANCE_DEFAULTS.accent,
    density: ['comfortable','compact'].includes(v.density) ? v.density : APPEARANCE_DEFAULTS.density,
    fontScale: ['system','large'].includes(v.fontScale) ? v.fontScale : APPEARANCE_DEFAULTS.fontScale,
    reduceMotion: v.reduceMotion === true,
  }
}
export function resolvedAppearance(input, prefersLight=false) {
  const a=normalizeAppearance(input)
  const theme=a.theme==='system'?(prefersLight?'light':'dark'):a.theme
  return { ...a, theme, ink: ACCENTS[a.accent][theme==='dark'?'onDark':'onLight'], color:ACCENTS[a.accent][theme] }
}
