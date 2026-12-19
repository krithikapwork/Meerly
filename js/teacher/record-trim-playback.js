/* Teacher: trim drag + play back of the take with sweeping cursor. */
(function(M){
/* trim drag, only after Stop */
(function(){
  var w=M.$("takeWave"),drag=null;
  function pos(e){var r=w.getBoundingClientRect();
    return Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))}
  w.addEventListener("pointerdown",function(e){
    if(M.phase!=="stopped")return;
    try{w.setPointerCapture(e.pointerId)}catch(err){}
    if(e.target.classList.contains("h-start"))drag="start";
    else if(e.target.classList.contains("h-end"))drag="end";
    else{drag="new";M.trimStart=M.trimEnd=pos(e)}
    M.paintTakeWave();
  });
  w.addEventListener("pointermove",function(e){
    if(!drag)return;
    if(drag==="start")M.trimStart=Math.min(pos(e),M.trimEnd-.03);
    else if(drag==="end")M.trimEnd=Math.max(pos(e),M.trimStart+.03);
    else M.trimEnd=pos(e);
    M.paintTakeWave();
  });
  w.addEventListener("pointerup",function(){
    if(M.trimEnd<M.trimStart){var t=M.trimStart;M.trimStart=M.trimEnd;M.trimEnd=t}
    if(M.trimEnd-M.trimStart<.03){M.trimStart=0;M.trimEnd=1}
    drag=null;M.paintTakeWave();
  });
})();
/* playback of the trimmed take, cursor sweeping the waveform */
M.playRaf=null;
M.takeLength=function takeLength(){
  /* recorded blobs can report Infinity until seeked; the decoded
     take length is the honest scale for the cursor either way */
  return isFinite(M.playEl.duration)&&M.playEl.duration>0?M.playEl.duration:M.takeDur;
}
M.stopPlayback=function stopPlayback(){
  clearInterval(M.playInt);cancelAnimationFrame(M.playRaf);M.playEl.pause();
  M.$("playbackBtn").classList.remove("is-playing");
  M.$("playbackBtn").setAttribute("aria-pressed","false");
  M.$("playbackLabel").textContent="Play back";
  if(M.phase==="stopped")M.paintPhase("Play back");
}
M.sweepTake=function sweepTake(){
  if(M.playEl.paused)return;
  var dur=M.takeLength(),prog=dur?Math.min(1,Math.max(0,M.playEl.currentTime/dur)):0;
  /* query fresh each frame: a trim drag repaints the wave mid-play */
  var w=M.$("takeWave"),head=w.querySelector(".playhead");
  if(head)head.style.left=(prog*100)+"%";
  /* only the selected portion turns yellow as it plays — bars
     before the trim start (and past its end) stay as they were */
  w.querySelectorAll("i").forEach(function(bar,i){var mid=(i+.5)/BARS;
    bar.classList.toggle("played",
      mid>=M.trimStart&&mid<=M.trimEnd&&mid<=prog)});
  if(M.playEl.ended||(dur&&M.playEl.currentTime>=M.trimEnd*dur)){M.stopPlayback();return}
  M.playRaf=requestAnimationFrame(M.sweepTake);
}
M.togglePlayback=function togglePlayback(){
  if(!M.blob)return;
  if(!M.playEl.paused){M.stopPlayback();return}
  if(M.blobUrl)URL.revokeObjectURL(M.blobUrl);
  M.blobUrl=URL.createObjectURL(M.blob);
  M.playEl.src=M.blobUrl;
  try{M.playEl.currentTime=M.trimStart*M.takeDur}catch(e){}
  M.playEl.onloadedmetadata=function(){
    var want=M.trimStart*M.takeLength();
    if(Math.abs(M.playEl.currentTime-want)>.25){try{M.playEl.currentTime=want}catch(e){}}};
  var pr=M.playEl.play();
  if(pr&&pr.catch)pr.catch(function(){M.stopPlayback()});
  M.$("playbackBtn").classList.add("is-playing");
  M.$("playbackBtn").setAttribute("aria-pressed","true");
  M.$("playbackLabel").textContent="Playing";
  M.paintPhase("Playing");
  M.$("recOne").classList.add("is-playing-back");
  cancelAnimationFrame(M.playRaf);
  M.sweepTake();
  /* rAF pauses in a hidden tab; this still ends playback at the trim */
  clearInterval(M.playInt);
  M.playInt=setInterval(function(){
    var dur=M.takeLength();
    if(M.playEl.ended||(dur&&M.playEl.currentTime>=M.trimEnd*dur))M.stopPlayback();
  },80);
}
M.$("playbackBtn").onclick=M.togglePlayback;
})(window.MeerlyTeacher);
