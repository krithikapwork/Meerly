/* Student: Drive folder connect + lessons list. */
(function(M){
if(!window.MeerlyFetchTimeout)window.MeerlyFetchTimeout=function(u,o){return fetch(u,o)};
if(!window.MeerlyDriveLimited)window.MeerlyDriveLimited=function(fn){return fn()};
if(!window.MeerlyDriveDelay)window.MeerlyDriveDelay=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
if(!window.MeerlyBackoffDelay)window.MeerlyBackoffDelay=function(a){return Math.min(4000,500*Math.pow(2,a))+Math.random()*500};
if(!window.MeerlyRetryAfterMs)window.MeerlyRetryAfterMs=function(){return 0};
/* Google's actual Drive error, shown in the app (v50, Krithika
   asked): parse the JSON body so throttling reads as throttling
   with its code, not a generic failure or endless Loading. */
M.parseDriveError=function parseDriveError(status,text){
  var reason="",msg="";
  try{var j=JSON.parse(text||""),e=j&&j.error;
    if(e){msg=e.message||"";
      if(e.errors&&e.errors[0])reason=e.errors[0].reason||"";
      if(!reason&&e.status)reason=String(e.status).toLowerCase()}}catch(x){}
  if(!reason){var m=String(text||"").match(
    /rateLimitExceeded|userRateLimitExceeded|quotaExceeded|dailyLimitExceeded|insufficientPermissions|forbidden/);
    if(m)reason=m[0]}
  var err=new Error(msg||"drive");err.status=status;
  err.reason=reason;err.driveMessage=msg;
  err.kind=(status===429||/rateLimit|quota|dailyLimit/i.test(reason)||
    (!reason&&/rate|quota|limit/i.test(msg)))?"throttle":
    (status===401||status===403)?"permission":"http";
  return err};
M.driveErrorMessage=function driveErrorMessage(e){
  if(!e)return "Couldn't reach Drive. Wait a moment, then Retry.";
  var code=e.status?(e.status+(e.reason?" "+e.reason:"")):"";
  if(e.kind==="throttle"||e.status===429)
    return "Google is throttling Drive requests ("+(code||"429")+
      "). Wait a minute, then Retry.";
  if(e.kind==="permission"||e.status===401||e.status===403)
    return "Google refused Drive access ("+(code||"403")+
      "). Check the folder is shared 'Anyone with the link', then Retry.";
  if(e.kind==="timeout"||e.connectTimeout||e.lessonTimeout||
     e.name==="AbortError"||e.message==="timeout")
    return "Drive didn't answer in time (timeout). Wait a moment, then Retry.";
  if(e.status)
    return "Drive error ("+code+"). Wait a moment, then Retry.";
  return "Couldn't reach Drive (network). Check your connection, then Retry."};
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
     deadline: 4 attempts x 5s + truncated exponential
     backoff with jitter (MeerlyBackoffDelay, max ~5s total).
     A superseded connect (Retry/Settings/reopen while an
     earlier read still queues in the gate) cancels before
     its next attempt instead of piling stale work ahead of
     the live connect — that queue starved every retry. */
  var last=null,retryAfterMs=0,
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
        return{ok:r.ok,status:r.status,text:await r.text(),
          retryAfterMs:window.MeerlyRetryAfterMs(r.headers)}});
      if(out.ok)return out.text;
      retryAfterMs=out.retryAfterMs||0;
      var e=M.parseDriveError(out.status,out.text);last=e;
      var retryable=e.kind==="throttle"||out.status>=500;
      if(!retryable)break;
    }catch(e2){if(e2&&e2.cancelled)throw e2;
      if(e2&&(e2.name==="AbortError"||e2.message==="timeout"))
        e2.kind="timeout";
      last=e2}
    if(a<attempts-1)await window.MeerlyDriveDelay(
      M.driveRetryDelays?M.driveRetryDelays[a]:
      window.MeerlyBackoffDelay(a,retryAfterMs));
  }
  throw last||new Error("drive")};
M.driveList=async function driveList(parent,opts){
  var q=encodeURIComponent("'"+parent+"' in parents and trashed=false");
  var u="https://www.googleapis.com/drive/v3/files?q="+q+
    "&fields=files(id,name,mimeType,size)&orderBy=name&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&key="+M.CFG.DRIVE_API_KEY;
  var j=JSON.parse(await M.driveFetch(u,opts));
  return (Array.isArray(j.files)?j.files:[]).filter(
    function(f){return f&&f.id&&f.name})};
/* Marker/caption text: retry/backoff lives in driveFetch;
   a failed download must never read as an empty lesson. */
M.markerText=function markerText(id,opts){
  return M.driveFetch("https://www.googleapis.com/drive/v3/files/"+
    id+"?alt=media&key="+M.CFG.DRIVE_API_KEY,opts)};
M.parseLine=function parseLine(f){var m=String(f.name||"").match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
  return Object.assign({},f,{num:m?+m[1]:999,
    caption:m&&m[2]?m[2]:String(f.name||"").replace(/\.[^.]+$/,""),
    src:M.mediaUrl?M.mediaUrl(f.id):"https://www.googleapis.com/drive/v3/files/"+f.id+"?alt=media&key="+M.CFG.DRIVE_API_KEY})}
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
    try{return await M.markerText(file.id,
        state&&state.attempts?{attempts:state.attempts}:null)}
    catch(e){markerFailed=markerFailed||e;return null}
  }
  /* Parallel: sequential marker downloads made connect time
     the SUM of every file (15+ tiny downloads, each able to
     stall) — home sat on "Connecting to Drive…". */
  var texts=await Promise.all([textOf(linesFile),
      textOf(capFile),textOf(capDevFile)]),
      linesText=texts[0],capsText=texts[1],
      capsDevText=texts[2];
  if(M.useR2&&markerFailed)throw markerFailed;
  var caps=capsText==null?null:CAP.parse(capsText),
      capsDev=capsDevText==null?null:CAP.parse(capsDevText);
  function applyCaps(lesson){
    /* A lesson can start later than line 1. Its lines keep their numbers. */
    var from=/^from line (\d+)\s*$/m.exec(linesText||"");
    if(from)lesson.from=Math.min(+from[1],lesson.lines.length)||1;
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
  /* Not split into lines yet: one line, the whole file. */
  if(fullFile&&/^not split yet\s*$/m.test(linesText||"")){
    var one=M.parseLine(fullFile);
    return Object.assign(fullBase(),{whole:true,
      lines:[Object.assign(one,{num:1,caption:"",dur:0})]});
  }
  // A missing clip would shift every following caption and assignment.
  if(M.useR2&&mediaLines.length&&(
      mediaLines.some(function(line,i){return line.num!==i+1})||
      (fullParsed&&fullParsed.lines.length!==mediaLines.length))){
    throw new Error("Incomplete lesson");
  }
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
    var src=M.mediaUrl?M.mediaUrl(fullFile.id):"https://www.googleapis.com/drive/v3/files/"+fullFile.id+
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
      state.failedStatus=markerFailed.status;
    if(!state.failedError)state.failedError=markerFailed;}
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
  }).filter(function(l){return l.lines.length||l.driveFolderId})};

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
    if(!file)return null;
    return A.parseAll(await M.markerText(file.id));
  }catch(e){return null}};
M.playAllButton=function(current){
  var b=document.createElement("button");
  b.type="button";b.className="play-all";
  b.innerHTML='<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.5v17l14-8.5z"/></svg>Play all';
  b.setAttribute("aria-label","Play all, "+(current?"current":"all")+" lessons");
  b.onclick=function(){M.startAll(current)};
  return b};
M.currentLessonCard=function currentLessonCard(list){
  var A=window.MeerlyAssignment;
  var resolved=A?A.resolveAll(
    M.assignments&&M.assignments.length?M.assignments:M.assignment,
    M.lessons):[];
  if(!resolved.length||!list)return;
  /* A long lesson set as several ranges in a row is one row here;
     its sections open one at a time. */
  var rows=[];
  resolved.forEach(function(r){
    var last=rows[rows.length-1];
    if(last&&last.lesson===r.lesson)last.sections++;
    else rows.push(Object.assign({},r,{sections:1}));
  });
  var card=document.createElement("div");
  card.className="current-lesson";
  card.innerHTML='<div class="current-eyebrow">'+
     (rows.length>1?"Current Lessons":"Current Lesson")+'</div>';
  if(M.startAll&&(resolved.length>1||resolved[0].lesson.type!=="youtube"))card.appendChild(M.playAllButton(true));
  /* A long list shows its first three until asked for the rest. */
  var few=!M.allCurrent;
  rows.forEach(function(r,n){
    if(few&&n>=3)return;
    var about=r.lesson.whole||r.end===200?"":r.sections>1?r.sections+" parts":A.label(r.start,r.end);
    var snippet=A.snippet(r.lesson,r.start);
    var row=document.createElement("div");
    row.className="current-row";
    row.innerHTML='<button class="current-practice" type="button">'+
      '<span class="current-name">'+esc(r.lesson.name)+
      ' <span class="current-range">'+esc(about)+'</span></span>'+
      (snippet?'<span class="current-snippet">'+esc(snippet)+'</span>':'')+
      CHEV+'</button>';
    var practice=row.querySelector(".current-practice");
    practice.setAttribute("aria-label","Practice "+r.lesson.name+(about?", "+about:""));
    practice.onclick=function(){
      if(M.startLesson)M.startLesson(true,r.lesson,r.start);
      else{M.picked=r.index;M.openLesson(r.index,{start:r.start,end:r.end})}};
    card.appendChild(row);
  });
  if(rows.length>3){
    var more=document.createElement("button");
    more.type="button";more.className="current-more";
    more.textContent=few?"Show more":"Show less";
    more.onclick=function(){M.allCurrent=few;M.renderLessons()};
    card.appendChild(more);
  }
  list.appendChild(card);
};
/* Home paints from the ROOT LIST ONLY (v49): each lesson
   folder is a name stub, assignment.txt fills the Current
   lesson card, and nothing else is read. Captions/lines/
   markers load lazily when a lesson is opened — on a
   throttled connection home no longer waits for 15+ tiny
   downloads with retries. A loaded lesson is kept in memory
   for the session; a fresh connect re-reads Drive (no lesson
   caching on the phone, Drive stays source of truth). */
M.lessonStub=function lessonStub(folder){
  return{name:folder.name,driveFolderId:folder.id,group:folder.group||"",
    lazy:true,loaded:false,lines:[]}};
M.loadLesson=function loadLesson(lesson){
  if(!lesson||!lesson.driveFolderId||lesson.loaded)
    return Promise.resolve(lesson);
  if(lesson._loading)return lesson._loading;
  var state={failed:false,failedLessons:[],attempts:3};
  var work=(async function(){
    try{
      var files=await M.driveList(lesson.driveFolderId,{attempts:3}),
          got=await M.lessonFromFiles(lesson.name,files,state);
      if(M.useR2&&!got.lines.length)throw new Error("No playable audio");
      if(state.failed){
        throw state.failedError||(function(){
          var e=new Error("lesson");
          e.status=state.failedStatus||null;return e})()}
      Object.assign(lesson,got,{driveFolderId:lesson.driveFolderId,
        lazy:true,loaded:true});
      return lesson;
    }finally{lesson._loading=null}
  })();
  /* Hard deadline (v50): Loading must never spin forever, even
     if an iOS fetch/body abort never settles. */
  var timer=null;
  lesson._loading=Promise.race([work,
    new Promise(function(_,rej){timer=setTimeout(function(){
      var e=new Error("timeout");e.kind="timeout";
      e.lessonTimeout=true;rej(e)},
      M.lessonDeadlineMs==null?20000:M.lessonDeadlineMs)})])
    .then(function(v){if(typeof clearTimeout==="function")clearTimeout(timer);return v},
          function(e){if(typeof clearTimeout==="function")clearTimeout(timer);throw e});
  return lesson._loading;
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
  if(n)n.textContent=M.driveFolderName||(M.driveConnected?"Drive folder":"No folder connected");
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
  var el=M.$("lessonsScreen");
  return !!el&&!el.classList.contains("hidden")};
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
  /* Home = root list + assignment.txt only (v49). Lesson
     folders become name stubs; captions/lines load when a
     lesson is opened. The assignment read runs beside the
     paint and fills the Current lesson card when it lands —
     it never holds home hostage. */
  try{
    var fid=M.folderId(link);
    var work=(async function(){
      var top=await M.driveList(fid),lessonsTop=top;
      var folders=top.filter(function(f){
        return f&&f.id&&/folder/.test(f.mimeType||"")});
      /* Parent shape: connected folder -> Meerly Lessons ->
         lessons. One extra list, only in that shape. */
      var ml=folders.filter(function(f){
        return String(f.name||"").trim().toLowerCase()==="meerly lessons"})[0];
      if(ml&&folders.length===1&&
         !(window.MeerlyAssignment&&window.MeerlyAssignment.findFile(top))){
        lessonsTop=await M.driveList(ml.id);
        folders=lessonsTop.filter(function(f){
          return f&&f.id&&/folder/.test(f.mimeType||"")});
        M.driveFolderName="Meerly Lessons";
      }
      var found=folders.map(M.lessonStub);
      /* Lesson folder itself connected: its files are the
         lesson, loaded lazily like any other stub. */
      if(!found.length&&lessonsTop.some(function(f){
          return M.isMedia(f)||/^(lines|captions(-devanagari)?)\.txt$/i.test(f.name||"")})){
        found=[{name:M.driveFolderName||"Lesson",
          driveFolderId:fid,lazy:true,loaded:false,lines:[]}];
      }
      /* Paint lesson names the moment the root list lands,
         before the Connecting indicator's minimum hold ends. */
      if(gen===M._connectGen&&found.length){
        M.lessons=M.studentLessons(
          [M.DEFAULT_LESSON].concat(found));
        if(M.homeVisible())M.renderLessons();
      }
      M.readAssignment(lessonsTop).then(function(a){
        if(gen!==M._connectGen)return;
        M.setAssignments(a);M.assignmentFolderId=fid;
        if(M.homeVisible())M.renderLessons()});
      return{top:lessonsTop,found:found};
    })();
    var got,deadlineTimer=null;
    try{
      got=await Promise.race([work,
        new Promise(function(_,rej){deadlineTimer=setTimeout(function(){
          var e=new Error("timeout");e.connectTimeout=true;rej(e)},
          M.connectDeadlineMs==null?25000:M.connectDeadlineMs)})]);
    }finally{
      if(deadlineTimer&&typeof clearTimeout==="function")
        clearTimeout(deadlineTimer);
    }
    if(gen!==M._connectGen)return; /* disconnected meanwhile */
    try{localStorage.meerlyFolder=link}catch(e){}
    M.driveConnected=true;M.driveLessonCount=got.found.length;
    M.driveState=got.found.length?"connected":
      (got.top.length?"no-lessons":"empty");
    M.lessons=M.studentLessons([M.DEFAULT_LESSON].concat(got.found));
    M.failedLessons=[];
    M.driveMsg=got.found.length?"":(got.top.length?
      "No lessons in this folder":"This folder is empty");
    M.offline=false;
  }catch(e){
    if(gen!==M._connectGen)return;
    M.setAssignments([]);M.assignmentFolderId=null;
    M.driveConnected=false;M.driveLessonCount=null;
    if(e&&e.status){M.driveState="unreadable";M.offline=false}
    else{M.driveState="network";M.offline=!navigator.onLine}
    M.driveMsg=M.driveErrorMessage(e)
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
/* All Lessons: tapping a lesson plays all of it. The arrow lists the parts of
   a long lesson below its row; a short one has none, so it plays. */
M.toggleParts=function(i,row){
  var lesson=M.lessons[i],turn=M._libraryTap=(M._libraryTap||0)+1;
  var arrow=row.querySelector(".lesson-more"),old=M.$("lessonList").querySelector(".lesson-parts");
  if(old){
    var mine=old.previousElementSibling===row;
    old.previousElementSibling.querySelector(".lesson-more").setAttribute("aria-expanded","false");
    old.remove();M.partsShown=null;
    if(mine)return;
  }
  function here(){return turn===M._libraryTap&&row.isConnected&&!M.$("lessonsScreen").classList.contains("hidden")}
  if(!lesson.driveFolderId||lesson.loaded){
    if(M.lessonParts(lesson).length>1)M.showParts(i,row);else M.startLesson(false,lesson);
    return}
  arrow.classList.add("reading");M.readyToStart();
  M.loadLesson(lesson).then(function(){
    arrow.classList.remove("reading");
    if(!here())return;
    if(M.lessonParts(lesson).length>1)M.showParts(i,row);else M.startLesson(false,lesson);
  },function(){
    // The lesson page explains a failure and offers Retry.
    arrow.classList.remove("reading");if(here())M.openLesson(i)});
};
M.showParts=function(i,row){
  var lesson=M.lessons[i],A=window.MeerlyAssignment;
  var parts=lesson.lines.length?M.lessonParts(lesson):[];
  if(parts.length<2)return;
  var box=document.createElement("div");box.className="lesson-parts";
  parts.forEach(function(p,n){
    var b=document.createElement("button"),words=A.snippet(lesson,p.start);
    b.type="button";b.className="lesson-part";
    b.innerHTML='<span class="part-lines">'+A.page(i+1,n+1)+' · '+esc(A.label(p.start,p.end))+'</span>'+
      '<span class="part-words">'+esc(words||"")+'</span>';
    b.setAttribute("aria-label",lesson.name+", "+A.label(p.start,p.end));
    b.onclick=function(){M.startPart(i,p)};
    box.appendChild(b);
  });
  row.after(box);row.querySelector(".lesson-more").setAttribute("aria-expanded","true");M.partsShown=lesson.name;
};
M.renderLessons=function renderLessons(){
  M.lessons=M.studentLessons(M.lessons);
  M.stop();if(M.ytClose)M.ytClose();M.show("lessonsScreen");
  M.$("offlineBanner").classList.toggle("hidden",!M.offline);M.paintDriveHome();
  var list=M.$("lessonList");list.className=M.offline?"err-lessons":"lesson-list";list.innerHTML="";M.currentLessonCard(list);
  if(M.useR2&&M.lessons.length){
    var heading=document.createElement("h3");
    heading.textContent="All Lessons";
    var row=document.createElement("div");row.className="list-head";
    row.appendChild(heading);
    if(M.startAll&&M.lessons.length>1)row.appendChild(M.playAllButton(false));
    list.appendChild(row);
  }
  /* A class can keep its lessons in folders: tap one to open it. */
  var place=list,folder="",folders=new Set(M.lessons.map(function(l){return l.group||""}));
  function openFolder(name){
    var head=document.createElement("button"),box=document.createElement("div"),open=M.foldersOpen||(M.foldersOpen={});
    if(folders.size===1&&open[name]===undefined)open[name]=true;
    head.type="button";head.className="lesson lesson-folder";box.className="folder-lessons";
    head.innerHTML='<span class="name">'+esc(name)+'</span>'+CHEV;
    function paint(){head.setAttribute("aria-expanded",!!open[name]);box.hidden=!open[name]}
    head.onclick=function(){open[name]=!open[name];paint()};paint();
    list.append(head,box);return box}
  M.lessons.forEach(function(l,i){
    if((l.group||"")!==folder){folder=l.group||"";place=folder?openFolder(folder):list}
    var b=document.createElement("button");
    b.className="lesson"+(i===M.picked&&!M.offline?" picked":"");
    b.innerHTML='<span class="name">'+esc(l.name)+'</span>'+(M.offline?'<span class="err-cached">On phone</span>':CHEV);
    if(!M.startLesson){
      b.onclick=function(){M.picked=i;M.openLesson(i)};
      place.appendChild(b);return}
    b.onclick=function(){M.startLesson(false,l)};
    var row=document.createElement("div");row.className="lesson-row";
    var more=document.createElement("button");
    more.type="button";more.className="lesson-more";
    more.setAttribute("aria-label","Parts of "+l.name);more.setAttribute("aria-expanded","false");
    var chev=b.querySelector(".chev");if(chev)more.appendChild(chev);
    more.onclick=function(){M.toggleParts(i,row)};
    row.append(b,more);place.appendChild(row);
    if(M.partsShown===l.name)M.showParts(i,row);
  });
}
})(window.MeerlyStudent);

// The R2 integration reuses the lesson parser, assignment cards and lazy loading.
(function(M){
  if(!window.MEERLY_R2_URL)return;
  var base=window.MEERLY_R2_URL.replace(/\/+$/,"")+"/";
  M.useR2=true;
  function url(query){return base+query+"&class="+encodeURIComponent(M.classCode)}
  // Once one read has needed the saved copy, the rest start with it.
  var usingSaved=false;
  function saved(query){return M.savedText(url(query)).catch(function(){})}
  async function read(query,keep){
    var text;
    if(usingSaved){
      text=await saved(query);
      if(text!==undefined)return text;
    }
    try{
      var response=await window.MeerlyFetchTimeout(url(query),{cache:"no-store"},12000);
      if(response.ok)text=await response.text();
    }catch(e){
      text=await saved(query);
      if(text===undefined)throw e;
      usingSaved=true;
      return text;
    }
    if(response.status===403){
      await M.syncLibrary("denied",[]).catch(function(){});
      throw Object.assign(new Error("Class unavailable"),{denied:true});
    }
    if(!response.ok)throw new Error("Lesson request failed");
    if(keep!==false)await save(query,text);
    return text;
  }
  function save(query,text){
    var file=new URLSearchParams(query).get("file")||"";
    var folder=new URLSearchParams(query).get("folder")||
      (file.includes("/")?file.split("/")[0]:"");
    return M.saveText(url(query),folder,text).catch(function(){});
  }
  M.driveList=async function(folder){
    var query="?folder="+encodeURIComponent(folder);
    var text=await read(query,false),files=JSON.parse(text);
    if(usingSaved)return files;
    if(folder){
      await M.syncClips(folder,new Set(files.map(function(f){return url(f.id)}))).catch(function(){});
    }else{
      var version=files.find(function(f){return f.mimeType==="version"});
      var names=files.filter(function(f){return f.mimeType==="folder"}).map(function(f){return f.name});
      await M.syncLibrary(version?version.id:"initial",names).catch(function(){});
    }
    await save(query,text); // after pruning, which drops the old copy
    return files;
  };
  M.markerText=read;
  M.mediaUrl=url;
  M.driveErrorMessage=function(){
    return navigator.onLine===false||usingSaved?
      "This lesson isn't saved on this phone yet. Connect to the internet, then Retry.":
      "Check your connection or refresh the page."};
  window.addEventListener("online",function(){
    if(usingSaved&&M.homeVisible())M.startR2();
  });
  M.paintDriveHome=function(){};
  var homeScroll=0;
  M.refreshLessons=function(){
    M.renderLessons();
    document.querySelector(".body").scrollTop=homeScroll;
  };
  M.$("lessonList").addEventListener("click",function(){
    homeScroll=document.querySelector(".body").scrollTop;
  },true);
  M.startR2=async function(){
    M.$("gearBtn").setAttribute("aria-label","Storage and downloads");
    M.$("gearBtn").onclick=M.openDownloads;
    M.$("emptyGear").style.display="none";
    var msg=M.$("driveMsg"), actions=M.$("driveActions");
    var join=M.$("joinClass");
    usingSaved=false;
    join.classList.add("hidden");
    M.$("driveRetryBtn").onclick=M.startR2;
    actions.classList.add("hidden");
    msg.classList.remove("hidden");
    msg.textContent="Loading lessons…";
    M.lessons=[];
    M.setAssignments([]);
    M.renderLessons();
    try{
      if(!/^[A-Za-z0-9_-]{16,128}$/.test(M.classCode)){
        M.showClasses();
        msg.textContent=M.classCode?"Check your class code and try again.":"";
        return;
      }
      var top=await M.driveList("");
      M.rememberClass();
      M.lessons=top.filter(function(f){return f.mimeType==="folder"}).map(M.lessonStub);
      M.renderLessons();
      msg.classList.toggle("hidden",!!M.lessons.length);
      msg.textContent=M.lessons.length?"":"No lessons yet";
      var file=window.MeerlyAssignment.findFile(top);
      if(file){
        M.setAssignments(window.MeerlyAssignment.parseAll(await read(file.id)));
        if(M.homeVisible())M.renderLessons();
      }
      if(usingSaved){
        msg.textContent="No internet. Lessons you've already practised still open.";
        msg.classList.remove("hidden");
        actions.classList.remove("hidden");
      }
    }catch(e){
      if(e.denied){
        M.lessons=[];M.renderLessons();
        M.forgetClass();M.showClasses();
        msg.textContent="Class unavailable. Check the code or ask your instructor for a new link.";
        return;
      }else msg.textContent=M.lessons.length?"Couldn’t load assignments.":"Couldn’t load lessons.";
      msg.classList.remove("hidden");
      actions.classList.remove("hidden");
    }
  };
})(window.MeerlyStudent);
