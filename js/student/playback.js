/* Student playback: primed per-line media, selection, play/stop, loop, modes. Do not swap src on a shared element (iOS). */
(function(M){
M.mediaFor=function mediaFor(line){return line.mediaEl}
/* Prime one line's element inside a tap: a muted play()+pause()
   is what grants that element permission to start later without
   a tap of its own. Each element needs this once; its src never
   changes afterwards, so the permission is never lost. */
M.primeEl=function primeEl(m,line){
  if(!m||m._primed)return;
  m._primed=true;
  try{
    m.muted=true;
    var pr=m.play();
    if(pr&&pr.catch)pr.catch(function(e){m._primeError=e});
    m.pause();
    /* park at the portion start, never 0: a loop back to this
       line must begin inside the selected portion */
    var FS=window.MeerlyFullSong;
    try{m.currentTime=line?(FS&&FS.isSegment(line)?FS.segStart(line)
      :(line.start||0)*(m.duration||line.dur||0)):0}catch(e){}
  }catch(e){}
  m.muted=false;
}
/* Prime every selected line (plus `extra`, e.g. a long-pressed
   line about to join the selection), never the line currently
   playing or in its repeat pause. Must run synchronously inside
   a tap handler. */
M.primeSelected=function primeSelected(extra){
  if(!M.current)return;
  M.current.lines.forEach(function(l,i){
    if(l.error||l.inScope===false)return;
    if(M.playing&&i===M.cur)return;
    if(l.sel||l===extra)M.primeEl(l.mediaEl,l);
  });
}
M.setSel=function setSel(line,val){
  if(line.inScope===false)val=false; /* scoped out: never joins */
  line.sel=val;
  if(line.el){line.el.classList.toggle("selected",val);
    line.el.setAttribute("aria-pressed",String(val))}
  M.updateCount();
  /* Deselecting the line that is playing (or in its repeat pause)
     skips it straight away. Any other deselection simply removes
     that line from what plays next: selection is read live at
     every advance, never snapshotted when Play is tapped, so
     selecting/deselecting/trimming during playback all count. */
  if(!M.bulkSel&&M.playing&&M.current&&!val&&M.current.lines[M.cur]===line)M.skipCurrent();
}
M.nextSelected=function nextSelected(from){
  if(!M.current)return -1;
  var n=M.current.lines.length;
  for(var k=0;k<n;k++){
    var i=from<0?k:(from+1+k)%n,l=M.current.lines[i];
    if(l.sel&&!l.error&&l.inScope!==false)return i;
  }
  return -1;
}
M.clearPlaying=function clearPlaying(){
  document.querySelectorAll(".playing-now,.waiting").forEach(function(e){
    e.classList.remove("playing-now","waiting")});
  M.$("lines").classList.remove("has-playing");
  if(M.current)M.current.lines.forEach(function(l){
    if(window.MeerlyNowBadge)window.MeerlyNowBadge.set(l.badge,"playing");
    if(l.cv){l.cv.querySelectorAll("i.played").forEach(function(b){b.classList.remove("played")});
      var head=l.cv.querySelector(".playhead");
      if(head)head.style.left=(l.start*100)+"%"}
    var cap=l.el&&l.el.querySelector(".transcript-text");
    if(cap){cap.classList.remove("cap-live");cap.style.transform=""}
  });
}
M.restoreYourTurnVolume=function restoreYourTurnVolume(){
  if(M._yourTurnMedia){
    try{M._yourTurnMedia.muted=false;M._yourTurnMedia.volume=1}catch(e){}
    M._yourTurnMedia=null}};
M.stop=function stop(){
  M.restoreYourTurnVolume();
  if(M.curMedia)M.curMedia.pause();
  M.seg++;M.playing=false;M.cur=-1;M.curMedia=null;M.resumeIdx=null;M.pendingGestureIdx=null;
  clearTimeout(M.timer);cancelAnimationFrame(M.raf);
  if(M.current)M.current.lines.forEach(function(l){
    if(l.mediaEl){l.mediaEl.onended=null;l.mediaEl.pause();
      /* Clear a finished line's "ended" state now, while nothing
         is playing, so the next Play starts from a clean element
         instead of one still sitting at its end. */
      if(l.mediaEl.ended){try{l.mediaEl.currentTime=0}catch(e){}}}});
  M.clearPlaying();
  M.$("playBtn").classList.remove("is-playing");
  M.$("playBtn").setAttribute("aria-pressed","false");
  M.$("playLabel").textContent="Play";
  M.refreshButtons();
}
/* iOS refused an automatic start (no tap behind it). Never leave a
   stuck "Playing" with no sound, and never lose the place: the
   next tap on Play resumes at this line, not back at line 1. */
M.blockedStop=function blockedStop(idx,reason){
  M.stop();M.resumeIdx=idx;
  window.MeerlyPlayError.show(M,idx,reason||"autoplay blocked");
}
M.failStop=function failStop(idx,err,media){
  M.blockedStop(idx,window.MeerlyPlayError.reason(err,media));
}
M.startPlayback=function startPlayback(idx,fromTimer){
  if(!M.current||idx<0)return;
  window.MeerlyPlayError.clear(M);
  M.resumeIdx=null;
  if(M.beginStep)idx=M.beginStep(idx);
  M.playing=true;M.cur=-1;
  M.$("playBtn").classList.add("is-playing");
  M.$("playBtn").setAttribute("aria-pressed","true");
  M.$("playLabel").textContent="Playing";
  M.refreshButtons();
  M.playLine(idx,fromTimer,M.turnNow?M.turnNow():0);
}
/* Long-press entry point: this line first (selected if it wasn't),
   then the selected lines in order, wrapping — advance() already
   walks nextSelected(cur) around the loop. */
M.startFromLine=function startFromLine(idx,fromTimer){
  if(!M.current)return;
  var line=M.current.lines[idx];
  if(!line||line.error||line.inScope===false)return;
  if(!line.sel&&!M.beginStep)M.setSel(line,true);
  M.startPlayback(idx,fromTimer);
}
M.mode=function mode(){var m=document.querySelector('#modeList .mode[aria-checked="true"]');
  return m?m.dataset.mode:"along"}
M.skipCurrent=function skipCurrent(){
  M.restoreYourTurnVolume();
  M.seg++;clearTimeout(M.timer);cancelAnimationFrame(M.raf);
  if(M.curMedia)M.curMedia.pause();
  M.advance();
}
M.advance=function advance(){
  if(!M.playing)return;
  /* Next selected line after the current one, wrapping to the
     first selected — playback always loops the selection. */
  var idx=M.nextSelected(M.cur);
  if(idx<0){M.stop();return}
  M.playLine(idx);
}
M.playLine=function playLine(idx,fromTimer,turn){
  var waitLine=M.current.lines[idx];
  if(waitLine&&waitLine._loadPromise&&!waitLine.ready&&!waitLine.error){
    var wseg=M.seg;
    var to=setTimeout(function(){
      if(M.playing&&wseg===M.seg)
        M.failStop(idx,{reason:"playback stalled"},waitLine.mediaEl)},M.current.whole?300000:20000);
    waitLine._loadPromise.then(function(ok){
      clearTimeout(to);
      if(!M.playing||wseg!==M.seg)return;
      if(ok)M.playLine(idx,fromTimer);
      else M.failStop(idx,{reason:"file couldn't load"},waitLine.mediaEl)});
    return;
  }
  var mySeg=++M.seg;
  M.cur=idx;
  var line=M.current.lines[idx],m=M.mediaFor(line);
  if(M.turnMedia)m=M.turnMedia(m,turn);
  M.curMedia=m;
  clearTimeout(M.timer);
  /* This line's own primed element — src never swaps, so iOS
     lets it start from the previous line's ended event, a trim
     cut, or a repeat-pause timer with no fresh tap. Every other
     line's element is silenced. */
  M.current.lines.forEach(function(l){
    if(l!==line&&l.mediaEl){l.mediaEl.onended=null;l.mediaEl.pause()}});
  if(M.setGuide)M.setGuide(m,turn);
  else{m.muted=false;m.volume=1}
  try{m.preservesPitch=true}catch(e){}
  m.playbackRate=(+M.$("speed").value>0?+M.$("speed").value:1);
  if(line.end-line.start<0.02999){line.start=0;line.end=1}
  var startFrac=line.start,previousEnd=line.end;
  var FS=window.MeerlyFullSong,seg=FS&&FS.isSegment(line);
  function segStartT(){return seg?FS.segStart(line):startFrac*dur}
  function segEndT(d){return seg?FS.segEnd(line):
    (d?(line.end<0.999?line.end*d:d):Infinity)}
  /* Until this element's metadata lands, only the decoded
     duration of THIS line counts. */
  var metaReady=m.readyState>=1;
  function knownDur(){return (metaReady&&isFinite(m.duration)&&m.duration)?m.duration
    :(line.durKnown?line.dur:0)}
  var dur=knownDur(),startT=segStartT();
  /* A trimmed portion must not be judged against the previous
     line's clock: while a seek to the trim start is still in
     flight, currentTime can still read past the trim end, which
     used to skip the portion instantly. The end check only arms
     once playback is actually inside the selected portion. */
  var seekPending=false,reseeks=0,lastReseek=0,armed=false,t0=Date.now(),endHandled=false,pausedSince=0;
  /* Has this element actually started sounding in THIS segment?
     On a loop back to a line, or a fresh Play after Stop, the
     element still carries its previous run's state: ended=true,
     currentTime at the duration, paused. Judging that stale state
     as "this line already finished" advanced instantly to the
     next line, which was stale too — the lines flashed in a cycle
     and the repeated play() calls kept interrupting each other,
     so nothing ever sounded. No end check may fire until playback
     has genuinely begun this time around. */
  var started=false,lastCt=-1,lastProgress=Date.now(),stallRetried=false;
  if(m._startedHandler)m.removeEventListener("playing",m._startedHandler);
  m._startedHandler=function(){if(mySeg===M.seg)started=true};
  m.addEventListener("playing",m._startedHandler);
  function watchSeeked(){
    m.addEventListener("seeked",function h(){
      m.removeEventListener("seeked",h);
      if(mySeg===M.seg)seekPending=false;
    });
    setTimeout(function(){if(mySeg===M.seg)seekPending=false},900);
  }
  function seekToStart(){
    seekPending=true;
    try{m.currentTime=startT;watchSeeked()}
    catch(e){seekPending=false}
  }
  /* Resume, and the long line on the waveform: a share of the part played. */
  function spot(share){return startT+share*(segEndT(dur)-startT)}
  M.seekTo=function(share){
    if(mySeg!==M.seg||!M.playing||!dur)return;
    seekPending=true;lastProgress=Date.now();
    try{m.currentTime=spot(Math.min(share,.98));watchSeeked()}catch(e){seekPending=false}
  };
  var from=M.resumeAt;M.resumeAt=null;
  if(from!=null&&dur){
    if(m.ended||Math.abs(m.currentTime-spot(from))>0.08)M.seekTo(from);
  }else if(m.ended||(dur&&Math.abs(m.currentTime-startT)>0.08))seekToStart();
  if(!metaReady){
    m.addEventListener("loadedmetadata",function h(){
      m.removeEventListener("loadedmetadata",h);
      if(mySeg!==M.seg||!M.playing)return;
      metaReady=true;
      dur=knownDur();startT=segStartT();
      /* iOS can drop a seek issued before metadata — redo it now,
         but only if playback hasn't already reached the portion.
         A clock still sitting past the portion's end is the
         previous run's leftover, not progress, so seek then too. */
      if(dur&&((startFrac>0&&m.currentTime<startT-0.08)||
         ((m.paused||m.ended)&&m.currentTime>segEndT(dur))))seekToStart();
    });
  }
  function handleEnd(){
    if(endHandled||!M.playing||mySeg!==M.seg)return;
    endHandled=true;
    cancelAnimationFrame(M.raf);
    var d=knownDur();
    var endT=seg?FS.segEnd(line):
      (d?(line.end<0.999?line.end*d:d):m.currentTime);
    /* Only a trimmed portion is cut short with pause(). A full
       line ends on its own and the next line's play() is called
       synchronously from here — inside the ended event — which is
       the sequence iOS honours for a playlist. Pausing first and
       advancing from a rAF poll is what stranded line 2. */
    if(seg||line.end<0.999)m.pause();
    // Replay through the same segment boundaries, including full recordings.
    if(M.nextStep){
      const step=M.nextStep(turn||0);
      if(step)M.playLine(step.idx,false,step.turn);else M.stop();
      return;
    }
    M.finish(line,Math.max(0,endT-startT),+M.$("speed").value,mySeg);
  }
  m.onended=handleEnd;
  m.onerror=function(){
    if(mySeg===M.seg&&M.playing&&!endHandled)M.failStop(idx,null,m)};
  /* play() FIRST, before any UI work: on the first line this runs
     straight inside the tap; on later lines straight inside the
     previous line's ended event. No await, no load(), no pause()
     in between — each of those can lose iOS's permission to play
     without a fresh tap. */
  var retries=0;
  function tryPlay(){
    var pr;
    try{pr=m.play()}catch(e){pr=null;onPlayError(e);return}
    if(pr&&pr.catch)pr.catch(onPlayError);
  }
  function onPlayError(err){
    if(mySeg!==M.seg||!M.playing||endHandled)return;
    if(m&&!m.paused)return;
    if(turn&&m!==line.mediaEl&&M.dropGuide&&!(err&&err.name==="AbortError")){
      M.dropGuide();M.playLine(idx,false,turn);return;
    }
    /* AbortError: a seek interrupted the start — retry.
       NotAllowedError: iOS wants a tap. A long-press timer attempt
       hands over to the release; an automatic advance retries
       once the line can play, then keeps the place for Play. */
    if(fromTimer&&err&&err.name==="NotAllowedError"){
      M.stop();M.pendingGestureIdx=idx;M.resumeIdx=idx;return;
    }
    if(err&&err.name==="AbortError"&&retries<10||retries<1){
      /* A restart seek on a finished element can take a while to
         settle on iOS; keep retrying the start while it does,
         rather than giving up after a few hundred milliseconds. */
      retries++;
      setTimeout(function(){
        if(mySeg===M.seg&&M.playing&&m.paused&&!endHandled)tryPlay();
      },err&&err.name==="AbortError"?160:300);
      return;
    }
    if(fromTimer){M.stop();M.pendingGestureIdx=idx;M.resumeIdx=idx;
      window.MeerlyPlayError.show(M,idx,window.MeerlyPlayError.reason(err,m));return}
    M.failStop(idx,err,m);
  }
  tryPlay();
  M.clearPlaying();
  M.$("lines").classList.add("has-playing");
  line.el.classList.add(turn?"waiting":"playing-now");
  if(M.paintView)M.paintView();
  var _r=line.el.getBoundingClientRect?line.el.getBoundingClientRect():null,
      _b=_r&&line.el.parentElement?line.el.parentElement.getBoundingClientRect():null;
  if(M.centreLine)M.centreLine(line.el);
  else if(!_r||!_b||_r.top<_b.top||_r.bottom>_b.bottom)line.el.scrollIntoView({block:"nearest",behavior:"smooth"});
  var cap=line.el.querySelector(".transcript-text"),capShift=0;
  if(cap&&cap.scrollWidth>cap.parentElement.clientWidth){
    cap.classList.add("cap-live");
    capShift=cap.scrollWidth-cap.parentElement.clientWidth;
  }
  var bars=line.cv?line.cv.querySelectorAll("i"):[],head=line.cv?line.cv.querySelector(".playhead"):null;
  cancelAnimationFrame(M.raf);
  var tick=function(){
    if(!M.playing||mySeg!==M.seg||endHandled)return;
    var d=knownDur();
    startFrac=line.start;
    if(d){dur=d;startT=segStartT();
      if(!seg){line.dur=d;line.durKnown=true}}
    /* Full line: play to the real end (never a guessed duration),
       ended event advances. Trimmed line: end is read live, so
       re-trimming counts, and the tick cuts it at the trim end. */
    var endT=seg?FS.segEnd(line):
      (dur?(line.end<0.999?line.end*dur:dur):Infinity);
    var ct=m.currentTime;
    // When a handle moves past the playhead, stay on this line.
    const shortened=line.end<previousEnd;
    previousEnd=line.end;
    if(M.liveTrim&&dur&&!seekPending&&(ct<startT-.025||(shortened&&ct>=endT))){
      armed=false;seekToStart();
    }
    if(M.paintProgress&&endT>startT)M.paintProgress((ct-startT)/(endT-startT));
    if(Math.abs(ct-lastCt)>0.01){lastCt=ct;lastProgress=Date.now()}
    else if(Date.now()-lastProgress>3000&&!endHandled){
      if(!stallRetried){stallRetried=true;lastProgress=Date.now();
        /* one automatic reload/re-prime retry before giving up */
        try{m.load();m.currentTime=startT}catch(e){}
        if(M.setGuide)M.setGuide(m,turn);else{m.muted=false;m.volume=1}
        tryPlay();
      }else if(turn&&m!==line.mediaEl&&M.dropGuide){
        M.dropGuide();M.playLine(idx,false,turn);return;
      }else{M.failStop(idx,{reason:"playback stalled"},m);return}}
    if(dur){
      if(head)head.style.left=((seg?FS.segFrac(line,ct):ct/dur)*100)+"%";
      /* Only the selected portion fills as it plays: bars before
         the trim start (and after its end) never turn yellow,
         even though the playhead is past them. Trim bounds are
         read live, so re-trimming during playback counts. */
      bars.forEach(function(bar,i){var mid=(i+.5)/BARS;
        bar.classList.toggle("played",
          mid>=line.start&&mid<=line.end&&
          mid<=(seg?FS.segFrac(line,ct):ct/dur))});
    }
    if(capShift&&dur&&isFinite(endT)&&endT>startT){
      var p=Math.min(1,Math.max(0,(ct-startT)/(endT-startT)));
      cap.style.transform="translateX("+(-capShift*p)+"px)";
    }
    if(!m.paused&&!m.ended)started=true;
    if(started&&!seekPending&&dur&&ct>=startT-0.15&&ct<=endT+0.05)armed=true;
    /* Portion loop guard: if the seek to the portion start was
       dropped (iOS, esp. play() on an ended element restarting
       at 0), playback sits BEFORE the portion or past its end
       and never arms — seek again, throttled, until inside.
       Every advance/loop/mode lands here, so the portion is
       respected on each repeat, not just the first play. */
    if(started&&!armed&&dur&&!seekPending&&
       (ct<startT-0.25||ct>endT+0.25)&&
       reseeks<3&&Date.now()-lastReseek>700){
      reseeks++;lastReseek=Date.now();seekToStart();
    }
    /* ended/paused-at-the-end only mean "finished" once this
       segment has actually played — before that they are the
       previous run's leftover state (see `started` above). */
    if(started&&m.ended&&Date.now()-t0>250){handleEnd();return}
    if(armed&&(seg||line.end<0.999)&&ct>=endT-0.03){handleEnd();return}
    /* Safety net only: a full line that reaches its end and sits
       paused without an ended event (seen in webviews) still
       advances — but never pre-empts a line that is playing. */
    if(started&&armed&&dur&&ct>=endT-0.05&&m.paused&&!seekPending){
      if(!pausedSince)pausedSince=Date.now();
      else if(Date.now()-pausedSince>700){handleEnd();return}
    }else pausedSince=0;
    M.raf=requestAnimationFrame(tick);
  };
  tick();
}
M.finish=function finish(line,len,speed,mySeg){
  if(!M.playing||mySeg!==M.seg)return;
  cancelAnimationFrame(M.raf);
  /* Practice along: straight to the next selected line.
     Repeat after teacher: one line-length pause to repeat.
     Repeat twice: two line-length pauses. Then loop. */
  var pauses=M.mode()==="along"?0:M.mode()==="repeat"?1:2;
  if(!pauses||!(len>0)){M.advance();return}
  line.el.classList.remove("playing-now");
  line.el.classList.add("waiting");
  if(window.MeerlyNowBadge)window.MeerlyNowBadge.set(line.badge,"yourturn");
  /* Your-turn volume: 0% (default) is the silent pause as
     before; above 0 the same portion replays quietly while
     she repeats, once per pause window, then normal volume
     is restored before the next line. */
  var ytVol=window.MeerlyYourTurnVolume?window.MeerlyYourTurnVolume():0;
  if(ytVol>0){
    var m=M.mediaFor(line),FS=window.MeerlyFullSong;
    var startT=FS&&FS.isSegment(line)?FS.segStart(line)
      :(line.start||0)*(m.duration||line.dur||0);
    var replays=pauses;
    M._yourTurnMedia=m;
    var replay=function(){
      if(!M.playing||mySeg!==M.seg||replays<=0)return;
      replays--;
      try{m.currentTime=startT;m.muted=false;
        m.volume=ytVol/100;m.playbackRate=speed;
        var pr=m.play();if(pr&&pr.catch)pr.catch(function(e){m._yourTurnError=e});
      }catch(e){}
    };
    m.onended=function(){
      if(replays>0)replay();
      else{try{m.pause()}catch(e){}}};
    replay();
  }
  M.timer=setTimeout(function(){
    M.restoreYourTurnVolume();
    if(M.playing&&mySeg===M.seg)M.advance();
  },pauses*len*1000/speed);
}
M.playStartIndex=function(){
  var resume=M.current.lines[M.resumeIdx];
  return resume&&resume.sel&&!resume.error&&resume.inScope!==false
    ?M.resumeIdx:M.nextSelected(-1);
};
M.$("playBtn").onclick=function(){
  if(M.playing){M.stop();return}
  if(!M.current)return;
  /* Resume where an automatic start was refused, else from the
     first selected line. Either way play() runs inside this tap. */
  var idx=M.playStartIndex();
  if(idx<0)return;
  try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch(e){}
  /* Inside this tap: prime every selected line's element so
     each later line (and the loop) can start on its own. The
     first line plays unmuted straight from the tap. */
  M.current.lines.forEach(function(l,i){
    if(i!==idx&&l.sel&&!l.error)M.primeEl(l.mediaEl,l)});
  M.startPlayback(idx,false);
};
M.$("stopBtn").onclick=M.stop;
})(window.MeerlyStudent);
