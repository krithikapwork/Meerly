/* Teacher page practice state + navigation. M = window.MeerlyTeacherPractice. */
window.MeerlyTeacherPractice=window.MeerlyTeacherPractice||{};
(function(M){
M.$=function(id){return document.getElementById(id)};
M.CFG=window.MEERLY_CONFIG||{};
/* The default lesson ships inside the app itself — always there,
   with or without a connected Drive folder. Drive lessons follow it. */
M.DEFAULT_LESSON={name:"Hare Rama",lines:window.MEERLY_BUNDLED.lines.map(function(l,i){
  return{num:i+1,caption:l.caption||"",src:l.src,mimeType:l.mimeType,dur:l.dur,bundled:true}})};
M.lessons=[M.DEFAULT_LESSON];
M.current=null;
M.picked=0;
M.playing=false;
M.nowLine=null;
M.timer=null;
M.raf=null;
M.actx=null;
/* one playback segment at a time; playGen invalidates stale ticks,
   timers and play() promises from the segment before */
M.playGen=0;
M.segActive=false;
M.segStarted=false;
M.tickInt=null;
M.failStreak=0;
M.resumeLine=null;
/* teacher opening her lesson lands on this same practice page, with
   record + per-line edit/delete added — nothing else differs */
M.teacherMode=false;
M.PENCIL='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
M.TRASH='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14"/><path d="M10 11v6M14 11v6"/></svg>';
M.GRIP='<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';
M.lastLink="";
M.offline=false;
M.SCREENS=["firstScreen","appSettingsScreen","lessonsScreen","practiceScreen","settingsScreen","folderErrorScreen","emptyScreen"];
M.show=function show(id){M.SCREENS.forEach(function(x){M.$(x).classList.toggle("hidden",x!==id)});
  document.querySelector(".body").scrollTop=0}
})(window.MeerlyTeacherPractice);
