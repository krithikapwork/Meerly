/* Student downloads. Small metadata and large blobs live in separate stores
   so eviction and statistics never have to load the whole library into RAM. */
(function(M){
  if(!window.MEERLY_R2_URL)return;
  const limit=100000000, prefix="meerly.student.";
  // Four digits, or a class name such as nj-gk-level2: up to 30 characters
  // with a dash, 15 without. Longer codes are private links, used as given.
  const short=/^(?:[0-9]{4}|(?=.{4,15}$|.{1,25}-.*$)(?=.{4,30}$)(?=.*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*)$/;
  // Typed by hand, so capitals and spaces are forgiven.
  const tidy=value=>{
    const name=value.trim().toLowerCase().replace(/\s*-\s*|\s+/g,"-");
    return short.test(name)?name:value.trim();
  };
  const code=tidy(new URLSearchParams(location.search).get("class")||"");
  const scope=window.MEERLY_R2_URL+"|"+code;
  const valid=value=>short.test(value)||/^[A-Za-z0-9_-]{16,128}$/.test(value);
  // Short codes identify separate class folders under the existing Worker rules.
  M.classCode=short.test(code)?"meerly-class-"+code:code;
  // Enough to tell from a screenshot what someone is using.
  M.$("aboutVersion").textContent=(window.MEERLY_BUILD||"Meerly").split(" · ")[0]+(short.test(code)?" · Class: "+code:"");
  // Show which class this is. A private link's code is not put on screen.
  if(valid(code)){
    const named=short.test(code);
    M.$("className").textContent=named?"Class: "+code+" ›":"";
    M.$("className").classList.toggle("hidden",!named);
    M.$("classNow").textContent=named?"Your class: "+code:"You joined with a private class link.";
    M.$("classNow").classList.remove("hidden");
  }
  M.rememberClass=function(){
    try{
      localStorage.setItem(prefix+"class",code);
      saveClasses([...new Set([...myClasses(),code])]);
    }catch{}
  };
  /* Classes opened on this device, in the order they were joined. */
  function myClasses(){
    let list=[];
    try{list=JSON.parse(localStorage.getItem(prefix+"classes")||"[]")}catch{}
    if(!Array.isArray(list))list=[];
    let last="";
    try{last=localStorage.getItem(prefix+"class")||""}catch{}
    if(last&&!list.includes(last))list.push(last); // joined before the list existed
    return list.filter(value=>typeof value==="string"&&valid(value));
  }
  function saveClasses(list){localStorage.setItem(prefix+"classes",JSON.stringify(list))}
  // A class that has been switched off leaves the list.
  M.forgetClass=function(){
    try{
      const list=myClasses().filter(value=>value!==code);
      if(localStorage.getItem(prefix+"class")===code)localStorage.removeItem(prefix+"class");
      saveClasses(list);
    }catch{}
  };
  const openClass=value=>location.assign("?class="+encodeURIComponent(value));
  M.showClasses=function(){
    const list=myClasses();
    let hidden=0;
    M.$("classList").replaceChildren(...list.map(value=>{
      const button=document.createElement("button");
      button.type="button";
      button.textContent=short.test(value)?value:"Private class"+(++hidden>1?" "+hidden:"");
      button.onclick=()=>openClass(value);
      return button;
    }));
    M.$("myClasses").classList.toggle("hidden",!list.length);
    M.$("joinTitle").textContent=list.length?"Join another class":"Join your class";
    M.$("joinClass").classList.toggle("has-classes",!!list.length);
    M.$("joinClass").classList.remove("hidden");
  };
  M.$("changeClass").onclick=M.$("className").onclick=()=>openClass("");
  M.$("joinClass").onsubmit=event=>{
    event.preventDefault();
    let value=M.$("classInput").value.trim();
    try{value=new URL(value).searchParams.get("class")||""}catch{}
    value=tidy(value);
    if(!valid(value)){
      M.$("driveMsg").textContent="Check your class name or code, or paste the full class link.";
      M.$("classInput").focus();
      return;
    }
    location.replace("?class="+encodeURIComponent(value));
  };
  const prefs=["meerlyMode","meerlySpeed","meerlyYourTurnVolume","meerlyCaptionScript","meerlyTurnVoice"];
  M.preferences={};
  for(const key of prefs)Object.defineProperty(M.preferences,key,{
    get(){return localStorage.getItem(prefix+key)},
    set(value){localStorage.setItem(prefix+key,value)}
  });
  window.MeerlyScript.get=function(){
    try{return M.preferences.meerlyCaptionScript==="english"?"english":"devanagari"}
    catch{return "devanagari"}
  };
  window.MeerlyScript.set=function(value){
    try{M.preferences.meerlyCaptionScript=value}catch{}
  };

  let connection, generation;
  function open(){
    if(!connection)connection=new Promise((resolve,reject)=>{
      const req=indexedDB.open("meerly-student-downloads",1);
      req.onupgradeneeded=()=>{
        for(const name of ["meta","audio","state"])req.result.createObjectStore(name);
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return connection;
  }
  async function transaction(run){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(["meta","audio","state"],"readwrite");
      const meta=tx.objectStore("meta"), audio=tx.objectStore("audio"), state=tx.objectStore("state");
      let result;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error);
      const active=state.get("active");
      active.onsuccess=()=>run({
        meta,audio,state,active:active.result,
        remove(key){meta.delete(key);audio.delete(key)},
        finish(value){result=value}
      });
    });
  }
  function scan(store,visit){
    const req=store.getAll();
    req.onsuccess=()=>visit(req.result);
  }
  function current(t){
    return generation && t.active?.generation===generation && t.active.scope===scope;
  }
  M.syncLibrary=async function(version,lessons){
    generation=await transaction(t=>{
      const old=t.active;
      const changed=old?.scope!==scope||old.version!==version;
      const next=changed?crypto.randomUUID():old.generation;
      if(changed){t.audio.clear();t.meta.clear()}
      else scan(t.meta,rows=>rows.forEach(row=>{
        if(!lessons.includes(row.folder))t.remove(row.key);
      }));
      t.state.put({scope,version,generation:next,lessons},"active");
      t.finish(next);
    });
  };
  M.syncClips=function(folder,keys){
    return transaction(t=>{
      if(!current(t))return;
      scan(t.meta,rows=>rows.forEach(row=>{
        if(row.folder===folder&&!keys.has(row.key))t.remove(row.key);
      }));
    });
  };
  /* Lesson lists, captions and assignments are kept beside the audio so a
     lesson can be reopened without internet. They share its clearing and
     pruning, but are too small to be worth evicting. */
  M.saveText=function(key,folder,text){
    return transaction(t=>{
      if(current(t))t.meta.put({key,folder,size:text.length*2,used:Date.now(),text},key);
    });
  };
  M.savedText=function(key){
    return transaction(t=>{
      if(t.active?.scope!==scope)return;
      generation=t.active.generation; // lets saved audio play as well
      const req=t.meta.get(key);
      req.onsuccess=()=>t.finish(req.result?.text);
    });
  };
  M.audioStore={
    async match(key){
      const data=await transaction(t=>{
        if(!current(t))return;
        const req=t.meta.get(key);
        req.onsuccess=()=>{
          if(!req.result)return;
          t.meta.put({...req.result,used:Date.now()},key);
          const file=t.audio.get(key);
          file.onsuccess=()=>t.finish(file.result);
        };
      });
      if(data)return data.bytes
        ? new Response(data.bytes,{headers:{"Content-Type":data.type}})
        : new Response(data); // v51 stored Blobs
    },
    async put(key,response){
      // Avoid WebKit hanging while persisting a network-backed Blob.
      const blob=response instanceof Blob?response:await response.blob();
      if(blob.size>limit)return;
      const bytes=await blob.arrayBuffer();
      const folder=new URL(key).searchParams.get("file").split("/")[0];
      await transaction(t=>{
        if(!current(t)||!t.active.lessons.includes(folder))return;
        scan(t.meta,rows=>{
          const others=rows.filter(r=>r.key!==key).sort((a,b)=>a.used-b.used);
          let total=others.reduce((n,r)=>n+r.size,blob.size);
          for(const row of others){
            if(total<=limit)break;
            if(row.text!==undefined)continue;
            t.remove(row.key);total-=row.size;
          }
          t.meta.put({key,folder,size:blob.size,used:Date.now()},key);
          t.audio.put({bytes,type:blob.type},key);
        });
      });
    }
  };

  const dialog=M.$("downloads"), status=M.$("storageStatus");
  async function display(){
    try{
      const rows=(await transaction(t=>scan(t.meta,t.finish))).filter(row=>row.text===undefined);
      const count=new Set(rows.map(row=>row.folder)).size;
      const bytes=rows.reduce((total,row)=>total+row.size,0);
      status.textContent=count+" lesson"+(count===1?"":"s")+" with saved audio · "+
        (bytes>0&&bytes<100000?"<0.1":(bytes/1000000).toFixed(1))+" of 100 MB";
    }catch{status.textContent="Download storage unavailable. You can still stream lessons."}
  }
  dialog.onclick=event=>{if(event.target===dialog)dialog.close()}; // outside the box
  M.openDownloads=function(){
    dialog.showModal();display();
  };
  M.$("storageBtn").classList.remove("hidden");
  M.$("storageBtn").onclick=M.openDownloads;
  M.$("refreshLessons").onclick=()=>location.reload();
  async function clear(reset){
    if(!confirm(reset?"Clear all student downloads and playback preferences on this device? Your class link stays saved.":
      "Clear all student downloads on this device? Your settings will stay the same."))return;
    M.stop();M._openGen=(M._openGen||0)+1;
    try{
      await transaction(t=>{t.meta.clear();t.audio.clear();t.state.clear()});
      if(reset)for(const key of prefs)localStorage.removeItem(prefix+key);
      location.reload();
    }catch{status.textContent="Couldn’t clear storage. Check browser permissions and try again."}
  }
  M.$("clearDownloads").onclick=()=>clear(false);
  M.$("resetStudent").onclick=()=>clear(true);

  /* Phones resume a page without reloading it, so look for a newer release
     when Meerly opens, comes back into view or returns to home. It reloads
     only on a quiet home page, and at most once in two minutes in case the
     host still serves the old page. */
  async function checkRelease(){
    try{
      const text=await (await fetch("config.js",{cache:"no-store"})).text();
      const latest=text.match(/MEERLY_BUILD="([^"]+)"/)?.[1];
      if(!latest||latest===window.MEERLY_BUILD||document.hidden||M.playing)return;
      if(M.$("lessonsScreen").classList.contains("hidden")||M.$("downloads").open||M.$("classInput").value)return;
      const key=prefix+"reloaded";
      if(Date.now()-Number(sessionStorage.getItem(key)||0)<120000)return;
      sessionStorage.setItem(key,String(Date.now()));
      location.reload();
    }catch{} // Offline, or storage is blocked: keep the page as it is.
  }
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkRelease()});
  addEventListener("pageshow",checkRelease);
  M.$("practiceBack").addEventListener("click",()=>setTimeout(checkRelease));
})(window.MeerlyStudent);
