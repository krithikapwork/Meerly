/* Student: waveform peaks/painting, counts, button states. */
(function(M){
M.peaks=async function peaks(src){
  /* Offline decode only — never a realtime AudioContext. On iOS a
     realtime context can mute the <audio> element that does the
     actual playing, which is how Play went silent. */
  var OC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!OC)throw new Error("no-offline-decode");
  var ab=src instanceof ArrayBuffer?src:await (await fetch(src)).arrayBuffer();
  var buf=await new OC(1,1,44100).decodeAudioData(ab);
  var d=buf.getChannelData(0),p=[],max=0;
  for(var i=0;i<BARS;i++){var v=0,a=Math.floor(i*d.length/BARS),b=Math.floor((i+1)*d.length/BARS);
    for(var j=a;j<b;j+=50)v=Math.max(v,Math.abs(d[j]));p.push(v);if(v>max)max=v}
  /* normalise to the loudest bar (lines are quiet) so the
     waveform fills its height like the designs */
  p=p.map(function(v){return max?Math.max(.14,Math.sqrt(v/max)):0.14});
  return{p:p,dur:buf.duration};
}
M.paintWave=function paintWave(line){
  if(!line.cv){M.refreshButtons();return}
  var bars=line.cv.querySelectorAll("i"),trimmed=line.start>0.001||line.end<0.999;
  line.cv.classList.toggle("trim",trimmed);
  bars.forEach(function(bar,i){var mid=(i+.5)/BARS;
    bar.classList.toggle("in-range",trimmed&&mid>=line.start&&mid<=line.end)});
  line.hStart.style.display=trimmed?"":"none";
  line.hEnd.style.display=trimmed?"":"none";
  line.hStart.style.left=(line.start*100)+"%";
  line.hEnd.style.left=(line.end*100)+"%";
  /* Every portion change paints through here (dragging a trim,
     a too-small drag resetting to the full line, clearing all
     portions, opening a lesson), so button states — Clear
     portions above all — always match the trims on screen. */
  M.refreshButtons();
}
M.updateCount=function updateCount(){
  if(!M.current)return;
  var scoped=M.current.lines.filter(function(l){
    return l.inScope!==false});
  var sel=scoped.filter(function(l){return l.sel}).length;
  M.$("selectCount").textContent=sel+" of "+scoped.length+" lines";
  M.refreshButtons();
}
/* Every button, audited against the state it is in:
   Play is disabled while playing (Stop is the way out) and when
   no line is selected; Stop is disabled when nothing is playing
   (including the repeat pause, where Stop stays enabled);
   Select all / Clear all disable when they would change
   nothing, as does Clear portions when no line has a trimmed
   portion; Connect / Save folder disable with an empty link;
   while a folder connection is in flight, the connect, paste,
   retry, change-folder, Done and Back buttons on those screens
   disable so a second tap cannot race the first. Settings,
   gear, lesson and mode buttons always make sense where they
   sit, so they stay enabled — speed/mode can be adjusted live
   during playback and Back returns to the practice screen. */
M.refreshButtons=function refreshButtons(){
  var sel=0,selable=0,portions=0;
  if(M.current)M.current.lines.forEach(function(l){
    if(l.inScope===false)return;
    if(l.sel)sel++;if(!l.error)selable++;
    /* A portion counts even on a deselected line — it is still
       there to clear — but not on a line that failed to load,
       whose waveform (and portion) is no longer on screen. */
    if(!l.error&&(l.start>0||l.end<1))portions++});
  var loading=false;
  if(M.audioStore&&!M.playing&&M.current&&M.current.type!=="youtube"){
    var first=M.current.lines[M.playStartIndex()];
    loading=!!first&&first.ready===false;
  }
  if(M.audioStore&&!M.playing)M.$("playLabel").textContent=loading?"Loading…":"Play";
  M.$("playBtn").disabled=M.playing||loading||!M.current||sel===0||!!M.ytBlocked;
  M.$("stopBtn").disabled=!M.playing;
  M.$("selectAll").disabled=!M.current||selable===0||sel>=selable;
  M.$("clearAll").disabled=!M.current||sel===0;
  if(!M.addTrims)M.$("clearPortions").classList.toggle("hidden",!!M.captionMode);
  M.$("clearPortions").disabled=!M.current||portions===0||(!M.addTrims&&!!M.captionMode);
  M.$("connectBtn").disabled=M.connecting||!M.$("folder").value.trim();
  M.$("pasteBtn").disabled=M.connecting;
  M.$("folder").disabled=M.connecting;
  M.$("changeFolderBtn").disabled=M.connecting||!M.$("folder2").value.trim();
  M.$("disconnectDriveBtn").disabled=M.connecting;
  M.$("appDoneBtn").disabled=M.connecting;
  M.$("appBack").disabled=M.connecting;
  M.$("folderRetryBtn").disabled=M.connecting;
  M.$("folderChangeBtn").disabled=M.connecting;
  M.$("errBack").disabled=M.connecting;
  M.$("firstBack").disabled=M.connecting;
}
})(window.MeerlyStudent);
