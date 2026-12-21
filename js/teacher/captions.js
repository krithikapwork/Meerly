/* Teacher: Captions page for every lesson type — line by
   line, YouTube and full song. Paste the whole sloka (one
   caption per line) or edit one caption; both stay in sync.
   English and Devanagari are edited side by side, same order;
   editing one never destroys the other's alignment. Save is
   local-first; Push writes captions.txt and, when present,
   captions-devanagari.txt. */
(function(M){
(M.SCREENS=M.SCREENS||[]).push("tCaptionsScreen");
function caps(){return window.MeerlyCaptions.ofLesson(M.current)}
function capsDev(){
  return window.MeerlyCaptions.ofLessonDevanagari(M.current)}
function paintCount(){
  var n=M.current?M.current.lines.length:0;
  var en=window.MeerlyCaptions.parse(M.$("captionsPaste").value),
      dev=window.MeerlyCaptions.parse(
        M.$("captionsPasteDevanagari").value);
  var parts=[];
  if(en.length!==n)parts.push(en.length+" captions, "+n+" lines");
  if(dev.length&&dev.length!==n)
    parts.push(dev.length+" Devanagari captions, "+n+" lines");
  M.$("captionsCount").textContent=parts.join(" · ");
}
function syncPaste(id,list){
  M.$(id).value=window.MeerlyCaptions.serialize(list)
    .replace(/\n$/,"");
}
function paintList(en,dev){
  var box=M.$("captionsList");box.innerHTML="";
  var rows=Math.max(M.current.lines.length,en.length,dev.length);
  for(var i=0;i<rows;i++)(function(i){
    var row=document.createElement("div");row.className="captions-row";
    var num=document.createElement("span");num.className="caption-num";num.textContent=i+1;
    function input(value,label,pasteId){
      var inp=document.createElement("input");inp.type="text";
      inp.className="yt-caption";inp.value=value||"";
      inp.setAttribute("aria-label",label+" "+(i+1));
      inp.oninput=function(){
        var cur=window.MeerlyCaptions.parse(M.$(pasteId).value);
        while(cur.length<=i)cur.push("");
        cur[i]=inp.value;
        syncPaste(pasteId,cur);
        paintCount();
      };
      return inp;
    }
    row.appendChild(num);
    row.appendChild(input(en[i],"Caption","captionsPaste"));
    row.appendChild(input(dev[i],"Devanagari caption",
      "captionsPasteDevanagari"));
    box.appendChild(row);
  })(i);
  paintCount();
}
function repaintFromPaste(){
  paintList(window.MeerlyCaptions.parse(M.$("captionsPaste").value),
    window.MeerlyCaptions.parse(
      M.$("captionsPasteDevanagari").value));
}
M.openCaptions=function openCaptions(){
  if(!M.current||M.current.bundled)return;
  if(window.__studentStop)window.__studentStop();
  M.toTeacherView();
  M.$("captionsTitle").textContent=M.current.name;
  var en=caps(),dev=capsDev();
  syncPaste("captionsPaste",en);
  syncPaste("captionsPasteDevanagari",dev);
  paintList(en,dev);
  M.show("tCaptionsScreen");
};
M.$("captionsBtn").onclick=function(){M.openCaptions()};
M.$("captionsPaste").addEventListener("input",repaintFromPaste);
M.$("captionsPasteDevanagari")
  .addEventListener("input",repaintFromPaste);
M.$("tCaptionsBack").onclick=function(){
  M.openTeacherLesson(M.tLessons.indexOf(M.current))};
M.$("captionsSaveBtn").onclick=async function(){
  var en=window.MeerlyCaptions.parse(M.$("captionsPaste").value),
      dev=window.MeerlyCaptions.parse(
        M.$("captionsPasteDevanagari").value);
  /* the pair moves together: both lists apply by line order,
     extras of both scripts are kept, never dropped */
  M.current.extraCaptions=
    window.MeerlyCaptions.apply(M.current.lines,en);
  M.current.extraCaptionsDevanagari=
    window.MeerlyCaptions.applyDevanagari(M.current.lines,dev);
  M.current.captionsDirty=true;
  M.markUnsynced(M.current);M.dirtyLesson=M.current;
  await M.saveLocal();
  M.openTeacherLesson(M.tLessons.indexOf(M.current));
};
/* Captions entry: every teacher lesson type, built-in locked. */
M.paintCaptionsBtn=function paintCaptionsBtn(){
  var b=M.$("captionsBtn");if(!b)return;
  var show=!!(M.current&&!M.current.bundled);
  b.classList.toggle("hidden",!show);
};
})(window.MeerlyTeacher);
