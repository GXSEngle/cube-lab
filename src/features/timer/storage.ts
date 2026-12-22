// Local IndexedDB keeps large timing histories out of the synchronous Web Storage quota.
function openTimerDB():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==="undefined"){reject(new Error("IndexedDB unavailable"));return;}
    const request=indexedDB.open("cube-lab-timer",1);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("data"))request.result.createObjectStore("data");};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("IndexedDB blocked"));
  });
}
export async function readTimerDB():Promise<unknown>{
  const db=await openTimerDB();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction("data","readonly"),request=tx.objectStore("data").get("state");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });}finally{db.close();}
}
export async function writeTimerDB(value:unknown):Promise<void>{
  const db=await openTimerDB();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("data","readwrite");
    tx.objectStore("data").put(value,"state");
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
