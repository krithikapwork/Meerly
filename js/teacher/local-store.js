/* Teacher: lessons saved on this phone (IndexedDB) until Drive is
   connected, so recordings, new lessons, deletes and reorders
   survive a reload. Audio blobs are stored as blobs, not links. */
(function(M){
M.localReady=null;
M.localWarn="";
function idb(){
  return new Promise(function(res,rej){
    if(!window.indexedDB){rej(new Error("no idb"));return}
    var r=indexedDB.open("meerly-teacher",1);
    r.onupgradeneeded=function(){r.result.createObjectStore("kv")};
    r.onsuccess=function(){res(r.result)};
    r.onerror=function(){rej(r.error)};
  });
}
function kv(mode,fn){
  return idb().then(function(db){
    return new Promise(function(res,rej){
      var tx=db.transaction("kv",mode),req=fn(tx.objectStore("kv"));
      req.onsuccess=function(){res(req.result)};
      req.onerror=function(){rej(req.error)};
      tx.oncomplete=function(){db.close()};
    });
  });
}
function serialize(){
  return M.tLessons.map(function(l){
    return{name:l.name,id:l.id||null,bundled:!!l.bundled,
      lines:l.lines.map(function(x){
        return{caption:x.caption||"",size:x.size||0,dur:x.dur||0,
          name:x.name||"",mimeType:x.mimeType||"",id:x.id||null,
          num:x.num||0,bundled:!!x.bundled,
          src:x.bundled?x.src:null,
          blob:(!x.id&&x.blob)?x.blob:null};
      })};
  });
}
M.saveLocal=function saveLocal(){
  var data;
  try{data=serialize()}catch(e){return Promise.resolve(false)}
  return kv("readwrite",function(s){return s.put(data,"lessons")})
    .then(function(){M.localWarn="";M.localSaved=true;M.tLessons.forEach(function(l){l.lines.forEach(function(x){x.unsaved=false})});return true})
    .catch(function(){
      M.localWarn="Couldn't save on this phone. Keep this page open.";M.localSaved=false;
      if(M.paintStorage)M.paintStorage();
      return false;
    });
};
M.loadLocal=function loadLocal(){
  if(M.localReady)return M.localReady;
  M.localReady=kv("readonly",function(s){return s.get("lessons")})
    .then(function(data){
      if(!data||!data.length)return false;
      M.tLessons=data.map(function(l){
        return{name:l.name,id:l.id||null,bundled:!!l.bundled,
          lines:(l.lines||[]).map(function(x){
            var line={caption:x.caption||"",size:x.size||0,dur:x.dur||0,
              name:x.name||"",mimeType:x.mimeType||"",id:x.id||null,
              num:x.num||0,bundled:!!x.bundled,src:x.src||null,
              blob:x.blob||null};
            if(line.blob)line.src=URL.createObjectURL(line.blob);
            return line;
          })};
      });
      if(!M.tLessons.length)M.tLessons=[M.bundledLesson()];
      M.picked=0;
      return true;
    })
    .catch(function(){
      M.localWarn="Couldn't save on this phone. Keep this page open.";
      return false;
    });
  return M.localReady;
};
M.loadLocal();
})(window.MeerlyTeacher);
