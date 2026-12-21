/* Student: first launch connect, app settings, startup. */
(function(M){
/* first launch */
M.paintConnect=function paintConnect(){M.$("connectBtn").classList.toggle("is-empty",!M.$("folder").value.trim());
  M.refreshButtons()}
M.$("folder").addEventListener("input",M.paintConnect);
M.$("folder").addEventListener("keydown",function(e){
  if(e.key!=="Enter")return;
  if(!M.$("folder").value.trim()){M.$("setupField").classList.remove("nudge");
    void M.$("setupField").offsetWidth;M.$("setupField").classList.add("nudge");return}
  M.$("connectBtn").click()});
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
M.openAppSettings=function openAppSettings(origin){
  M.appOrigin=origin||"lessonsScreen";M.setBackLabel("appBack",M.appOrigin);
  var saved="";try{saved=localStorage.meerlyFolder||M.lastLink||""}catch(e){}
  /* Not connected: empty field, paste straight in. Connected: link
     shown editable; tapping selects it so paste replaces it. */
  M.$("folder2").value=saved?M.folderLink(saved):"";
  M.$("folder2").readOnly=false;
  M.$("changeFolderBtn").textContent=M.driveConnected?"Save folder":"Connect";
  M.$("disconnectDriveBtn").classList.toggle("hidden",!saved);
  M.$("disconnectDriveBtn").textContent="Disconnect";
  M.$("connectedPill").style.display=M.driveConnected?"":"none";
  if(M.paintFolderCard)M.paintFolderCard();
  M.refreshButtons();
  M.show("appSettingsScreen");
}
M.$("gearBtn").onclick=function(){M.openAppSettings("lessonsScreen")};
M.$("connectDriveBtn").onclick=function(){M.openAppSettings("lessonsScreen")};
M.$("driveRetryBtn").onclick=function(){
  var link=M.lastLink||"";try{link=link||localStorage.meerlyFolder||""}catch(e){}
  if(link)M.connect(link);else M.openAppSettings("lessonsScreen")};
M.$("emptyGear").onclick=function(){M.openAppSettings("emptyScreen")};
M.$("appBack").onclick=function(){M.backTo(M.appOrigin)};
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

M.$("folder2").addEventListener("input",M.refreshButtons);
/* Done returns to wherever app settings was opened from, same
   as Back — not always Lessons. */
M.$("appDoneBtn").onclick=function(){M.backTo(M.appOrigin)};
M.$("folderRetryBtn").onclick=function(){
  if(M.lastLink)M.connect(M.lastLink,M.errOrigin);else M.goFirst("folderErrorScreen")};
M.$("folderChangeBtn").onclick=function(){M.openAppSettings("folderErrorScreen")};
if(M.useR2){M.startR2();return}
var q=new URLSearchParams(location.search);
M.renderLessons(); /* Hare Rama instantly, Drive in background */
if(q.get("folder")){M.$("folder").value=q.get("folder");M.paintConnect();M.connect(q.get("folder"),"lessonsScreen")}
else{
  var saved="";try{saved=localStorage.meerlyFolder||""}catch(e){}
  if(saved){M.$("folder").value=saved;M.paintConnect()}
  if(saved&&M.CFG.DRIVE_API_KEY)M.connect(saved,"lessonsScreen");
}
})(window.MeerlyStudent);
