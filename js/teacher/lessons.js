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
          var ds=M.$("tDriveStatus");if(ds)ds.textContent="Couldn't push to Drive. Try again.";}
        M.renderTeacherLessons();
      };
      row.appendChild(sv);
    }
    if(!l.bundled){
      var del=document.createElement("button");
      del.className="lesson-delete-btn";del.type="button";
      del.setAttribute("aria-label","Delete "+l.name);
      del.textContent="🗑";
      var confirm=document.createElement("div");
      confirm.className="delete-inline";confirm.hidden=true;
      confirm.innerHTML='<span class="di-q">Delete '+esc(l.name)+'?</span>'+
        '<button class="di-delete" type="button">Delete</button>'+
        '<button class="di-cancel" type="button">Keep</button>';
      del.onclick=function(){confirm.hidden=false};
      confirm.querySelector(".di-cancel").onclick=function(){confirm.hidden=true};
      confirm.querySelector(".di-delete").onclick=function(){M.deleteLesson(l)};
      row.appendChild(del);row.appendChild(confirm);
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
/* Delete a whole lesson locally. Built-in never deletable.
   A synced Drive folder is deleted only on Push to Drive. */
M.deleteLesson=async function deleteLesson(l){
  if(!l||l.bundled)return;
  if(M.stopYouTubeEditor)M.stopYouTubeEditor();
  if(window.MeerlyYouTube)window.MeerlyYouTube.stopAll();
  if(window.__studentStop)window.__studentStop();
  var i=M.tLessons.indexOf(l);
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
  var btn=M.$("createLessonBtn"),name=M.$("newLessonName");
  if(btn&&name)btn.disabled=!name.value.trim()};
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
  var name=M.$("newLessonName").value.trim();if(!name)return;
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
