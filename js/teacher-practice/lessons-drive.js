/* Teacher page: Drive connect + lessons list (student pages). */
(function(M){
if(!window.MeerlyFetchTimeout)window.MeerlyFetchTimeout=function(u,o){return fetch(u,o)};
M.folderId=function folderId(s){s=String(s||"").trim();
  var m=s.match(/folders\/([-\w]+)/)||s.match(/[?&](?:folder|id)=([-\w]+)/);
  return m?m[1]:(/^[-\w]{20,}$/.test(s)?s:null)}
M.folderLink=function folderLink(s){var id=M.folderId(s);
  return id?"https://drive.google.com/drive/folders/"+id:""}
M.driveList=function driveList(parent){
  var q=encodeURIComponent("'"+parent+"' in parents and trashed=false");
  var u="https://www.googleapis.com/drive/v3/files?q="+q+
    "&fields=files(id,name,mimeType,size)&orderBy=name&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&key="+M.CFG.DRIVE_API_KEY;
  return window.MeerlyFetchTimeout(u,{cache:"no-store"},10000).then(function(r){if(!r.ok){var e=new Error("folder");e.status=r.status;throw e}return r.json()})
    .then(function(j){return (Array.isArray(j.files)?j.files:[]).filter(function(f){return f&&f.id&&f.name})})}
M.driveMeta=function driveMeta(id){
  return window.MeerlyFetchTimeout("https://www.googleapis.com/drive/v3/files/"+id+
    "?fields=id,name,mimeType&supportsAllDrives=true&key="+M.CFG.DRIVE_API_KEY,
    {cache:"no-store"},10000).then(function(r){
      if(!r.ok){var e=new Error("folder");e.status=r.status;throw e}return r.json()})}
/* Marker files (YouTube / full-song lines) are tiny, but their
   download can fail transiently (timeout, 429/5xx, quota 403).
   Retry once, and let the caller tell a failed download apart
   from a genuinely empty/malformed marker: a failed download
   must never read as "No lessons in this folder". */
M.markerText=async function markerText(id){
  var last=null;
  for(var a=0;a<2;a++){
    try{
      var r=await window.MeerlyFetchTimeout(
        "https://www.googleapis.com/drive/v3/files/"+id+
        "?alt=media&key="+M.CFG.DRIVE_API_KEY,{cache:"no-store"},10000);
      if(r.ok)return await r.text();
      var e=new Error("marker");e.status=r.status;last=e;
      if(r.status===400||r.status===401||r.status===404)break;
    }catch(e){last=e}
  }
  throw last||new Error("marker")};
M.parseLine=function parseLine(f){var m=String(f.name||"").match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
  return Object.assign({},f,{num:m?+m[1]:999,
    caption:m&&m[2]?m[2]:String(f.name||"").replace(/\.[^.]+$/,""),
    src:"https://www.googleapis.com/drive/v3/files/"+f.id+"?alt=media&key="+M.CFG.DRIVE_API_KEY})}
M.isMedia=function isMedia(f){return /audio|video/.test(f.mimeType||"")||/\.(wav|mp3|m4a|aac|ogg|opus|flac|mp4|mov|webm)$/i.test(f.name||"")}
M.byNum=function byNum(a,b){return a.num-b.num||String(a.name||"").localeCompare(String(b.name||""))}
M.isYouTubeFile=function isYouTubeFile(f){return /\.txt$/i.test(f.name||"")&&!/^000\s*-\s*lines\.txt$/i.test(f.name||"")&&!/^captions(-devanagari)?\.txt$/i.test(f.name||"")&&!/^assignment\.txt$/i.test(f.name||"")}
/* One lesson folder -> one lesson. Captions are separate for
   every type: captions.txt (words only) wins over legacy
   embedded/filename captions; captions-devanagari.txt is the
   same order in Devanagari. Times live only in lines.txt
   (hundredths); legacy manifests (000 - lines.txt, <Lesson>.txt,
   000 - youtube.txt) still read and migrate on Push.
   Precedence, so a folder mid-migration reads as the newest
   complete lesson:
   1. lines.txt that parses as YouTube -> YouTube lesson.
   2. Numbered line wavs + full audio and/or a manifest
      -> full-song lesson playing the line
      wavs (Prahlada: 20 line wavs win over the old 5-verse
      000 - lines.txt segments; the full audio stays for
      re-splitting in the editor).
   3. Full audio + manifest, no line wavs -> full-song
      segments of the original (legacy shape).
   4. Legacy YouTube marker -> YouTube lesson.
   5. Plain numbered media -> line-by-line lesson.
   captions.txt / captions-devanagari.txt / lines.txt are
   never audio lines and never guessed as the wrong type:
   lines.txt is told apart by its content. Files produced
   offline by an aligner tool read unchanged. */
M.lessonFromFiles=async function lessonFromFiles(name,files,state){
  var markerFailed=null;
  files=(Array.isArray(files)?files:[]).filter(function(f){return f&&f.id&&f.name});
  var FS=window.MeerlyFullSong||{isFullFile:function(){return false},
    isLinesFile:function(){return false},
    isLegacyLinesFile:function(){return false}};
  var CAP=window.MeerlyCaptions||{isFile:function(){return false},
    isDevanagariFile:function(){return false},
    parse:function(){return[]},apply:function(){return[]},
    applyDevanagari:function(){return[]}};
  function first(pred){return files.filter(pred)[0]||null}
  var fullFile=first(function(f){return FS.isFullFile(f)}),
      linesFile=first(function(f){return FS.isLinesFile(f)}),
      legacyLinesFile=first(function(f){return FS.isLegacyLinesFile(f)}),
      capFile=first(function(f){return CAP.isFile(f)}),
      capDevFile=first(function(f){return CAP.isDevanagariFile(f)});
  var mediaLines=files.filter(function(f){
    return M.isMedia(f)&&!FS.isFullFile(f)}).map(M.parseLine).sort(M.byNum);
  async function textOf(file){
    if(!file)return null;
    try{return await M.markerText(file.id)}
    catch(e){markerFailed=markerFailed||e;return null}
  }
  /* Parallel: sequential marker downloads made connect time
     the SUM of every file (15+ tiny downloads, each able to
     stall) — home sat on "Connecting to Drive…". */
  var texts=await Promise.all([textOf(linesFile),
      textOf(legacyLinesFile),textOf(capFile),
      textOf(capDevFile)]),
      linesText=texts[0],legacyText=texts[1],
      capsText=texts[2],capsDevText=texts[3];
  var caps=capsText==null?null:CAP.parse(capsText),
      capsDev=capsDevText==null?null:CAP.parse(capsDevText);
  function applyCaps(lesson){
    if(caps){lesson.captionsFileId=capFile.id;
      lesson.extraCaptions=CAP.apply(lesson.lines,caps)}
    if(capsDev){lesson.captionsDevFileId=capDevFile.id;
      lesson.extraCaptionsDevanagari=
        CAP.applyDevanagari(lesson.lines,capsDev)}
    return lesson;
  }
  function fullBase(){
    return{name:name,type:"full",
      fullId:fullFile?fullFile.id:null,
      fullName:fullFile?fullFile.name:null,
      fullMime:fullFile?fullFile.mimeType:null,
      fullSize:fullFile?(+fullFile.size||0):0,
      linesFileId:linesFile?linesFile.id:null,
      legacyLinesFileId:legacyLinesFile?legacyLinesFile.id:null};
  }
  /* 1 · lines.txt as a YouTube manifest */
  var ytParsed=linesText&&window.MeerlyYouTube?
    window.MeerlyYouTube.parseMarkers(linesText):null;
  if(ytParsed){
    return applyCaps({name:name,type:"youtube",
      youtubeId:ytParsed.youtubeId,
      linesFileId:linesFile.id,
      lines:ytParsed.lines.map(function(l,i){
        return Object.assign({},l,{num:i+1,id:linesFile.id,
          ytDrive:true})})});
  }
  var fullParsed=(linesText&&FS.parseManifest?
      FS.parseManifest(linesText):null)||
    (legacyText&&FS.parseManifest?FS.parseManifest(legacyText):null);
  /* 2 · line wavs win: students play the tight clips */
  if(mediaLines.length&&(fullFile||fullParsed)){
    var wavLesson=fullBase();
    wavLesson.fullDur=fullParsed?fullParsed.lines.reduce(
      function(a,x){return Math.max(a,x.fsEnd)},0):0;
    wavLesson.lines=mediaLines.map(function(l,i){
      var t=fullParsed&&fullParsed.lines[i];
      return Object.assign({},l,{num:i+1,segment:false,
        fsStart:t?t.fsStart:undefined,fsEnd:t?t.fsEnd:undefined,
        dur:t?t.dur:(l.dur||0),fsDrive:true,
        caption:(t&&t.caption)||l.caption});
    });
    return applyCaps(wavLesson);
  }
  /* 3 · legacy full-song segments of the original */
  if(fullFile&&fullParsed){
    var src="https://www.googleapis.com/drive/v3/files/"+fullFile.id+
      "?alt=media&key="+M.CFG.DRIVE_API_KEY;
    var segLesson=fullBase();
    segLesson.fullDur=fullParsed.lines.reduce(function(a,x){
      return Math.max(a,x.fsEnd)},0);
    segLesson.lines=fullParsed.lines.map(function(x,i){
      return{num:i+1,caption:x.caption,fsStart:x.fsStart,
        fsEnd:x.fsEnd,dur:x.dur,id:fullFile.id,src:src,
        mimeType:fullFile.mimeType,size:0,fsDrive:true,
        segment:true}});
    return applyCaps(segLesson);
  }
  /* 4 · legacy YouTube marker (<Lesson>.txt / 000 - youtube.txt
     / any .txt whose content parses as one) */
  var yts=window.MeerlyYouTube?
    window.MeerlyYouTube.markerCandidates(files,name).filter(
      function(f){return !linesFile||f.id!==linesFile.id}):[];
  for(var yi=0;yi<yts.length;yi++){
    var yt=yts[yi],ytText=await textOf(yt);
    if(ytText==null)continue;
    var parsed=window.MeerlyYouTube.parseMarkers(ytText);
    if(parsed)return applyCaps({name:name,type:"youtube",
      youtubeId:parsed.youtubeId,ytFileId:yt.id,
      ytFileName:yt.name,
      lines:parsed.lines.map(function(l,i){
        return Object.assign({},l,{num:i+1,id:yt.id,
          ytDrive:true})})});
  }
  /* 5 · plain media lines (a lone full file is not a line) */
  var media={name:name,lines:mediaLines};
  applyCaps(media);
  /* Nothing usable AND a download failed: that is a load
     failure (Retry), not an empty folder. A file that
     downloaded but did not parse stays tolerant/no-lessons. */
  if(!media.lines.length&&markerFailed&&state){
    state.failed=true;
    if(markerFailed.status&&!state.failedStatus)
      state.failedStatus=markerFailed.status;}
  return media;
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
/* Teacher test mode (teacher link only; hooks absent = off):
   while it is on, the student view also shows the lessons on
   this phone, as a student would practice them. The local copy
   wins over a same-named Drive/built-in lesson, so lines just
   recorded — including into Hare Rama — are in the preview.
   Copies only: practice never edits the teacher's lessons. */
M.testModeOn=function testModeOn(){
  return !!(window.__meerlyTestMode&&window.__meerlyTestMode())};
M.localLessonCopy=function localLessonCopy(l){
  var lines=(l.lines||[]).map(function(x,i){
    var src=x.src||null;
    if(!src&&x.id&&l.type!=="youtube"&&M.CFG.DRIVE_API_KEY)
      src="https://www.googleapis.com/drive/v3/files/"+x.id+
        "?alt=media&key="+M.CFG.DRIVE_API_KEY;
    return{num:i+1,caption:x.caption||"",
      captionDevanagari:x.captionDevanagari||"",src:src,
      mimeType:x.mimeType||"",dur:x.dur||0,bundled:!!x.bundled,
      id:x.id||null,name:x.name||"",size:x.size||0,
      ytStart:x.ytStart,ytEnd:x.ytEnd,ytDrive:!!x.ytDrive,
      fsStart:x.fsStart,fsEnd:x.fsEnd,fsDrive:!!x.fsDrive,
      segment:x.segment};
  }).filter(function(x){
    return l.type==="youtube"?(x.ytEnd!=null&&x.ytEnd>x.ytStart):!!x.src});
  if(!lines.length)return null;
  if(l.type==="youtube"&&!l.youtubeId)return null;
  return{name:l.name,type:l.type||null,
    youtubeId:l.youtubeId||null,lines:lines,
    extraCaptions:l.extraCaptions||[],
    extraCaptionsDevanagari:l.extraCaptionsDevanagari||[]};
};
M.withLocalLessons=function withLocalLessons(lessons){
  var out=M.studentLessons(lessons);
  if(!M.testModeOn()||!window.__meerlyLocalLessons)return out;
  (window.__meerlyLocalLessons()||[]).forEach(function(l){
    var copy=M.localLessonCopy(l);if(!copy)return;
    var at=-1;
    out.forEach(function(o,i){
      if(at<0&&o.name.toLowerCase()===copy.name.toLowerCase())at=i});
    if(at>=0)out[at]=copy;else out.push(copy);
  });
  return out;
};
M.paintTestModeBar=function paintTestModeBar(){
  var on=M.testModeOn()&&!M.teacherMode;
  ["testModeBar","testModePracticeBar"].forEach(function(id){
    var el=M.$(id);if(el)el.classList.toggle("hidden",!on)});
};
M.connecting=false;

/* Current lesson(s) (assignment.txt in the root of the
   connected folder — the Meerly Lessons folder itself, or
   that folder one level down when its parent was connected):
   read-only here, same for everyone, one entry per
   name/range pair in the file, in file order. Missing file,
   or no entry resolving to a lesson on home = no section,
   home unchanged; an invalid entry is skipped, valid ones
   still show; a range reaching past the lesson's end
   clamps. A failed download is also just no section — it
   never breaks home. M.assignment mirrors the first entry. */
M.assignments=[];M.assignment=null;M.assignmentFolderId=null;
M.setAssignments=function setAssignments(list){
  M.assignments=Array.isArray(list)?list:(list?[list]:[]);
  M.assignment=M.assignments[0]||null};
M.readAssignment=async function readAssignment(top){
  try{
    var A=window.MeerlyAssignment;if(!A)return null;
    var file=A.findFile(top);
    if(!file){
      var root=(Array.isArray(top)?top:[]).filter(function(f){
        return f&&f.id&&/folder/.test(f.mimeType||"")&&
          String(f.name||"").trim().toLowerCase()==="meerly lessons"})[0];
      if(root)file=A.findFile(await M.driveList(root.id));
    }
    if(!file)return null;
    return A.parseAll(await M.markerText(file.id));
  }catch(e){return null}};
M.currentLessonCard=function currentLessonCard(list){
  var A=window.MeerlyAssignment;
  var resolved=A?A.resolveAll(
    M.assignments&&M.assignments.length?M.assignments:M.assignment,
    M.lessons):[];
  if(!resolved.length||!list)return;
  var card=document.createElement("div");
  card.className="current-lesson";
  card.innerHTML='<div class="current-eyebrow">'+
    (resolved.length>1?"Current lessons":"Current lesson")+'</div>';
  resolved.forEach(function(r){
    var snippet=A.snippet(r.lesson,r.start);
    var row=document.createElement("div");
    row.className="current-row";
    row.innerHTML='<div class="current-name">'+esc(r.lesson.name)+
      ' <span class="current-range">\u00b7 '+
      esc(A.label(r.start,r.end))+'</span></div>'+
      (snippet?'<div class="current-snippet">'+esc(snippet)+'</div>':'')+
      '<button class="current-practice" type="button">Practice</button>';
    row.querySelector(".current-practice").onclick=function(){
      M.picked=r.index;M.openLesson(r.index,false,null,{start:r.start,end:r.end})};
    card.appendChild(row);
  });
  list.appendChild(card);
};
/* Lessons may sit one level deeper than expected (connected
   folder -> Meerly Lessons -> lesson -> lines), and media may
   sit beside subfolders: collect both. A subfolder that
   cannot be read is unreadable, not empty. */
M.collectLessons=async function collectLessons(files,depth,state,onFolder){
  var found=[],lesson={lines:[]};
  try{lesson=await M.lessonFromFiles("Lessons",files,state)}catch(e){state.failed=true;if(e&&e.status&&!state.failedStatus)state.failedStatus=e.status}
  if(lesson.lines.length)found.push(lesson);
  if(depth>=2)return found;
  var folders=(Array.isArray(files)?files:[]).filter(function(f){return f&&f.id&&/folder/.test(f.mimeType||"")});
  /* Folders in parallel (order preserved): one slow/broken
     lesson folder must not block every other lesson. */
  var perFolder=await Promise.all(folders.map(async function(folder,fi){
    try{
      var sub=await M.driveList(folder.id),
          got=await M.collectLessons(sub,depth+1,state);
      got.forEach(function(l){
        if(l.name==="Lessons")l.name=folder.name});
      /* Progressive paint: each finished folder renders at
         once instead of waiting for the slowest lesson. */
      if(onFolder&&depth===0)try{onFolder(fi,got)}catch(e){}
      return got;
    }catch(e){state.failed=true;
      if(e&&e.status&&!state.failedStatus)state.failedStatus=e.status;
      return[]}
  }));
  perFolder.forEach(function(got){
    got.forEach(function(l){found.push(l)})});
  return found;
};
M.driveConnected=false;M.driveMsg="";M.driveState="";
M.driveFolderName="";M.driveLessonCount=null;
/* Only the folder name is restored from cache. A cached
   empty/no-lessons/error state is stale the moment the app
   reopens and must not paint as current truth before the
   fresh background read finishes. */
try{var _fi=JSON.parse(localStorage.meerlyFolderInfo||"null");
  if(_fi)M.driveFolderName=_fi.name||""}catch(e){}
M.folderDetailText=function folderDetailText(){
  if(M.connecting)return"Connecting to Drive\u2026";
  if(M.driveState==="empty")return"This folder is empty";
  if(M.driveState==="no-lessons")return"No lessons in this folder";
  if(M.driveState==="unreadable")
    return"Can't read this folder.";
  if(M.driveState==="network")return"Couldn't connect to Drive";
  if(M.driveLessonCount!=null&&M.driveConnected)
    return M.driveLessonCount+(M.driveLessonCount===1?" lesson":" lessons")+" found";
  return""};
M.paintFolderCard=function paintFolderCard(){
  var n=M.$("folderNameText"),d=M.$("folderDetail");
  if(n)n.textContent=M.driveFolderName||"No folder connected";
  if(d)d.textContent=M.folderDetailText();
  var pill=M.$("connectedPill");
  if(pill)pill.style.display=M.driveConnected?"":"none";};
M.paintDriveHome=function paintDriveHome(){
  var saved="";try{saved=localStorage.meerlyFolder||M.lastLink||""}catch(e){}
  var btn=M.$("connectDriveBtn"),msg=M.$("driveMsg");
  if(btn)btn.classList.toggle("hidden",!!(saved||M.driveConnected||M.connecting));
  if(msg){msg.textContent=M.connecting?"Connecting to Drive…":(M.driveMsg||"");
    msg.classList.toggle("hidden",!(M.connecting||M.driveMsg))}
  var act=M.$("driveActions");
  if(act)act.classList.toggle("hidden",!(M.connecting||M.driveMsg));
  var retry=M.$("driveRetryBtn");
  if(retry){retry.disabled=!!M.connecting;
    retry.textContent=M.connecting?"Connecting\u2026":"Retry"}
  if(M.paintFolderCard)M.paintFolderCard();
};
/* Exact home sequence: built-in Hare Rama paints instantly,
   "Connecting to Drive…" shows under Lessons while the folder
   is read in the background, then Drive lessons appear and
   the progress line disappears. Failure keeps Hare Rama with
   one short line + Retry; empty is its own short line. */
M.homeVisible=function homeVisible(){
  var el=M.$("lessonsScreen"),sign=M.$("tSigninScreen");
  return !!el&&!el.classList.contains("hidden")&&
    (!sign||sign.classList.contains("hidden"))};
M.connect=async function connect(link,origin){
  if(M.connecting)return;
  var startedAt=Date.now();
  M.lastLink=link;
  if(origin&&M.setBackLabel){M.errOrigin=origin;M.setBackLabel("errBack",origin)}
  var explicit=!!origin&&origin!=="lessonsScreen";
  if(!M.folderId(link)||!M.CFG.DRIVE_API_KEY){
    if(explicit){var et=document.querySelector("#folderErrorScreen .err-title");
      if(et)et.innerHTML=M.CFG.DRIVE_API_KEY?"Can't open<br>this folder":"Drive isn't<br>connected yet";
      M.show("folderErrorScreen");return}
    M.setAssignments([]);M.assignmentFolderId=null;
    M.driveConnected=false;M.driveState="unreadable";
    M.driveMsg="Can't read this folder";
    if(!M.lessons.length)M.lessons=[M.DEFAULT_LESSON];
    M.renderLessons();return}
  var gen=(M._connectGen=(M._connectGen||0)+1);
  if(M.folderId(link)!==M.assignmentFolderId)M.setAssignments([]);
  M.connecting=true;M.driveMsg="";
  if(M.paintConnect)M.paintConnect();
  if(M.$("connectBtn"))M.$("connectBtn").textContent="Connecting…";
  if(M.$("changeFolderBtn"))M.$("changeFolderBtn").disabled=true;
  if(M.refreshButtons)M.refreshButtons();
  /* instant home first — never wait on Drive to paint */
  if(M.homeVisible()){
    if(!M.lessons.length)M.lessons=[M.DEFAULT_LESSON];
    M.renderLessons();}
  try{
    var fid=M.folderId(link);
    /* Overall deadline: whatever stalls underneath (a marker
       body, a folder list, the assignment read), Connecting
       ends in the plain couldn't-connect + Retry state —
       never an infinite spinner (Dec 21 screenshot). */
    var work=(async function(){
      var meta=await M.driveMeta(fid).catch(function(e){
            if(e&&e.status)throw e;return null}),
          top=await M.driveList(fid),state={failed:false},
          assignmentP=M.readAssignment(top),
          slots=[],partial=[];
      assignmentP.then(function(a){
        if(a&&gen===M._connectGen){M.setAssignments(a);
          if(M.homeVisible())M.renderLessons()}});
      var found=await M.collectLessons(top,0,state,
        function(fi,got){
          if(gen!==M._connectGen)return;
          slots[fi]=got;partial=[];
          slots.forEach(function(g){if(g)g.forEach(function(l){
            partial.push(l)})});
          M.lessons=M.studentLessons(
            [M.DEFAULT_LESSON].concat(partial));
          if(M.homeVisible())M.renderLessons();
        });
      var assignment=await assignmentP;
      return{meta:meta,top:top,state:state,found:found,
        assignment:assignment};
    })();
    var got=await Promise.race([work,
      new Promise(function(_,rej){setTimeout(function(){
        rej(new Error("timeout"))},
        M.connectDeadlineMs==null?25000:M.connectDeadlineMs)})]);
    var meta=got.meta,top=got.top,state=got.state,found=got.found;
    if(gen!==M._connectGen)return; /* disconnected meanwhile */
    if(meta&&meta.name)M.driveFolderName=meta.name;
    if(!found.length&&state.failed){
      var fe=new Error("folder");
      if(state.failedStatus)fe.status=state.failedStatus;throw fe}
    M.setAssignments(got.assignment);M.assignmentFolderId=fid;
    try{localStorage.meerlyFolder=link}catch(e){}
    M.driveConnected=true;M.driveLessonCount=found.length;
    M.driveState=found.length?"connected":(top.length?"no-lessons":"empty");
    M.lessons=M.studentLessons([M.DEFAULT_LESSON].concat(found));
    M.driveMsg=found.length?(state.failed?
      "Some lessons couldn't load":""):(top.length?
      "No lessons in this folder":"This folder is empty");
    M.offline=false;
  }catch(e){
    if(gen!==M._connectGen)return;
    M.setAssignments([]);M.assignmentFolderId=null;
    M.driveConnected=false;M.driveLessonCount=null;
    if(e&&e.status){M.driveState="unreadable";
      M.driveMsg="Can't read this folder";M.offline=false}
    else{M.driveState="network";M.offline=!navigator.onLine;
      M.driveMsg="Couldn't connect to Drive"}
    M.lessons=[M.DEFAULT_LESSON];
  }finally{
    /* hold the Connecting indicator long enough to be seen,
       so Retry never looks like a dead tap */
    var wait=(M.minConnectMs==null?650:M.minConnectMs)-(Date.now()-startedAt);
    if(wait>0)await new Promise(function(r){setTimeout(r,wait)});
    if(gen!==M._connectGen)return;
    try{localStorage.meerlyFolderInfo=JSON.stringify(
      {name:M.driveFolderName,count:M.driveLessonCount,
       state:M.driveState})}catch(e){}
    M.connecting=false;
    if(M.$("connectBtn"))M.$("connectBtn").textContent="Connect";
    if(M.$("changeFolderBtn"))M.$("changeFolderBtn").disabled=false;
    if(M.$("folderRetryBtn"))M.$("folderRetryBtn").disabled=!M.lastLink;
    if(M.paintConnect)M.paintConnect();
    if(M.refreshButtons)M.refreshButtons();
  }
  /* lessons replace the progress line; don't yank a screen
     the user moved to while Drive was loading */
  if(gen!==M._connectGen)return;
  if(M.homeVisible()||explicit)M.renderLessons();else M.paintDriveHome();
}
/* Entry to student home: paint what we have instantly, then
   refetch the Drive folder fresh in the background. */
M.refreshLessons=function refreshLessons(){
  var link=M.lastLink||"";
  try{link=link||localStorage.meerlyFolder||""}catch(e){}
  if(!M.lessons.length)M.lessons=[M.DEFAULT_LESSON];
  M.renderLessons();
  if(link&&M.CFG.DRIVE_API_KEY&&M.folderId(link))M.connect(link,"lessonsScreen")};
M.renderLessons=function renderLessons(){
  M.lessons=M.withLocalLessons(M.lessons);
  M.stop();M.teacherMode=false;M.$("teacherExtras").classList.add("hidden");M.$("teacherViewBar").classList.add("hidden");M.$("practiceStudentBtn").classList.add("hidden");
  M.paintTestModeBar();
  M.show("lessonsScreen");
  M.$("offlineBanner").classList.toggle("hidden",!M.offline);M.paintDriveHome();
  document.querySelector("#lessonsScreen .view-switch").classList.toggle("hidden",M.offline);
  var list=M.$("lessonList");list.className=M.offline?"err-lessons":"lesson-list";list.innerHTML="";M.currentLessonCard(list);
  M.lessons.forEach(function(l,i){
    var b=document.createElement("button");
    b.className="lesson"+(i===M.picked&&!M.offline?" picked":"");
    b.innerHTML='<span class="name">'+esc(l.name)+'</span>'+(M.offline?'<span class="err-cached">On phone</span>':CHEV);
    b.onclick=function(){M.picked=i;M.openLesson(i)};
    list.appendChild(b);
  });
}
})(window.MeerlyTeacherPractice);
