/* Teacher state, storage totals, messages. M = window.MeerlyTeacher. */
window.MeerlyTeacher=window.MeerlyTeacher||{};
(function(M){
M.$=function(id){return document.getElementById(id)};
M.CFG=window.MEERLY_CONFIG||{};
M.TRASH='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14"/><path d="M10 11v6M14 11v6"/></svg>';
M.token=null;
M.rootId=null;
M.entered=false;
/* lines moved in the app but not yet saved to Drive */
M.dirtyLesson=null;
M.bundledLesson=function bundledLesson(){
  var b=window.MEERLY_BUNDLED;
  return{name:b.name,bundled:true,lines:b.lines.map(function(l){
    return{caption:l.caption||"",src:l.src,size:l.size||0,bundled:true,dur:l.dur}}) };
}
M.tLessons=[M.bundledLesson()];
M.current=null;
M.picked=0;
M.editIdx=null;
M.phase="idle";
M.rec=null;
M.chunks=[];
M.stream=null;
M.blob=null;
M.blobUrl=null;
M.elapsed=0;
M.startedAt=0;
M.clockInt=null;
M.actx=null;
M.analyser=null;
M.livePeaks=[];
M.liveInt=null;
M.trimStart=0;
M.trimEnd=1;
M.takeDur=0;
M.takePeaks=[];
M.playEl=new Audio();
M.playInt=null;
M.SCREENS=["tSigninScreen","tLessonsScreen","tRecordScreen"];
M.show=function show(id){M.SCREENS.forEach(function(x){M.$(x).classList.toggle("hidden",x!==id)});
  document.querySelector(".body").scrollTop=0}
M.capBytes=function capBytes(){return (M.CFG.STORAGE_CAP_GB||2)*1e9}
M.usedBytes=function usedBytes(){return M.tLessons.reduce(function(s,l){
  return s+l.lines.reduce(function(a,x){return a+(x.size||0)},0)},0)}
M.fmtGB=function fmtGB(b){if(b<1e7)return (b/1e6).toFixed(1).replace(/\.0$/,"")+" MB";var g=b/1e9;return g.toFixed(g<0.1?2:1).replace(/\.0+$/,"")+" GB"}
M.signinMsg=function signinMsg(t){M.$("tSigninMsgText").textContent=t;
  M.$("tSigninMsg").classList.toggle("hidden",!t)}
M.recMsg=function recMsg(t){M.$("tRecMsgText").textContent=t;
  M.$("tRecMsg").classList.toggle("hidden",!t)}

})(window.MeerlyTeacher);
