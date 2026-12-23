/* Student: reading a class and its lessons, and the lesson list on the home page. */
(function(M){
var base=window.MEERLY_R2_URL.replace(/\/+$/,"")+"/";
function url(query){return base+query+"&class="+encodeURIComponent(M.classCode)}
// Once one read has needed the saved copy, the rest start with it.
M.usingSaved=false;
function saved(query){return M.savedText(url(query)).catch(function(){})}
async function read(query,keep){
  var text;
  if(M.usingSaved){
    text=await saved(query);
    if(text!==undefined)return text;
  }
  try{
    var response=await window.MeerlyFetchTimeout(url(query),{cache:"no-store"},12000);
    if(response.ok)text=await response.text();
  }catch(e){
    text=await saved(query);
    if(text===undefined)throw e;
    M.usingSaved=true;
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
M.listFiles=async function(folder){
  var query="?folder="+encodeURIComponent(folder);
  var text=await read(query,false),files=JSON.parse(text);
  if(M.usingSaved)return files;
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
M.readText=read;
M.mediaUrl=url;
M.loadError=function(){
  return navigator.onLine===false||M.usingSaved?
    "This lesson isn't saved on this phone yet. Connect to the internet, then Retry.":
    "Check your connection or refresh the page."};
M.parseLine=function parseLine(f){var m=String(f.name||"").match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
  return Object.assign({},f,{num:m?+m[1]:999,
    caption:m&&m[2]?m[2]:String(f.name||"").replace(/\.[^.]+$/,""),
    src:M.mediaUrl(f.id)})}
M.isMedia=function isMedia(f){return /audio|video/.test(f.mimeType||"")||/\.(wav|mp3|m4a|aac|ogg|opus|flac|mp4|mov|webm)$/i.test(f.name||"")}
M.byNum=function byNum(a,b){return a.num-b.num||String(a.name||"").localeCompare(String(b.name||""))}
/* The files of one lesson become one lesson. captions.txt and
   captions-devanagari.txt hold the words, lines.txt the times. Which kind it is,
   first match: a video, a song not split yet, one clip for each line, or
   parts of one full song. */
M.lessonFromFiles=async function lessonFromFiles(name,files){
  files=(Array.isArray(files)?files:[]).filter(function(f){return f&&f.id&&f.name});
  var FS=window.MeerlyFullSong,CAP=window.MeerlyCaptions;
  function first(pred){return files.filter(pred)[0]||null}
  var fullFile=first(function(f){return FS.isFullFile(f)}),
      linesFile=first(function(f){return FS.isLinesFile(f)}),
      capFile=first(function(f){return CAP.isFile(f)}),
      capDevFile=first(function(f){return CAP.isDevanagariFile(f)});
  var mediaLines=files.filter(function(f){
    return M.isMedia(f)&&!FS.isFullFile(f)}).map(M.parseLine).sort(M.byNum);
  function textOf(file){return file?M.readText(file.id):null}
  var texts=await Promise.all([linesFile,capFile,capDevFile].map(textOf)),
      linesText=texts[0],capsText=texts[1],
      capsDevText=texts[2];
  var caps=capsText==null?null:CAP.parse(capsText),
      capsDev=capsDevText==null?null:CAP.parse(capsDevText);
  function applyCaps(lesson){
    /* A lesson can start later than line 1. Its lines keep their numbers. */
    lesson.from=Math.min(MeerlyRules.firstLine(linesText),lesson.lines.length)||1;
    if(caps)CAP.apply(lesson.lines,caps);
    if(capsDev)CAP.applyDevanagari(lesson.lines,capsDev);
    return lesson;
  }
  /* 1 · lines.txt as a YouTube manifest */
  var ytParsed=linesText?window.MeerlyYouTube.parseMarkers(linesText):null;
  if(ytParsed){
    return applyCaps({name:name,type:"youtube",
      youtubeId:ytParsed.youtubeId,
      lines:ytParsed.lines.map(function(l,i){
        return Object.assign({},l,{num:i+1,caption:"",id:linesFile.id})})});
  }
  var fullParsed=linesText?FS.parseManifest(linesText):null;
  /* Not split into lines yet: one line, the whole file. */
  if(fullFile&&MeerlyRules.notSplit(linesText)){
    var one=M.parseLine(fullFile);
    return Object.assign({name:name,type:"full"},{whole:true,
      lines:[Object.assign(one,{num:1,caption:"",dur:0})]});
  }
  // A missing clip would shift every following caption and assignment.
  if(mediaLines.length&&(
      mediaLines.some(function(line,i){return line.num!==i+1})||
      (fullParsed&&fullParsed.lines.length!==mediaLines.length))){
    throw new Error("Incomplete lesson");
  }
  /* 2 · line wavs win: students play the tight clips */
  if(mediaLines.length&&(fullFile||fullParsed)){
    var wavLesson={name:name,type:"full"};
    wavLesson.fullDur=fullParsed?fullParsed.lines.reduce(
      function(a,x){return Math.max(a,x.fsEnd)},0):0;
    wavLesson.lines=mediaLines.map(function(l,i){
      var t=fullParsed&&fullParsed.lines[i];
      return Object.assign({},l,{num:i+1,segment:false,
        fsStart:t?t.fsStart:undefined,fsEnd:t?t.fsEnd:undefined,
        dur:t?t.dur:(l.dur||0),
        caption:""});
    });
    return applyCaps(wavLesson);
  }
  /* 3 · full-song segments of the original */
  if(fullFile&&fullParsed){
    var src=M.mediaUrl(fullFile.id);
    var segLesson={name:name,type:"full"};
    segLesson.fullDur=fullParsed.lines.reduce(function(a,x){
      return Math.max(a,x.fsEnd)},0);
    segLesson.lines=fullParsed.lines.map(function(x,i){
      return{num:i+1,caption:"",fsStart:x.fsStart,
        fsEnd:x.fsEnd,dur:x.dur,id:fullFile.id,src:src,
        mimeType:fullFile.mimeType,size:0,
        segment:true}});
    return applyCaps(segLesson);
  }
  /* 4 · plain media lines (a lone full file is not a line) */
  return applyCaps({name:name,lines:mediaLines});
}
/* This week's practice, from the class's assignment.txt: read-only here, one
   entry per name and range, in file order. An entry that fits no lesson is left
   out; with none left the home page has no practice card. */
M.assignments=[];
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
    M.assignments,M.lessons):[];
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
    var about=r.lesson.whole||r.end===MeerlyRules.MAX_LINES?"":r.sections>1?r.sections+" parts":A.label(r.start,r.end);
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
/* The home page needs only the names. A lesson's files are read when it is
   opened, then kept in memory. */
M.lessonStub=function lessonStub(folder){
  return{name:folder.name,folderId:folder.id,group:folder.group||"",
    loaded:false,lines:[]}};
M.loadLesson=function loadLesson(lesson){
  if(lesson.loaded)return Promise.resolve(lesson);
  if(lesson._loading)return lesson._loading;
  var timer=null,work=M.listFiles(lesson.folderId).then(function(files){
    return M.lessonFromFiles(lesson.name,files)}).then(function(got){
      if(!got.lines.length)throw new Error("No playable audio");
      return Object.assign(lesson,got,{loaded:true})});
  /* Loading must never go on forever, even if the phone never ends the read. */
  lesson._loading=Promise.race([work,new Promise(function(_,no){
    timer=setTimeout(function(){no(new Error("timeout"))},20000)})])
    .finally(function(){clearTimeout(timer);lesson._loading=null});
  return lesson._loading;
};
M.homeVisible=function homeVisible(){return !M.$("lessonsScreen").classList.contains("hidden")};
/* Coming back to the home page keeps the place in the list. */
var homeScroll=0;
M.refreshLessons=function(){M.renderLessons();document.querySelector(".body").scrollTop=homeScroll};
M.$("lessonList").addEventListener("click",function(){homeScroll=document.querySelector(".body").scrollTop},true);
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
  if(lesson.loaded){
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
  M.stop();if(M.ytClose)M.ytClose();M.show("lessonsScreen");
  var list=M.$("lessonList");list.className="lesson-list";list.innerHTML="";M.currentLessonCard(list);
  if(M.lessons.length){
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
    b.className="lesson"+(i===M.picked?" picked":"");
    b.innerHTML='<span class="name">'+esc(l.name)+'</span>'+CHEV;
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
