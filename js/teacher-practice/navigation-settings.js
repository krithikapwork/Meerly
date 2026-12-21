/* Teacher page: back/home, select/clear portions, settings, bridge to teacher screens, startup. */
(function(M){
M.goLessons=function goLessons(){M.stop();if(M.ytClose)M.ytClose();if(M.teacherMode){M.renderLessons()}else if(M.lessons.length||M.offline)M.refreshLessons();else M.show("firstScreen")}
/* back from a lesson returns to the lessons list she came from —
   her teacher lessons in teacher mode, student Lessons otherwise */
M.backFromPractice=function backFromPractice(){
  if(M.teacherMode&&window.__teacherHome){
    M.stop();if(M.ytClose)M.ytClose();M.teacherMode=false;M.$("teacherExtras").classList.add("hidden");M.$("teacherViewBar").classList.add("hidden");M.$("practiceStudentBtn").classList.add("hidden");
    window.__teacherHome();
  }else M.goLessons();
}
M.$("practiceBack").onclick=M.backFromPractice;
/* back from playback settings returns to the lesson itself, and
   playback keeps going — she may only be changing the speed */
M.$("settingsBack").onclick=function(){M.show(M.current?"practiceScreen":"lessonsScreen")};
M.$("firstHome").onclick=M.goLessons;
M.$("errHome").onclick=M.goLessons;
M.$("emptyHome").onclick=M.goLessons;
M.$("selectAll").onclick=function(){M.current.lines.forEach(function(l){
  if(!l.error&&l.inScope!==false&&l.el){l.sel=true;
    l.el.classList.add("selected");
    l.el.setAttribute("aria-pressed","true")}});M.updateCount()};
M.$("clearAll").onclick=function(){M.stop();M.current.lines.forEach(function(l){
  if(l.inScope===false||!l.el)return;
  l.sel=false;l.el.classList.remove("selected");
  l.el.setAttribute("aria-pressed","false")});M.updateCount()};
/* clear every line's portion back to the whole line; which lines
   are selected is left as it is, and playback carries on into
   the rest of the line (trim edits apply live) */
M.$("clearPortions").onclick=function(){if(!M.current)return;
  M.current.lines.forEach(function(l){
    if(l.inScope===false)return;l.start=0;l.end=1;
    if(l.cv&&!l.error)M.paintWave(l)});
  M.paintTransport()};
M.$("settingsBtn").onclick=function(){
  var backLabel="Back — "+(M.current?M.current.name:"lesson");
  M.$("settingsBack").setAttribute("aria-label",backLabel);
  M.$("settingsBack").title=backLabel;
  M.show("settingsScreen")};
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
  M.$("speedValue").textContent=String(Math.round(v*100)/100);
  M.$("speed").style.setProperty("--fill",((v-.25)/1.75*100)+"%");
}
M.$("speed").oninput=function(){M.paintSpeed();try{localStorage.meerlySpeed=M.$("speed").value}catch(e){};
  var v=+M.$("speed").value;
  if(M.current)M.current.lines.forEach(function(l){
    if(l.media)l.media.playbackRate=v})};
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
/* first launch */
M.paintConnect=function paintConnect(){
  var empty=!M.$("folder").value.trim();
  M.$("connectBtn").classList.toggle("is-empty",empty);
  M.$("connectBtn").disabled=empty||M.connecting;
  M.$("pasteBtn").disabled=M.connecting;
}
M.$("folder").addEventListener("input",M.paintConnect);
M.$("folder").addEventListener("keydown",function(e){
  if(e.key==="Enter")M.$("connectBtn").click()});
M.$("connectBtn").onclick=function(){
  var link=M.$("folder").value.trim();
  if(!link){M.$("setupField").classList.remove("nudge");
    void M.$("setupField").offsetWidth;M.$("setupField").classList.add("nudge");
    M.$("folder").focus();return}
  M.connect(link,"firstScreen");
};
M.$("pasteBtn").onclick=async function(){
  try{var t=await navigator.clipboard.readText();
    if(t){M.$("folder").value=t.trim();M.paintConnect()}}catch(e){M.$("folder").focus()}
};
/* app settings */
M.appSettingsReturn="lessonsScreen";
M.openAppSettings=function openAppSettings(from){
  M.appSettingsReturn=from||"lessonsScreen";
  var backLabel="Back — "+(M.appSettingsReturn==="emptyScreen"?"No lessons yet":
    M.appSettingsReturn==="folderErrorScreen"?"Can't open this folder":"Lessons");
  M.$("appBack").setAttribute("aria-label",backLabel);
  M.$("appBack").title=backLabel;
  var saved="";try{saved=localStorage.meerlyFolder||M.lastLink||""}catch(e){}
  M.$("folder2").value=saved?M.folderLink(saved):"";
  M.$("folder2").readOnly=false;
  M.$("changeFolderBtn").textContent=M.driveConnected?"Save folder":"Connect";
  M.$("disconnectDriveBtn").classList.toggle("hidden",!saved);
  M.$("disconnectDriveBtn").textContent="Disconnect";
  M.$("connectedPill").style.display=M.driveConnected?"":"none";
  if(M.paintFolderCard)M.paintFolderCard();
  M.show("appSettingsScreen");
}
M.$("driveRetryBtn").onclick=function(){var link=M.lastLink||"";try{link=link||localStorage.meerlyFolder||""}catch(e){}if(link)M.connect(link,"lessonsScreen");else M.openAppSettings("lessonsScreen")};
M.$("gearBtn").onclick=function(){M.openAppSettings("lessonsScreen")};
M.$("emptyGear").onclick=function(){M.openAppSettings("emptyScreen")};
M.$("changeFolderBtn").onclick=function(){
  var link=M.$("folder2").value.trim();
  if(link)M.connect(link,"appSettingsScreen");else M.$("folder2").focus();
};
/* Disconnect: forget the folder, back to built-in + Connect Drive.
   Two taps (Disconnect -> Disconnect?) so it isn't done by accident. */
M.disconnectDrive=function disconnectDrive(){
  try{localStorage.removeItem("meerlyFolder");
    localStorage.removeItem("meerlyFolderInfo")}catch(e){}
  M._connectGen=(M._connectGen||0)+1;M.connecting=false;
  M.lastLink="";M.driveConnected=false;M.driveMsg="";M.offline=false;
  M.driveState="";M.driveFolderName="";M.driveLessonCount=null;
  if(M.paintFolderCard)M.paintFolderCard();
  if(M.setAssignments)M.setAssignments([]);else{M.assignments=[];M.assignment=null}M.assignmentFolderId=null;
  M.lessons=[M.DEFAULT_LESSON];M.picked=0;
  M.$("folder2").value="";if(M.$("folder"))M.$("folder").value="";
  M.renderLessons();
};
M.$("disconnectDriveBtn").onclick=function(){
  var b=M.$("disconnectDriveBtn");
  if(b.textContent!=="Disconnect?"){b.textContent="Disconnect?";return}
  b.textContent="Disconnect";M.disconnectDrive();
};
M.$("folder2").addEventListener("focus",function(){if(this.value)this.select()});

M.leaveAppSettings=function leaveAppSettings(){M.show(M.appSettingsReturn)}
M.$("appBack").onclick=M.leaveAppSettings;
M.$("appDoneBtn").onclick=M.leaveAppSettings;
M.$("folderRetryBtn").onclick=function(){if(M.lastLink)M.connect(M.lastLink,"folderErrorScreen");else M.show("firstScreen")};
M.$("folderChangeBtn").onclick=function(){M.openAppSettings("folderErrorScreen")};
window.__studentHome=M.goLessons;window.__studentRefresh=function(){M.stop();M.teacherMode=false;M.$("teacherExtras").classList.add("hidden");M.$("teacherViewBar").classList.add("hidden");M.$("practiceStudentBtn").classList.add("hidden");M.refreshLessons()};window.__studentStop=M.stop;
/* the teacher's lesson, opened on this same practice page. The copy
   is opened on its own and NEVER put in M.lessons: that list is the
   student view, which shows only built-in + Drive. Phone-saved
   lines live here in teacher mode only. */
window.__studentPractice=function(teacherLesson){
  M.stop();
  var copy=teacherLesson.lines.map(function(l,i){
    return{num:i+1,caption:l.caption||"",
      captionDevanagari:l.captionDevanagari||"",src:l.src||null,
      mimeType:l.mimeType||"",dur:l.dur||0,bundled:!!l.bundled,
      id:l.id||null,name:l.name||"",size:l.size||0,
      ytStart:l.ytStart,ytEnd:l.ytEnd,ytDrive:!!l.ytDrive,
      fsStart:l.fsStart,fsEnd:l.fsEnd,fsDrive:!!l.fsDrive,
      segment:l.segment}});
  M.openLesson(-1,true,{name:teacherLesson.name,type:teacherLesson.type||null,
    youtubeId:teacherLesson.youtubeId||null,lines:copy,fromTeacher:true,
    extraCaptions:teacherLesson.extraCaptions||[],
    extraCaptionsDevanagari:teacherLesson.extraCaptionsDevanagari||[]});
};
document.querySelectorAll("[data-to-teacher]").forEach(function(b){
  b.onclick=function(){if(window.__toTeacher)window.__toTeacher()}});
var q=new URLSearchParams(location.search);
if(q.get("folder")){M.$("folder").value=q.get("folder");M.paintConnect();M.connect(q.get("folder"),"lessonsScreen")}
else{
  var saved="";try{saved=localStorage.meerlyFolder||""}catch(e){}
  if(saved){M.$("folder").value=saved;M.paintConnect()}
  if(saved&&M.CFG.DRIVE_API_KEY)M.connect(saved,"lessonsScreen");
  else M.renderLessons();
}
})(window.MeerlyTeacherPractice);
