import React, {useEffect} from 'react'
import {Check, Monitor, Moon, Sun, RotateCcw, Type, LayoutList, Rows} from 'lucide-react'
import {Toggle} from './ui.jsx'
import {ACCENTS,APPEARANCE_DEFAULTS,normalizeAppearance,resolvedAppearance} from './appearance.js'
import './appearance.css'

export function useAppearance(appearance) {
  const a=normalizeAppearance(appearance)
  useEffect(()=>{
    const media=window.matchMedia?.('(prefers-color-scheme: light)')
    const root=document.documentElement
    const apply=()=>{
      const current=resolvedAppearance(a,media?.matches)
      root.dataset.theme=current.theme
      root.dataset.accent=current.accent
      root.dataset.density=current.density
      root.dataset.fontScale=current.fontScale
      root.dataset.reduceMotion=String(current.reduceMotion)
      root.style.setProperty('--lime',current.color)
      root.style.setProperty('--accent',current.color)
      root.style.setProperty('--on-accent',current.ink)
      const color=current.theme==='light'?'#fafaf8':'#111314'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content',color)
    }
    apply()
    media?.addEventListener?.('change',apply)
    return ()=>{
      media?.removeEventListener?.('change',apply)
      for(const key of ['theme','accent','density','fontScale','reduceMotion'])delete root.dataset[key]
      for(const prop of ['--lime','--accent','--on-accent'])root.style.removeProperty(prop)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content','#111314')
    }
  },[a.theme,a.accent,a.density,a.fontScale,a.reduceMotion])
}
export function AppearanceBridge({appearance}) {
  useAppearance(appearance)
  return null
}
export function AppearanceSettings({value,onChange}) {
  const a=normalizeAppearance(value)
  const change=(k,v)=>onChange({...a,[k]:v})
  return <div className="appearance-settings stack">
    <div><h3>Tema</h3><p>Escolha o visual em todo o PRIME.</p></div>
    <div className="appearance-options">
      {[['system','Sistema',Monitor],['light','Claro',Sun],['dark','Escuro',Moon]].map(([key,label,Symbol])=>
      <button key={key} type="button" aria-pressed={a.theme===key} onClick={()=>change('theme',key)}><Symbol/>{label}{a.theme===key&&<Check size={15}/>}</button>)}
    </div>
    <div><h3>Cor de destaque</h3><p>Botões, links e opções selecionadas.</p></div>
    <div className="accent-picker" role="group" aria-label="Cor de destaque">
      {Object.entries(ACCENTS).map(([key,{label,dark,onDark}])=><button key={key} type="button" aria-pressed={a.accent===key} aria-label={label} style={{'--swatch':dark,'--swatch-ink':onDark}} onClick={()=>change('accent',key)}>{a.accent===key&&<Check size={18}/>}</button>)}
    </div>
    <div className="appearance-preview"><span><b>Treino de hoje</b><small>Prévia ao vivo</small></span><strong>Começar</strong></div>
    <h3>Densidade</h3>
    <div className="appearance-options two">
      {[['comfortable','Confortável',Rows],['compact','Compacta',LayoutList]].map(([key,label,Symbol])=><button key={key} type="button" aria-pressed={a.density===key} onClick={()=>change('density',key)}><Symbol/>{label}</button>)}
    </div>
    <Toggle label="Texto maior" sub="Aumenta a fonte base; respeita a escala do dispositivo." value={a.fontScale==='large'} onChange={v=>change('fontScale',v?'large':'system')}/>
    <Toggle label="Reduzir movimento" sub="Diminui transições e animações decorativas." value={a.reduceMotion} onChange={v=>change('reduceMotion',v)}/>
    <button type="button" className="secondary" onClick={()=>onChange({...APPEARANCE_DEFAULTS})}><RotateCcw size={17}/> Restaurar aparência padrão</button>
    <small>Suas preferências ficam na própria conta. O restante do histórico permanece igual.</small>
  </div>
}
