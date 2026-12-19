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
  try{M.$("folder2").value=localStorage.meerlyFolder||M.lastLink||""}catch(e){}
  M.$("folder2").readOnly=true;
  M.$("changeFolderBtn").textContent="Change folder";
  M.$("connectedPill").style.display=M.driveConnected?"":"none";
  M.show("appSettingsScreen");
}
M.$("gearBtn").onclick=function(){M.openAppSettings("lessonsScreen")};
M.$("connectDriveBtn").onclick=function(){M.openAppSettings("lessonsScreen")};
M.$("driveChangeBtn").onclick=function(){M.openAppSettings("lessonsScreen")};
M.$("driveRetryBtn").onclick=function(){
  var link=M.lastLink||"";try{link=link||localStorage.meerlyFolder||""}catch(e){}
  if(link)M.connect(link);else M.openAppSettings("lessonsScreen")};
M.$("emptyGear").onclick=function(){M.openAppSettings("emptyScreen")};
M.$("appBack").onclick=function(){M.backTo(M.appOrigin)};
M.$("changeFolderBtn").onclick=function(){
  if(M.$("folder2").readOnly){
    M.$("folder2").readOnly=false;M.$("folder2").focus();M.$("folder2").select();
    M.$("changeFolderBtn").textContent="Save folder";M.refreshButtons();
  }else{
    var link=M.$("folder2").value.trim();
    if(link)M.connect(link,"appSettingsScreen");else M.goFirst("appSettingsScreen");
  }
};
M.$("folder2").addEventListener("input",M.refreshButtons);
/* Done returns to wherever app settings was opened from, same
   as Back — not always Lessons. */
M.$("appDoneBtn").onclick=function(){M.backTo(M.appOrigin)};
M.$("folderRetryBtn").onclick=function(){
  if(M.lastLink)M.connect(M.lastLink,M.errOrigin);else M.goFirst("folderErrorScreen")};
M.$("folderChangeBtn").onclick=function(){M.openAppSettings("folderErrorScreen")};
var q=new URLSearchParams(location.search);
if(q.get("folder")){M.$("folder").value=q.get("folder");M.paintConnect();M.connect(q.get("folder"),"lessonsScreen")}
else{
  var saved="";try{saved=localStorage.meerlyFolder||""}catch(e){}
  if(saved){M.$("folder").value=saved;M.paintConnect()}
  if(saved&&M.CFG.DRIVE_API_KEY)M.connect(saved,"lessonsScreen");
  else M.renderLessons();
}
})(window.MeerlyStudent);
