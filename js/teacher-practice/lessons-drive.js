/* Teacher page: Drive connect + lessons list (student pages). */
(function(M){
if(!window.MeerlyFetchTimeout)window.MeerlyFetchTimeout=function(u,o){return fetch(u,o)};
if(!window.MeerlyDriveLimited)window.MeerlyDriveLimited=function(fn){return fn()};
if(!window.MeerlyDriveDelay)window.MeerlyDriveDelay=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
M.folderId=function folderId(s){s=String(s||"").trim();
  var m=s.match(/folders\/([-\w]+)/)||s.match(/[?&](?:folder|id)=([-\w]+)/);
  return m?m[1]:(/^[-\w]{20,}$/.test(s)?s:null)}
M.folderLink=function folderLink(s){var id=M.folderId(s);
  return id?"https://drive.google.com/drive/folders/"+id:""}
/* One Drive read: bounded concurrency + retry with backoff
   on throttle/transient failures (403 quota, 429, 5xx,
   network). A 403 that is really permission fails fast.
   Body is read inside the gate so the deadline covers it. */
M.driveFetch=async function driveFetch(url,opts){
  /* One read's whole retry budget fits the 25s connect
     deadline: 4 attempts x 5s + 0.5/1.2/2.5s backoff.
     A superseded connect (Retry/Settings/reopen while an
     earlier read still queues in the gate) cancels before
     its next attempt instead of piling stale work ahead of
     the live connect — that queue starved every retry. */
  var delays=[500,1200,2500],last=null,
      attempts=(opts&&opts.attempts)||4,gen=M._connectGen;
  function cancelled(){
    return gen!=null&&M._connectGen!==gen}
  for(var a=0;a<attempts;a++){
    if(cancelled()){var ce=new Error("cancelled");
      ce.cancelled=true;throw ce}
    try{
      var out=await window.MeerlyDriveLimited(async function(){
        if(cancelled()){var e3=new Error("cancelled");
          e3.cancelled=true;throw e3}
        var r=await window.MeerlyFetchTimeout(url,
          {cache:"no-store"},5000);
        return{ok:r.ok,status:r.status,text:await r.text()}});
      if(out.ok)return out.text;
      var e=new Error("drive");e.status=out.status;last=e;
      var retryable=out.status===429||out.status>=500||
        (out.status===403&&/rate|quota|limit/i.test(out.text));
      if(!retryable)break;
    }catch(e2){if(e2&&e2.cancelled)throw e2;last=e2}
    if(a<attempts-1)await window.MeerlyDriveDelay(
      M.driveRetryDelays?M.driveRetryDelays[a]:delays[a]);
  }
  throw last||new Error("drive")};
M.driveList=async function driveList(parent){
  var q=encodeURIComponent("'"+parent+"' in parents and trashed=false");
  var u="https://www.googleapis.com/drive/v3/files?q="+q+
    "&fields=files(id,name,mimeType,size)&orderBy=name&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&key="+M.CFG.DRIVE_API_KEY;
  var j=JSON.parse(await M.driveFetch(u));
  return (Array.isArray(j.files)?j.files:[]).filter(
    function(f){return f&&f.id&&f.name})};
M.driveMeta=async function driveMeta(id){
  return JSON.parse(await M.driveFetch(
    "https://www.googleapis.com/drive/v3/files/"+id+
    "?fields=id,name,mimeType&supportsAllDrives=true&key="+
    M.CFG.DRIVE_API_KEY))};
/* Marker/caption text: retry/backoff lives in driveFetch;
   a failed download must never read as an empty lesson. */
M.markerText=function markerText(id,opts){
  return M.driveFetch("https://www.googleapis.com/drive/v3/files/"+
    id+"?alt=media&key="+M.CFG.DRIVE_API_KEY,opts)};
M.parseLine=function parseLine(f){var m=String(f.name||"").match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
  return Object.assign({},f,{num:m?+m[1]:999,
    caption:m&&m[2]?m[2]:String(f.name||"").replace(/\.[^.]+$/,""),
    src:"https://www.googleapis.com/drive/v3/files/"+f.id+"?alt=media&key="+M.CFG.DRIVE_API_KEY})}
M.isMedia=function isMedia(f){return /audio|video/.test(f.mimeType||"")||/\.(wav|mp3|m4a|aac|ogg|opus|flac|mp4|mov|webm)$/i.test(f.name||"")}
M.byNum=function byNum(a,b){return a.num-b.num||String(a.name||"").localeCompare(String(b.name||""))}
M.isYouTubeFile=function isYouTubeFile(f){return /\.txt$/i.test(f.name||"")&&!/^000\s*-\s*lines\.txt$/i.test(f.name||"")&&!/^captions(-devanagari)?\.txt$/i.test(f.name||"")&&!/^assignment\.txt$/i.test(f.name||"")}
/* One lesson folder -> one lesson, canonical format only
   (Dec 21 cleanup): captions.txt (words), optional
   captions-devanagari.txt, lines.txt (times only) for
   full-song/YouTube, numbered line wavs. No old-format manifest
   or filename-caption reading — old folders are cleaned up
   once in Drive instead of supported forever in code.
   Precedence: lines.txt YouTube -> line wavs + full/lines
   (Prahlada) -> full-song segments (Kunti) -> plain media. */
M.lessonFromFiles=async function lessonFromFiles(name,files,state){
  var markerFailed=null;
  files=(Array.isArray(files)?files:[]).filter(function(f){return f&&f.id&&f.name});
  var FS=window.MeerlyFullSong||{isFullFile:function(){return false},
    isLinesFile:function(){return false},
    };
  var CAP=window.MeerlyCaptions||{isFile:function(){return false},
    isDevanagariFile:function(){return false},
    parse:function(){return[]},apply:function(){return[]},
    applyDevanagari:function(){return[]}};
  function first(pred){return files.filter(pred)[0]||null}
  var fullFile=first(function(f){return FS.isFullFile(f)}),
      linesFile=first(function(f){return FS.isLinesFile(f)}),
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
      textOf(capFile),textOf(capDevFile)]),
      linesText=texts[0],capsText=texts[1],
      capsDevText=texts[2];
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
      };
  }
  /* 1 · lines.txt as a YouTube manifest */
  var ytParsed=linesText&&window.MeerlyYouTube?
    window.MeerlyYouTube.parseMarkers(linesText):null;
  if(ytParsed){
    return applyCaps({name:name,type:"youtube",
      youtubeId:ytParsed.youtubeId,
      linesFileId:linesFile.id,
      lines:ytParsed.lines.map(function(l,i){
        return Object.assign({},l,{num:i+1,caption:"",id:linesFile.id,
          ytDrive:true})})});
  }
  var fullParsed=linesText&&FS.parseManifest?
      FS.parseManifest(linesText):null;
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
        caption:""});
    });
    return applyCaps(wavLesson);
  }
  /* 3 · full-song segments of the original */
  if(fullFile&&fullParsed){
    var src="https://www.googleapis.com/drive/v3/files/"+fullFile.id+
      "?alt=media&key="+M.CFG.DRIVE_API_KEY;
    var segLesson=fullBase();
    segLesson.fullDur=fullParsed.lines.reduce(function(a,x){
      return Math.max(a,x.fsEnd)},0);
    segLesson.lines=fullParsed.lines.map(function(x,i){
      return{num:i+1,caption:"",fsStart:x.fsStart,
        fsEnd:x.fsEnd,dur:x.dur,id:fullFile.id,src:src,
        mimeType:fullFile.mimeType,size:0,fsDrive:true,
        segment:true}});
    return applyCaps(segLesson);
  }
  /* 4 · plain media lines (a lone full file is not a line) */
  var media={name:name,lines:mediaLines};
  applyCaps(media);
  /* Nothing usable AND a download failed: that is a load
     failure (Retry), not an empty folder. A file that
     downloaded but did not parse stays tolerant/no-lessons. */
  if(!media.lines.length&&markerFailed&&state){
    state.failed=true;
    state.failedLessons=state.failedLessons||[];
    if(name&&name!=="Lessons"&&!state.failedLessons.some(
        function(x){return x.name===name}))
      state.failedLessons.push({name:name,
        status:markerFailed.status||null});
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
M.collectLessons=async function collectLessons(files,depth,state,onFolder,nameOverride){
  var found=[],lesson={lines:[]};
  try{lesson=await M.lessonFromFiles(nameOverride||"Lessons",files,state)}catch(e){state.failed=true;if(e&&e.status&&!state.failedStatus)state.failedStatus=e.status}
  if(lesson.lines.length)found.push(lesson);
  if(depth>=2)return found;
  var folders=(Array.isArray(files)?files:[]).filter(function(f){return f&&f.id&&/folder/.test(f.mimeType||"")});
  /* Folders in parallel (order preserved): one slow/broken
     lesson folder must not block every other lesson. */
  var perFolder=await Promise.all(folders.map(async function(folder,fi){
    var subState={failed:false,failedLessons:[]};
    try{
      var sub=await M.driveList(folder.id),
          got=await M.collectLessons(sub,depth+1,subState,null,folder.name);
      got.forEach(function(l){
        if(l.name==="Lessons")l.name=folder.name});
      /* Progressive paint: each finished folder renders at
         once instead of waiting for the slowest lesson. */
      if(subState.failed){state.failed=true;
        state.failedLessons=(state.failedLessons||[]).concat(
          subState.failedLessons||[]);
        if(subState.failedStatus&&!state.failedStatus)
          state.failedStatus=subState.failedStatus}
      if(onFolder&&depth===0)try{onFolder(fi,got)}catch(e){}
      return got;
    }catch(e){state.failed=true;
      state.failedLessons=state.failedLessons||[];
      state.failedLessons.push({name:folder.name,
        status:(e&&e.status)||null});
      if(e&&e.status&&!state.failedStatus)state.failedStatus=e.status;
      if(onFolder&&depth===0)try{onFolder(fi,[],e)}catch(e2){}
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
M.connect=function connect(link,origin){
  /* One connect at a time: a Settings/Retry tap while a
     connect is already running joins it instead of silently
     doing nothing or queueing a second full read behind it. */
  if(M.connecting&&M._connectPromise)return M._connectPromise;
  M._connectPromise=M._connectOnce(link,origin);
  return M._connectPromise;
};
M._connectOnce=async function _connectOnce(link,origin){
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
  /* Progress is kept outside the work promise: whatever has
     loaded when the deadline hits is a partial success that
     stays on screen, never a whole-connect failure. */
  var progress={meta:null,top:null,state:{failed:false,failedLessons:[]},
    slots:[],done:{},partial:[],assignment:null,assignmentDone:false};
  function applyGot(got,partial){
    if(gen!==M._connectGen)return;
    var top=got.top,state=got.state,found=got.found;
    if(got.meta&&got.meta.name)M.driveFolderName=got.meta.name;
    if(got.assignmentDone||got.assignment){
      M.setAssignments(got.assignment);M.assignmentFolderId=M.folderId(link)}
    try{localStorage.meerlyFolder=link}catch(e){}
    M.driveConnected=true;M.driveLessonCount=found.length;
    M.driveState=found.length||partial?"connected":
      (top.length?"no-lessons":"empty");
    M.lessons=M.studentLessons([M.DEFAULT_LESSON].concat(found));
    var failedNames=[];(state.failedLessons||[]).forEach(
      function(x){if(x&&x.name&&failedNames.indexOf(x.name)<0)
        failedNames.push(x.name)});
    M.failedLessons=failedNames;
    M.driveMsg=found.length||partial?(state.failed?
      (failedNames.length?"Couldn't load: "+
        failedNames.join(", "):
        "Some lessons couldn't load"):""):(top.length?
      "No lessons in this folder":"This folder is empty");
    M.offline=false;
  }
  try{
    var fid=M.folderId(link);
    var work=(async function(){
      /* Folder name is decoration: read it beside the list,
         never ahead of it, and never let it fail the connect. */
      var metaP=M.driveMeta(fid).then(function(m){
            progress.meta=m;return m},
          function(e){progress.metaError=e;return null}),
          top=await M.driveList(fid);
      progress.top=top;
      var assignmentP=M.readAssignment(top);
      assignmentP.then(function(a){
        progress.assignment=a;progress.assignmentDone=true;
        if(gen===M._connectGen){M.setAssignments(a);
          M.assignmentFolderId=fid;
          if(M.homeVisible())M.renderLessons()}});
      var found=await M.collectLessons(top,0,progress.state,
        function(fi,got){
          progress.done[fi]=true;progress.slots[fi]=got;
          progress.partial=[];
          progress.slots.forEach(function(g){if(g)g.forEach(
            function(l){progress.partial.push(l)})});
          if(gen!==M._connectGen)return;
          M.lessons=M.studentLessons(
            [M.DEFAULT_LESSON].concat(progress.partial));
          if(M.homeVisible())M.renderLessons();
        });
      /* Assignment must not hold finished lessons hostage:
         give it a short grace, then paint without it; the
         read above still updates the card when it lands. */
      await Promise.race([assignmentP,
        new Promise(function(r){setTimeout(r,
          M.assignmentGraceMs==null?2000:M.assignmentGraceMs)})]);
      return{meta:await metaP,top:top,state:progress.state,
        found:found,assignment:progress.assignment,
        assignmentDone:progress.assignmentDone};
    })();
    var got,deadlineTimer=null;
    try{
      got=await Promise.race([work,
        new Promise(function(_,rej){deadlineTimer=setTimeout(function(){
          var e=new Error("timeout");e.connectTimeout=true;rej(e)},
          M.connectDeadlineMs==null?25000:M.connectDeadlineMs)})]);
    }catch(e){
      /* Deadline with the root already read = partial success:
         loaded lessons + Current lesson stay, unfinished
         folders are named with Retry. Only zero progress
         (root never read) is "Couldn't connect to Drive". */
      if(!(e&&e.connectTimeout&&progress.top))throw e;
      var folders=progress.top.filter(function(f){
        return f&&f.id&&/folder/.test(f.mimeType||"")});
      var pending=[];
      folders.forEach(function(f,fi){
        if(!progress.done[fi]&&
           !progress.state.failedLessons.some(
             function(x){return x.name===f.name}))
          pending.push({name:f.name,status:null})});
      got={meta:progress.meta,top:progress.top,
        state:{failed:progress.state.failed||!!pending.length,
          failedLessons:progress.state.failedLessons.concat(pending),
          failedStatus:progress.state.failedStatus},
        found:progress.partial.slice(),
        assignment:progress.assignment,
        assignmentDone:progress.assignmentDone,partial:true};
      /* The same read keeps going in the background and
         completes the list when Drive answers. */
      work.then(function(late){
        if(gen!==M._connectGen)return;
        applyGot(late,false);
        if(M.homeVisible())M.renderLessons();else M.paintDriveHome();
      },function(){});
    }
    if(deadlineTimer&&typeof clearTimeout==="function")clearTimeout(deadlineTimer);
    if(gen!==M._connectGen)return; /* disconnected meanwhile */
    if(!got.found.length&&!got.partial&&
       (got.state.failed||progress.metaError)){
      var fe=new Error("folder");
      fe.status=got.state.failedStatus||
        (progress.metaError&&progress.metaError.status);
      if(got.state.failed||fe.status)throw fe}
    applyGot(got,!!got.partial);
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
    if(gen===M._connectGen){
      try{localStorage.meerlyFolderInfo=JSON.stringify(
        {name:M.driveFolderName,count:M.driveLessonCount,
         state:M.driveState})}catch(e){}
      M.connecting=false;M._connectPromise=null;
      if(M.$("connectBtn"))M.$("connectBtn").textContent="Connect";
      if(M.$("changeFolderBtn"))M.$("changeFolderBtn").disabled=false;
      if(M.$("folderRetryBtn"))M.$("folderRetryBtn").disabled=!M.lastLink;
      if(M.paintConnect)M.paintConnect();
      if(M.refreshButtons)M.refreshButtons();
    }
  }
  /* lessons replace the progress line; don't yank a screen
     the user moved to while Drive was loading */
  if(gen!==M._connectGen)return;
  if(M.homeVisible()||explicit)M.renderLessons();else M.paintDriveHome();
}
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
