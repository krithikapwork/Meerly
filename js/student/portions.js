/* Fractions are relative to one line, even for a segment of a single file. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id);
  const dialog=$("portion"),start=$("fromTime"),end=$("toTime");
  const preview=$("portionPreview"),apply=$("portionApply");
  const canvas=$("trimWave").querySelector("canvas"),ctx=canvas.getContext("2d");
  let session=null;
  M.addTrims=function(){
    M.current.lines.forEach((line,index)=>{
      if(!line.el||line.inScope===false)return;
      const button=document.createElement("button");
      button.className="trimLine";
      button.textContent="Trim";
      button.setAttribute("aria-label","Trim line "+(index+1));
      button.onclick=()=>open(line,index);
      line.el.after(button);
    });
  };

  function stop(){
    if(!session)return;
    cancelAnimationFrame(session.frame);
    session.audio?.pause();
    preview.textContent="Preview";
  }
  function close(){
    stop();
    if(session?.audio){
      session.audio.removeAttribute("src");
      session.audio.load();
    }
    session=null;
    dialog.close();
  }
  dialog.oncancel=event=>{event.preventDefault();close()};
  $("portionCancel").onclick=close;
  function paint(){
    const length=session.length;
    const gap=length?Math.min(1000,Math.max(30,Math.ceil(300/length))):30;
    const a=Math.max(0,Math.min(+start.value,1000-gap));
    const b=Math.min(1000,Math.max(+end.value,gap));
    start.value=Math.min(a,b-gap);
    end.value=b;
    for(const [input,id,property] of [[start,"fromLabel","--from"],[end,"toLabel","--to"]]){
      const value=+input.value/1000;
      const label=length?(value*length).toFixed(2)+" s":Math.round(value*100)+"%";
      $(id).textContent=label;
      input.setAttribute("aria-valuetext",label);
      $("trimTrack").style.setProperty(property,(value*100)+"%");
    }
    session.gap=gap;
  }
  start.oninput=()=>{stop();paint()};
  end.oninput=()=>{stop();end.value=Math.max(+end.value,+start.value+session.gap);paint()};
  $("portionReset").onclick=()=>{stop();start.value=0;end.value=1000;paint()};
  $("portionApply").onclick=()=>{
    const {line,index}=session;
    line.start=+start.value/1000;line.end=+end.value/1000;
    line.el.classList.toggle("trimmed",line.start>0||line.end<1);
    if(!line.sel)M.setSel(line,true);
    M.resumeIdx=index;
    close();M.refreshButtons();
  };

  // Decode only on demand. A missing decoder still leaves a usable time range.
  async function waveform(s,src){
    try{
      const data=await (await fetch(src)).arrayBuffer();
      if(session!==s)return;
      const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      const buffer=await new Offline(1,1,22050).decodeAudioData(data);
      if(session!==s)return;
      const pcm=buffer.getChannelData(0),offset=Math.round(s.base*buffer.sampleRate);
      const step=s.length*buffer.sampleRate/95;
      const bars=Array.from({length:95},(_,i)=>{
        let peak=0;
        for(let j=offset+Math.floor(i*step);j<Math.min(pcm.length,offset+(i+1)*step);j++)
          peak=Math.max(peak,Math.abs(pcm[j]));
        return peak;
      });
      const max=Math.max(.001,...bars);
      ctx.fillStyle="#721933";
      bars.forEach((v,i)=>{
        const h=Math.max(3,134*v/max);
        ctx.fillRect(8*i,72-h/2,5,h);
      });
      $("trimWave").classList.add("drawn");
    }catch{/* Time-only trimming remains available. */}
  }
  async function open(line,index){
    M.stop();
    const youtube=M.current.type==="youtube";
    const segment=window.MeerlyFullSong.isSegment(line);
    const s=session={line,index,base:segment?line.fsStart:0,
      length:youtube?line.ytEnd-line.ytStart:segment?line.fsEnd-line.fsStart:0};
    $("portionTitle").textContent="Trim line "+(index+1);
    $("portionText").textContent=window.MeerlyScript.text(line,index,M.captionScript)||"";
    $("trimWave").classList.remove("drawn");
    ctx.clearRect(0,0,canvas.width,canvas.height);
    start.value=Math.round(line.start*1000);end.value=Math.round(line.end*1000);
    preview.hidden=youtube;
    preview.disabled=apply.disabled=!youtube;
    $("trimNote").textContent=youtube?"Apply, then tap Play to hear this portion.":"Loading audio…";
    paint();dialog.showModal();
    if(youtube)return;
    await line._loadPromise;
    if(session!==s)return;
    if(!line.ready||line.error||!line.mediaEl.src){
      $("trimNote").textContent="Audio unavailable. Retry this line first.";return;
    }
    const audio=s.audio=new Audio();
    audio.preload="auto";
    audio.onloadedmetadata=()=>{
      if(session!==s)return;
      if(!segment)s.length=audio.duration;
      if(!Number.isFinite(s.length)||s.length<=0)return;
      paint();preview.disabled=apply.disabled=false;
      $("trimNote").textContent="";
      waveform(s,audio.src);
    };
    audio.onerror=()=>{if(session===s)$("trimNote").textContent="Audio unavailable. Reopen the lesson."};
    audio.src=line.mediaEl.src;
    audio.load();
  }
  $("portionPreview").onclick=()=>{
    const s=session,audio=s.audio;
    if(!audio.paused){stop();return}
    audio.currentTime=s.base+s.length*start.value/1000;
    audio.playbackRate=+$("rate").value;
    const until=s.base+s.length*end.value/1000;
    preview.textContent="Stop";
    function check(){
      if(session!==s)return;
      if(audio.ended||audio.currentTime>=until){stop();return}
      s.frame=requestAnimationFrame(check);
    }
    audio.play().then(()=>{if(session===s&&!audio.paused)check()}).catch(()=>{
      if(session===s&&!audio.paused)return;
      if(session===s&&preview.textContent==="Stop"){stop();$("trimNote").textContent="Tap Preview to retry."}
    });
  };
})(window.MeerlyStudent);
