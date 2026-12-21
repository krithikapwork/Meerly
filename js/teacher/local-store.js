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
    return{name:l.name,driveName:l.driveName||null,id:l.id||null,bundled:!!l.bundled,type:l.type||null,
          youtubeId:l.youtubeId||null,ytFileId:l.ytFileId||null,ytFileName:l.ytFileName||null,
          fullId:l.fullId||null,fullName:l.fullName||null,
          fullExt:l.fullExt||null,fullMime:l.fullMime||null,
          fullSize:l.fullSize||0,fullDur:l.fullDur||0,
          fullDirty:!!l.fullDirty,linesFileId:l.linesFileId||null,
          legacyLinesFileId:l.legacyLinesFileId||null,
          captionsFileId:l.captionsFileId||null,extraCaptions:l.extraCaptions||[],
          captionsDevFileId:l.captionsDevFileId||null,
          extraCaptionsDevanagari:l.extraCaptionsDevanagari||[],
          trashAfterPush:l.trashAfterPush||[],
          captionsDirty:!!l.captionsDirty,
          unsynced:!!l.unsynced,nameConflict:!!l.nameConflict,
          pendingDeletes:l.pendingDeletes||[],
          fullBlob:(!l.fullId||l.fullDirty)&&l.fullBlob?l.fullBlob:null,
      lines:l.lines.map(function(x){
        return{caption:x.caption||"",
          captionDevanagari:x.captionDevanagari||"",
          size:x.size||0,dur:x.dur||0,
          name:x.name||"",mimeType:x.mimeType||"",id:x.id||null,
          num:x.num||0,bundled:!!x.bundled,ytStart:x.ytStart||0,ytEnd:x.ytEnd||0,
          ytDrive:!!x.ytDrive,fsStart:x.fsStart,fsEnd:x.fsEnd,
          fsDrive:!!x.fsDrive,segment:x.segment,
          unsynced:!!x.unsynced,unsyncedAudio:!!x.unsyncedAudio,
          src:x.bundled?x.src:null,
          /* a changed line wav keeps its old Drive id until
             Push, so its new blob must persist too */
          blob:(x.blob&&(!x.id||x.unsyncedAudio))?x.blob:null};
      })};
  });
}
M.saveLocal=function saveLocal(){
  if(M.localReady&&!M.localLoaded)return M.localReady.then(function(){return M.saveLocal()});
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
      if(!data||!data.length){M.localLoaded=true;return false}
      M.tLessons=data.map(function(l){
        var lesson={name:l.name,driveName:l.driveName||null,id:l.id||null,bundled:!!l.bundled,type:l.type||null,
          youtubeId:l.youtubeId||null,ytFileId:l.ytFileId||null,ytFileName:l.ytFileName||null,
          fullId:l.fullId||null,fullName:l.fullName||null,
          fullExt:l.fullExt||null,fullMime:l.fullMime||null,
          fullSize:l.fullSize||0,fullDur:l.fullDur||0,
          fullDirty:!!l.fullDirty,linesFileId:l.linesFileId||null,
          legacyLinesFileId:l.legacyLinesFileId||null,
          captionsFileId:l.captionsFileId||null,extraCaptions:l.extraCaptions||[],
          captionsDevFileId:l.captionsDevFileId||null,
          extraCaptionsDevanagari:l.extraCaptionsDevanagari||[],
          trashAfterPush:l.trashAfterPush||[],
          captionsDirty:!!l.captionsDirty,
          unsynced:!!l.unsynced,nameConflict:!!l.nameConflict,
          pendingDeletes:l.pendingDeletes||[],
          fullBlob:l.fullBlob||null,
          lines:(l.lines||[]).map(function(x){
            var line={caption:x.caption||"",
              captionDevanagari:x.captionDevanagari||"",
              size:x.size||0,dur:x.dur||0,
              name:x.name||"",mimeType:x.mimeType||"",id:x.id||null,
              num:x.num||0,bundled:!!x.bundled,src:x.src||null,
              ytStart:x.ytStart||0,ytEnd:x.ytEnd||0,ytDrive:!!x.ytDrive,
              fsStart:x.fsStart,fsEnd:x.fsEnd,fsDrive:!!x.fsDrive,
              segment:x.segment,
              unsynced:!!x.unsynced,unsyncedAudio:!!x.unsyncedAudio,
              blob:x.blob||null};
            if(line.blob)line.src=URL.createObjectURL(line.blob);
            return line;
          })};
        if(lesson.fullBlob){
          lesson.fullSrc=URL.createObjectURL(lesson.fullBlob);
          lesson.lines.forEach(function(x){
            if(!x.src&&x.segment!==false)x.src=lesson.fullSrc});
        }
        return lesson;
      });
      /* built-in lesson always whole: a stored snapshot must
         never drop its 2 lines; recorded lines stay after them */
      var b=M.bundledLesson(),bi=-1;
      M.tLessons.forEach(function(l,k){if(bi<0&&l.name.toLowerCase()===b.name.toLowerCase())bi=k});
      if(bi<0)M.tLessons.unshift(b);
      else{
        var extra=M.tLessons[bi].lines.filter(function(x){return !x.bundled});
        M.tLessons[bi].lines=b.lines.concat(extra);
        M.tLessons[bi].bundled=!extra.length;
      }
      M.localLoaded=true;
      M.picked=0;
      if(M.renderTeacherLessons&&!M.$("tLessonsScreen").classList.contains("hidden"))
        M.renderTeacherLessons();
      return true;
    })
    .catch(function(){
      M.localLoaded=true;
      M.localWarn="Couldn't save on this phone. Keep this page open.";
      return false;
    });
  return M.localReady;
};
/* Whole lessons deleted locally while synced to Drive: remember
   the folder id so Push to Drive can delete it there too, and a
   Drive reload never resurrects it meanwhile. */
M.pendingLessonDeletes=function pendingLessonDeletes(){
  try{return JSON.parse(localStorage.getItem("meerlyPendingLessonDeletes")||"[]")}catch(e){return[]}};
M.setPendingLessonDeletes=function setPendingLessonDeletes(list){
  try{localStorage.setItem("meerlyPendingLessonDeletes",JSON.stringify(list||[]))}catch(e){}};
M.loadLocal();
})(window.MeerlyTeacher);
