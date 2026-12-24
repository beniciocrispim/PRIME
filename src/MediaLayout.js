export const baseLayout=()=>({ratio:'original',fit:'contain',zoom:1,x:50,y:50,filter:'none',layers:[]})
export function layoutFor(layout,id) {
  // Existing publications used one common layout for every asset. Preserve
  // the previous appearance unless an asset has an explicit independent edit.
  const {assetLayouts,...legacy}=layout&&typeof layout==='object'?layout:{}
  const item=id&&assetLayouts&&typeof assetLayouts==='object'?assetLayouts[id]:null
  return {...baseLayout(),...legacy,...(item&&typeof item==='object'?item:{})}
}
export function withAssetLayout(layout,id,edit){
  if(!id)return edit
  return {...layout,assetLayouts:{...(layout.assetLayouts||{}),[id]:edit}}
}
export function pruneLayout(layout,assets){
  const {assetLayouts,...rest}=layout||{}
  if(!assetLayouts)return rest
  return {...rest,assetLayouts:Object.fromEntries(assets.map(a=>[a.id,assetLayouts[a.id]]).filter(([,v])=>v))}
}
export function moveAsset(items,from,delta){
 const to=from+delta
 if(from<0||from>=items.length||to<0||to>=items.length)return {items,index:from}
 const next=[...items];[next[from],next[to]]=[next[to],next[from]]
 return {items:next,index:to}
}
export function swipeDelta(start,end,axis='horizontal',threshold=45){
 if(!start||!end)return 0
 const dx=end.x-start.x,dy=end.y-start.y,d=axis==='horizontal'?dx:dy,cross=axis==='horizontal'?dy:dx
 return Math.abs(d)>=threshold&&Math.abs(d)>Math.abs(cross)*1.25?(d<0?1:-1):0
}
export function fitsLayout(layout){
 return new TextEncoder().encode(JSON.stringify(layout)).byteLength<=16000
}
