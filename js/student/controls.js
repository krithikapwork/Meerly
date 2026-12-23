/* Student: back/home, select/clear, play mode, speed and voice volume. */
(function(M){
var localStorage=M.preferences;
try{localStorage=localStorage||window.localStorage}catch(e){}
M.goLessons=function goLessons(){
  // Ignore late lesson responses after the student has left practice.
  M._openGen=(M._openGen||0)+1;
  M.stop();M.refreshLessons()}
M.$("practiceBack").onclick=M.goLessons;
M.$("selectAll").onclick=function(){if(!M.current)return;M.bulkSel=true;
  M.current.lines.forEach(function(l){
    if(!l.error&&l.inScope!==false)M.setSel(l,true)});
  M.bulkSel=false;M.updateCount();M.primeSelected(null)};
M.$("clearAll").onclick=function(){if(!M.current)return;M.bulkSel=true;
  M.current.lines.forEach(function(l){
    if(l.inScope!==false)M.setSel(l,false)});
  M.bulkSel=false;M.updateCount();
  if(M.playing)M.stop()};
/* Clear every trimmed portion back to its full line. Line
   selection is untouched, and playback is not stopped: trim
   bounds are read live, so a line playing its portion simply
   carries on to the end of the full line. */
M.$("clearPortions").onclick=function(){if(!M.current)return;
  M.current.lines.forEach(function(l){
    if(l.error||l.inScope===false)return;
    l.start=0;l.end=1;M.paintWave(l)});
  M.refreshButtons()};
M.$("modeList").addEventListener("click",function(e){
  var b=e.target.closest(".mode");if(!b)return;
  document.querySelectorAll("#modeList .mode").forEach(function(m){
    m.setAttribute("aria-checked",String(m===b))});
  try{localStorage.meerlyMode=b.dataset.mode}catch(e){}
  if(M.ytRestoreVolume)M.ytRestoreVolume(); /* mode switch ends a quiet Your-turn */
  if(M.restoreYourTurnVolume)M.restoreYourTurnVolume();
});
try{
  var savedMode=localStorage.meerlyMode,savedSpeed=parseFloat(localStorage.meerlySpeed);
  if(savedMode)document.querySelectorAll("#modeList .mode").forEach(function(m){
    m.setAttribute("aria-checked",String(m.dataset.mode===savedMode))});
  if(savedSpeed>=0.25&&savedSpeed<=2)M.$("speed").value=savedSpeed;
}catch(e){}
M.$("speed").oninput=function(){try{localStorage.meerlySpeed=M.$("speed").value}catch(e){};
  if(M.playing&&M.curMedia)M.curMedia.playbackRate=+M.$("speed").value};
try{
  var savedYtVol=parseFloat(localStorage.meerlyYourTurnVolume);
  if(savedYtVol>=0&&savedYtVol<=100)
    M.$("yourTurnVolume").value=savedYtVol;
}catch(e){}
M.$("yourTurnVolume").oninput=function(){
  try{localStorage.meerlyYourTurnVolume=M.$("yourTurnVolume").value}catch(e){}
  /* live: a Your turn already playing follows the slider */
  var v=window.MeerlyYourTurnVolume?window.MeerlyYourTurnVolume():0;
  if(M._yourTurnMedia){
    try{M._yourTurnMedia.muted=v<=0;
      M._yourTurnMedia.volume=v/100}catch(e){}}
  if(M.ytSetYourTurnVolume)M.ytSetYourTurnVolume(v);
};
/* iOS ignores programmatic media/YouTube volume (only
   mute/unMute work; hardware buttons own volume), so an
   intermediate Your-turn level would silently play at
   same volume on iPhone. Snap the slider to the two
   levels that really work there: 0 Muted / 100 Same.
   Other platforms keep the full 0-100 range. */
try{
  var _ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||
    (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(_ios){var _yt=M.$("yourTurnVolume");_yt.step=100;
    if(+_yt.value>0)_yt.value=100;}
}catch(e){}
})(window.MeerlyStudent);
