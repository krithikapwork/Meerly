/* Teacher page: waveform, transport states, renumber/reorder. */
(function(M){
M.peaks=async function peaks(src){
  var ab;
  if(src instanceof ArrayBuffer)ab=src;
  else{var r=await fetch(src);if(!r.ok)throw new Error("load");ab=await r.arrayBuffer()}
  var OC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!OC)throw new Error("decode");
  var buf=await Promise.race([new OC(1,1,44100).decodeAudioData(ab),
    new Promise(function(_,rej){setTimeout(function(){rej(new Error("decode"))},8000)})]);
  var d=buf.getChannelData(0),p=[];
  for(var i=0;i<BARS;i++){var s=0,a=Math.floor(i*d.length/BARS),b=Math.floor((i+1)*d.length/BARS);
    for(var j=a;j<b;j+=50)s=Math.max(s,Math.abs(d[j]));p.push(s)}
  var sorted=p.slice().sort(function(x,y){return x-y});
  var ref=Math.max(sorted[Math.floor(sorted.length*.9)]||0,(sorted[sorted.length-1]||0)*.45)||1;
  p=p.map(function(v){return Math.max(.18,Math.min(1,Math.sqrt(v/ref)))});
  return{p:p,dur:buf.duration};
}
M.paintWave=function paintWave(line){
  if(!line.cv){M.paintTransport();return}
  var bars=line.cv.querySelectorAll("i"),trimmed=line.start>0.001||line.end<0.999;
  line.cv.classList.toggle("trim",trimmed);
  bars.forEach(function(bar,i){var mid=(i+.5)/BARS;
    bar.classList.toggle("in-range",trimmed&&mid>=line.start&&mid<=line.end)});
  line.hStart.style.display=trimmed?"":"none";
  line.hEnd.style.display=trimmed?"":"none";
  line.hStart.style.left=(line.start*100)+"%";
  line.hEnd.style.left=(line.end*100)+"%";
  /* a trim drag repaints the wave — keep Clear portions in step
     with whether any portion is selected right now */
  M.paintTransport();
}
/* Play is disabled while playing (Stop is the way out) and when
   nothing is selected; Stop is disabled while nothing plays;
   Select all / Clear all / Clear portions disable when they
   would change nothing */
M.paintTransport=function paintTransport(){
  var sel=M.current?M.selectedLines().length:0;
  var canPlay=!!M.current&&(sel>0||
    (M.resumeLine&&M.current.lines.indexOf(M.resumeLine)>=0&&!M.resumeLine.error));
  M.$("playBtn").disabled=M.playing||!canPlay||!!M.ytBlocked;
  M.$("stopBtn").disabled=!M.playing;
  var selectable=M.current?M.current.lines.filter(function(l){
    return !l.error&&l.inScope!==false}).length:0;
  M.$("selectAll").disabled=!M.current||sel>=selectable;
  M.$("clearAll").disabled=!M.current||sel===0;
  var portions=M.current?M.current.lines.some(function(l){
    return !l.error&&l.inScope!==false&&
      (l.start>0.001||l.end<0.999)}):false;
  M.$("clearPortions").classList.toggle("hidden",!!M.captionMode);
  M.$("clearPortions").disabled=!portions||!!M.captionMode;
}
M.updateCount=function updateCount(){
  if(!M.current){M.paintTransport();return}
  var scoped=M.current.lines.filter(function(l){
    return l.inScope!==false});
  var sel=scoped.filter(function(l){return l.sel}).length;
  M.$("selectCount").textContent=sel+" of "+scoped.length+" lines";
  M.paintTransport();
}
/* after a reorder every line takes its new number — label, buttons,
   delete question — and the teacher side renames the files to match */
M.renumberLabels=function renumberLabels(){
  if(!M.current)return;
  M.current.lines.forEach(function(l,i){
    l.num=i+1;
    if(!l.el)return;
    var lab=l.el.querySelector(".label");
    if(lab)lab.textContent="Line "+(i+1);
    l.el.setAttribute("aria-label","Line "+(i+1)+" — long-press to play from here");
    if(l.cv)l.cv.setAttribute("aria-label","Drag to trim Line "+(i+1));
    var eb=l.el.querySelector(".edit-btn");
    if(eb)eb.setAttribute("aria-label","Edit Line "+(i+1));
    var tb=l.el.querySelector(".trash-btn");
    if(tb)tb.setAttribute("aria-label","Delete Line "+(i+1));
    var dh=l.el.querySelector(".drag-handle");
    if(dh)dh.setAttribute("aria-label","Move Line "+(i+1)+" — drag to reorder");
    var di=l.el.querySelector(".delete-inline");
    if(di){di.setAttribute("aria-label","Delete Line "+(i+1)+"?");
      var q=di.querySelector(".di-q");
      if(q)q.textContent="Delete Line "+(i+1)+"?";}
  });
}
M.moveLine=function moveLine(from,to){
  if(!M.current||from===to||from<0||to<0||
     from>=M.current.lines.length||to>=M.current.lines.length)return;
  var item=M.current.lines.splice(from,1)[0];
  M.current.lines.splice(to,0,item);
  var boxEl=M.$("lines");
  M.current.lines.forEach(function(l){boxEl.appendChild(l.el)});
  M.renumberLabels();M.updateCount();
  if(window.__teacherReorder)window.__teacherReorder(M.current.lines.slice());
}
})(window.MeerlyTeacherPractice);
