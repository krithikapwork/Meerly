// The lesson service.
window.MEERLY_R2_URL=window.MEERLY_R2_URL||"https://meerly-lessons.krithika-p-work.workers.dev";
/* Student state + screen navigation. M = window.MeerlyStudent. */
window.MeerlyStudent=window.MeerlyStudent||{};
(function(M){
M.$=function(id){return document.getElementById(id)};
M.lessons=[];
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
M.SCREENS=["lessonsScreen","practiceScreen"];
M.show=function show(id){M.SCREENS.forEach(function(x){M.$(x).classList.toggle("hidden",x!==id)});
  document.querySelector(".body").scrollTop=0;M.refreshButtons()}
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
