/* Student: opening a lesson, line rows, trim/long-press, media load + cache. */
(function(M){
/* range (current lesson): scoped practice — ONLY those lines
   are rendered (original numbers kept), everything else is
   hidden entirely and never loaded or played. Within scope:
   select/deselect, select/clear all, portions, modes, speed,
   long-press, script toggle — the normal practice page.
   Opening from the library (no range) shows every line. */
M.openLesson=function openLesson(i,range){
  var target=M.lessons[i];
  /* Lazy Drive lesson (v49): home only read the root list, so
     lines/captions load now, with a plain loading state and a
     named Retry — home is never held hostage by this read. */
  if(target&&target.driveFolderId&&!target.loaded){
    M.openRange=range||null;M.current=target;
    M.stop();var gen=(M._openGen=(M._openGen||0)+1);
    M.$("lessonTitle").textContent=target.name;
    if(M.paintArrows)M.paintArrows();
    M.$("practiceScreen").classList.add("loading-lesson");
    M.$("scriptToggle").classList.add("hidden");
    window.MeerlyPlayError.clear(M);
    M.show("practiceScreen");
    var lbox=M.$("lines");
    lbox.innerHTML='<div class="lesson-loading" role="status">Loading '+
      esc(target.name)+'\u2026</div>';
    if(M.updateCount)M.updateCount();
    M.loadLesson(target).then(function(){
      if(gen!==M._openGen||M.current!==target)return;
      M.openLesson(i,range);
    },function(err){
      if(gen!==M._openGen||M.current!==target)return;
      lbox.innerHTML='<div class="lesson-loading">Couldn\'t load '+
        esc(target.name)+'</div>'+
        '<div class="lesson-loading lesson-error" role="alert">'+
        esc(M.driveErrorMessage?M.driveErrorMessage(err):
          "Wait a moment, then Retry.")+'</div>'+
        '<button class="line-retry-btn lesson-retry" type="button">Retry</button>';
      lbox.querySelector(".lesson-retry").onclick=function(){
        this.disabled=true;M.openLesson(i,range)};
    });
    return;
  }
  if(range&&target&&target.lines&&target.lines.length){
    if(range.start>target.lines.length||range.end<(target.from||1))range=null;
    else range={start:Math.max(range.start,target.from||1),
      end:Math.min(range.end,target.lines.length),library:range.library};
  }
  if(M.firstPart&&target&&target.lines&&target.lines.length)range=M.firstPart(target,range);
  M.openRange=range||null;
  M.stop();M._openGen=(M._openGen||0)+1;M._srcLoads={};M._loadChain=Promise.resolve();window.MeerlyPlayError.clear(M);
  M.$("practiceScreen").classList.remove("loading-lesson");
  M.current=M.lessons[i];M.captionMode=window.MeerlyCaptionMode(M.current.name);
  M.$("lessonTitle").textContent=M.current.name;M.show("practiceScreen");
  var box=M.$("lines");box.innerHTML="";box.classList.remove("has-playing");
  M.current.lines.forEach(function(line,idx){
    var inScope=window.MeerlyAssignment.inScope(range,idx);
    Object.assign(line,{inScope:inScope,sel:inScope,url:null,start:0,end:1,peaks:[],
      dur:line.ytEnd!=null?line.ytEnd-line.ytStart:
        (line.fsEnd!=null?line.fsEnd-line.fsStart:4),
      durKnown:line.ytEnd!=null||line.fsEnd!=null,error:false});
    if(!inScope){line.el=null;line.cv=null;line.mediaEl=null;
      line.hStart=null;line.hEnd=null;line.badge=null;
      line.durEl=null;return}
    var d=document.createElement("div");d.className="line"+(line.sel?" selected":"")+(M.captionMode?" caption-line":"");
    d.setAttribute("role","button");d.setAttribute("aria-pressed",String(line.sel));d.tabIndex=0;
    d.innerHTML=M.captionMode?
      '<span class="caption-num">'+(idx+1)+'</span>'+
      (window.MeerlyCaptionText(line,idx)?'<span class="caption-text">'+esc(window.MeerlyCaptionText(line,idx))+'</span>':'')+
      window.MeerlyNowBadge.html():
      '<span class="row1">'+TICK+
      '<span class="label-block"><span class="label">Line '+(idx+1)+'</span>'+
      (line.caption?'<span class="transcript"><span class="transcript-text">'+esc(line.caption)+'</span></span>':'')+
      '</span>'+window.MeerlyNowBadge.html()+
      '<span class="dur"></span></span>'+
      '<span class="wave" aria-label="Drag to trim Line '+(idx+1)+'">'+waveBars(null)+
      '<span class="playhead"></span><span class="handle h-start"></span><span class="handle h-end"></span></span>';
    line.el=d;line.cv=d.querySelector(".wave");
    /* One dedicated media element per line, its src set once and
       never swapped. On iOS, swapping src on a shared element
       loses the permission the Play tap granted, so the next
       line's play() is refused and playback stops after line 1.
       Each line's own element is primed inside a tap (below),
       after which it may start on its own — line 2, the loop
       back to line 1, repeat pauses, long-press starts. */
    var isYt=M.current.type==="youtube";
    var isVid=/video/.test(line.mimeType||"");
    var mel=isYt?null:isVid?document.createElement("video"):
      M.takeAudio?M.takeAudio():document.createElement("audio");
    if(mel){
      mel.preload="none";
      mel.setAttribute("playsinline","");
      if(isVid)mel.className="line-video";
      /* Drive lines get a blob URL from the single-fetch loader;
         local/bundled lines play from their src directly. */
      if(!line.id||!/^https?:/.test(line.src||""))mel.src=line.src;
      d.appendChild(mel);
    }
    line.mediaEl=mel;
    line.hStart=d.querySelector(".h-start");line.hEnd=d.querySelector(".h-end");
    line.badge=d.querySelector(".now-badge");line.durEl=d.querySelector(".dur");
    if(line.durEl&&(isYt||line.fsEnd!=null))line.durEl.textContent=fmtDur(line.dur);
    box.appendChild(d);M.paintWave(line);
    d.onclick=function(e){
      if((line.cv&&line.cv.contains(e.target))||line.error)return;
      if(line._suppressUntil&&Date.now()<line._suppressUntil)return;
      if(M.tapLine)M.tapLine(idx);else M.setSel(line,!line.sel);
    };
    /* Long-press a line: play from that line, then the selected
       lines in order, looping around. Feedback at the threshold;
       playback is attempted then, and if iOS only honours play()
       inside the release itself, it starts synchronously on
       pointerup instead. A move cancels it (scroll / trim drag),
       and the tap that follows a long-press never toggles. */
    var lpTimer=null,lpX=0,lpY=0;
    function lpCancel(){
      clearTimeout(lpTimer);lpTimer=null;
      d.classList.remove("long-pressing","holding");
      if(window.MeerlyNowBadge)window.MeerlyNowBadge.set(line.badge,
        d.classList.contains("waiting")?"yourturn":"playing");
    }
    d.addEventListener("contextmenu",function(e){e.preventDefault()});
    d.addEventListener("pointerdown",function(e){
      if(line.error||e.button>0||M.tapLine)return; /* a tap already plays */
      M.primeSelected(line);
      lpX=e.clientX;lpY=e.clientY;line._longFired=false;
      /* Show the hold building on this line from the first touch:
         gold fill growing, badge saying where playback will start. */
      if(window.MeerlyNowBadge)window.MeerlyNowBadge.set(line.badge,"holding");
      d.classList.remove("holding");void d.offsetWidth;
      d.classList.add("holding");
      clearTimeout(lpTimer);
      lpTimer=setTimeout(function(){
        lpTimer=null;line._longFired=true;
        line._suppressUntil=Date.now()+900;
        d.classList.add("long-pressing");
        M.startFromLine(idx,true);
      },550);
    });
    d.addEventListener("pointermove",function(e){
      if(lpTimer&&Math.hypot(e.clientX-lpX,e.clientY-lpY)>10)lpCancel();
    });
    d.addEventListener("pointerup",function(){
      var fired=line._longFired;
      lpCancel();
      if(fired){
        line._suppressUntil=Date.now()+900;
        if(M.pendingGestureIdx===idx){M.pendingGestureIdx=null;M.startFromLine(idx,false)}
      }
    });
    d.addEventListener("pointercancel",lpCancel);
    d.addEventListener("pointerleave",function(){if(lpTimer)lpCancel()});
    d.onkeydown=function(e){
      if(line.error)return;
      if(e.key==="Enter"||e.key===" "){e.preventDefault();if(M.tapLine)M.tapLine(idx);else M.setSel(line,!line.sel)}
    };
    /* Tap anywhere on the line (waveform included) selects/deselects.
       Dragging on the waveform trims just this line; a tap must not
       destroy an existing trim, so nothing changes until the finger
       has actually moved. */
    var drag=null,downX=0,downPos=0,moved=false;
    function pos(e){var r=line.cv.getBoundingClientRect();
      return Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))}
    if(line.cv)line.cv.addEventListener("pointerdown",function(e){
      if(line.error)return;
      try{line.cv.setPointerCapture(e.pointerId)}catch(err){}
      downX=e.clientX;downPos=pos(e);moved=false;
      drag=e.target===line.hStart?"start":e.target===line.hEnd?"end":"new";
    });
    if(line.cv)line.cv.addEventListener("pointermove",function(e){
      if(!drag)return;
      if(!moved&&Math.abs(e.clientX-downX)<7)return;
      moved=true;
      if(!line.sel)M.setSel(line,true);
      if(drag==="start")line.start=Math.min(pos(e),line.end-.03);
      else if(drag==="end")line.end=Math.max(pos(e),line.start+.03);
      else{line.start=Math.min(downPos,pos(e));line.end=Math.max(downPos,pos(e))}
      M.paintWave(line);
    });
    function endDrag(cancelled){
      if(!drag)return;
      var wasDrag=moved,kind=drag;drag=null;moved=false;
      if(!wasDrag){
        if(!cancelled&&kind==="new"&&!line._longFired&&
           !(line._suppressUntil&&Date.now()<line._suppressUntil))M.setSel(line,!line.sel);
        return;
      }
      if(line.end-line.start<.03){line.start=0;line.end=1}
      M.paintWave(line);
    }
    if(line.cv)line.cv.addEventListener("pointerup",function(){endDrag(false)});
    if(line.cv)line.cv.addEventListener("pointercancel",function(){endDrag(true)});
    if(!isYt)M.loadLine(line,idx)
  });
  if(!M.current.lines.length)
    box.innerHTML='<div class="lesson-loading">No lines in this lesson yet</div>';
  if(window.MeerlyScript)window.MeerlyScript.paint(M,true);
  if(M.openView)M.openView(range);
  M.updateCount();
  if(M.current.type==="youtube"){if(M.ytOpen)M.ytOpen(M.current)}
  else if(M.ytClose)M.ytClose();
  /* No priming on open: Drive lines are still loading (one at a
     time) and priming would start every download at once. The
     Play tap primes the other lines then. */
}
M.loadLine=function loadLine(line,idx){
  window.MeerlyQueueLine(M,line,line.mediaEl,function(r){
    line.error=false;
    if(M.showWave)M.showWave(line);
    if(M.audioStore)M.refreshButtons();
    if(!r)return; /* waveform only — the line still plays */
    if(window.MeerlyFullSong&&window.MeerlyFullSong.isSegment(line)&&r.dur){
      var a=line.fsStart/r.dur,b=line.fsEnd/r.dur;
      line.peaks=r.p.map(function(_,i){
        return r.p[Math.min(r.p.length-1,
          Math.floor((a+(b-a)*i/BARS)*r.p.length))]});
      line.dur=line.fsEnd-line.fsStart;line.durKnown=true;
      if(line.durEl)line.durEl.textContent=fmtDur(line.dur);
      if(line.cv)line.cv.querySelectorAll("i").forEach(function(bar,i){
        bar.style.height=Math.max(14,Math.round(line.peaks[i]*100))+"%"});
      return;
    }
    line.peaks=r.p;line.dur=r.dur;line.durKnown=true;
    if(line.durEl)line.durEl.textContent=fmtDur(r.dur);
    if(line.cv)line.cv.querySelectorAll("i").forEach(function(bar,i){
      bar.style.height=Math.max(14,Math.round(r.p[i]*100))+"%"});
  },function(e){
    /* E3 · this line couldn't load — with the reason, not silent */
    line.error=true;line.sel=false;
    line.el.className="line line-error"+(M.captionMode?" caption-line":"");
    line.el.setAttribute("aria-disabled","true");line.el.tabIndex=-1;
    line.el.innerHTML='<span class="row1"><span class="label-block">'+
      (M.captionMode?'<span class="caption-num">'+(idx+1)+'</span>':'<span class="label">Line '+(idx+1)+'</span>')+
      '<span class="err-line-msg">This line couldn\'t load ('+
      (M.audioStore&&navigator.onLine===false?'no internet':window.MeerlyPlayError.reason(e,line.mediaEl))+')</span></span>'+
      '<button class="line-retry-btn" type="button">Retry</button></span>';
    line.el.querySelector(".line-retry-btn").onclick=function(){
      this.disabled=true;M.openLesson(M.lessons.indexOf(M.current),M.openRange)};
    M.updateCount();
  });
}
})(window.MeerlyStudent);
