/* Teacher page playback: primed per-line media, loop, modes, long-press. */
(function(M){
M.mediaFor=function mediaFor(line){
  /* show this line's video if it has one, hide every other */
  if(M.current)M.current.lines.forEach(function(l){
    if(l.media&&l.media.tagName==="VIDEO")
      l.media.classList.toggle("hidden",l!==line)});
  return line.media;
}
M.pauseAllMedia=function pauseAllMedia(except){
  if(!M.current)return;
  M.current.lines.forEach(function(l){
    if(l.media&&l.media!==except)try{l.media.pause()}catch(e){}});
}
M.clearPlaying=function clearPlaying(){
  document.querySelectorAll(".playing-now,.waiting").forEach(function(e){
    e.classList.remove("playing-now","waiting")});
  M.$("lines").classList.remove("has-playing");
  if(M.current)M.current.lines.forEach(function(l){
    if(window.MeerlyNowBadge)window.MeerlyNowBadge.set(l.badge,"playing");
    if(l.cv)l.cv.querySelectorAll("i.played").forEach(function(b){b.classList.remove("played")});
    var cap=l.el&&l.el.querySelector(".transcript-text");
    if(cap){cap.classList.remove("cap-live");cap.style.transform=""}
  });
}
M.restoreYourTurnVolume=function restoreYourTurnVolume(){
  if(M._yourTurnMedia){
    try{M._yourTurnMedia.muted=false;M._yourTurnMedia.volume=1}catch(e){}
    M._yourTurnMedia=null}};
M.stop=function stop(keepResume){
  M.restoreYourTurnVolume();
  if(keepResume!==true)M.resumeLine=null;
  M.playing=false;M.nowLine=null;M.playGen++;M.segActive=false;M.segStarted=false;
  clearTimeout(M.timer);cancelAnimationFrame(M.raf);clearInterval(M.tickInt);
  M.pauseAllMedia(null);M.clearPlaying();
  M.$("playBtn").classList.remove("is-playing");
  M.$("playBtn").setAttribute("aria-pressed","false");
  M.$("playLabel").textContent="Play";
  M.paintTransport();
}
M.mode=function mode(){var m=document.querySelector('#modeList .mode[aria-checked="true"]');
  return m?m.dataset.mode:"along"}
M.selectedLines=function selectedLines(){
  return M.current?M.current.lines.filter(function(l){
    return l.sel&&!l.error&&l.inScope!==false}):[]}
/* the next selected line after this one, wrapping — the loop always
   follows the selection as it stands right now */
M.nextSelected=function nextSelected(line){
  var sel=M.selectedLines();if(!sel.length)return null;
  var i=M.current.lines.indexOf(line);
  for(var k=1;k<=M.current.lines.length;k++){
    var cand=M.current.lines[(i+k)%M.current.lines.length];
    if(cand.sel&&!cand.error&&cand.inScope!==false)return cand;
  }
  return sel[0];
}
M.skipLine=function skipLine(){
  M.restoreYourTurnVolume();
  clearTimeout(M.timer);cancelAnimationFrame(M.raf);clearInterval(M.tickInt);
  M.pauseAllMedia(null);
  var nxt=M.nowLine?M.nextSelected(M.nowLine):null;
  if(!nxt||(nxt===M.nowLine&&!M.nowLine.sel)){M.stop();return}
  M.playLine(nxt,false);
}
/* iPhone only lets a media element play outside a tap once that
   same element, with that same src, has actually started playing
   inside one — and swapping src on a shared element revokes it,
   which is why line 2 never followed line 1. So every line keeps
   its own element, and inside the Play tap (or the finger-down
   that starts a long-press) each unprimed one is played and then
   paused the moment playback really begins. Pausing in the same
   turn is not enough for a just-recorded line: its blob audio has
   not loaded yet, so the pause aborts the play before it starts,
   iPhone never unlocks the element, and playback dies when it
   advances to the new line. Waiting for the play() promise lets
   the element load and start inside the tap; the pause lands in
   the same instant, so no sound escapes. A line counts as primed
   only once that start is confirmed — a refused prime stays
   unprimed and is retried on the next tap. */
M.primeLine=function primeLine(l){
  var m=l.media;
  if(!m||m.dataset.primed||m.dataset.priming)return;
  m.dataset.priming="1";
  var tok=(l._primeTok=(l._primeTok||0)+1);
  function done(ok){
    if(tok!==l._primeTok)return; /* playLine took this element over */
    delete m.dataset.priming;
    if(ok)m.dataset.primed="1";else delete m.dataset.primed;
    try{m.volume=1;m.muted=false}catch(e){}
    if(M.playing&&M.nowLine===l)return; /* it is the line now playing */
    try{m.pause()}catch(e){}
    try{m.currentTime=(l.start||0)*(m.duration||l.dur||0)}catch(e){}
  }
  try{
    m.preload="auto";m.muted=false;
    try{m.volume=0}catch(e){} /* silent where volume is honoured */
    var pr=m.play();
    if(pr&&pr.then)pr.then(function(){done(true)},function(){done(false)});
    else done(true);
  }catch(e){done(false)}
}
M.primeAll=function primeAll(except){
  if(!M.current)return;
  M.current.lines.forEach(function(l){
    if(l.error||!l.media||l===except)return;
    if(M.playing&&l===M.nowLine)return;
    M.primeLine(l);
  });
}
/* park the next line's element at its trim start, ready to play the
   instant this segment ends */
M.prepareLine=function prepareLine(line){
  if(!line||!line.media||line===M.nowLine)return;
  var m=line.media;
  try{
    m.pause();
    m.playbackRate=+M.$("speed").value;
    try{m.preservesPitch=true;m.webkitPreservesPitch=true}catch(e){}
    if(m.readyState>=1&&m.duration)
      m.currentTime=window.MeerlyFullSong.isSegment(line)?
        window.MeerlyFullSong.segStart(line):line.start*m.duration;
  }catch(e){}
}
M.playLine=function playLine(line,again){
  if(!M.playing||!line)return;
  if(line._loadPromise&&!line.ready&&!line.error){
    var wgen=M.playGen;
    var to=setTimeout(function(){
      if(M.playing&&wgen===M.playGen){M.resumeLine=line;M.stop(true);
        window.MeerlyPlayError.show(M,M.current.lines.indexOf(line),"playback stalled")}},20000);
    line._loadPromise.then(function(ok){
      clearTimeout(to);
      if(!M.playing||wgen!==M.playGen)return;
      if(ok)M.playLine(line,again);
      else{M.resumeLine=line;M.stop(true);
        window.MeerlyPlayError.show(M,M.current.lines.indexOf(line),"file couldn't load")}});
    return;
  }
  var gen=++M.playGen;M.segActive=true;M.segStarted=false;
  clearTimeout(M.timer);cancelAnimationFrame(M.raf);clearInterval(M.tickInt);
  M.nowLine=line;
  var m=M.mediaFor(line),speed=(+M.$("speed").value>0?+M.$("speed").value:1);
  M.pauseAllMedia(m);
  M.clearPlaying();
  M.$("lines").classList.add("has-playing");
  line.el.classList.add("playing-now");
  if(window.MeerlyNowBadge)window.MeerlyNowBadge.set(line.badge,again?"again":"playing");
  M.$("playLabel").textContent="Playing";
  var _r=line.el.getBoundingClientRect?line.el.getBoundingClientRect():null,
      _b=_r&&line.el.parentElement?line.el.parentElement.getBoundingClientRect():null;
  if(!_r||!_b||_r.top<_b.top||_r.bottom>_b.bottom)line.el.scrollIntoView({block:"nearest",behavior:"smooth"});
  /* this line's own element, src set when the lesson opened and
     primed inside the tap — advancing is just play() on it, never
     a src swap, so iPhone allows it outside a tap */
  m.dataset.primed="1";
  line._primeTok=(line._primeTok||0)+1;delete m.dataset.priming;
  try{m.preload="auto";m.muted=false;m.volume=1}catch(e){}
  m.playbackRate=speed;
  try{m.preservesPitch=true;m.webkitPreservesPitch=true}catch(e){}
  var dur=m.duration||line.dur||0;
  try{m.pause()}catch(e){}
  var FS=window.MeerlyFullSong,seg=FS&&FS.isSegment(line);
  function segStartT(){return seg?FS.segStart(line):line.start*dur}
  if(m.readyState>=1&&m.duration){
    dur=m.duration;try{m.currentTime=segStartT()}catch(e){}
  }else{
    m.onloadedmetadata=function(){
      if(gen!==M.playGen)return;
      if(m.duration)dur=m.duration;
      if(M.playing&&M.segActive){
        try{m.currentTime=seg?FS.segStart(line):
          line.start*(m.duration||line.dur||0)}catch(e){}}};
  }
  var cap=line.el.querySelector(".transcript-text"),capShift=0;
  if(cap&&cap.scrollWidth>cap.parentElement.clientWidth){
    cap.classList.add("cap-live");
    capShift=cap.scrollWidth-cap.parentElement.clientWidth;
  }
  var bars=line.cv?line.cv.querySelectorAll("i"):[],head=line.cv?line.cv.querySelector(".playhead"):null;
  var retries=0;
  function endSegment(){
    if(gen!==M.playGen||!M.segActive)return;
    M.segActive=false;clearInterval(M.tickInt);cancelAnimationFrame(M.raf);
    /* straight to the next line: play() on its own element, which
       the tap already primed and prepareLine parked at its start */
    var d=m.duration||dur||line.dur||0;
    M.finish(line,seg?Math.max(0,FS.segEnd(line)-FS.segStart(line)):
      Math.max(0,(line.end-line.start)*d)||line.dur||0,again);
  }
  function failSegment(err){
    if(gen!==M.playGen||!M.segActive)return;
    /* Never skip silently to the next line: stop cleanly, keep
       the place, and say why. Tap Play retries this line. */
    M.segActive=false;clearInterval(M.tickInt);cancelAnimationFrame(M.raf);
    M.resumeLine=line;M.stop(true);
    window.MeerlyPlayError.show(M,M.current.lines.indexOf(line),
      window.MeerlyPlayError.reason(err,m));
  }
  function tryPlay(){
    if(!M.playing||gen!==M.playGen||!M.segActive)return;
    var pr;
    try{pr=m.play()}catch(e){onPlayFail(e);return}
    if(pr&&pr.then)pr.then(function(){
      if(gen===M.playGen&&M.segActive){M.segStarted=true;M.failStreak=0}
    },onPlayFail);
  }
  function onPlayFail(err){
    if(!M.playing||gen!==M.playGen||!M.segActive||M.segStarted)return;
    /* iPhone refused this element outside a tap — it was never
       really primed. Retrying or skipping only flashes through
       the lines in silence, so stop here instead: the next Play
       tap primes every line again and starts from this one,
       inside the tap. */
    if(err&&err.name==="NotAllowedError"){
      M.segActive=false;clearInterval(M.tickInt);cancelAnimationFrame(M.raf);
      delete m.dataset.primed;
      M.resumeLine=line;M.stop(true);
      window.MeerlyPlayError.show(M,M.current.lines.indexOf(line),"autoplay blocked");
      return;
    }
    /* a play() can still abort while the element loads — retry as
       it becomes able to play, don't stop the loop */
    if(retries<8){
      retries++;
      var retry=function(){
        m.removeEventListener("canplay",retry);
        if(M.playing&&gen===M.playGen&&M.segActive&&m.paused)tryPlay()};
      m.addEventListener("canplay",retry);
      setTimeout(retry,350);
      return;
    }
    failSegment(err);
  }
  m.onplaying=function(){if(gen===M.playGen){M.segStarted=true;M.failStreak=0}};
  /* backup advance if animation frames are throttled (phone locked
     or app backgrounded) — only a segment that started can end */
  m.onended=function(){
    if(M.playing&&gen===M.playGen&&M.segActive&&M.segStarted)endSegment()};
  m.onerror=function(){
    if(M.playing&&gen===M.playGen&&M.segActive)failSegment(null)};
  var lastCt=-1,lastProgress=Date.now(),stallRetried=false;
  var portionVerified=false,reseeks=0,lastReseek=0;
  function tickBody(){
    if(!M.playing||gen!==M.playGen||!M.segActive)return false;
    if(Math.abs((m.currentTime||0)-lastCt)>0.01){
      lastCt=m.currentTime||0;lastProgress=Date.now()}
    else if(Date.now()-lastProgress>3000){
      if(!stallRetried){stallRetried=true;lastProgress=Date.now();
        try{m.load();m.currentTime=segStartT()}catch(e){}
        m.muted=false;m.volume=1;tryPlay();
      }else{failSegment({reason:"playback stalled"});return false}}
    if(m.readyState>=1&&m.duration)dur=m.duration;
    var start=seg?FS.segStart(line):line.start*dur,
        end=seg?FS.segEnd(line):line.end*dur; /* trim edits apply live */
    var t=m.currentTime||0;
    /* Portion loop guard: a dropped seek (iOS play() on an ended
       element restarts at 0) leaves playback BEFORE the portion
       start, and it would play the whole line from the beginning
       on every loop. Until the clock is seen inside the portion,
       seek back to its start, throttled. Covers Practice along,
       Repeat after and Repeat twice, audio and full-song. */
    if(!portionVerified&&dur&&!m.paused&&!m.ended&&
       t>=start-0.25&&(!end||t<=end+0.25))portionVerified=true;
    if(!portionVerified&&dur&&!m.paused&&
       (t<start-0.25||(end&&t>end+0.25))&&
       reseeks<3&&Date.now()-lastReseek>700){
      reseeks++;lastReseek=Date.now();
      try{m.currentTime=start}catch(e){}
    }
    /* only a segment really moving counts as started — a stale
       ended/currentTime from this element's last play must not
       end this segment before it begins */
    if(!M.segStarted&&!m.paused&&!m.ended&&m.readyState>=2&&
       t>start+0.02&&(!end||t<end)){
      M.segStarted=true;M.failStreak=0;
    }
    var paintT=M.segStarted?t:start;
    var prog=seg?FS.segFrac(line,paintT):
      (dur?Math.min(1,Math.max(0,paintT/dur)):0);
    if(head)head.style.left=(prog*100)+"%";
    /* only the selected portion turns yellow as it plays — bars
       before the trim start (and past its end) stay as they were */
    bars.forEach(function(bar,i){var mid=(i+.5)/BARS;
      bar.classList.toggle("played",
        mid>=line.start&&mid<=line.end&&mid<=prog)});
    if(capShift){
      var p=end>start?Math.min(1,Math.max(0,(paintT-start)/(end-start))):0;
      cap.style.transform="translateX("+(-capShift*p)+"px)";
    }
    if(M.segStarted&&portionVerified&&(m.ended||((seg||line.end<0.999)&&end&&t>=end&&t>start))){
      endSegment();return false;
    }
    return true;
  }
  var rafLoop=function(){if(tickBody())M.raf=requestAnimationFrame(rafLoop)};
  /* interval as well as rAF: the advance must not depend on frames */
  M.tickInt=setInterval(tickBody,200);
  /* park the next selected line at its start while this one plays,
     so the advance is a bare play() with nothing left to load */
  M.prepareLine(M.nextSelected(line));
  /* play() inside the tap itself for the first line — iPhone
     refuses it after an await; later lines are already primed */
  tryPlay();
  rafLoop();
}
M.finish=function finish(line,len,again){
  if(!M.playing)return;
  var gen=M.playGen,md=M.mode(),speed=+M.$("speed").value;
  if(md==="repeat"||md==="twice"){
    try{M.mediaFor(line).pause()}catch(e){}
    /* your turn: pause for the length of the portion, playhead sweeping */
    line.el.classList.remove("playing-now");
    line.el.classList.add("waiting");
    if(window.MeerlyNowBadge)window.MeerlyNowBadge.set(line.badge,"yourturn");
    M.$("playLabel").textContent="Your turn";
    var bars=line.cv?line.cv.querySelectorAll("i"):[],head=line.cv?line.cv.querySelector(".playhead"):null;
    bars.forEach(function(b){b.classList.remove("played")});
    var waitMs=Math.max(200,len*1000/speed),t0=Date.now();
    var sweep=function(){
      if(!M.playing||gen!==M.playGen||M.nowLine!==line)return;
      var p=Math.min(1,(Date.now()-t0)/waitMs);
      var pos=line.start+(line.end-line.start)*p;
      if(head)head.style.left=(pos*100)+"%";
      bars.forEach(function(bar,i){
        bar.classList.toggle("played",(i+.5)/BARS>=line.start&&(i+.5)/BARS<=pos)});
      if(p<1)M.raf=requestAnimationFrame(sweep);
    };
    sweep();
    /* Your-turn volume: 0% (default) is the silent pause as
       before; above 0 the same portion replays quietly while
       she repeats. Normal volume restored before the next
       line / the again round (playLine also sets volume 1). */
    var ytVol=window.MeerlyYourTurnVolume?window.MeerlyYourTurnVolume():0;
    if(ytVol>0){
      var m=M.mediaFor(line),FS=window.MeerlyFullSong;
      var startT=FS&&FS.isSegment(line)?FS.segStart(line)
        :(line.start||0)*(m.duration||line.dur||0);
      M._yourTurnMedia=m;
      try{m.currentTime=startT;m.muted=false;
        m.volume=ytVol/100;m.playbackRate=speed;
        var pr=m.play();if(pr&&pr.catch)pr.catch(function(e){m._yourTurnError=e});
      }catch(e){}
    }
    if(!(md==="twice"&&!again))M.prepareLine(M.nextSelected(line));
    M.timer=setTimeout(function(){
      M.restoreYourTurnVolume();
      if(!M.playing||gen!==M.playGen)return;
      if(md==="twice"&&!again){M.playLine(line,true);return}
      var nxt=M.nextSelected(line);
      if(nxt)M.playLine(nxt,false);else M.stop();
    },waitMs);
    return;
  }
  var nxt2=M.nextSelected(line);
  if(nxt2)M.playLine(nxt2,false);else M.stop();
}
/* long-press a line: play from that line (its trimmed portion),
   then the selected lines after it in order, wrapping around and
   looping. Selection itself is left as it is. */
M.startFromLine=function startFromLine(line){
  if(!M.current||!line||line.error)return;
  M.playing=true;M.failStreak=0;M.resumeLine=null;
  window.MeerlyPlayError.clear(M);
  M.$("playBtn").classList.add("is-playing");
  M.$("playBtn").setAttribute("aria-pressed","true");
  M.$("playLabel").textContent="Playing";
  M.paintTransport();
  M.playLine(line,false);
}
M.$("playBtn").onclick=function(){
  if(M.playing){M.stop();return}
  if(!M.current)return;
  var sel=M.selectedLines();
  if(!sel.length&&!(M.resumeLine&&M.current.lines.indexOf(M.resumeLine)>=0&&!M.resumeLine.error)){
    M.$("selectCount").textContent="Pick a line first";
    setTimeout(M.updateCount,1400);
    return;
  }
  var start=(M.resumeLine&&M.current.lines.indexOf(M.resumeLine)>=0&&!M.resumeLine.error)
    ?M.resumeLine:sel[0];
  /* inside this tap: prime every other line's element so playback
     can advance and loop on iPhone without another tap */
  M.primeAll(start);
  M.startFromLine(start);
};
M.$("stopBtn").onclick=M.stop;
})(window.MeerlyTeacherPractice);
