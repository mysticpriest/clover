/* Browser-local integration records. IndexedDB read/write transactions prevent partial snapshots. */
const CloverLocal=(()=>{
 let opened
 function open(){
  if(!opened)opened=new Promise((resolve,reject)=>{
   const req=indexedDB.open('cloveros-browser-v1',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('workspace')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>{opened=null;reject(new Error('Browser database unavailable.'))}
   req.onblocked=()=>{opened=null;reject(new Error('Close other CloverOS tabs and retry.'))}
  })
  return opened
 }
 async function get(key,fallback){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const req=db.transaction('workspace','readonly').objectStore('workspace').get(key)
   req.onsuccess=()=>resolve(req.result??structuredClone(fallback))
   req.onerror=()=>reject(new Error('Could not read local records.'))
  })
 }
 async function update(key,fallback,transform){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('workspace','readwrite'),store=tx.objectStore('workspace'),req=store.get(key)
   let result,failure
   req.onsuccess=()=>{try{let next=structuredClone(req.result??fallback);result=transform(next);store.put(next,key)}catch(e){failure=e;tx.abort()}}
   tx.oncomplete=()=>resolve(result)
   tx.onabort=tx.onerror=()=>reject(failure||new Error('Nothing saved. Check browser storage space and retry.'))
  })
 }
 async function replaceMany(values){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('workspace','readwrite'),store=tx.objectStore('workspace')
   for(const [key,value] of Object.entries(values))store.put(value,key)
   tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(new Error('Backup restore rolled back. Check browser storage space.'))
  })
 }
 return {get,update,replaceMany}
})()
