import React, { useState } from 'react'
import { Modal } from './ui.jsx'
import { stages, progression, supportsProgression } from './quickSets.js'
import './quickSets.css'

export default function QuickSets({ items, index, template, onApply, onClose }) {
  const [chosen, select] = useState(index === -1 ? [] : [index])
  const [draft, change] = useState(template)
  const eligible = items.flatMap((x, i) => (supportsProgression(x) ? [i] : []))
  const sets = progression(draft)
  const all = chosen.length === eligible.length
  return (
    <Modal title="Preencher séries" onClose={onClose}>
      <div className="quickSets">
        <div>
          <b>3 séries progressivas</b>
          <small>Edite os exemplos de repetições. Use um número ou uma faixa, como 8–10.</small>
        </div>
        <div className="progressionRows">
          {stages.map((name, i) => (
            <label key={name}>
              <span>{i + 1}</span>
              <b>{name}</b>
              <input
                aria-label={'Repetições da série ' + (i + 1)}
                value={draft.targets[i]}
                maxLength={16}
                onChange={(e) =>
                  change({ ...draft, targets: draft.targets.map((v, k) => (i === k ? e.target.value : v)) })
                }
              />
            </label>
          ))}
        </div>
        {!sets && <small role="alert">Use valores de 1 a 9999, do menor para o maior em cada faixa.</small>}
        <label className="prime-check">
          <input
            type="checkbox"
            checked={draft.warm}
            onChange={(e) => change({ ...draft, warm: e.target.checked })}
          />
          1ª série de aquecimento
        </label>
        <label>
          Observação da última série
          <input
            placeholder="Opcional"
            value={draft.note}
            maxLength={96}
            onChange={(e) => change({ ...draft, note: e.target.value })}
          />
        </label>
        <div className="row spread">
          <b>Exercícios ({chosen.length})</b>
          {eligible.length > 1 && (
            <button className="link" type="button" onClick={() => select(all ? [] : eligible)}>
              {all ? 'Desmarcar todos' : 'Marcar todos'}
            </button>
          )}
        </div>
        <div className="quickChoices">
          {eligible.map((i) => (
            <label key={i} className="prime-check">
              <input
                type="checkbox"
                checked={chosen.includes(i)}
                onChange={(e) => select(e.target.checked ? [...chosen, i] : chosen.filter((k) => k !== i))}
              />
              <span>
                {i + 1}. {items[i].name}
              </span>
            </label>
          ))}
        </div>
        <small>
          Substitui as séries e observações dos exercícios marcados. O descanso é mantido. Revise antes de
          salvar o treino.
        </small>
        <button
          type="button"
          className="primary"
          disabled={!sets || !chosen.length}
          onClick={() => onApply(chosen, sets, draft)}
        >
          Aplicar em {chosen.length} {chosen.length === 1 ? 'exercício' : 'exercícios'}
        </button>
      </div>
    </Modal>
  )
}
