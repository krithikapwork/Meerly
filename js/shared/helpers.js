/* Shared helpers: escaping, icons, waveform bars, durations.
   Also drops any URL fragment and paints the Mirabai image. */
if(location.hash){try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}}
document.querySelectorAll("[data-build-stamp]").forEach(function(el){el.textContent=window.MEERLY_BUILD||""});
document.querySelectorAll("img.mirabai-img").forEach(function(im){im.src=window.MEERLY_MIRABAI});
if("serviceWorker" in navigator){try{navigator.serviceWorker.register("sw.js")}catch(e){}}
function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){
  return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
var CHEV='<span class="chev"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg></span>';
var TICK='<span class="tick"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5 10-11"/></svg></span>';
var BARS=34;
/* Captions-only student practice is the default for every
   lesson (Dec 20, 2026). The other practice page keeps
   waveform/portions: callers gate on mode. */
window.MeerlyCaptionMode=function(){return true};
/* captions.txt: one caption per line, in order. A blank line is
   a line with no caption; a long caption is one long file line. */
window.MeerlyCaptions={
  isFile:function(f){return /^captions\.txt$/i.test((f&&f.name)||"")},
  parse:function(text){
    var t=String(text==null?"":text).replace(/\r\n?/g,"\n");
    if(!t)return[];
    var a=t.split("\n");
    if(a.length&&a[a.length-1]==="")a.pop();
    return a;
  },
  serialize:function(caps){
    caps=Array.isArray(caps)?caps:[];
    return caps.length?caps.map(function(c){
      return String(c||"").replace(/\s*\n\s*/g," ").trim()}).join("\n")+"\n":"";
  },
  /* captions.txt wins over legacy filename captions. Extra
     captions (more than lines) are kept, never dropped. */
  apply:function(lines,caps){
    lines=Array.isArray(lines)?lines:[];caps=Array.isArray(caps)?caps:[];
    lines.forEach(function(l,i){l.caption=i<caps.length?caps[i]:""});
    return caps.slice(lines.length);
  },
  ofLesson:function(lesson){
    return (lesson.lines||[]).map(function(l){
      return window.MeerlyCaptionText(l,(l.num||1)-1)||""})
      .concat(lesson.extraCaptions||[]);
  }
};
/* Caption text for caption mode: a filename-only number is not a
   caption. "002.wav" parses to caption "002" (empty caption in
   Drive), so line 2 must show just "2", never "2 002". */
window.MeerlyCaptionText=function(line,idx){
  var c=String((line&&line.caption)||"").trim();
  if(!c)return "";
  if(/^\d+$/.test(c)&&+c===((line&&+line.num)||idx+1))return "";
  return line.caption;
};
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

/* Playback failures must never be silent (Krithika, Dec 19):
   every play() rejection, media error, YouTube error and stall
   ends in this plain visible message, with a short reason. */
window.MeerlyPlayError={
  reason:function(err,media){
    if(err&&err.name==="NotAllowedError")return "autoplay blocked";
    if(err&&err.name==="NotSupportedError")return "file couldn't load";
    if(err&&err.reason)return err.reason;
    var code=media&&media.error&&media.error.code;
    if(code===2)return "file couldn't load";
    if(code===3)return "file couldn't be decoded";
    if(code===4)return "file couldn't load";
    if(err&&err.message==="load")return "file couldn't load";
    return "playback stalled";
  },
  show:function(M,idx,reason){
    var e=M.$&&M.$("playError");if(!e)return;
    e.textContent="Couldn't play Line "+(idx+1)+
      " — tap Play to try again. ("+reason+")";
    e.classList.remove("hidden");
  },
  clear:function(M){
    var e=M.$&&M.$("playError");
    if(e){e.textContent="";e.classList.add("hidden")}
  }
};
/* Drive media root cause (Prahlada Stuti WAVs, Dec 19): Drive
   alt=media answers Content-Disposition: attachment, which iOS
   Safari refuses to stream into an <audio> element — the line
   "couldn't load" even though the file, CORS and range all work.
   So Drive lines are fetched ONCE (sequentially, never 6 lines x
   preload+peaks+cache at once), played from a blob URL, peaks
   decoded from the same bytes, and the same response put in the
   audio cache — one download per line, no attachment header. */
window.MeerlyQueueLine=function(M,line,media,paint,fail){
  var gen=M._openGen||0;
  line.ready=false;
  function done(r){if(gen===(M._openGen||0))paint(r)}
  function bad(e){if(gen===(M._openGen||0))fail(e)}
  if(!line.id||!/^https?:/.test(line.src||"")){
    line.ready=true;line._loadPromise=Promise.resolve(true);
    M.peaks(line.src).then(done,function(){done(null)});
    return;
  }
  M._srcLoads=M._srcLoads||{};
  if(!M._srcLoads[line.src]){
    var task=async function(){
      var resp=null;
      try{
        if("caches" in window){
          var c=await caches.open("meerly-audio");
          resp=await c.match(line.src);
        }
      }catch(e){}
      if(!resp){
        resp=await fetch(line.src);
        if(!resp.ok){var er=new Error("load");er.status=resp.status;throw er}
        try{
          if("caches" in window){
            var c2=await caches.open("meerly-audio");
            await c2.put(line.src,resp.clone());
          }
        }catch(e){}
      }
      var blob=await resp.blob();
      var url=URL.createObjectURL(blob);
      var peaks=null;
      try{peaks=await M.peaks(await blob.arrayBuffer())}catch(e){}
      return{url:url,peaks:peaks};
    };
    M._loadChain=(M._loadChain||Promise.resolve()).then(task,task);
    M._srcLoads[line.src]=M._loadChain;
  }
  line._loadPromise=M._srcLoads[line.src].then(function(r){
    if(gen!==(M._openGen||0))return false;
    if(media){media.src=r.url;media.preload="auto"}
    line.ready=true;done(r.peaks);return true;
  },function(e){bad(e);return false});
};

/* Your-turn volume (Dec 20, 2026): Settings slider 0-100%,
   default 0 = muted/silent exactly as before. Above 0, the
   Your-turn replay (audio, full-song, YouTube) plays at that
   volume so she can repeat against a quiet line. Persists
   in localStorage; normal volume is always restored after. */
window.MeerlyYourTurnVolume=function(){
  var v=null,el=document.getElementById("yourTurnVolume");
  if(el&&el.value!=="")v=parseFloat(el.value);
  if(v==null||isNaN(v)){
    try{v=parseFloat(localStorage.meerlyYourTurnVolume)}catch(e){}}
  if(v==null||isNaN(v))return 0;
  return Math.max(0,Math.min(100,v))};

/* No network call may hang the UI: Drive reads time out in 10s
   and surface as the plain couldn't-connect state with Retry. */
window.MeerlyFetchTimeout=function(url,opts,ms){
  opts=opts||{};
  if(window.AbortController){
    var c=new AbortController();opts.signal=c.signal;
    var t=setTimeout(function(){c.abort()},ms||10000);
    return fetch(url,opts).then(function(r){clearTimeout(t);return r},
      function(e){clearTimeout(t);throw e});
  }
  return fetch(url,opts);
};
