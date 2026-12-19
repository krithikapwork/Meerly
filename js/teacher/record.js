/* Teacher: record one line — idle/record/pause/resume/stop, edit existing. */
(function(M){
/* ---- record & review ---- */
M.paintTakeWave=function paintTakeWave(){
  var w=M.$("takeWave");
  var bars=M.takePeaks.length?M.takePeaks:M.livePeaks;
  if(M.phase==="idle"&&!bars.length)bars=Array(BARS).fill(.16);
  w.innerHTML=waveBars(bars.length?bars:null)+
    '<span class="playhead"></span>'+
    '<span class="handle h-start"></span><span class="handle h-end"></span>';
  var trimmed=M.trimStart>0.001||M.trimEnd<0.999;
  w.classList.toggle("trim",M.phase==="stopped"&&trimmed);
  w.classList.toggle("show-trim",M.phase==="stopped");
  w.classList.toggle("wave-idle",M.phase==="idle");
  w.classList.toggle("wave-live",M.phase==="recording");
  w.classList.toggle("wave-paused",M.phase==="paused");
  w.querySelectorAll("i").forEach(function(bar,i){
    var mid=(i+.5)/BARS;
    bar.classList.toggle("in-range",trimmed&&mid>=M.trimStart&&mid<=M.trimEnd);
    bar.classList.toggle("filled",i<M.livePeaks.length||M.phase==="stopped");
  });
  w.querySelector(".h-start").style.left=(M.trimStart*100)+"%";
  w.querySelector(".h-end").style.left=(M.trimEnd*100)+"%";
  w.querySelector(".playhead").style.left=(M.trimStart*100)+"%";
}
M.paintPhase=function paintPhase(word){
  var one=M.$("recOne");
  one.className="rec-one is-"+M.phase+(M.playEl.paused?"":" is-playing-back");
  M.$("recWord").textContent=word;
  M.$("idleControls").hidden=M.phase!=="idle";
  M.$("recordingControls").hidden=M.phase!=="recording";
  M.$("pausedControls").hidden=M.phase!=="paused";
  M.$("stoppedControls").hidden=M.phase!=="stopped";
  M.$("recOrbBtn").setAttribute("aria-pressed",String(M.phase==="recording"));
  M.$("recOrbBtn").setAttribute("aria-label",
    M.phase==="idle"?"Tap to record":M.phase==="recording"?"Pause recording":
    M.phase==="paused"?"Resume recording":"Play back");
  M.paintRecordButtons();
  M.paintTakeWave();
}
/* while recording/paused the only ways out are Pause/Resume/Stop;
   while saving, nothing else on this screen can be tapped */
M.saving=false;
M.paintRecordButtons=function paintRecordButtons(){
  M.$("tRecordBack").disabled=M.phase==="recording"||M.phase==="paused"||M.saving;
  M.$("playbackBtn").disabled=M.saving||!M.blob;
  M.$("saveBtn").disabled=M.saving||!M.blob;
  M.$("rerecordBtn").disabled=M.saving;
  M.$("recOrbBtn").disabled=M.saving;
  M.$("reviewLabel").disabled=M.saving;
}
M.paintClock=function paintClock(){
  var s=M.phase==="stopped"?M.takeDur:M.elapsed/1000;
  M.$("recClock").textContent=fmtDur(s)||"0:00";
}
M.openRecord=function openRecord(idx,words){
  M.editIdx=idx;M.phase="idle";M.blob=null;M.takePeaks=[];M.livePeaks=[];
  M.trimStart=0;M.trimEnd=1;M.takeDur=0;M.elapsed=0;M.recMsg("");
  M.$("recordingTitle").textContent=M.current.name;
  M.$("tRecordBack").setAttribute("aria-label","Back — "+M.current.name);
  M.$("tRecordBack").title="Back — "+M.current.name;
  M.$("recLineName").textContent="Line "+((idx==null?M.current.lines.length:idx)+1);
  M.$("reviewLabel").value=idx==null?(words||""):(M.current.lines[idx].caption||"");
  M.show("tRecordScreen");M.paintClock();M.paintPhase("Tap to record");
}
M.editLine=async function editLine(idx){
  M.openRecord(idx);
  try{
    M.blob=await M.lineBlob(M.current.lines[idx]);
    var r=await M.decodePeaks(M.blob);
    M.takePeaks=r.p;M.takeDur=r.dur;M.phase="stopped";
    M.paintClock();M.paintPhase("Play back");
  }catch(e){M.recMsg("This line couldn't load.");}
}
M.discardRecording=function discardRecording(){
  clearInterval(M.clockInt);clearInterval(M.liveInt);
  if(M.rec&&M.rec.state!=="inactive"){M.rec.onstop=null;try{M.rec.stop()}catch(e){}}
  if(M.stream){M.stream.getTracks().forEach(function(t){t.stop()});M.stream=null}
  M.rec=null;
  if(M.phase==="recording"||M.phase==="paused"){M.phase="idle";M.elapsed=0}
}
M.startRecording=async function startRecording(resume){
  M.recMsg("");
  if(resume&&M.rec&&M.rec.state==="paused"){
    M.rec.resume();M.startedAt=Date.now()-M.elapsed;M.phase="recording";
    M.startClock();M.paintPhase("Recording");return;
  }
  try{
    M.stream=await navigator.mediaDevices.getUserMedia({audio:true});
  }catch(e){M.recMsg("Microphone not allowed.");return}
  M.chunks=[];M.livePeaks=[];M.takePeaks=[];M.elapsed=0;
  M.rec=new MediaRecorder(M.stream);
  M.rec.ondataavailable=function(e){if(e.data.size)M.chunks.push(e.data)};
  M.rec.onstop=async function(){
    M.blob=new Blob(M.chunks,{type:M.rec.mimeType||"audio/mp4"});
    if(M.stream){M.stream.getTracks().forEach(function(t){t.stop()});M.stream=null}
    try{var r=await M.decodePeaks(M.blob);M.takePeaks=r.p;M.takeDur=r.dur}
    catch(e){M.takeDur=M.elapsed/1000}
    M.phase="stopped";M.trimStart=0;M.trimEnd=1;
    M.paintClock();M.paintPhase("Play back");
  };
  if(!M.actx)M.actx=new (window.AudioContext||window.webkitAudioContext)();
  try{
    var src=M.actx.createMediaStreamSource(M.stream);
    M.analyser=M.actx.createAnalyser();M.analyser.fftSize=512;src.connect(M.analyser);
  }catch(e){M.analyser=null}
  M.rec.start(200);M.startedAt=Date.now();M.phase="recording";
  M.startClock();M.paintPhase("Recording");
}
M.startClock=function startClock(){
  clearInterval(M.clockInt);clearInterval(M.liveInt);
  M.clockInt=setInterval(function(){
    if(M.phase==="recording"){M.elapsed=Date.now()-M.startedAt;M.paintClock()}},200);
  M.liveInt=setInterval(function(){
    if(M.phase!=="recording")return;
    var v=.25;
    if(M.analyser){
      var data=new Uint8Array(M.analyser.fftSize);
      M.analyser.getByteTimeDomainData(data);
      var peak=0;for(var i=0;i<data.length;i+=8)
        peak=Math.max(peak,Math.abs(data[i]-128)/128);
      v=Math.max(.12,Math.min(1,peak*1.6));
    }
    M.livePeaks.push(v);if(M.livePeaks.length>BARS)M.livePeaks.shift();
    M.paintTakeWave();
  },140);
}
M.pauseRecording=function pauseRecording(){
  if(M.rec&&M.rec.state==="recording"){M.rec.pause();M.elapsed=Date.now()-M.startedAt}
  M.phase="paused";M.paintClock();M.paintPhase("Paused");
}
M.stopRecording=function stopRecording(){
  clearInterval(M.clockInt);clearInterval(M.liveInt);
  if(M.rec&&M.rec.state!=="inactive")M.rec.stop();
}
M.$("tapRecordBtn").onclick=function(){M.startRecording(false)};
M.$("pauseRecBtn").onclick=M.pauseRecording;
M.$("resumeRecBtn").onclick=function(){M.startRecording(true)};
M.$("stopRecBtn").onclick=M.stopRecording;
M.$("stopPausedBtn").onclick=M.stopRecording;
M.$("recOrbBtn").onclick=function(){
  if(M.phase==="idle")M.startRecording(false);
  else if(M.phase==="recording")M.pauseRecording();
  else if(M.phase==="paused")M.startRecording(true);
  else M.togglePlayback();
};
M.$("rerecordBtn").onclick=function(){
  M.stopPlayback();M.blob=null;M.takePeaks=[];M.livePeaks=[];M.elapsed=0;M.takeDur=0;
  M.trimStart=0;M.trimEnd=1;M.phase="idle";M.recMsg("");
  M.paintClock();M.paintPhase("Tap to record");
};
})(window.MeerlyTeacher);
