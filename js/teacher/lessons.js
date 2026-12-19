/* Teacher: lessons list + new lesson. */
(function(M){
/* ---- lessons ---- */
M.renderTeacherLessons=function renderTeacherLessons(){
  M.show("tLessonsScreen");M.paintStorage();
  var ds=M.$("tDriveStatus");if(ds)ds.textContent=M.driveStatus();
  var list=M.$("teacherLessonList");list.innerHTML="";
  M.tLessons.forEach(function(l,i){
    var b=document.createElement("button");
    b.className="lesson"+(i===M.picked?" picked":"");
    b.setAttribute("aria-label","Open "+l.name);
    b.innerHTML='<span class="lesson-main"><span class="name">'+esc(l.name)+'</span>'+M.stateIcon(M.lessonState(l))+'</span>'+CHEV;
    b.onclick=function(){M.picked=i;M.openTeacherLesson(i)};
    list.appendChild(b);
  });
}
M.$("newLessonBtn").onclick=function(){
  var row=M.$("newLessonRow"),open=row.hidden;
  row.hidden=!open;
  M.$("newLessonBtn").setAttribute("aria-expanded",String(open));
  if(open)M.$("newLessonName").focus();
};
M.newLessonType="lines";
M.paintLessonType=function paintLessonType(){
  var yt=M.newLessonType==="youtube";
  M.$("typeLinesBtn").classList.toggle("is-picked",!yt);
  M.$("typeYoutubeBtn").classList.toggle("is-picked",yt);
  M.$("typeLinesBtn").setAttribute("aria-checked",String(!yt));
  M.$("typeYoutubeBtn").setAttribute("aria-checked",String(yt));
};
M.$("typeLinesBtn").onclick=function(){M.newLessonType="lines";M.paintLessonType()};
M.$("typeYoutubeBtn").onclick=function(){M.newLessonType="youtube";M.paintLessonType()};
M.createLesson=async function createLesson(){
  var name=M.$("newLessonName").value.trim();if(!name)return;
  var lesson=M.newLessonType==="youtube"
    ?{name:name,type:"youtube",youtubeId:"",lines:[]}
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
  else M.openTeacherLesson(0);
}
M.paintCreate=function paintCreate(){M.$("createLessonBtn").disabled=!M.$("newLessonName").value.trim()}
M.$("newLessonName").addEventListener("input",M.paintCreate);
M.$("createLessonBtn").onclick=M.createLesson;
M.$("newLessonName").addEventListener("keydown",function(e){
  if(e.key==="Enter")M.createLesson()});

})(window.MeerlyTeacher);
