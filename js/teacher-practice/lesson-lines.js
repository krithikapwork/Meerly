/* Teacher page: lesson rows incl. record/edit/delete/reorder controls, media load + cache. */
(function(M){
/* range (current lesson, student view only): scoped practice
   — ONLY those lines render (original numbers kept), the rest
   hidden entirely, never loaded/played. Teacher mode ignores
   range: teacher flow unchanged, every line shown. */
M.openLesson=function openLesson(i,asTeacher,lesson,range){
  var target=lesson||M.lessons[i];
  /* Lazy Drive lesson (v49), student view identical to the
     student page: load lines/captions on open, plain loading
     state, named Retry. Teacher local lessons carry their
     lines already and never take this path. */
  if(target&&target.driveFolderId&&!target.loaded){
    M.teacherMode=!!asTeacher;
    M.openRange=M.teacherMode?null:(range||null);
    M.current=target;
    M.$("teacherExtras").classList.toggle("hidden",!M.teacherMode);
    M.$("teacherViewBar").classList.toggle("hidden",!M.teacherMode);
    M.$("practiceStudentBtn").classList.toggle("hidden",!M.teacherMode);
    if(M.paintTestModeBar)M.paintTestModeBar();
    var gen=(M._openGen=(M._openGen||0)+1);
    M.$("lessonTitle").textContent=target.name;
    M.show("practiceScreen");
    var lbox=M.$("lines");
    lbox.innerHTML='<div class="lesson-loading">Loading '+
      esc(target.name)+'\u2026</div>';
    if(M.updateCount)M.updateCount();
    M.loadLesson(target).then(function(){
      if(gen!==M._openGen||M.current!==target)return;
      M.openLesson(i,asTeacher,target,range);
    },function(err){
      if(gen!==M._openGen||M.current!==target)return;
      lbox.innerHTML='<div class="lesson-loading">Couldn\'t load '+
        esc(target.name)+'</div>'+
        '<div class="lesson-loading lesson-error">'+
        esc(M.driveErrorMessage?M.driveErrorMessage(err):
          "Wait a moment, then Retry.")+'</div>'+
        '<button class="line-retry-btn lesson-retry" type="button">Retry</button>';
      lbox.querySelector(".lesson-retry").onclick=function(){
        this.disabled=true;M.openLesson(i,asTeacher,target,range)};
    });
    return;
  }
  if(range&&target&&target.lines&&target.lines.length){
    if(range.start>target.lines.length)range=null;
    else range={start:range.start,
      end:Math.min(range.end,target.lines.length)};
  }
  M.teacherMode=!!asTeacher;
  M.openRange=M.teacherMode?null:(range||null);
  M.$("teacherExtras").classList.toggle("hidden",!M.teacherMode);
  M.$("teacherViewBar").classList.toggle("hidden",!M.teacherMode);
  M.$("practiceStudentBtn").classList.toggle("hidden",!M.teacherMode);
  if(M.paintTestModeBar)M.paintTestModeBar();
  if(M.current)M.current.lines.forEach(function(l){
    if(l.media)try{l.media.pause()}catch(e){}});
  M.$("audioBox").innerHTML="";M.$("videoBox").innerHTML="";
  M._openGen=(M._openGen||0)+1;M._srcLoads={};M._loadChain=Promise.resolve();
  if(window.MeerlyPlayError)window.MeerlyPlayError.clear(M);
  M.current=lesson||M.lessons[i];
  /* caption mode is student-view only */
  M.captionMode=!M.teacherMode&&window.MeerlyCaptionMode(M.current.name);
  M.$("lessonTitle").textContent=M.current.name;M.show("practiceScreen");
  var backLabel=M.teacherMode?"Back — Your lessons":"Back — Lessons";
  M.$("practiceBack").setAttribute("aria-label",backLabel);
  M.$("practiceBack").title=backLabel;
  var box=M.$("lines");box.innerHTML="";box.classList.remove("has-playing");
  M.current.lines.forEach(function(line,idx){
    var inScope=window.MeerlyAssignment.inScope(M.openRange,idx);
    Object.assign(line,{inScope:inScope,sel:inScope,start:0,end:1,peaks:[],
      dur:line.ytEnd!=null?line.ytEnd-line.ytStart:
        (line.fsEnd!=null?line.fsEnd-line.fsStart:(line.dur||4)),
      error:false});
    if(!inScope){line.el=null;line.cv=null;line.media=null;
      line.hStart=null;line.hEnd=null;line.badge=null;
      line.durEl=null;return}
    var d=document.createElement("div");d.className="line"+(line.sel?" selected":"")+(M.captionMode?" caption-line":"");
    d.setAttribute("role","button");d.setAttribute("aria-pressed",String(line.sel));
    d.innerHTML=M.captionMode?
      '<span class="caption-num">'+(idx+1)+'</span>'+
      (window.MeerlyCaptionText(line,idx)?'<span class="caption-text">'+esc(window.MeerlyCaptionText(line,idx))+'</span>':'')+
      window.MeerlyNowBadge.html():
      '<span class="row1">'+TICK+
      '<span class="label-block"><span class="label">Line '+(idx+1)+
      (M.teacherMode&&window.MeerlyTeacher?window.MeerlyTeacher.stateIcon(window.MeerlyTeacher.lineState(line)):'')+'</span>'+
      (line.caption?'<span class="transcript"><span class="transcript-text">'+esc(line.caption)+'</span></span>':'')+
      '</span>'+window.MeerlyNowBadge.html()+
      '<span class="dur"></span>'+
      (M.teacherMode&&!line.bundled?
        '<button type="button" class="drag-handle" aria-label="Move Line '+(idx+1)+' — drag to reorder">'+M.GRIP+'</button>'+
        '<button type="button" class="edit-btn" aria-label="Edit Line '+(idx+1)+'">'+M.PENCIL+'</button>'+
        '<button type="button" class="trash-btn" aria-label="Delete Line '+(idx+1)+'">'+M.TRASH+'</button>':'')+
      '</span>'+
      '<span class="wave" aria-label="Drag to trim Line '+(idx+1)+'">'+waveBars(null)+
      '<span class="playhead"></span><span class="handle h-start"></span><span class="handle h-end"></span></span>';
    /* this line's own media element, src set once here and never
       swapped: iPhone lets an element that played inside a tap play
       again later, but refuses a fresh src outside one — that is
       what stopped line 2 following line 1 */
    var isYt=M.current.type==="youtube";
    var isVid=/video/.test(line.mimeType||line.mime||"");
    var media=isYt?null:document.createElement(isVid?"video":"audio");
    if(media){
    media.preload="none";
    if(isVid){media.playsInline=true;media.setAttribute("playsinline","");
      media.className="hidden";M.$("videoBox").appendChild(media)}
    else M.$("audioBox").appendChild(media);
    }
    if(media&&line.src&&(!line.id||!/^https?:/.test(line.src))){
      media.src=line.src;
      /* local/blob line: load now so it can prime in the Play tap.
         Drive lines wait for the single-fetch blob loader. */
      try{media.load()}catch(e){}}
    line.media=media;
    line.el=d;line.cv=d.querySelector(".wave");
    line.hStart=d.querySelector(".h-start");line.hEnd=d.querySelector(".h-end");
    line.badge=d.querySelector(".now-badge");line.durEl=d.querySelector(".dur");
    if(line.dur&&line.durEl)line.durEl.textContent=fmtDur(line.dur);
    box.appendChild(d);M.paintWave(line);
    d.title="Long-press to play from here";
    d.setAttribute("aria-label","Line "+(idx+1)+" — long-press to play from here");
    var suppressClickUntil=0;
    d.onclick=function(e){
      if(Date.now()<suppressClickUntil)return
      if((line.cv&&line.cv.contains(e.target))||line.error)return;
      if(e.target.closest(".edit-btn,.trash-btn,.delete-inline,.drag-handle"))return;
      line.sel=!line.sel;d.classList.toggle("selected",line.sel);
      d.setAttribute("aria-pressed",String(line.sel));M.updateCount();
      if(M.playing&&!line.sel&&(line===M.nowLine||(M.current&&M.current.type==="youtube")))M.skipLine();
    };
    /* long-press (hold still ~half a second) plays from this line,
       then the selected lines in order, looping around. A tap still
       toggles selection; moving the finger cancels the hold, so
       scrolling and waveform trimming are untouched. */
    var pressTimer=null,pressX=0,pressY=0,pressFired=false;
    function cancelPress(){clearTimeout(pressTimer);pressTimer=null;
      d.classList.remove("pressing")}
    d.addEventListener("contextmenu",function(e){e.preventDefault()});
    d.addEventListener("pointerdown",function(e){
      if(line.error||(e.button&&e.button!==0))return;
      if(e.target.closest(".edit-btn,.trash-btn,.delete-inline,.drag-handle"))return;
      /* finger-down is the gesture: prime every line's element now,
         so the long-press timer can start this line — and playback
         can advance through the rest — outside a tap */
      M.primeAll(M.playing?M.nowLine:null);
      pressFired=false;
      pressX=e.clientX;pressY=e.clientY;
      d.classList.add("pressing");
      clearTimeout(pressTimer);
      pressTimer=setTimeout(function(){
        pressTimer=null;d.classList.remove("pressing");
        suppressClickUntil=Date.now()+700;pressFired=true;
        if(line.cancelDrag)line.cancelDrag();
        try{if(navigator.vibrate)navigator.vibrate(10)}catch(err){}
        M.startFromLine(line);
      },550);
    });
    d.addEventListener("pointermove",function(e){
      if(pressTimer&&Math.hypot(e.clientX-pressX,e.clientY-pressY)>12)cancelPress();
    });
    d.addEventListener("pointerup",function(){
      cancelPress();
      /* if iPhone refused the timer-fired start, the release is a
         fresh gesture — start again inside it */
      if(pressFired){pressFired=false;
        if(M.playing&&M.segActive&&M.nowLine===line&&line.media&&line.media.paused)
          M.playLine(line,false);
        else if(!M.playing&&M.resumeLine===line){
          /* the timer-fired start was refused; this release is a
             fresh gesture — prime the rest and start here in it */
          M.primeAll(line);M.startFromLine(line)}}
    });
    d.addEventListener("pointercancel",cancelPress);
    d.addEventListener("pointerleave",cancelPress);
    if(M.teacherMode&&!line.bundled){
      /* position looked up at tap time — lines can be reordered */
      d.querySelector(".edit-btn").onclick=function(e){
        e.stopPropagation();M.stop();
        if(window.__teacherEditLine)
          window.__teacherEditLine(M.current.lines.indexOf(line))};
      /* delete is immediate; the Undo bar brings it back */
      d.querySelector(".trash-btn").onclick=function(e){
        e.stopPropagation();M.stop();
        if(window.__teacherDeleteLine)
          window.__teacherDeleteLine(M.current.lines.indexOf(line))};
      /* drag the grip to move this line; the others slide aside,
         and on drop the lines renumber and the files follow */
      var handle=d.querySelector(".drag-handle"),dragState=null;
      handle.onclick=function(e){e.stopPropagation()};
      handle.addEventListener("pointerdown",function(e){
        e.preventDefault();e.stopPropagation();
        if(M.playing)M.stop();
        dragState={id:e.pointerId,startY:e.clientY,
          idx:M.current.lines.indexOf(line),target:M.current.lines.indexOf(line),
          slot:d.offsetHeight+7,moved:false};
        try{handle.setPointerCapture(e.pointerId)}catch(err){}
        d.classList.add("dragging");
      });
      handle.addEventListener("pointermove",function(e){
        if(!dragState||e.pointerId!==dragState.id)return;
        var dy=e.clientY-dragState.startY;
        if(Math.abs(dy)>4)dragState.moved=true;
        d.style.transform="translateY("+dy+"px)";
        var target=Math.max(0,Math.min(M.current.lines.length-1,
          dragState.idx+Math.round(dy/dragState.slot)));
        dragState.target=target;
        M.current.lines.forEach(function(l,i){
          if(l===line)return;
          var shift=0;
          if(dragState.idx<target&&i>dragState.idx&&i<=target)shift=-dragState.slot;
          else if(target<dragState.idx&&i>=target&&i<dragState.idx)shift=dragState.slot;
          l.el.style.transform=shift?"translateY("+shift+"px)":"";
        });
      });
      var endDrag=function(commit){
        if(!dragState)return;
        var from=dragState.idx,to=dragState.target,moved=dragState.moved;
        dragState=null;
        d.classList.remove("dragging");
        M.current.lines.forEach(function(l){l.el.style.transform=""});
        if(commit&&moved)M.moveLine(from,to);
      };
      handle.addEventListener("pointerup",function(){endDrag(true)});
      handle.addEventListener("pointercancel",function(){endDrag(false)});
      handle.addEventListener("keydown",function(e){
        if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;
        e.preventDefault();
        if(M.playing)M.stop();
        var from=M.current.lines.indexOf(line);
        M.moveLine(from,from+(e.key==="ArrowUp"?-1:1));
        handle.focus();
      });
    }
    /* drag on the waveform trims; handles adjust the trim */
    var drag=null,preDrag=null;
    function pos(e){var r=line.cv.getBoundingClientRect();
      return Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))}
    /* a long-press that began on the waveform is a play, not a trim:
       put the trim and selection back as they were */
    line.cancelDrag=function(){
      if(preDrag){line.start=preDrag.start;line.end=preDrag.end;
        line.sel=preDrag.sel;d.classList.toggle("selected",line.sel);
        d.setAttribute("aria-pressed",String(line.sel));M.updateCount();
        preDrag=null}
      drag=null;M.paintWave(line);
    };
    if(line.cv)line.cv.addEventListener("pointerdown",function(e){
      try{line.cv.setPointerCapture(e.pointerId)}catch(err){}
      preDrag={start:line.start,end:line.end,sel:line.sel};
      if(e.target===line.hStart)drag="start";
      else if(e.target===line.hEnd)drag="end";
      else{drag="new";line.start=line.end=pos(e);
        line.sel=true;d.classList.add("selected");M.updateCount()}
      M.paintWave(line);
    });
    if(line.cv)line.cv.addEventListener("pointermove",function(e){
      if(!drag)return;
      if(drag==="start")line.start=Math.min(pos(e),line.end-.03);
      else if(drag==="end")line.end=Math.max(pos(e),line.start+.03);
      else line.end=pos(e);
      M.paintWave(line);
    });
    if(line.cv)line.cv.addEventListener("pointerup",function(){
      if(!drag)return; /* long-press already restored the trim */
      if(line.end<line.start){var t=line.start;line.start=line.end;line.end=t}
      if(line.end-line.start<.03){line.start=0;line.end=1}
      drag=null;preDrag=null;M.paintWave(line);
    });
    if(!isYt)M.loadLine(line,idx)
  });
  /* toggle is student-view only; the teacher waveform page
     keeps the English transcript */
  if(!M.current.lines.length)
    box.innerHTML='<div class="lesson-loading">No lines in this lesson yet</div>';
  if(window.MeerlyScript)window.MeerlyScript.paint(M,!M.teacherMode);
  M.updateCount();
  if(M.current.type==="youtube"){if(M.ytOpen)M.ytOpen(M.current)}
  else if(M.ytClose)M.ytClose();
}
M.loadLine=function loadLine(line,idx){
  window.MeerlyQueueLine(M,line,line.media,function(r){
    line.error=false;line.warmed=true;
    if(!r)return; /* waveform only — the line still plays */
    if(window.MeerlyFullSong&&window.MeerlyFullSong.isSegment(line)&&r.dur){
      var a=line.fsStart/r.dur,b=line.fsEnd/r.dur;
      line.peaks=r.p.map(function(_,i){
        return r.p[Math.min(r.p.length-1,
          Math.floor((a+(b-a)*i/BARS)*r.p.length))]});
      line.dur=line.fsEnd-line.fsStart;
      if(line.durEl)line.durEl.textContent=fmtDur(line.dur);
      if(line.cv)line.cv.querySelectorAll("i").forEach(function(bar,i){
        bar.style.height=Math.max(12,Math.round(line.peaks[i]*100))+"%"});
      return;
    }
    line.peaks=r.p;line.dur=r.dur;
    if(line.durEl)line.durEl.textContent=fmtDur(r.dur);
    if(line.cv)line.cv.querySelectorAll("i").forEach(function(bar,i){
      bar.style.height=Math.max(12,Math.round(r.p[i]*100))+"%"});
  },function(e){
    /* E3 · this line couldn't load — with the reason, not silent */
    line.error=true;line.sel=false;
    line.el.className="line line-error"+(M.captionMode?" caption-line":"");
    line.el.innerHTML='<span class="row1"><span class="label-block">'+
      (M.captionMode?'<span class="caption-num">'+(idx+1)+'</span>':'<span class="label">Line '+(idx+1)+'</span>')+
      '<span class="err-line-msg">This line couldn\'t load ('+
      window.MeerlyPlayError.reason(e,line.media)+')</span></span>'+
      '<button class="line-retry-btn" type="button">Retry</button>'+
      (M.teacherMode&&!line.bundled?'<button type="button" class="trash-btn" aria-label="Delete Line '+(idx+1)+'">'+M.TRASH+'</button>':'')+
      '</span>';
    line.el.querySelector(".line-retry-btn").onclick=function(){
      M.stop();M.openLesson(M.lessons.indexOf(M.current),M.teacherMode,M.current,M.openRange)};
    if(M.teacherMode&&!line.bundled){
      line.el.querySelector(".trash-btn").onclick=function(e){
        e.stopPropagation();M.stop();
        if(window.__teacherDeleteLine)
          window.__teacherDeleteLine(M.current.lines.indexOf(line))};
    }
    M.updateCount();
  });
}
})(window.MeerlyTeacherPractice);
