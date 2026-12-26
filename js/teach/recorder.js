/* The recording screen, for a new lesson and for one line again. */
(function(T){
const $=i=>document.getElementById(i);
/* m4a where the browser can: every phone opens it. */
const KINDS=[["audio/mp4;codecs=mp4a.40.2","m4a"],["audio/mp4","m4a"],["audio/webm;codecs=opus","webm"]];
const kind=()=>KINDS.find(k=>window.MediaRecorder&&MediaRecorder.isTypeSupported(k[0]))||["","m4a"];
const BLOCKED=/iPhone|iPad|Macintosh/.test(navigator.userAgent)&&/Safari/.test(navigator.userAgent)&&!/Chrome|CriOS|FxiOS/.test(navigator.userAgent)?
  "Safari is blocking the microphone. Open the page menu beside the address, then the settings for this website, and allow the microphone":"Allow the microphone for this page in your browser’s settings, then try again";
const HUSH=URL.createObjectURL(new Blob([T.wav(new Float32Array(240),24000,0,.01)],{type:"audio/wav"}));
/* Safari keeps one setting for all sound of the page, and the student app in the
   preview sets it to playing only: then the microphone is refused. */
function sound(use){
  for(const w of [...[...document.querySelectorAll("iframe")].map(f=>f.contentWindow),window])try{if(w.navigator.audioSession)w.navigator.audioSession.type=use}catch(e){}
}
/* Without the phone's own clean-up, which is made for calls and spoils singing. */
async function listen(){
  try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}
  catch(e){if(e.name==="NotAllowedError"||e.name==="NotFoundError")throw e;return navigator.mediaDevices.getUserMedia({audio:true})}
}
/* Resolves to what check made of the recording, or null.
   o: {title, text, now: start at once, chunk(bytes,n,ext): each few seconds,
   check(bytes,ext): may refuse with an error, hear: play it and ask to keep it, sure(): cancel?}
   check returns {wav,...} when hear is set. */
T.record=function(o){
  return new Promise(done=>{
    const d=$("rec"),au=new Audio(),[type,ext]=kind();let mr,stream,ctx,ear,lock,parts=[],state="",sec=0,from=0,out=null,open=true,saved=Promise.resolve();
    const time=()=>sec+(state==="on"?(performance.now()-from)/1000:0);
    const LABEL={idle:["","Record"],wait:["","Record"],on:[o.hear?"":"Pause",o.hear?"Stop":"Done"],paused:["Continue","Done"],busy:["","Done"],heard:["Try again","Keep"]};
    function to(s){
      if(state==="on"&&s!=="on")sec=time();if(s==="on")from=performance.now();state=s;
      d.classList.toggle("still",s!=="on");$("recPlay").hidden=s!=="heard";
      const [a,b]=LABEL[s];$("recSide").hidden=!a;$("recSide").textContent=a;$("recMain").textContent=b;$("recMain").disabled=s==="wait"||s==="busy";
    }
    function quietly(){if(stream)stream.getTracks().forEach(t=>{t.onmute=t.onended=null;t.stop()});if(ctx)ctx.close().catch(()=>{});if(lock)lock.release().catch(()=>{});if(stream)sound("auto");stream=ctx=ear=lock=null}
    function finish(v){if(!open)return;open=false;if(mr&&mr.state!=="inactive"){mr.onstop=null;mr.stop()}quietly();au.pause();d.close();saved.then(()=>done(v))}
    async function start(){
      $("recError").textContent="";sec=0;parts=[];to("wait");au.pause();
      try{ctx=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}
      try{
        if(!navigator.mediaDevices||!window.MediaRecorder)throw new Error("none");
        sound("play-and-record");stream=await listen();
        if(!open)return quietly();
        mr=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),audioBitsPerSecond:128000});
      }catch(e){quietly();sound("auto");to("idle");
        return $("recError").textContent=e.name==="NotAllowedError"?BLOCKED:e.name==="NotFoundError"?"No microphone found":"This browser can’t record. Upload a recording"+(e.message==="none"?"":" ("+(e.name||"error")+")")}
      let n=0;
      mr.ondataavailable=e=>{if(!e.data.size)return;parts.push(e.data);if(o.chunk){const k=++n;saved=saved.then(()=>e.data.arrayBuffer()).then(b=>o.chunk(b,k,ext)).catch(()=>{})}};
      mr.onstop=heard;
      /* A phone call takes the microphone away. */
      const t=stream.getAudioTracks()[0];t.onended=()=>stop();t.onmute=()=>{if(!o.hear&&state==="on")pause()};
      if(o.chunk)mr.start(3000);else mr.start();
      to("on");
      if(ctx)try{ctx.resume();ear=ctx.createAnalyser();ctx.createMediaStreamSource(stream).connect(ear)}catch(e){}
      if(navigator.wakeLock)navigator.wakeLock.request("screen").then(x=>{if(stream)lock=x;else x.release()}).catch(()=>{});
    }
    function pause(){mr.pause();to("paused")}
    function stop(){if(!mr||mr.state==="inactive")return;to("busy");mr.stop();
      /* Phones only allow sound that starts with a tap, before the take is ready. */
      if(o.hear){au.src=HUSH;au.play().catch(()=>{})}}
    async function heard(){
      quietly();
      try{
        await saved;const r=await o.check(await new Blob(parts,{type}).arrayBuffer(),ext);if(!open)return;
        if(!o.hear)return finish(r);
        out=r;if(au.src!==HUSH)URL.revokeObjectURL(au.src);au.src=URL.createObjectURL(new Blob([r.wav],{type:"audio/wav"}));to("heard");play();
      }catch(e){if(!open)return;if(!o.hear)return finish(null);to("idle");$("recError").textContent=e.message}
    }
    const named=()=>{$("recPlay").textContent=au.paused?"Play":"Stop"};
    function play(){au.currentTime=0;au.play().catch(()=>{}).then(named);named()}
    au.onended=au.onpause=au.onplay=()=>{if(state==="heard")named()};
    function tick(){
      if(!open)return;
      const t=state==="heard"?out.seconds:time();$("recTime").textContent=MeerlyUI.clock(t);
      let top=0;if(ear&&state==="on"){const x=new Uint8Array(ear.fftSize);ear.getByteTimeDomainData(x);for(const v of x)top=Math.max(top,Math.abs(v-128)/128)}
      $("recBar").firstChild.style.width=Math.min(100,Math.sqrt(top)*110)+"%";requestAnimationFrame(tick);
    }
    async function cancel(){
      if(o.sure&&time()>2){if(state==="on")pause();if(!await o.sure())return}
      finish(null);
    }
    $("recTitle").textContent=o.title;$("recText").textContent=o.text||"";$("recError").textContent="";
    $("recNo").onclick=cancel;d.oncancel=e=>{e.preventDefault();cancel()};
    $("recPlay").onclick=()=>au.paused?play():au.pause();
    $("recSide").onclick=()=>state==="on"?pause():state==="paused"?(mr.resume(),to("on")):start();
    $("recMain").onclick=()=>state==="idle"?start():state==="heard"?finish(out):stop();
    to("idle");d.showModal();tick();if(o.now)start();
  });
};
})(window.MeerlyTeach);
