// IDs estáveis: precisam continuar iguais ao constraint da migração 010.
export const TRACKS = [
  {id:'pulso',title:'Pulso',genre:'Eletrônico',bpm:124},
  {id:'foco',title:'Foco',genre:'Lo-fi',bpm:84},
  {id:'impulso',title:'Impulso',genre:'House',bpm:116},
  {id:'ritmo',title:'Ritmo',genre:'Hip-hop instrumental',bpm:94},
  {id:'respiro',title:'Respiro',genre:'Ambient',bpm:72},
]
export const STICKERS = ['💪','🔥','🏆','⚡','🎯','💚','✅','🦾','🏋️','⏱️','BORA!','PRIME','TREINO FEITO','FOCO','NOVO RECORDE','UM DIA DE CADA VEZ','SEM PRESSA']
export const FILTERS = [
  {id:'natural',label:'Original',css:'none'},
  {id:'vivid',label:'Vivo',css:'saturate(1.35) contrast(1.1)'},
  {id:'warm',label:'Quente',css:'sepia(.24) saturate(1.25)'},
  {id:'mono',label:'P&B',css:'grayscale(1) contrast(1.15)'},
  {id:'cool',label:'Frio',css:'saturate(.75) hue-rotate(12deg)'},
  {id:'night',label:'Noturno',css:'brightness(.82) contrast(1.17)'},
]
export const BACKGROUNDS = [
 ['Lima','#112a17','#92c735'],['Grafite','#101013','#393d45'],['Marinho','#11233b','#3267a9'],
 ['Violeta','#221936','#704aaf'],['Terracota','#38231d','#cc7251'],
]
export const knownTrack = id => TRACKS.find(t=>t.id===id) || null
export function clampPosition(value) { return Math.min(.93, Math.max(.07, Number.isFinite(value) ? value : .5)) }
export function coverRect(sw,sh,w,h) {
  const ratio=Math.max(w/sw,h/sh), dw=sw*ratio, dh=sh*ratio
  return {x:(w-dw)/2,y:(h-dh)/2,w:dw,h:dh}
}
