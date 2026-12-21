/* Teacher: inside a lesson — storage, open, reorder save, delete, record-next. */
(function(M){
/* ---- inside one lesson ---- */
M.paintStorage=function paintStorage(){
  var used=M.usedBytes(),cap=M.capBytes(),pct=Math.min(100,used/cap*100);
  M.$("tStorageValue").innerHTML=M.fmtGB(used)+" <span>of "+(M.CFG.STORAGE_CAP_GB||2)+" GB</span>";
  var fill=M.$("tStorageFill");
  fill.style.width=pct+"%";
  fill.className="storage-fill"+(pct>=100?" full":pct>=80?" warn":"");
  M.$("tStorageTrack").setAttribute("aria-label",
    "Storage used: "+M.fmtGB(used)+" of "+(M.CFG.STORAGE_CAP_GB||2)+" gigabytes");
  var banner=M.$("tStorageBanner");
  if(pct>=100){banner.className="state-banner full";
    M.$("tStorageBannerText").textContent="Storage full — recording paused";}
  else if(pct>=80){banner.className="state-banner warn";
    M.$("tStorageBannerText").textContent="Storage almost full";}
  else if(M.localWarn){banner.className="state-banner warn";
    M.$("tStorageBannerText").textContent=M.localWarn;}
  else banner.className="state-banner warn hidden";
  /* the 2GB cap blocks new audio (line wavs count too);
     YouTube lessons store no audio and stay exempt */
  M.$("recordNextBtn").disabled=pct>=100&&!(M.current&&
    M.current.type==="youtube");
}
M.lineBlob=async function lineBlob(line){
  if(line.src)return await (await fetch(line.src)).blob();
  var r=await fetch("https://www.googleapis.com/drive/v3/files/"+line.id+"?alt=media",
    {headers:{Authorization:"Bearer "+M.token}});
  if(!r.ok)throw new Error("line");
  return await r.blob();
}
M.decodePeaks=async function decodePeaks(b){
  if(!M.actx)M.actx=new (window.AudioContext||window.webkitAudioContext)();
  var buf=await M.actx.decodeAudioData(await b.arrayBuffer());
  var d=buf.getChannelData(0),p=[];
  for(var i=0;i<BARS;i++){var s=0,a=Math.floor(i*d.length/BARS),e=Math.floor((i+1)*d.length/BARS);
    for(var j=a;j<e;j+=50)s=Math.max(s,Math.abs(d[j]));p.push(s)}
  var sorted=p.slice().sort(function(x,y){return x-y});
  var ref=Math.max(sorted[Math.floor(sorted.length*.9)]||0,(sorted[sorted.length-1]||0)*.45)||1;
  p=p.map(function(v){return Math.max(.18,Math.min(1,Math.sqrt(v/ref)))});
  return{p:p,dur:buf.duration,buf:buf};
}
/* Inside a lesson she is on the student practice page itself —
   same select/trim/Play/Stop/Settings/loop/cursor — with record
   and per-line edit/delete added, and nothing else different. */
M.openingLesson=false;
M.openTeacherLesson=async function openTeacherLesson(i){
  if(M.openingLesson)return;M.openingLesson=true;
  document.querySelectorAll("#teacherLessonList .lesson").forEach(function(b){b.disabled=true});
  M.$("newLessonBtn").disabled=true;
  try{
  if(M.stopYouTubeEditor)M.stopYouTubeEditor();
  if(window.MeerlyYouTube)window.MeerlyYouTube.stopAll();
  if(M.localReady)await M.localReady;
  M.current=M.tLessons[i];
  if(M.current&&M.current.type==="youtube"&&!M.current.lines.length){
    M.openYouTubeEditor(M.current);return}
  if(M.current&&M.current.type==="full"&&!M.current.lines.length){
    M.openFullEditor(M.current);return}
  /* Drive lines need their audio fetched with her sign-in before the
     practice page can play them; bundled/recorded lines already can */
  var fetched={};
  for(var k=0;k<M.current.lines.length;k++){
    var line=M.current.lines[k];
    if(!line.src&&line.id){
      /* segment lines share the full audio: fetch it once */
      if(!fetched[line.id]){
        try{fetched[line.id]=
          URL.createObjectURL(await M.lineBlob(line))}catch(e){}
      }
      if(fetched[line.id])line.src=fetched[line.id];
    }
  }
  M.$("teacherView").classList.add("hidden");
  M.$("studentView").classList.remove("hidden");
  M.$("recordNextLabel").textContent=M.current.type==="youtube"?"Add line":
    M.current.type==="full"?"Edit lines":"Record Line "+(M.current.lines.length+1);
  if(window.__studentPractice)window.__studentPractice(M.current);
  M.paintSaveOrder();
  if(M.paintCaptionsBtn)M.paintCaptionsBtn();
  M.paintStorage();
  }finally{
    M.openingLesson=false;M.$("newLessonBtn").disabled=false;
    document.querySelectorAll("#teacherLessonList .lesson").forEach(function(b){b.disabled=false});
  }
}
M.toTeacherView=function toTeacherView(){
  if(window.MeerlyYouTube)window.MeerlyYouTube.stopAll();
  if(window.__studentStop)window.__studentStop();
  M.$("studentView").classList.add("hidden");
  M.$("teacherView").classList.remove("hidden");
}
window.__teacherHome=function(){M.toTeacherView();M.renderTeacherLessons()};
window.__teacherEditLine=function(idx){
  if(M.current&&M.current.type==="youtube"){M.openYouTubeEditor(M.current);return}
  if(M.current&&M.current.type==="full"){M.openFullEditor(M.current);return}
  M.toTeacherView();M.editLine(idx)};
/* A line's file name is its plain number: 001.wav, 002.wav.
   Captions live in captions.txt, never in file names. Push
   renames files plain after captions.txt is safely written. */
M.lineFileName=function lineFileName(line,i){
  var m=(line.name||"").match(/(\.[^.]+)$/);
  var ext=m?m[1]:(/video/.test(line.mimeType||"")?".mp4":".wav");
  return String(i+1).padStart(3,"0")+ext;
}
M.renumberFiles=async function renumberFiles(lesson){
  lesson.lines.forEach(function(l,i){l.num=i+1});
  if(!M.token)return;
  for(var i=0;i<lesson.lines.length;i++){
    var line=lesson.lines[i];
    if(!line.id)continue;
    var want=M.lineFileName(line,i);
    if(line.name===want)continue;
    await M.api("files/"+line.id,{method:"PATCH",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name:want})});
    line.name=want;
  }
}
M.savingOrder=false;
M.paintSaveOrder=function paintSaveOrder(){
  var btn=M.$("saveOrderBtn");
  var needs=M.current&&M.lessonNeedsDrive&&M.lessonNeedsDrive(M.current);
  btn.classList.toggle("hidden",!((M.dirtyLesson&&M.dirtyLesson===M.current)||needs));
  btn.disabled=M.savingOrder;
  if(!M.savingOrder)btn.textContent="Push to Drive";
}
/* moving lines only reorders them in the app. Nothing is written
   to Drive until she taps Push to Drive. */
window.__teacherReorder=function(ordered){
  if(!M.current)return;
  var lesson=M.current,used=[];
  var next=ordered.map(function(o){
    var found=null;
    lesson.lines.forEach(function(l){
      if(!found&&used.indexOf(l)<0&&
         ((o.id&&l.id===o.id&&o.ytEnd==null&&o.segment===false)||
          (o.fsEnd!=null&&l.fsStart===o.fsStart&&l.fsEnd===o.fsEnd)||
          (o.ytEnd!=null&&l.ytStart===o.ytStart&&l.ytEnd===o.ytEnd)||
          (o.id&&l.id===o.id&&o.ytEnd==null)||(o.src&&l.src===o.src)))found=l;
    });
    if(found)used.push(found);
    return found;
  }).filter(Boolean);
  lesson.lines.forEach(function(l){if(used.indexOf(l)<0)next.push(l)});
  lesson.lines=next;
  lesson.lines.forEach(function(l,i){l.num=i+1});
  M.markUnsynced(lesson);
  M.dirtyLesson=lesson;M.saveLocal();
  M.paintSaveOrder();
};
M.$("saveOrderBtn").onclick=async function(){
  if((!M.dirtyLesson&&!(M.current&&M.lessonNeedsDrive&&M.lessonNeedsDrive(M.current)))||M.savingOrder)return;
  if(!M.token){
    M.toTeacherView();M.show("tSigninScreen");
    M.signinMsg("Sign in to push to Drive.");
    return;
  }
  var btn=M.$("saveOrderBtn");
  M.savingOrder=true;btn.disabled=true;btn.textContent="Pushing…";
  try{
    var target=M.dirtyLesson||M.current;
    if(M.lessonNeedsDrive&&M.lessonNeedsDrive(target))await M.saveLessonToDrive(target);
    else if(target.type==="youtube")await M.saveYouTubeToDrive(target);
    else if(target.type==="full")await M.saveFullToDrive(target);
    else await M.renumberFiles(target);
    target.unsynced=false;
    target.lines.forEach(function(x){x.unsynced=false});
    M.dirtyLesson=null;M.saveLocal();
  }catch(e){
    /* still unsaved — the button stays for another tap */
  }
  M.savingOrder=false;M.paintSaveOrder();
};
M.deletingLine=false;
window.__teacherDeleteLine=async function(idx){
  if(M.deletingLine||!M.current||!M.current.lines[idx])return;
  M.deletingLine=true;
  var lesson=M.current,line=lesson.lines[idx];
  var pendingBefore=(lesson.pendingDeletes||[]).slice();
  var trashBefore=(lesson.trashAfterPush||[]).slice();
  var flags=lesson.lines.map(function(x){
    return {ytDrive:x.ytDrive,fsDrive:x.fsDrive,unsynced:x.unsynced}});
  var lessonFlags={unsynced:lesson.unsynced};
  function offerUndo(){
    M.showUndo("Deleted Line "+(idx+1),async function(){
      lesson.lines.splice(Math.min(idx,lesson.lines.length),0,line);
      lesson.lines.forEach(function(l,i){l.num=i+1});
      lesson.lines.forEach(function(x,i){
        var f=flags[i<idx?i:i-1];if(!f)return;
        x.ytDrive=f.ytDrive;x.fsDrive=f.fsDrive;x.unsynced=f.unsynced});
      lesson.pendingDeletes=pendingBefore;
      lesson.trashAfterPush=trashBefore;
      lesson.unsynced=lessonFlags.unsynced;
      if(M.dirtyLesson===lesson&&!lesson.unsynced)M.dirtyLesson=null;
      await M.saveLocal();
      M.openTeacherLesson(M.tLessons.indexOf(lesson));
    });
  }
  if(M.current.type==="youtube"||M.current.type==="full"){
    /* a deleted line wav goes to Drive Trash on Push, after
       the new manifest/captions are written; Undo un-queues.
       Caption pair deletes with the line, both scripts. */
    if(M.current.type==="full"&&line.segment===false&&line.id&&
       M.queueTrashAfterPush)
      M.queueTrashAfterPush(M.current,line.id);
    M.current.lines.splice(idx,1);
    M.current.lines.forEach(function(l,i){l.num=i+1});
    M.current.lines.forEach(function(x){
      x.ytDrive=false;x.fsDrive=false;x.unsynced=true});
    M.markUnsynced(M.current);M.dirtyLesson=M.current;
    await M.saveLocal();M.deletingLine=false;
    M.openTeacherLesson(M.tLessons.indexOf(M.current));offerUndo();return;
  }
  if(line&&line.id){
    M.current.pendingDeletes=M.current.pendingDeletes||[];
    if(M.current.pendingDeletes.indexOf(line.id)<0)
      M.current.pendingDeletes.push(line.id);
  }
  M.current.lines.splice(idx,1);
  M.current.lines.forEach(function(l,i){l.num=i+1});
  M.markUnsynced(M.current);
  M.dirtyLesson=M.current;await M.saveLocal();
  M.deletingLine=false;
  M.openTeacherLesson(M.tLessons.indexOf(M.current));
  offerUndo();
};
M.$("recordNextBtn").onclick=function(){
  if(M.current&&M.current.type==="youtube"){M.openYouTubeEditor(M.current);return}
  if(M.current&&M.current.type==="full"){M.openFullEditor(M.current);return}
  if(M.usedBytes()>=M.capBytes())return;
  if(window.__studentStop)window.__studentStop();
  M.toTeacherView();
  M.openRecord(null,"");
};

})(window.MeerlyTeacher);
