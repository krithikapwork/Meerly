/* Unfinished lessons, kept only in this browser. The recording is saved
   once; the small part (cuts and words) is saved after every change. */
(function(T){
let opened;
function db(){
  return opened||(opened=new Promise((yes,no)=>{
    const r=indexedDB.open("meerlyTeach",1);
    r.onupgradeneeded=()=>{r.result.createObjectStore("lessons",{keyPath:"id"});r.result.createObjectStore("sound")};
    r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error);
  }).catch(e=>{opened=null;throw e}));
}
async function run(stores,mode,work){
  const d=await db();
  return new Promise((yes,no)=>{
    const t=d.transaction(stores,mode),r=work(t);
    t.oncomplete=()=>yes(r&&r.result);t.onerror=t.onabort=()=>no(t.error);
  });
}
const under=start=>IDBKeyRange.bound(start,start+"\uffff");
T.store={
  list:()=>run(["lessons"],"readonly",t=>t.objectStore("lessons").getAll()),
  save:x=>run(["lessons"],"readwrite",t=>{t.objectStore("lessons").put(x)}),
  // Kept as bytes: older iPhones lose stored files.
  saveSound:(id,bytes)=>run(["sound"],"readwrite",t=>{t.objectStore("sound").put(bytes,id)}),
  sound:id=>run(["sound"],"readonly",t=>t.objectStore("sound").get(id)),
  has:id=>run(["sound"],"readonly",t=>t.objectStore("sound").count(id)).then(n=>n>0),
  remove:id=>run(["lessons","sound"],"readwrite",t=>{t.objectStore("lessons").delete(id);t.objectStore("sound").delete(id);t.objectStore("sound").delete(under(id+"/"))}),
  // <id>/<take> is a line recorded again, <id>/c0001 a piece of an unfinished recording.
  pieces:start=>run(["sound"],"readonly",t=>t.objectStore("sound").getAll(under(start))),
  drop:start=>run(["sound"],"readwrite",t=>{t.objectStore("sound").delete(under(start))})
};
})(window.MeerlyTeach);
