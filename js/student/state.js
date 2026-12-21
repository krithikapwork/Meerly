// Set to the HTTPS Worker origin to enable R2 lessons.
window.MEERLY_R2_URL=window.MEERLY_R2_URL||"https://meerly-lessons.krithika-p-work.workers.dev";
/* Student state + screen navigation. M = window.MeerlyStudent. */
window.MeerlyStudent=window.MeerlyStudent||{};
(function(M){
M.$=function(id){return document.getElementById(id)};
M.CFG=window.MEERLY_CONFIG||{};
/* The default lesson ships inside the app itself — always there,
   with or without a connected Drive folder. Drive lessons follow it. */
M.DEFAULT_LESSON={name:window.MEERLY_BUNDLED.name,lines:window.MEERLY_BUNDLED.lines.map(function(l,i){
  return{num:i+1,caption:l.caption||"",src:l.src,mimeType:l.mimeType,bundled:true}})};
M.lessons=[M.DEFAULT_LESSON];
M.current=null;
M.picked=0;
M.playing=false;
M.cur=-1;
M.seg=0;
M.curMedia=null;
M.bulkSel=false;
M.timer=null;
M.raf=null;
M.resumeIdx=null;
M.pendingGestureIdx=null;
M.lastLink="";
M.offline=false;
M.connecting=false;
/* Where each screen was entered from, so Back goes one step
   back to that screen instead of always dumping the user on
   Lessons (home). Lessons itself needs no back/home button:
   it is home. Practice backs to Lessons; playback settings
   back to Practice; app settings, first-launch and the
   folder error back to wherever they were opened from. */
M.appOrigin="lessonsScreen";
M.firstOrigin="lessonsScreen";
M.errOrigin="lessonsScreen";
M.SCREEN_NAMES={lessonsScreen:"Lessons",practiceScreen:"Practice",
  appSettingsScreen:"App settings",firstScreen:"Where are your lessons?",
  folderErrorScreen:"Can't open this folder",emptyScreen:"No lessons yet"};
M.SCREENS=["firstScreen","appSettingsScreen","lessonsScreen","practiceScreen","settingsScreen","folderErrorScreen","emptyScreen"];
M.show=function show(id){M.SCREENS.forEach(function(x){M.$(x).classList.toggle("hidden",x!==id)});
  document.querySelector(".body").scrollTop=0;M.refreshButtons()}
M.setBackLabel=function setBackLabel(id,origin){var b=M.$(id),name=M.SCREEN_NAMES[origin]||"";
  b.setAttribute("aria-label",name?"Back — "+name:"Back");
  b.title=name?"Back — "+name:"Back"}
})(window.MeerlyStudent);

// GitHub Pages fills branch.txt at build time. Keep the normal release
// stamp for main, local static servers and unavailable metadata.
(function(){
  const stamp=document.querySelector("[data-build-stamp]");
  if(!stamp||!window.fetch)return;
  window.fetch("branch.txt",{cache:"no-store"})
    .then(response=>response.ok?response.text():"")
    .then(text=>{
      const branch=text.trim().replace(/^refs\/heads\//,"");
      if(!branch||branch==="main"||/[\s<>]/.test(branch))return;
      const version=stamp.textContent.split(" · ")[0];
      stamp.textContent=version+" · "+branch;
      stamp.title=stamp.textContent;
    }).catch(()=>{});
})();
