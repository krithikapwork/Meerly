/* Student: back/home, select/clear, Clear portions, playback settings + speed. */
(function(M){
var localStorage=M.preferences;
try{localStorage=localStorage||window.localStorage}catch(e){}
M.goLessons=function goLessons(){
  // Ignore late lesson responses after the student has left practice.
  M._openGen=(M._openGen||0)+1;
  M.stop();if(M.lessons.length||M.offline)M.refreshLessons();else M.goFirst("lessonsScreen")}
M.goFirst=function goFirst(origin){M.firstOrigin=origin;M.setBackLabel("firstBack",origin);M.show("firstScreen")}
M.backTo=function backTo(origin){if(origin==="lessonsScreen")M.goLessons();else M.show(origin)}
/* Practice: one step back is Lessons. Playback settings: one
   step back is Practice — and it must not stop playback, so
   speed/mode can be changed mid-play and Back returns to the
   lines still playing. Empty-folder keeps Home (no distinct
   previous screen). */
M.$("practiceBack").onclick=M.goLessons;
M.$("settingsBack").onclick=function(){M.show(M.current?"practiceScreen":"lessonsScreen")};
M.$("firstBack").onclick=function(){M.backTo(M.firstOrigin)};
M.$("errBack").onclick=function(){M.backTo(M.errOrigin)};
M.$("emptyHome").onclick=M.goLessons;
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
M.$("settingsBtn").onclick=function(){M.show("settingsScreen")};
M.$("settingsDone").onclick=function(){M.show(M.current?"practiceScreen":"lessonsScreen")};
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
M.paintSpeed=function paintSpeed(){
  var v=+M.$("speed").value;
  M.$("speedValue").textContent=String(parseFloat(v.toFixed(2)));
  M.$("speed").style.setProperty("--fill",((v-.25)/1.75*100)+"%");
}
M.$("speed").oninput=function(){M.paintSpeed();try{localStorage.meerlySpeed=M.$("speed").value}catch(e){};
  if(M.playing&&M.curMedia)M.curMedia.playbackRate=+M.$("speed").value};
M.paintSpeed();
M.paintYourTurnVolume=function paintYourTurnVolume(){
  var v=+M.$("yourTurnVolume").value;
  M.$("yourTurnVolumeValue").textContent=String(Math.round(v));
  M.$("yourTurnVolume").style.setProperty("--fill",v+"%");
};
try{
  var savedYtVol=parseFloat(localStorage.meerlyYourTurnVolume);
  if(savedYtVol>=0&&savedYtVol<=100)
    M.$("yourTurnVolume").value=savedYtVol;
}catch(e){}
M.$("yourTurnVolume").oninput=function(){
  M.paintYourTurnVolume();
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
M.paintYourTurnVolume();
})(window.MeerlyStudent);
