/* Teacher page: Drive connect + lessons list (student pages). */
(function(M){
M.folderId=function folderId(s){s=String(s||"").trim();
  var m=s.match(/folders\/([-\w]+)/)||s.match(/[?&]folder=([-\w]+)/);
  return m?m[1]:(/^[-\w]{20,}$/.test(s)?s:null)}
M.driveList=function driveList(parent){
  var q=encodeURIComponent("'"+parent+"' in parents and trashed=false");
  var u="https://www.googleapis.com/drive/v3/files?q="+q+
    "&fields=files(id,name,mimeType,size)&orderBy=name&pageSize=1000&key="+M.CFG.DRIVE_API_KEY;
  return fetch(u,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("folder");return r.json()})
    .then(function(j){return j.files||[]})}
M.parseLine=function parseLine(f){var m=f.name.match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
  return Object.assign({},f,{num:m?+m[1]:999,caption:m?m[2]:"",
    src:"https://www.googleapis.com/drive/v3/files/"+f.id+"?alt=media&key="+M.CFG.DRIVE_API_KEY})}
M.isMedia=function isMedia(f){return /audio|video/.test(f.mimeType||"")}
M.byNum=function byNum(a,b){return a.num-b.num}
M.isYouTubeFile=function isYouTubeFile(f){return /^000\s*-\s*youtube\.txt$/i.test(f.name||"")}
/* A folder with 000 - youtube.txt is a YouTube lesson: link +
   markers only, lines play from the embedded player. Its lines
   carry the Drive file id, so the student guard keeps them;
   a phone-only YouTube lesson has no id and is dropped. */
M.lessonFromFiles=async function lessonFromFiles(name,files){
  var yt=files.filter(M.isYouTubeFile)[0];
  if(yt){
    try{
      var r=await fetch("https://www.googleapis.com/drive/v3/files/"+yt.id+
        "?alt=media&key="+M.CFG.DRIVE_API_KEY,{cache:"no-store"});
      if(r.ok){
        var parsed=window.MeerlyYouTube.parseMarkers(await r.text());
        if(parsed)return{name:name,type:"youtube",youtubeId:parsed.youtubeId,
          lines:parsed.lines.map(function(l,i){
            return Object.assign({},l,{num:i+1,id:yt.id})})};
      }
    }catch(e){}
    return{name:name,lines:[]};
  }
  return{name:name,lines:files.filter(M.isMedia).map(M.parseLine).sort(M.byNum)};
}
/* Student view shows ONLY built-in lines and Drive lines (they
   carry a Drive id). Anything saved only on this phone is dropped
   here, lesson and line alike, so it can never leak into what a
   student sees. */
M.studentLessons=function studentLessons(lessons){
  return (lessons||[]).map(function(l){
    return Object.assign({},l,{lines:(l.lines||[]).filter(function(x){
      return x.bundled||x.id})});
  }).filter(function(l){return l.lines.length})};
M.connecting=false;
M.connect=async function connect(link){
  M.lastLink=link;M.connecting=true;M.paintConnect();
  M.$("connectBtn").textContent="Connecting…";
  M.$("changeFolderBtn").disabled=true;M.$("folderRetryBtn").disabled=true;
  try{
  if(!M.folderId(link)||!M.CFG.DRIVE_API_KEY){var et=document.querySelector("#folderErrorScreen .err-title");if(et)et.innerHTML=M.CFG.DRIVE_API_KEY?"Can't open<br>this folder":"Drive isn't<br>connected yet";M.show("folderErrorScreen");return}
  try{
    try{localStorage.meerlyFolder=link}catch(e){}
    var top=await M.driveList(M.folderId(link)),
        folders=top.filter(function(f){return f.mimeType.indexOf("folder")>=0}),found=[];
    if(!folders.length)
      found=[await M.lessonFromFiles("Lessons",top)];
    else{
      for(var i=0;i<folders.length;i++){var fs=await M.driveList(folders[i].id);
        found.push(await M.lessonFromFiles(folders[i].name,fs))}}
    M.lessons=M.studentLessons([M.DEFAULT_LESSON].concat(found));
    M.offline=false;
    M.renderLessons();
  }catch(e){
    if(!navigator.onLine){M.offline=true;M.lessons=[M.DEFAULT_LESSON];M.renderLessons()}
    else M.show("folderErrorScreen");
  }
  }finally{
    M.connecting=false;M.$("connectBtn").textContent="Connect";M.paintConnect();
    M.$("changeFolderBtn").disabled=false;
    M.$("folderRetryBtn").disabled=!M.lastLink;
  }
}
/* Student always sees the latest: every entry to student home
   refetches the Drive folder fresh (no-store). No cached list
   fallback: if latest can't load, built-in only. */
M.refreshLessons=function refreshLessons(){
  var link=M.lastLink||"";
  try{link=link||localStorage.meerlyFolder||""}catch(e){}
  if(link&&M.CFG.DRIVE_API_KEY&&M.folderId(link)){M.connect(link);return}
  M.lessons=[M.DEFAULT_LESSON];M.offline=false;M.renderLessons()};
M.renderLessons=function renderLessons(){
  M.lessons=M.studentLessons(M.lessons);
  M.stop();M.teacherMode=false;M.$("teacherExtras").classList.add("hidden");M.$("teacherViewBar").classList.add("hidden");
  M.show("lessonsScreen");
  M.$("offlineBanner").classList.toggle("hidden",!M.offline);
  document.querySelector("#lessonsScreen .view-switch").classList.toggle("hidden",M.offline);
  var list=M.$("lessonList");list.className=M.offline?"err-lessons":"lesson-list";list.innerHTML="";
  M.lessons.forEach(function(l,i){
    var b=document.createElement("button");
    b.className="lesson"+(i===M.picked&&!M.offline?" picked":"");
    b.innerHTML='<span class="name">'+esc(l.name)+'</span>'+(M.offline?'<span class="err-cached">On phone</span>':CHEV);
    b.onclick=function(){M.picked=i;M.openLesson(i)};
    list.appendChild(b);
  });
}
})(window.MeerlyTeacherPractice);
