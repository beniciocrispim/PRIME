// Private saved drafts belong to one account and are never cached by the PWA service worker.
function open(){
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==='undefined') return reject(Error('O navegador não permite salvar rascunhos locais.'))
    const request=indexedDB.open('prime-private-drafts-v1',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'key'})
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
async function useStore(mode,fn){
  const db=await open()
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('drafts',mode)
    const op=fn(tx.objectStore('drafts'))
    tx.oncomplete=()=>resolve(op.result)
    tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
  })}finally{db.close()}
}
const key=(owner,item)=>owner+':'+item
export const saveDraft=(owner,draft)=>useStore('readwrite',s=>s.put({...draft,key:key(owner,draft.id),owner}))
export const removeDraft=(owner,id)=>useStore('readwrite',s=>s.delete(key(owner,id)))
export const listDrafts=async(owner)=> (await useStore('readonly',s=>s.getAll(IDBKeyRange.bound(owner+':',owner+':\uffff')))).sort((a,b)=>b.when-a.when)
export async function clearMediaDrafts(owner){
  for(const d of await listDrafts(owner))await removeDraft(owner,d.id)
}
