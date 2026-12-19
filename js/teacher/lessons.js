/* Teacher: lessons list + new lesson. */
(function(M){
/* ---- lessons ---- */
M.renderTeacherLessons=function renderTeacherLessons(){
  M.show("tLessonsScreen");M.paintStorage();
  var ds=M.$("tDriveStatus");if(ds)ds.textContent=M.driveStatus();
  var so=M.$("signOutBtn");if(so)so.classList.toggle("hidden",!M.token);
  var list=M.$("teacherLessonList");list.innerHTML="";
  M.tLessons.forEach(function(l,i){
    var row=document.createElement("div");row.className="lesson-row";
    var b=document.createElement("button");
    b.className="lesson"+(i===M.picked?" picked":"");
    b.setAttribute("aria-label","Open "+l.name);
    b.innerHTML='<span class="lesson-main"><span class="name">'+esc(l.name)+'</span>'+M.stateIcon(M.lessonState(l))+'</span>'+CHEV;
    b.onclick=function(){M.picked=i;M.openTeacherLesson(i)};
    row.appendChild(b);
    if(M.lessonNeedsDrive&&M.lessonNeedsDrive(l)){
      var sv=document.createElement("button");
      sv.className="save-drive-btn";sv.type="button";sv.textContent="Push to Drive";
      sv.disabled=!M.token||M.savingToDrive;
      sv.title=M.token?"Push this lesson to Drive":"Sign in to push to Drive";
      sv.onclick=async function(){
        sv.disabled=true;sv.textContent="Pushing…";
        try{await M.saveLessonToDrive(l)}catch(e){
          var ds=M.$("tDriveStatus");
          if(ds)ds.textContent=e&&e.duplicateName?e.message:
            "Couldn't push to Drive. Try again.";}
        M.renderTeacherLessons();
      };
      row.appendChild(sv);
      if(l.nameConflict){
        var cf=document.createElement("span");
        cf.className="name-conflict-note";
        cf.textContent=l.name+" already exists in Drive. "+
          "Rename this lesson to push it.";
        row.appendChild(cf);
      }
      if(!l.nameConflict){
        var np=document.createElement("span");
        np.className="not-pushed-note";np.textContent="Not pushed yet";
        row.appendChild(np);
      }
    }
    if(M.canRename(l)){
      var ren=document.createElement("button");
      ren.className="lesson-rename-btn";ren.type="button";
      ren.setAttribute("aria-label","Rename "+l.name);
      ren.title="Rename lesson";
      ren.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
      var rform=document.createElement("div");
      rform.className="rename-inline";rform.hidden=true;
      rform.innerHTML='<input type="text" autocomplete="off" aria-label="Lesson name">'+
        '<button class="ri-save" type="button">Save</button>'+
        '<button class="ri-cancel" type="button">Cancel</button>'+
        '<span class="ri-msg" role="status"></span>';
      var rinput=rform.querySelector("input"),
          rsave=rform.querySelector(".ri-save"),
          rmsg=rform.querySelector(".ri-msg");
      function paintRename(){
        var v=rinput.value.trim();
        rsave.disabled=!v||v===l.name;
        rmsg.textContent=!v?"Name can't be empty.":
          M.lessonNameTaken(v,l)
            ?"A lesson with that name already exists.":"";
        if(rmsg.textContent)rsave.disabled=true;
      }
      ren.onclick=function(){
        rform.hidden=false;rinput.value=l.name;paintRename();
        rinput.focus();rinput.select()};
      rinput.addEventListener("input",paintRename);
      rinput.addEventListener("keydown",function(e){
        if(e.key==="Enter"&&!rsave.disabled)rsave.onclick();
        if(e.key==="Escape")rform.hidden=true});
      rform.querySelector(".ri-cancel").onclick=function(){rform.hidden=true};
      rsave.onclick=async function(){
        var r=await M.renameLesson(l,rinput.value);
        if(!r.ok){rmsg.textContent=r.error;return}
        M.renderTeacherLessons()};
      row.appendChild(ren);row.appendChild(rform);
    }
    if(!l.bundled){
      var del=document.createElement("button");
      del.className="lesson-delete-btn";del.type="button";
      del.setAttribute("aria-label","Delete "+l.name);
      del.textContent="🗑";
      /* no confirmation: tap deletes (local-first; Drive on Push) */
      del.onclick=function(){M.deleteLesson(l)};
      row.appendChild(del);
    }
    list.appendChild(row);
  });
  var pendingDeletes=M.pendingLessonDeletes?M.pendingLessonDeletes():[];
  if(pendingDeletes.length){
    var prow=document.createElement("div");prow.className="lesson-row";
    var plabel=document.createElement("span");plabel.className="name";
    plabel.textContent=pendingDeletes.length+" deleted on this phone";
    var pbtn=document.createElement("button");
    pbtn.className="save-drive-btn";pbtn.type="button";
    pbtn.textContent="Push to Drive";pbtn.disabled=!M.token||M.savingToDrive;
    pbtn.onclick=async function(){
      pbtn.disabled=true;pbtn.textContent="Pushing…";
      try{
        for(var k=0;k<pendingDeletes.length;k++)
          await M.api("files/"+pendingDeletes[k].id,{method:"DELETE"});
        M.setPendingLessonDeletes([]);
      }catch(e){
        var ds2=M.$("tDriveStatus");
        if(ds2)ds2.textContent="Couldn't push to Drive. Try again.";}
      M.renderTeacherLessons();
    };
    prow.appendChild(plabel);prow.appendChild(pbtn);list.appendChild(prow);
  }
}
/* Rename a lesson (all types; built-in Hare Rama stays locked).
   Local-first: the new name shows at once and the lesson goes
   orange; Push to Drive renames the Drive folder. No Drive write
   here, even signed in. */
/* One name, one lesson: trimmed, case-insensitive, across local
   and Drive lessons alike (tLessons holds both). Create and
   rename share this check. */
M.lessonNameTaken=function lessonNameTaken(name,except){
  var n=String(name||"").trim().toLowerCase();if(!n)return false;
  return M.tLessons.some(function(x){return x!==except&&
    String(x.name||"").trim().toLowerCase()===n})};
M.canRename=function canRename(l){
  return !!l&&!l.bundled&&
    l.name.toLowerCase()!==window.MEERLY_BUNDLED.name.toLowerCase()};
M.renameLesson=async function renameLesson(l,newName){
  var name=String(newName||"").trim();
  if(!M.canRename(l))return{ok:false,error:"This lesson can't be renamed."};
  if(!name)return{ok:false,error:"Name can't be empty."};
  if(name===l.name)return{ok:true};
  if(M.lessonNameTaken(name,l))
    return{ok:false,error:"A lesson with that name already exists."};
  l.name=name;
  l.nameConflict=false;
  /* orange until Push; lines keep their own saved state */
  l.unsynced=true;
  await M.saveLocal();
  return{ok:true};
};
/* Delete a whole lesson locally. Built-in never deletable.
   A synced Drive folder is deleted only on Push to Drive. */
/* Delete is immediate — no Delete/Keep confirm. Instead an
   Undo bar shows for 8 seconds; tapping it restores the line or
   lesson exactly (position, status, pending-delete tombstone). */
var undoTimer=null,undoRestore=null;
M.showUndo=function(label,restore){
  var toast=M.$("undoToast");if(!toast)return;
  M.$("undoToastText").textContent=label;
  undoRestore=restore;
  toast.classList.remove("hidden");
  clearTimeout(undoTimer);
  undoTimer=setTimeout(function(){
    toast.classList.add("hidden");undoRestore=null},8000);
};
M.$("undoToastBtn").onclick=async function(){
  var restore=undoRestore;undoRestore=null;
  clearTimeout(undoTimer);
  M.$("undoToast").classList.add("hidden");
  if(restore)await restore();
};
M.deleteLesson=async function deleteLesson(l){
  if(!l||l.bundled)return;
  if(M.stopYouTubeEditor)M.stopYouTubeEditor();
  if(window.MeerlyYouTube)window.MeerlyYouTube.stopAll();
  if(window.__studentStop)window.__studentStop();
  var i=M.tLessons.indexOf(l);
  var wasCurrent=M.current===l,wasPicked=M.picked;
  var pendingBefore=M.pendingLessonDeletes?M.pendingLessonDeletes().slice():null;
  if(i>=0)M.tLessons.splice(i,1);
  if(M.current===l)M.current=null;
  if(M.picked>=M.tLessons.length)M.picked=Math.max(0,M.tLessons.length-1);
  if(l.id&&M.pendingLessonDeletes){
    var pending=M.pendingLessonDeletes();
    if(!pending.some(function(p){return p.id===l.id}))
      pending.push({id:l.id,name:l.name});
    M.setPendingLessonDeletes(pending);
  }
  await M.saveLocal();
  M.$("teacherView").classList.remove("hidden");
  M.$("studentView").classList.add("hidden");
  M.renderTeacherLessons();
  M.showUndo("Deleted "+l.name,async function(){
    M.tLessons.splice(Math.min(i<0?M.tLessons.length:i,M.tLessons.length),0,l);
    if(pendingBefore&&M.setPendingLessonDeletes)
      M.setPendingLessonDeletes(pendingBefore);
    if(wasCurrent)M.current=l;
    M.picked=wasPicked;
    await M.saveLocal();
    M.renderTeacherLessons();
  });
};
/* Auto-name like Line 1, Line 2: next unused Lesson N,
   pre-filled and editable, never a duplicate name. */
M.nextLessonName=function nextLessonName(){
  var used={};
  M.tLessons.forEach(function(l){used[String(l.name||"").toLowerCase()]=true});
  for(var n=1;;n++)if(!used["lesson "+n])return"Lesson "+n};
M.$("newLessonBtn").onclick=function(){
  var row=M.$("newLessonRow"),open=row.hidden;
  row.hidden=!open;
  M.$("newLessonBtn").setAttribute("aria-expanded",String(open));
  if(open){
    if(!M.$("newLessonName").value.trim())
      M.$("newLessonName").value=M.nextLessonName();
    M.paintCreate();
    M.$("newLessonName").focus();M.$("newLessonName").select();
  }
};
M.newLessonType="lines";
/* Create is ready whenever the name is non-empty — including the
   auto-filled Lesson N. Defined before any type-button wiring so a
   stale cached page missing a newer button can never leave Create
   unwired or stuck disabled. */
M.paintCreate=function paintCreate(){
  var btn=M.$("createLessonBtn"),name=M.$("newLessonName"),
      msg=M.$("newLessonMsg");
  if(!btn||!name)return;
  var dup=M.lessonNameTaken&&M.lessonNameTaken(name.value);
  btn.disabled=!name.value.trim()||dup;
  if(msg)msg.textContent=dup?
    "A lesson with that name already exists.":""};
M.paintLessonType=function paintLessonType(){
  [["typeLinesBtn","lines"],["typeYoutubeBtn","youtube"],
   ["typeFullBtn","full"]].forEach(function(pair){
    var el=M.$(pair[0]);if(!el)return;
    var on=M.newLessonType===pair[1];
    el.classList.toggle("is-picked",on);
    el.setAttribute("aria-checked",String(on));
  });
  M.paintCreate();
};
[["typeLinesBtn","lines"],["typeYoutubeBtn","youtube"],
 ["typeFullBtn","full"]].forEach(function(pair){
  var el=M.$(pair[0]);if(!el)return;
  el.onclick=function(){M.newLessonType=pair[1];M.paintLessonType()};
});
M.createLesson=async function createLesson(){
  var name=M.$("newLessonName").value.trim();
  if(!name||M.lessonNameTaken(name)){M.paintCreate();return}
  var lesson=M.newLessonType==="youtube"
    ?{name:name,type:"youtube",youtubeId:"",lines:[]}
    :M.newLessonType==="full"
    ?{name:name,type:"full",lines:[]}
    :{name:name,lines:[]};
  /* Local-first + instant: Create never touches Drive (not even in
     the background) and never waits on it. Orange until Push to Drive. */
  lesson.unsynced=true;
  M.tLessons.unshift(lesson);M.picked=0;M.saveLocal();
  M.$("newLessonName").value="";M.paintCreate();M.$("newLessonRow").hidden=true;
  M.$("newLessonBtn").setAttribute("aria-expanded","false");
  if(lesson.type==="youtube")M.openYouTubeEditor(lesson);
  else if(lesson.type==="full")M.openFullEditor(lesson);
  else M.openTeacherLesson(0);
}
M.$("newLessonName").addEventListener("input",M.paintCreate);
M.$("createLessonBtn").onclick=M.createLesson;
M.paintCreate();
M.$("newLessonName").addEventListener("keydown",function(e){
  if(e.key==="Enter")M.createLesson()});

})(window.MeerlyTeacher);
