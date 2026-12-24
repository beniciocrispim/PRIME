import React, { Children, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, X, Search } from 'lucide-react'
import { norm } from './core.js'

// A escolha fica dentro do visual do PRIME e funciona por toque ou teclado.
// O contrato de onChange continua igual ao select usado nos formulários.
export function Choice({ children, value, defaultValue, onChange, className = '', disabled, 'aria-label': ariaLabel, ...props }) {
  const options = Children.toArray(children).filter(x => x?.type === 'option').map((x) => ({
    value: String(x.props.value ?? Children.toArray(x.props.children).join('')),
    text: x.props.children,
    disabled: !!x.props.disabled,
  }))
  const [internal,setInternal]=useState(defaultValue ?? '')
  const currentValue=value === undefined ? internal : value
  const selected = options.find(o => o.value === String(currentValue ?? ''))
  const [open, setOpen] = useState(false)
  const [query, search] = useState('')
  const [label, setLabel] = useState(ariaLabel || '')
  const button = useRef(null), dialog = useRef(null), active = useRef(null)
  const uid = useId()
  const title = ariaLabel || label || 'Escolher opção'
  const rows = options.filter(o => norm(Children.toArray(o.text).join('')).includes(norm(query)))
  useEffect(() => {
    const text = button.current?.closest('label')
    if (!ariaLabel && text) {
      const labelText = [...text.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim()
      if (labelText) setLabel(labelText)
    }
  }, [ariaLabel])
  useEffect(() => {
    if (!open) return
    const d = dialog.current
    d.showModal()
    const target = d.querySelector('[aria-checked="true"]') || d.querySelector('[role="radio"]:not(:disabled)')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
    return () => { if (d.open) d.close() }
  }, [open])
  function close() {
    setOpen(false)
    search('')
    requestAnimationFrame(() => button.current?.focus({ preventScroll: true }))
  }
  function select(o) {
    if (o.disabled) return
    if(value===undefined)setInternal(o.value)
    onChange?.({ target: { value: o.value }, currentTarget: { value: o.value } })
    close()
  }
  function keys(e) {
    if (!['ArrowDown','ArrowUp','Home','End'].includes(e.key) || e.target.tagName === 'INPUT') return
    const elements = [...dialog.current.querySelectorAll('[role="radio"]:not(:disabled)')]
    if (!elements.length) return
    e.preventDefault()
    const i = elements.indexOf(document.activeElement)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? elements.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + elements.length) % elements.length
    elements[next].focus()
  }
  return <>
    <button {...props} ref={button} type="button" disabled={disabled || !options.length}
      className={'prime-choice ' + className} aria-label={title + ': ' + (selected ? Children.toArray(selected.text).join('') : 'Escolher')}
      aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <span>{selected?.text ?? 'Escolher'}</span><ChevronDown aria-hidden="true" />
    </button>
    {open && createPortal(<dialog ref={dialog} className="choice-sheet" aria-labelledby={uid}
      onCancel={e => {e.preventDefault(); close()}} onClick={e => { if(e.target === dialog.current) close() }} onKeyDown={keys}>
      <div className="choice-inner">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="row spread choice-head"><h2 id={uid}>{title}</h2><button type="button" className="icon" aria-label="Fechar seleção" onClick={close}><X /></button></div>
        {options.length > 8 && <label className="choice-search"><Search /><input aria-label="Buscar opção" value={query} onChange={e => search(e.target.value)} placeholder="Buscar" /></label>}
        <div role="radiogroup" aria-label={title} className="choice-options" ref={active}>
          {rows.map((o,i) => <button type="button" role="radio" aria-checked={o.value === String(currentValue ?? '')} disabled={o.disabled} className="choice-option" key={o.value + ':' + i} onClick={() => select(o)}>
            <span>{o.text}</span><span className="choice-mark">{o.value === String(currentValue ?? '') && <Check size={17}/>}</span>
          </button>)}
          {!rows.length && <p className="choice-empty">Nenhuma opção encontrada.</p>}
        </div>
      </div>
    </dialog>, document.body)}
  </>
}
