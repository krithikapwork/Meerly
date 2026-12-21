/* Teacher: trim/encode WAV. Save is local only; Push to Drive
   uploads original + lines.txt + captions.txt (+ Devanagari)
   + tight line wavs, migrating legacy manifests and trashing
   the old marker only after the new files are written. */
(function(M){
/* save: trim, encode WAV, keep on this phone (never auto-push) */
M.wavBlob=function wavBlob(buf){
  var d=buf.getChannelData(0),b=new ArrayBuffer(44+d.length*2),v=new DataView(b);
  function ws(o,s){for(var i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))}
  ws(0,"RIFF");v.setUint32(4,36+d.length*2,true);ws(8,"WAVEfmt ");
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,buf.sampleRate,true);v.setUint32(28,buf.sampleRate*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);ws(36,"data");
  v.setUint32(40,d.length*2,true);
  for(var i=0;i<d.length;i++)
    v.setInt16(44+i*2,Math.max(-1,Math.min(1,d[i]))*32767,true);
  return new Blob([b],{type:"audio/wav"});
}
/* 16-bit PCM WAV bytes for one channel of samples. Pure, so
   tests can check the RIFF header without a browser. */
M.wavBytes=function wavBytes(samples,sampleRate){
  var b=new ArrayBuffer(44+samples.length*2),v=new DataView(b);
  function ws(o,t){for(var i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))}
  ws(0,"RIFF");v.setUint32(4,36+samples.length*2,true);ws(8,"WAVEfmt ");
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);ws(36,"data");
  v.setUint32(40,samples.length*2,true);
  for(var i=0;i<samples.length;i++)
    v.setInt16(44+i*2,Math.max(-1,Math.min(1,samples[i]))*32767,true);
  return new Uint8Array(b);
}
/* Cut one tight line wav from the decoded full recording.
   The original is only read, never altered. Stereo sources
   are mixed to mono so no voice is lost. */
M.encodeWavSegment=function encodeWavSegment(buf,startSec,endSec){
  var rate=buf.sampleRate,
      a=Math.max(0,Math.floor(startSec*rate)),
      b=Math.min(buf.length,Math.ceil(endSec*rate));
  if(b<=a)b=Math.min(buf.length,a+1);
  var chans=buf.numberOfChannels||1,out=new Float32Array(b-a);
  for(var c=0;c<chans;c++){
    var d=buf.getChannelData(c);
    for(var i=a;i<b;i++)out[i-a]+=d[i]/chans;
  }
  return new Blob([M.wavBytes(out,rate)],{type:"audio/wav"});
}
M.trimmedFile=async function trimmedFile(){
  var r=await M.decodePeaks(M.blob),buf=r.buf;
  var s=Math.floor(buf.length*M.trimStart),e=Math.floor(buf.length*M.trimEnd);
  if(!M.actx)M.actx=new (window.AudioContext||window.webkitAudioContext)();
  var out=M.actx.createBuffer(1,Math.max(1,e-s),buf.sampleRate);
  out.getChannelData(0).set(buf.getChannelData(0).subarray(s,e));
  return{file:M.wavBlob(out),dur:(e-s)/buf.sampleRate};
}
/* Drive deletes go to Trash, never permanent: PATCH trashed=true
   keeps the file/folder recoverable in Drive Trash for 30 days. */
M.trashDriveFile=function trashDriveFile(id){
  return M.api("files/"+id,{method:"PATCH",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({trashed:true})})};
/* Push never adopts a same-name Drive folder: that folder is a
   different lesson until proven otherwise, and writing into it
   would silently overwrite it. A duplicate name stops the Push
   plainly; renaming this lesson unblocks it. */
M.duplicateNameError=function duplicateNameError(l){
  var e=new Error((l&&l.name?l.name:"A lesson")+
    " already exists in Drive. Rename this lesson to push it.");
  e.duplicateName=true;return e};
M.ensureLessonFolder=async function ensureLessonFolder(l){
  if(l.id)return l.id;
  var taken=function(){return M.tLessons.some(function(x){
    return x!==l&&String(x.name||"").trim().toLowerCase()===
      String(l.name||"").trim().toLowerCase()})};
  if(taken())throw M.duplicateNameError(l);
  if(!M.rootId)await M.loadDriveLessons();
  if(taken())throw M.duplicateNameError(l);
  if(M.driveList){
    var top=await M.driveList(M.rootId);
    if(top.some(function(f){return /folder/.test(f.mimeType||"")&&
        String(f.name||"").trim().toLowerCase()===
        String(l.name||"").trim().toLowerCase()}))
      throw M.duplicateNameError(l);
  }
  var f=await M.createFolder(l.name,M.rootId);
  l.id=f.id;l.driveName=l.name;return l.id};
M.uploadFile=async function uploadFile(lesson,file,name,mime){
  await M.ensureLessonFolder(lesson);
  var form=new FormData();
  form.append("metadata",new Blob([JSON.stringify(
    {name:name,mimeType:mime||file.type||"application/octet-stream",
     parents:[lesson.id]})],{type:"application/json"}));
  form.append("file",file);
  var r=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size",
    {method:"POST",headers:{Authorization:"Bearer "+M.token},body:form});
  if(!r.ok)throw new Error("upload");
  return await r.json();
}
M.uploadLine=async function uploadLine(lesson,file,name){
  await M.ensureLessonFolder(lesson);
  var form=new FormData();
  form.append("metadata",new Blob([JSON.stringify(
    {name:name,mimeType:"audio/wav",parents:[lesson.id]})],{type:"application/json"}));
  form.append("file",file);
  var r=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size",
    {method:"POST",headers:{Authorization:"Bearer "+M.token},body:form});
  if(!r.ok)throw new Error("upload");
  return await r.json();
}

/* Local-first: Save always stays on this phone. Only an explicit
   Push to Drive writes to Drive (incl. pending deletes/reorder). */
M.lessonNeedsDrive=function lessonNeedsDrive(l){
  if(!l)return false;
  if(l.unsynced||(l.pendingDeletes&&l.pendingDeletes.length)||
     (l.trashAfterPush&&l.trashAfterPush.length))return true;
  if(l.id&&l.driveName&&l.name!==l.driveName)return true;
  if(l.bundled)return false;
  var CAP=window.MeerlyCaptions;
  var hasCaps=l.lines.some(function(x){
      return window.MeerlyCaptionText(x,(x.num||1)-1)})||
    (l.extraCaptions&&l.extraCaptions.length);
  var hasDev=CAP&&CAP.hasDevanagari(l);
  if(l.type==="youtube")return !!(l.youtubeId&&l.lines.length&&
    (!l.linesFileId||l.ytFileId||l.captionsDirty||
     l.lines.some(function(x){return !x.ytDrive})||
     (hasCaps&&!l.captionsFileId)||
     (hasDev&&!l.captionsDevFileId)));
  if(l.type==="full")return !!(l.lines.length&&
    (!l.fullId||l.fullDirty||!l.linesFileId||
     l.legacyLinesFileId||l.captionsDirty||
     l.lines.some(function(x){
       return !x.fsDrive||x.unsyncedAudio||
         (x.segment===false&&!x.id)})||
     (hasCaps&&!l.captionsFileId)||
     (hasDev&&!l.captionsDevFileId)));
  if(l.captionsDirty)return true;
  /* legacy filename captions / no captions.txt yet: next Push migrates */
  if(l.id&&l.lines.length&&!l.captionsFileId&&hasCaps)return true;
  if(hasDev&&!l.captionsDevFileId)return true;
  return !l.id||l.lines.some(function(x){return !x.bundled&&!x.id});
};
M.savingToDrive=false;
/* Whole-lesson deletes wait invisibly on this phone and apply
   silently on the next Push to Drive, whichever lesson is pushed.
   A failed delete stays queued for the next Push; it never blocks
   or fails the lesson being pushed. */
M.flushPendingLessonDeletes=async function flushPendingLessonDeletes(exceptId){
  if(!M.pendingLessonDeletes||!M.setPendingLessonDeletes)return;
  var pending=M.pendingLessonDeletes(),keep=[];
  for(var k=0;k<pending.length;k++){
    if(exceptId&&pending[k].id===exceptId){keep.push(pending[k]);continue}
    try{await M.trashDriveFile(pending[k].id)}
    catch(e){keep.push(pending[k])}
  }
  M.setPendingLessonDeletes(keep);
};
/* Small text file write: create or update in place. */
M.writeTextFile=async function writeTextFile(l,existingId,name,text){
  await M.ensureLessonFolder(l);
  var blob=new Blob([text],{type:"text/plain"});
  if(existingId){
    var r=await fetch("https://www.googleapis.com/upload/drive/v3/files/"+
      existingId+"?uploadType=media&fields=id,size",
      {method:"PATCH",headers:{Authorization:"Bearer "+M.token,
        "Content-Type":"text/plain"},body:blob});
    if(!r.ok)throw new Error("text file");
    return existingId;
  }
  var up=await M.uploadFile(l,blob,name,"text/plain");
  return up.id;
};
/* captions.txt write. Called before plain renaming, so a
   failed write keeps legacy filenames — and their captions —
   exactly as they were. */
M.writeCaptionsFile=async function writeCaptionsFile(l){
  l.captionsFileId=await M.writeTextFile(l,l.captionsFileId,
    "captions.txt",window.MeerlyCaptions.serialize(
      window.MeerlyCaptions.ofLesson(l)));
  return l.captionsFileId;
};
/* captions-devanagari.txt: written when Devanagari captions
   exist, or to clear a file that is already there. */
M.writeCaptionsDevanagariFile=
async function writeCaptionsDevanagariFile(l){
  if(!window.MeerlyCaptions.hasDevanagari(l)&&
     !l.captionsDevFileId)return null;
  l.captionsDevFileId=await M.writeTextFile(l,
    l.captionsDevFileId,"captions-devanagari.txt",
    window.MeerlyCaptions.serialize(
      window.MeerlyCaptions.ofLessonDevanagari(l)));
  return l.captionsDevFileId;
};
/* Queue a Drive file to trash only after this Push's writes
   succeed (legacy manifests, replaced/deleted line wavs).
   A failed Push never trashes the only copy students read. */
M.queueTrashAfterPush=function queueTrashAfterPush(l,id){
  if(!l||!id)return;
  l.trashAfterPush=l.trashAfterPush||[];
  if(l.trashAfterPush.indexOf(id)<0)l.trashAfterPush.push(id);
};
M.flushTrashAfterPush=async function flushTrashAfterPush(l){
  if(!l||!l.trashAfterPush||!l.trashAfterPush.length)return;
  var keep=[];
  for(var i=0;i<l.trashAfterPush.length;i++){
    try{await M.trashDriveFile(l.trashAfterPush[i])}
    catch(e){keep.push(l.trashAfterPush[i])}
  }
  l.trashAfterPush=keep;
};
M.saveLessonToDrive=async function saveLessonToDrive(l){
  if(!l||M.savingToDrive)return false;
  if(!M.token){M.show("tSigninScreen");M.signinMsg("Sign in to push to Drive.");return false}
  M.savingToDrive=true;
  try{
    await M.saveLocal(); /* local first, then push */
    await M.flushPendingLessonDeletes(l.id);
    if(l.pendingDeletes&&l.pendingDeletes.length){
      for(var d=0;d<l.pendingDeletes.length;d++){
        try{await M.trashDriveFile(l.pendingDeletes[d])}catch(e){}}
      l.pendingDeletes=[];
    }
    /* rename first: the Drive folder takes the new name, so the
       type saves below never create/adopt a folder by name */
    if(l.id&&l.driveName&&l.name!==l.driveName){
      if(M.driveList&&M.rootId){
        var top=await M.driveList(M.rootId);
        if(top.some(function(f){return f.id!==l.id&&
            /folder/.test(f.mimeType||"")&&
            String(f.name||"").trim().toLowerCase()===
            String(l.name||"").trim().toLowerCase()}))
          throw M.duplicateNameError(l);
      }
      await M.api("files/"+l.id,{method:"PATCH",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:l.name})});
      l.driveName=l.name;
    }
    if(l.type==="youtube"){await M.saveYouTubeToDrive(l)}
    else if(l.type==="full"){await M.saveFullToDrive(l)}
    else{
      if(!l.id&&!l.lines.length)await M.ensureLessonFolder(l);
      for(var i=0;i<l.lines.length;i++){
        var x=l.lines[i];x.num=i+1;
        if(x.bundled||x.id)continue;
        if(!x.blob)throw new Error("missing audio");
        var name=String(i+1).padStart(3,"0")+".wav";
        var up=await M.uploadLine(l,x.blob,name);
        x.id=up.id;x.name=name;if(up.size)x.size=+up.size;x.unsaved=false;
      }
      /* captions first, plain rename second: failure keeps names */
      if(l.lines.length||(l.extraCaptions&&l.extraCaptions.length))
        await M.writeCaptionsFile(l);
      await M.writeCaptionsDevanagariFile(l);
      l.captionsDirty=false;
      if(M.renumberFiles)await M.renumberFiles(l);
    }
    /* new files are safely written: now the old manifest /
       replaced line wavs may go to Drive Trash */
    await M.flushTrashAfterPush(l);
    if(l.id)l.driveName=l.name;
    l.nameConflict=false;
    l.unsynced=false;
    l.lines.forEach(function(x){x.unsynced=false});
    if(M.dirtyLesson===l)M.dirtyLesson=null;
    await M.saveLocal();
    /* current lesson goes last, after the lesson itself is
       safely in Drive; a failed lesson Push never writes it,
       and a failed assignment write stays queued, dirty */
    if(M.writeAssignmentToDrive)await M.writeAssignmentToDrive();
    return true;
  }finally{M.savingToDrive=false}
};
M.pushLessonToDrive=M.saveLessonToDrive;
M.$("saveBtn").onclick=async function(){
  if(!M.blob||M.saving)return;
  M.stopPlayback();
  var btn=M.$("saveBtn");M.saving=true;btn.textContent="Saving…";M.recMsg("");
  M.paintRecordButtons();
  try{
    var t=await M.trimmedFile(),caption=M.$("reviewLabel").value.trim();
    var captionDev="";
    if(M.editIdx!=null&&M.current.lines[M.editIdx])
      captionDev=M.current.lines[M.editIdx].captionDevanagari||"";
    if(!caption&&M.editIdx==null&&M.current.extraCaptions&&
       M.current.extraCaptions.length){
      caption=M.current.extraCaptions.shift();
      if(M.current.extraCaptionsDevanagari&&
         M.current.extraCaptionsDevanagari.length)
        captionDev=M.current.extraCaptionsDevanagari.shift();
    }
    var num=(M.editIdx==null?M.current.lines.length:M.editIdx)+1;
    var name=String(num).padStart(3,"0")+".wav";
    var old=M.editIdx==null?null:M.current.lines[M.editIdx];
    var line={caption:caption,captionDevanagari:captionDev,
      size:t.file.size,dur:t.dur,name:name,
      mimeType:"audio/wav",src:URL.createObjectURL(t.file),blob:t.file,peaks:null};
    /* local only, even signed in: old Drive file is deleted on Push */
    line.unsynced=true;
    if(old&&old.id){
      M.current.pendingDeletes=M.current.pendingDeletes||[];
      if(M.current.pendingDeletes.indexOf(old.id)<0)
        M.current.pendingDeletes.push(old.id);
    }
    if(M.editIdx==null)M.current.lines.push(line);else M.current.lines[M.editIdx]=line;
    M.current.bundled=false;M.markUnsynced(M.current);await M.saveLocal();
    M.saving=false;btn.textContent="Save";M.paintRecordButtons();
    M.openTeacherLesson(M.tLessons.indexOf(M.current));
  }catch(e){
    M.saving=false;btn.textContent="Save";M.paintRecordButtons();
    M.recMsg("Couldn't save. Try again.");
  }
};
})(window.MeerlyTeacher);
