import React, { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, SwitchCamera, X, Check, Aperture } from 'lucide-react'
import { Modal } from './ui.jsx'

const allowed = /^image\/(jpeg|png|webp)$/
export function validPhoto(file, max = 15000000) {
  return !!file && allowed.test(file.type) && file.size > 0 && file.size <= max
}

export function PhotoPicker({ onPhoto, onError, disabled, label = 'Foto', className = 'soft', front = false, max = 15000000 }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState('choose')
  const [face, setFace] = useState(front ? 'user' : 'environment')
  const [error, setError] = useState('')
  const [shot, setShot] = useState(null)
  const gallery = useRef(null), native = useRef(null), video = useRef(null)
  const stream = useRef(null), nonce = useRef(0)
  function stop() {
    nonce.current++
    stream.current?.getTracks().forEach(t => t.stop())
    stream.current = null
  }
  function close() {
    stop()
    setOpen(false)
    setMode('choose')
    setShot(null)
    setError('')
  }
  useEffect(() => () => stop(), [])
  useEffect(() => {
    if (!open || mode !== 'camera') return
    const now = ++nonce.current
    setError('')
    let mounted = true
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error('unsupported')
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: face }, width: { ideal: 1280 }, height: { ideal: 1280 } } })
        if (!mounted || now !== nonce.current) { s.getTracks().forEach(t => t.stop()); return }
        stream.current = s
        if (video.current) {
          video.current.srcObject = s
          await video.current.play()
        }
      } catch {
        if (mounted && now === nonce.current) {
          setError('Não foi possível acessar a câmera. Use a câmera do celular ou selecione uma foto.')
          setMode('choose')
        }
      }
    }
    const hide = () => { if (document.hidden) { stop(); setMode('choose') } }
    document.addEventListener('visibilitychange', hide)
    start()
    return () => { mounted = false; document.removeEventListener('visibilitychange', hide); stop() }
  }, [open, mode, face])
  async function submit(file) {
    if (!file) return
    if (!validPhoto(file,max)) { setError('Escolha uma imagem JPG, PNG ou WebP de até ' + Math.round(max/1000000) + ' MB.'); return }
    close()
    try { await onPhoto(file) } catch { onError?.('Não foi possível usar esta foto. Tente outra imagem.') }
  }
  async function capture() {
    const v = video.current
    if (!v?.videoWidth) { setError('Aguarde a câmera ficar pronta.'); return }
    const c = document.createElement('canvas')
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth,v.videoHeight))
    c.width = Math.round(v.videoWidth*scale); c.height = Math.round(v.videoHeight*scale)
    c.getContext('2d').drawImage(v,0,0,c.width,c.height)
    const now = nonce.current
    const blob = await new Promise(resolve => c.toBlob(resolve,'image/jpeg',.88))
    if (now !== nonce.current) return
    if (!blob) { setError('Não foi possível capturar.'); return }
    stop(); setShot(new File([blob],'prime-camera.jpg',{type:'image/jpeg'})); setMode('review')
  }
  return <>
    <button type="button" className={className} disabled={disabled} onClick={() => {setError('');setMode('choose');setOpen(true)}}><Camera/>{label}</button>
    {open && <Modal title={mode === 'camera' ? 'Câmera' : mode === 'review' ? 'Sua foto' : 'Adicionar foto'} onClose={close}>
      <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" hidden className="photo-input" onChange={e => {const f=e.target.files?.[0];e.target.value='';submit(f)}} />
      <input ref={native} type="file" accept="image/*" capture={face} hidden className="photo-input" onChange={e => {const f=e.target.files?.[0];e.target.value='';submit(f)}} />
      {mode === 'choose' && <div className="photo-options">
        <button type="button" className="photo-source" onClick={() => setMode('camera')}><span className="source-icon"><Camera /></span><span><b>Tirar foto</b><small>Câmera dentro do PRIME</small></span></button>
        <button type="button" className="photo-source" onClick={() => gallery.current.click()}><span className="source-icon"><ImagePlus /></span><span><b>Galeria</b><small>Escolher uma foto do aparelho</small></span></button>
        <button type="button" className="link" onClick={() => native.current.click()}>Usar câmera do aparelho</button>
      </div>}
      {mode === 'camera' && <>
        <video ref={video} autoPlay playsInline muted className={'camera-view '+(face==='user'?'selfie':'')} />
        <div className="camera-controls"><button type="button" className="icon" aria-label="Voltar às opções" onClick={() => setMode('choose')}><X/></button>
          <button type="button" className="shutter" aria-label="Capturar foto" onClick={capture}><Aperture/></button>
          <button type="button" className="icon" aria-label="Alternar câmera" onClick={() => setFace(f=>f==='user'?'environment':'user')}><SwitchCamera/></button></div>
      </>}
      {mode === 'review' && shot && <PhotoReview file={shot} onAgain={() => {setShot(null);setMode('camera')}} onUse={() => submit(shot)} />}
      {error && <p role="alert" className="danger">{error}</p>}
    </Modal>}
  </>
}
function PhotoReview({file,onAgain,onUse}) {
  const [url,setURL] = useState('')
  useEffect(()=>{ const u=URL.createObjectURL(file);setURL(u);return()=>URL.revokeObjectURL(u)},[file])
  return <><img className="camera-view" src={url || undefined} alt="Prévia da foto capturada"/><div className="row even"><button type="button" className="secondary" onClick={onAgain}>Tirar outra</button><button type="button" className="primary" onClick={onUse}><Check/> Usar foto</button></div></>
}
