/* Teacher: Captions page for line-by-line lessons. Paste the
   whole sloka (one caption per line) or edit one caption; both
   stay in sync. Save is local-first; Push writes captions.txt. */
(function(M){
(M.SCREENS=M.SCREENS||[]).push("tCaptionsScreen");
function caps(){return window.MeerlyCaptions.ofLesson(M.current)}
function paintCount(list){
  var n=M.current?M.current.lines.length:0;
  M.$("captionsCount").textContent=list.length===n?"":list.length+" captions, "+n+" lines";
}
function paintList(list){
  var box=M.$("captionsList");box.innerHTML="";
  var rows=Math.max(M.current.lines.length,list.length);
  for(var i=0;i<rows;i++)(function(i){
    var row=document.createElement("div");row.className="captions-row";
    var num=document.createElement("span");num.className="caption-num";num.textContent=i+1;
    var inp=document.createElement("input");inp.type="text";inp.className="yt-caption";
    inp.value=list[i]||"";inp.setAttribute("aria-label","Caption "+(i+1));
    inp.oninput=function(){
      var cur=window.MeerlyCaptions.parse(M.$("captionsPaste").value);
      while(cur.length<=i)cur.push("");
      cur[i]=inp.value;
      M.$("captionsPaste").value=window.MeerlyCaptions.serialize(cur).replace(/\n$/,"");
      paintCount(cur);
    };
    row.appendChild(num);row.appendChild(inp);box.appendChild(row);
  })(i);
  paintCount(list);
}
M.openCaptions=function openCaptions(){
  if(!M.current||M.current.type==="youtube"||M.current.type==="full")return;
  if(window.__studentStop)window.__studentStop();
  M.toTeacherView();
  M.$("captionsTitle").textContent=M.current.name;
  var list=caps();
  M.$("captionsPaste").value=window.MeerlyCaptions.serialize(list).replace(/\n$/,"");
  paintList(list);
  M.show("tCaptionsScreen");
};
M.$("captionsBtn").onclick=function(){M.openCaptions()};
M.$("captionsPaste").addEventListener("input",function(){
  paintList(window.MeerlyCaptions.parse(this.value));
});
M.$("tCaptionsBack").onclick=function(){
  M.openTeacherLesson(M.tLessons.indexOf(M.current))};
M.$("captionsSaveBtn").onclick=async function(){
  var list=window.MeerlyCaptions.parse(M.$("captionsPaste").value);
  M.current.extraCaptions=window.MeerlyCaptions.apply(M.current.lines,list);
  M.current.captionsDirty=true;
  M.markUnsynced(M.current);M.dirtyLesson=M.current;
  await M.saveLocal();
  M.openTeacherLesson(M.tLessons.indexOf(M.current));
};
/* Captions entry: teacher line-by-line lessons only. */
M.paintCaptionsBtn=function paintCaptionsBtn(){
  var b=M.$("captionsBtn");if(!b)return;
  var show=!!(M.current&&!M.current.type&&!M.current.bundled);
  b.classList.toggle("hidden",!show);
};
})(window.MeerlyTeacher);
