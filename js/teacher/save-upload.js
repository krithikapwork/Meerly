/* Teacher: trim/encode WAV. Save is local only; Push to Drive uploads. */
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
M.trimmedFile=async function trimmedFile(){
  var r=await M.decodePeaks(M.blob),buf=r.buf;
  var s=Math.floor(buf.length*M.trimStart),e=Math.floor(buf.length*M.trimEnd);
  if(!M.actx)M.actx=new (window.AudioContext||window.webkitAudioContext)();
  var out=M.actx.createBuffer(1,Math.max(1,e-s),buf.sampleRate);
  out.getChannelData(0).set(buf.getChannelData(0).subarray(s,e));
  return{file:M.wavBlob(out),dur:(e-s)/buf.sampleRate};
}
M.uploadFile=async function uploadFile(lesson,file,name,mime){
  if(!lesson.id){
    if(!M.rootId)await M.loadDriveLessons();
    var existing=M.tLessons.filter(function(l){
      return l!==lesson&&l.id&&l.name.toLowerCase()===lesson.name.toLowerCase()})[0];
    if(existing){lesson.id=existing.id}
    else{var f=await M.createFolder(lesson.name,M.rootId);lesson.id=f.id}
  }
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
  if(!lesson.id){
    if(!M.rootId)await M.loadDriveLessons();
    var existing=M.tLessons.filter(function(l){
      return l.name.toLowerCase()===lesson.name.toLowerCase()&&l.id})[0];
    if(existing){lesson.id=existing.id}
    else{var f=await M.createFolder(lesson.name,M.rootId);lesson.id=f.id}
  }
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
  if(l.unsynced||(l.pendingDeletes&&l.pendingDeletes.length))return true;
  if(l.id&&l.driveName&&l.name!==l.driveName)return true;
  if(l.bundled)return false;
  if(l.type==="youtube")return !!(l.youtubeId&&l.lines.length&&
    (!l.ytFileId||l.lines.some(function(x){return !x.ytDrive})));
  if(l.type==="full")return !!(l.lines.length&&
    (!l.fullId||l.fullDirty||!l.linesFileId||
     l.lines.some(function(x){return !x.fsDrive})));
  return !l.id||l.lines.some(function(x){return !x.bundled&&!x.id});
};
M.savingToDrive=false;
M.saveLessonToDrive=async function saveLessonToDrive(l){
  if(!l||M.savingToDrive)return false;
  if(!M.token){M.show("tSigninScreen");M.signinMsg("Sign in to push to Drive.");return false}
  M.savingToDrive=true;
  try{
    await M.saveLocal(); /* local first, then push */
    if(l.pendingDeletes&&l.pendingDeletes.length){
      for(var d=0;d<l.pendingDeletes.length;d++){
        try{await M.api("files/"+l.pendingDeletes[d],{method:"DELETE"})}catch(e){}}
      l.pendingDeletes=[];
    }
    /* rename first: the Drive folder takes the new name, so the
       type saves below never create/adopt a folder by name */
    if(l.id&&l.driveName&&l.name!==l.driveName){
      await M.api("files/"+l.id,{method:"PATCH",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:l.name})});
      l.driveName=l.name;
    }
    if(l.type==="youtube"){await M.saveYouTubeToDrive(l)}
    else if(l.type==="full"){await M.saveFullToDrive(l)}
    else{
      if(!l.id&&!l.lines.length){
        if(!M.rootId)await M.loadDriveLessons();
        var ex=M.tLessons.filter(function(x){return x!==l&&x.id&&x.name.toLowerCase()===l.name.toLowerCase()})[0];
        if(ex)l.id=ex.id;else{var f=await M.createFolder(l.name,M.rootId);l.id=f.id}
      }
      for(var i=0;i<l.lines.length;i++){
        var x=l.lines[i];x.num=i+1;
        if(x.bundled||x.id)continue;
        if(!x.blob)throw new Error("missing audio");
        var name=String(i+1).padStart(3,"0")+(x.caption?" - "+x.caption:"")+".wav";
        var up=await M.uploadLine(l,x.blob,name);
        x.id=up.id;x.name=name;if(up.size)x.size=+up.size;x.unsaved=false;
      }
      if(M.renumberFiles)await M.renumberFiles(l);
    }
    if(l.id)l.driveName=l.name;
    l.unsynced=false;
    l.lines.forEach(function(x){x.unsynced=false});
    if(M.dirtyLesson===l)M.dirtyLesson=null;
    await M.saveLocal();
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
    var num=(M.editIdx==null?M.current.lines.length:M.editIdx)+1;
    var name=String(num).padStart(3,"0")+(caption?" - "+caption:"")+".wav";
    var old=M.editIdx==null?null:M.current.lines[M.editIdx];
    var line={caption:caption,size:t.file.size,dur:t.dur,name:name,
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
