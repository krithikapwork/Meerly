/* Shared helpers: escaping, icons, waveform bars, durations.
   Also drops any URL fragment and paints the Mirabai image. */
if(location.hash){try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}}
document.querySelectorAll("img.mirabai-img").forEach(function(im){im.src=window.MEERLY_MIRABAI});
if("serviceWorker" in navigator){try{navigator.serviceWorker.register("sw.js")}catch(e){}}
function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){
  return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
var CHEV='<span class="chev"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg></span>';
var TICK='<span class="tick"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5 10-11"/></svg></span>';
var BARS=34;
function waveBars(peaks){
  var h="";
  for(var i=0;i<BARS;i++){
    var v=peaks&&peaks.length?peaks[Math.min(peaks.length-1,Math.floor(i/BARS*peaks.length))]
      :.3+.55*Math.abs(Math.sin(i*.7));
    h+='<i style="height:'+Math.max(12,Math.round(v*100))+'%"></i>';
  }
  return h;
}
function fmtDur(s){if(!isFinite(s)||s==null)return"";
  return Math.floor(s/60)+":"+String(Math.round(s%60)).padStart(2,"0")}
