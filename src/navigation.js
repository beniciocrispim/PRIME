const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const publicRoutes = new Set(['home','social','people','shorts','chat','profile','search','plans','stats','agenda','alerts','gallery','health','clubs','support','protected','communitychat','saved'])
const names = {home:'inicio',social:'feed',people:'pessoas',shorts:'curtos',chat:'chat',profile:'perfil',search:'pesquisar',plans:'treinos',stats:'evolucao',agenda:'agenda',alerts:'alertas',gallery:'galeria',health:'saude',clubs:'grupos',support:'suporte',protected:'conquistas',communitychat:'salas',saved:'salvos'}
const byName = Object.fromEntries(Object.entries(names).map(([k,v])=>[v,k]))
export function routeHash(page, params={}) {
  if(page==='social' && uuid.test(params.postID||''))return '#post/'+params.postID
  if(page==='socialprofile' && uuid.test(params.profileID||''))return '#pessoa/'+params.profileID
  if(page==='chat' && uuid.test(params.peerID||''))return '#chat/'+params.peerID
  if(page==='agenda' && uuid.test(params.selected||''))return '#agenda/'+params.selected
  if(page==='active')return '#treino-ativo'
  // Never place draft forms, exercise details, training metrics, usernames or media URLs in history.
  if(!publicRoutes.has(page))return '#inicio'
  return '#'+names[page]
}
export function parseRoute(hash) {
  const value=String(hash||'').replace(/^#/,'')
  if(value==='treino-ativo')return {page:'active',params:{}}
  const [kind,id,...rest]=value.split('/')
  if(rest.length)return null
  if(id && uuid.test(id)){
    if(kind==='post')return {page:'social',params:{postID:id}}
    if(kind==='pessoa')return {page:'socialprofile',params:{profileID:id}}
    if(kind==='chat')return {page:'chat',params:{peerID:id}}
    if(kind==='agenda')return {page:'agenda',params:{selected:id}}
    // A legacy shared ficha is fetched with the user's ordinary RLS permissions.
    if(kind==='ficha')return {page:'sharedplan',params:{messageID:id}}
  }
  if(!id && (byName[kind] || publicRoutes.has(kind)))return {page:byName[kind]||kind,params:{}}
  return null
}

export function entryMode(path) {
 const clean=String(path||'/').replace(/\/$/,'')||'/'
 return clean==='/entrar'?'login':clean==='/cadastro'?'criar':'welcome'
}
export function initialAppRoute(hash,hasActive) {
 const target=parseRoute(hash)
 return target?.page==='active'&&!hasActive?{page:'home',params:{}}:target||{page:'home',params:{}}
}
