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
      sv.className="save-drive-btn";sv.type="button";sv.textContent="Save to Drive";
      sv.disabled=!M.token||M.savingToDrive;
      sv.title=M.token?"Save this lesson to Drive":"Sign in to save to Drive";
      sv.onclick=async function(){
        sv.disabled=true;sv.textContent="Saving…";
        try{await M.saveLessonToDrive(l)}catch(e){
          var ds=M.$("tDriveStatus");if(ds)ds.textContent="Couldn't save to Drive. Try again.";}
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
}
/* Delete a whole lesson (incl. unsaved / phone-only YouTube).
   Built-in lesson is never deletable. Drive folder is deleted
   too when signed in; phone copy always goes. */
M.deleteLesson=async function deleteLesson(l){
  if(!l||l.bundled)return;
  if(M.stopYouTubeEditor)M.stopYouTubeEditor();
  if(window.MeerlyYouTube)window.MeerlyYouTube.stopAll();
  if(window.__studentStop)window.__studentStop();
  var i=M.tLessons.indexOf(l);
  if(i>=0)M.tLessons.splice(i,1);
  if(M.current===l)M.current=null;
  if(M.picked>=M.tLessons.length)M.picked=Math.max(0,M.tLessons.length-1);
  if(l.id&&M.token){try{await M.api("files/"+l.id,{method:"DELETE"})}catch(e){}}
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
M.paintLessonType=function paintLessonType(){
  [["typeLinesBtn","lines"],["typeYoutubeBtn","youtube"],
   ["typeFullBtn","full"]].forEach(function(pair){
    var on=M.newLessonType===pair[1];
    M.$(pair[0]).classList.toggle("is-picked",on);
    M.$(pair[0]).setAttribute("aria-checked",String(on));
  });
};
M.$("typeLinesBtn").onclick=function(){M.newLessonType="lines";M.paintLessonType()};
M.$("typeYoutubeBtn").onclick=function(){M.newLessonType="youtube";M.paintLessonType()};
M.$("typeFullBtn").onclick=function(){M.newLessonType="full";M.paintLessonType()};
M.createLesson=async function createLesson(){
  var name=M.$("newLessonName").value.trim();if(!name)return;
  var lesson=M.newLessonType==="youtube"
    ?{name:name,type:"youtube",youtubeId:"",lines:[]}
    :M.newLessonType==="full"
    ?{name:name,type:"full",lines:[]}
    :{name:name,lines:[]};
  if(M.token){
    try{if(!M.rootId)await M.loadDriveLessons();
      var f=await M.createFolder(name,M.rootId);lesson.id=f.id;
    }catch(e){/* keep it on this phone for the session */}
  }
  M.tLessons.unshift(lesson);M.picked=0;M.saveLocal();
  M.$("newLessonName").value="";M.paintCreate();M.$("newLessonRow").hidden=true;
  M.$("newLessonBtn").setAttribute("aria-expanded","false");
  if(lesson.type==="youtube")M.openYouTubeEditor(lesson);
  else if(lesson.type==="full")M.openFullEditor(lesson);
  else M.openTeacherLesson(0);
}
M.paintCreate=function paintCreate(){M.$("createLessonBtn").disabled=!M.$("newLessonName").value.trim()}
M.$("newLessonName").addEventListener("input",M.paintCreate);
M.$("createLessonBtn").onclick=M.createLesson;
M.$("newLessonName").addEventListener("keydown",function(e){
  if(e.key==="Enter")M.createLesson()});

})(window.MeerlyTeacher);
