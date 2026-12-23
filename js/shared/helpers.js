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
/* Now-playing badge: a fixed-width circle icon, never words,
   so caption text never shifts or wraps when it appears
   (Krithika, Dec 21). Playing = play triangle; Your turn =
   mic; Again = repeat arrow; long-press hold = play triangle.
   Words live only in aria-label for screen readers. */
window.MeerlyNowBadge={
  icons:{
    playing:'<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z"/></svg>',
    yourturn:'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>',
    again:'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 3v5h-5"/></svg>'
  },
  labels:{playing:"Playing",yourturn:"Your turn",again:"Again",
    holding:"Play from here"},
  html:function(state){
    state=state||"playing";
    return '<span class="now-badge" role="img" aria-label="'+
      window.MeerlyNowBadge.labels[state]+'">'+
      window.MeerlyNowBadge.icons[state==="holding"?"playing":state]+
      '</span>';
  },
  set:function(badge,state){
    if(!badge)return;
    state=state||"playing";
    badge.innerHTML=window.MeerlyNowBadge.icons[
      state==="holding"?"playing":state];
    badge.setAttribute("aria-label",
      window.MeerlyNowBadge.labels[state]);
  }
};
var BARS=34;
/* Captions-only student practice is the default for every
   lesson (Dec 20, 2026). The other practice page keeps
   waveform/portions: callers gate on mode. */
window.MeerlyCaptionMode=function(){return true};
/* captions.txt: words only, one caption per line, in order, for
   every lesson type. A blank line is a line with no caption; a
   long caption is one long file line. The optional
   captions-devanagari.txt is the same shape in Devanagari, same
   order. Times live only in lines.txt, never here. */
window.MeerlyCaptions={
  isFile:function(f){return /^captions\.txt$/i.test((f&&f.name)||"")},
  isDevanagariFile:function(f){
    return /^captions-devanagari\.txt$/i.test((f&&f.name)||"")},
  isAnyFile:function(f){
    return window.MeerlyCaptions.isFile(f)||
      window.MeerlyCaptions.isDevanagariFile(f)},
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
  },
  /* Devanagari captions ride on the same line objects
     (captionDevanagari), so reorder/delete move the pair
     together and editing English can never misalign them. */
  applyDevanagari:function(lines,caps){
    lines=Array.isArray(lines)?lines:[];caps=Array.isArray(caps)?caps:[];
    lines.forEach(function(l,i){
      l.captionDevanagari=i<caps.length?caps[i]:""});
    return caps.slice(lines.length);
  },
  ofLessonDevanagari:function(lesson){
    return (lesson.lines||[]).map(function(l){
      return l.captionDevanagari||""})
      .concat(lesson.extraCaptionsDevanagari||[]);
  },
  hasDevanagari:function(lesson){
    if(!lesson)return false;
    return (lesson.lines||[]).some(function(l){
        return String(l.captionDevanagari||"").trim()})||
      (lesson.extraCaptionsDevanagari||[]).some(function(c){
        return String(c||"").trim()});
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
/* assignment.txt: the current lesson(s), same for everyone,
   in the root of the lessons folder (never inside a lesson
   folder). Plain text pairs of lines: lesson name, then a
   line range ("1-8", or one line "5"), repeated for more
   than one current lesson:
     Prahlada
     1-10
     Gajendra
     1-4
   No accounts, no dates. Reading is tolerant — CRLF, stray
   spaces and blank lines, hyphen or en dash, an optional
   "Lines" before the range, and RTF wrapping from a rich
   text editor (TextEdit saves .txt as RTF by default) — so
   the file can be edited by hand in Drive. An entry that
   is malformed, or points at a lesson not on home, is
   skipped plainly; valid entries still show. No valid
   entries = no card section, home exactly as it was. */
window.MeerlyAssignment={
  isFile:function(f){return /^assignment\.txt$/i.test((f&&f.name)||"")},
  findFile:function(files){
    return (Array.isArray(files)?files:[]).filter(function(f){
      return f&&f.id&&window.MeerlyAssignment.isFile(f)})[0]||null},
  /* Strip RTF wrapping (TextEdit shape): drop font/color/
     stylesheet/info groups whole, turn \par into a line
     break, drop remaining control words and braces. Plain
     text passes through untouched. */
  plainText:function(text){
    var t=String(text==null?"":text);
    if(!/^\s*\{\\rtf/.test(t))return t;
    t=t.replace(/\{\\\*?[^{}]*\}/g,function(g){
      return /\\(fonttbl|colortbl|stylesheet|info|themedata|colorschememapping|latentstyles|datastore)/.test(g)?"":g});
    return t
      .replace(/\\'([0-9a-fA-F]{2})/g,function(_,h){
        return String.fromCharCode(parseInt(h,16))})
      .replace(/\\u(-?\d+)\??/g,function(_,n){
        var c=+n;return String.fromCharCode(c<0?c+65536:c)})
      .replace(/\\\r?\n/g,"\n")
      .replace(/\\(par|line)\b ?/g,"\n")
      .replace(/\\[a-zA-Z]+-?\d* ?/g,"")
      .replace(/\\[^a-zA-Z]/g,"")
      .replace(/[{}]/g,"");
  },
  parseAll:function(text){
    var rows=window.MeerlyAssignment.plainText(text)
      .replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split("\n")
      .map(function(r){return r.trim()})
      .filter(function(r){return r});
    var out=[],rangeRe=/^(?:lines?\s*)?(\d+)\s*(?:[-–—]\s*(\d+))?$/i;
    for(var i=0;i<rows.length;i++){
      var name=rows[i],m=(rows[i+1]||"").match(rangeRe);
      if(!m||rangeRe.test(name))continue;
      var start=+m[1],end=m[2]==null?start:+m[2];
      if(!(start>=1)||!(end>=start))continue;
      out.push({lessonName:name,start:start,end:end});
      i++;
    }
    return out;
  },
  /* First entry only, for single-entry editors; multi
     entries are a Drive-file edit. */
  parse:function(text){
    return window.MeerlyAssignment.parseAll(text)[0]||null;
  },
  serialize:function(a){
    var list=Array.isArray(a)?a:[a];
    return list.map(function(x){
      return String(x.lessonName).trim()+"\n"+x.start+"-"+x.end+"\n";
    }).join("");
  },
  /* Against the lessons actually on home: a missing lesson
     is skipped; a range reaching past the end clamps to the
     lesson's lines; a range wholly past the end is skipped.
     Name match is exact first, then case-insensitive
     (lesson names are unique that way). */
  resolve:function(a,lessons){
    if(!a||!a.lessonName)return null;
    lessons=Array.isArray(lessons)?lessons:[];
    var want=String(a.lessonName).trim(),idx=-1;
    lessons.forEach(function(l,i){
      if(idx<0&&l&&String(l.name||"").trim()===want)idx=i});
    if(idx<0)lessons.forEach(function(l,i){
      if(idx<0&&l&&String(l.name||"").trim().toLowerCase()===
        want.toLowerCase())idx=i});
    if(idx<0)return null;
    var lesson=lessons[idx],n=(lesson.lines||[]).length;
    /* Lazy stub (v49 home): line count unknown until opened,
       so the card shows the assigned range as written and
       openLesson clamps it to the real count after loading. */
    if(!n&&lesson.driveFolderId&&!lesson.loaded)
      return{lesson:lesson,index:idx,
        start:Math.max(1,+a.start||0),end:+a.end||0};
    if(!n)return null;
    var start=Math.max(lesson.from||1,+a.start||0),
        end=Math.min(n,+a.end||0);
    if(start>n||end<1||start>end)return null;
    return{lesson:lesson,index:idx,start:start,end:end};
  },
  resolveAll:function(list,lessons){
    var A=window.MeerlyAssignment;
    return (Array.isArray(list)?list:(list?[list]:[]))
      .map(function(a){return A.resolve(a,lessons)})
      .filter(function(r){return r});
  },
  /* Scoped practice (Current lesson): a line is in scope when
     there is no range, or its 1-based number is inside it.
     Original numbers are kept on screen, so both sides and
     student refer to the same line numbers. */
  inScope:function(range,idx){
    return !range||(idx+1>=range.start&&idx+1<=range.end)},
  /* A page of a long lesson, everywhere it is named: 2.3 is the third page of
     the second lesson. With a count, "2.3 of 2.8". */
  page:function(lesson,n,of){
    return lesson+"."+n+(of?" of "+lesson+"."+of:"")},
  label:function(start,end){
    return start===end?"Line "+start:
      "Lines "+start+"\u2013"+end;
  },
  /* First caption of the range, in the script the student
     last chose; blank caption = no snippet. */
  snippet:function(lesson,start){
    var line=(lesson&&lesson.lines||[])[start-1];
    if(!line)return "";
    var script=window.MeerlyScript?
      window.MeerlyScript.get():"english";
    var t=window.MeerlyScript?
      window.MeerlyScript.text(line,start-1,script):
      window.MeerlyCaptionText(line,start-1);
    return String(t||"").trim();
  }
};
/* lines.txt manifest times: hundredths, tight, gaps between
   lines allowed ("0:03.24-0:07.81"). Legacy whole-second and
   tenth-second times still parse. Manifests carry times only;
   caption words live in captions.txt. */
window.MeerlyTime={
  fmt:function(s){
    s=Math.max(0,Math.round((+s||0)*100)/100);
    var m=Math.floor(s/60),r=s-m*60;
    return m+":"+(r<10?"0":"")+r.toFixed(2);
  },
  parse:function(t){
    t=String(t||"").trim();
    if(/^\d+(\.\d+)?$/.test(t))return parseFloat(t);
    var p=t.split(":").map(Number);
    if(p.some(isNaN)||p.length>3)return NaN;
    return p.reduce(function(a,x){return a*60+x},0);
  },
  /* One manifest row: "0:03.24-0:07.81" plus, in legacy files
     only, caption words after the times. Returns null for
     headers, source names, links and junk rows. */
  parseRow:function(row){
    var m=String(row||"").trim()
      .match(/^([\d:.]+)\s*[-–]\s*([\d:.]+)\s*(.*)$/);
    if(!m)return null;
    var a=window.MeerlyTime.parse(m[1]),
        b=window.MeerlyTime.parse(m[2]);
    if(!isFinite(a)||!isFinite(b)||!(b>a))return null;
    return{start:a,end:b,caption:(m[3]||"").trim()};
  }
};
/* Devanagari / English caption toggle (Devanagari left). Quiet pill under the
   lesson title, only when the lesson has Devanagari captions.
   Default Devanagari when the lesson has it (v50); tapping
   English is remembered on this phone. A
   missing/blank Devanagari line falls back to the English
   caption if there is one, else the number alone. */
window.MeerlyScript={
  get:function(){
    try{return localStorage.meerlyCaptionScript==="english"?
      "english":"devanagari"}catch(e){return "devanagari"}
  },
  set:function(v){
    try{localStorage.meerlyCaptionScript=
      v==="devanagari"?"devanagari":"english"}catch(e){}
  },
  text:function(line,idx,script){
    if(script==="devanagari"){
      var d=String((line&&line.captionDevanagari)||"").trim();
      if(d)return line.captionDevanagari;
    }
    return window.MeerlyCaptionText(line,idx);
  },
  /* Paint the toggle for the open lesson and swap caption text
     in place, so selection, highlight and long-press (same line
     elements) keep working in both scripts. show=false hides
     it (the waveform practice page stays English). */
  paint:function(M,show){
    var box=M.$&&M.$("scriptToggle");if(!box)return;
    var has=!!(show&&M.current&&
      window.MeerlyCaptions.hasDevanagari(M.current));
    box.classList.toggle("hidden",!has);
    var script=has?window.MeerlyScript.get():"english";
    M.captionScript=script;
    [["scriptEnglish","english"],["scriptDevanagari","devanagari"]]
    .forEach(function(pair){
      var b=M.$(pair[0]);if(!b)return;
      var on=script===pair[1];
      b.classList.toggle("is-picked",on);
      b.setAttribute("aria-pressed",String(on));
      b.onclick=function(){
        window.MeerlyScript.set(pair[1]);
        window.MeerlyScript.paint(M,show);
      };
    });
    if(!M.current)return;
    (M.current.lines||[]).forEach(function(line,idx){
      if(!line.el)return;
      var text=window.MeerlyScript.text(line,idx,script);
      var span=line.el.querySelector(".caption-text");
      if(span){
        if(text)span.textContent=text;
        else span.remove();
        return;
      }
      if(!text)return;
      span=document.createElement("span");
      span.className="caption-text";span.textContent=text;
      var badge=line.el.querySelector(".now-badge");
      if(badge)line.el.insertBefore(span,badge);
      else line.el.appendChild(span);
    });
  }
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
    line.url=line.src;line.ready=true;line._loadPromise=Promise.resolve(true);
    M.peaks(line.src).then(done,function(){done(null)});
    return;
  }
  M._srcLoads=M._srcLoads||{};
  if(!M._srcLoads[line.src]){
    var task=async function(){
      if(M.audioStore&&gen!==(M._openGen||0))return null;
      var resp=null;
      try{
        if(M.audioStore||"caches" in window){
          var c=M.audioStore||await caches.open("meerly-audio");
          resp=await c.match(line.src);
        }
      }catch(e){}
      var saveAudio=!resp&&M.audioStore;
      if(!resp){
        /* Drive throttles alt=media bursts (403 quota/429):
           retry with backoff instead of stalling the line —
           "This line couldn't load (playback stalled)" Dec 21,
           when home's parallel reads had just throttled Drive. */
        var retryAfterMs=0;
        for(var a=0;;a++){
          try{
            resp=M.audioStore?await window.MeerlyFetchTimeout(line.src,{},60000):await fetch(line.src);
            if(resp.ok)break;
            var er=new Error("load");er.status=resp.status;
            var body="";try{body=await resp.text()}catch(e){}
            var retryable=resp.status===429||resp.status>=500||
              (resp.status===403&&/rate|quota|limit/i.test(body));
            retryAfterMs=window.MeerlyRetryAfterMs(resp.headers);
            if(!retryable||a>=3){er.noRetry=!retryable;throw er}
          }catch(e2){
            if(a>=3||(e2&&e2.noRetry)||
               (M.audioStore&&navigator.onLine===false))throw e2;
          }
          await window.MeerlyDriveDelay(
            M.driveRetryDelays?M.driveRetryDelays[a]:
            window.MeerlyBackoffDelay(a,retryAfterMs));
        }
        try{
          if(!M.audioStore&&"caches" in window){
            var c2=await caches.open("meerly-audio");
            await c2.put(line.src,resp.clone());
          }
        }catch(e){}
      }
      var blob=await resp.blob();
      // Student playback must not wait for an IndexedDB write.
      if(saveAudio)M.audioStore.put(line.src,blob).catch(function(){});
      var url=URL.createObjectURL(blob);
      var peaks=null;
      if(!M.audioStore||!M.captionMode)try{peaks=await M.peaks(await blob.arrayBuffer())}catch(e){}
      return{url:url,peaks:peaks};
    };
    if(M.queueLoad)M._srcLoads[line.src]=M.queueLoad(line,task);
    else{
      M._loadChain=(M._loadChain||Promise.resolve()).then(task,task);
      M._srcLoads[line.src]=M._loadChain;
    }
  }
  line._loadPromise=M._srcLoads[line.src].then(function(r){
    if(gen!==(M._openGen||0))return false;
    line.url=r.url;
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
  opts=opts||{};ms=ms||10000;
  /* The deadline covers the BODY too: clearing the timer when
     headers arrive left r.text()/r.json() able to hang forever
     on iOS — "Connecting to Drive…" with only Hare Rama
     (Dec 21 screenshot). Keep the abort armed until it fires;
     aborting an already-read response is harmless. */
  if(window.AbortController){
    var c=new AbortController();opts.signal=c.signal;
    setTimeout(function(){c.abort()},ms);
    return fetch(url,opts);
  }
  return Promise.race([fetch(url,opts),
    new Promise(function(_,rej){
      setTimeout(function(){rej(new Error("timeout"))},ms)})]);
};

/* Bounded Drive concurrency: v46 fired every folder/marker
   read at once (~14 requests for Meerly Lessons); Drive
   throttles bursts with 403/429 and an immediate retry hits
   the same throttle, so marker-only lessons vanished behind
   "Some lessons couldn't load" (Dec 21). At most 4 Drive
   reads in flight, the rest queue. */
window.MeerlyDriveLimited=(function(){
  var active=0,queue=[],MAX=4;
  function pump(){
    while(active<MAX&&queue.length){
      var job=queue.shift();active++;
      job.fn().then(job.resolve,job.reject).then(function(){
        active--;pump()});
    }
  }
  return function(fn){
    return new Promise(function(resolve,reject){
      queue.push({fn:fn,resolve:resolve,reject:reject});pump()});
  };
})();
window.MeerlyDriveDelay=function(ms){
  return new Promise(function(r){setTimeout(r,ms)})};
/* Truncated exponential backoff + jitter (Google's guidance
   for 403 userRateLimitExceeded / 429): delay doubles each
   attempt from 500ms, truncated at 4s, plus 0-500ms random
   jitter so concurrent reads don't retry in synchronized
   waves. Retry-After (ms) honored, capped at 4.5s so the
   lesson/connect deadlines still hold. */
window.MeerlyBackoffDelay=function(attempt,retryAfterMs){
  var base=500,cap=4000;
  var bound=Math.min(cap,base*Math.pow(2,attempt));
  var d=bound+Math.random()*base;
  if(retryAfterMs>0)d=Math.max(d,Math.min(retryAfterMs,cap+base));
  return Math.round(d)};
window.MeerlyRetryAfterMs=function(headers){
  try{
    var v=headers&&headers.get&&headers.get("Retry-After");
    if(!v)return 0;
    var secs=Number(v);
    if(isFinite(secs))return Math.max(0,secs*1000);
    var when=Date.parse(v);
    return isFinite(when)?Math.max(0,when-Date.now()):0;
  }catch(e){return 0}};
