/* R2 student presentation: one practice screen, quiet guide voice. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id),screen=$("practiceScreen");
  document.body.classList.add("student");
  $("rate").classList.remove("hidden");
  // The script switch takes the place of a settings page.
  const script=$("scriptToggle");
  screen.querySelector(".title-nav-row").append(script);
  for(const [id,short,name] of [["scriptDevanagari","अ","Devanagari"],["scriptEnglish","En","English"]]){
    $(id).textContent=short;
    $(id).setAttribute("aria-label",name);
  }
  /* Loudness of the guide voice in the learner's own turns, chosen from the
     speaker icon beside "Your turn" and used for every lesson. Soft is about -27 dB: just audible on a phone speaker. */
  const levels={off:0,soft:.043,medium:.13,loud:.35};
  let guideGain=levels.soft;
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  // Reuse the speed input so audio, YouTube and saved preferences stay in sync.
  function setSpeed(value){
    const speed=$("speed");
    const rate=Math.max(.5,Math.min(2,Math.round(value*4)/4));
    speed.value=rate;
    $("rateLabel").textContent=rate+"×";
    $("slower").disabled=rate===.5;
    $("faster").disabled=rate===2;
    speed.dispatchEvent(new Event("input"));
  }
  $("slower").onclick=()=>setSpeed(Number($("speed").value)-.25);
  $("faster").onclick=()=>setSpeed(Number($("speed").value)+.25);
  setSpeed(Number($("speed").value));
  // iOS can ignore HTMLMediaElement.volume. Prepare a quiet mono WAV
  // from the loaded clip, keeping the original media and Safari tap intact.
  const probe=new Audio();
  try{probe.volume=levels.soft}catch{}
  // Some iPhones report the new volume yet still play at full volume,
  // so never trust the probe there.
  const fixedVolume=ios||Math.abs(probe.volume-levels.soft)>.001;
  // Embedded YouTube has its own integer volume scale and no PCM access.
  $("yourTurnVolume").step="1";
  const guide=new Audio();
  guide.setAttribute("playsinline","");
  // Quiet copies by source, for the last few clips.
  const guides=new Map();
  let opened=0,refused=false;
  /* If the phone will not start the quiet copy, keep going with silent
     turns. The next tap tries the quiet copy again. */
  M.dropGuide=function(){refused=true;guide._primed=false;guide.onended=null;guide.pause()};
  function releaseGuide(){
    opened++;
    guide.onended=null;guide.pause();
    for(const url of guides.values())if(url)URL.revokeObjectURL(url);
    guides.clear();
  }
  async function quietWav(bytes){
    // The aligner emits PCM16. Scale these samples directly so that
    // mobile WebKit does not need a second audio decoder during playback.
    const raw=new DataView(bytes);
    if(raw.getUint32(0)===0x52494646&&raw.getUint32(8)===0x57415645){
      let pcm=false;
      for(let at=12;at+8<=bytes.byteLength;){
        const id=raw.getUint32(at),size=raw.getUint32(at+4,true);
        at+=8;
        if(at+size>bytes.byteLength)break;
        if(id===0x666d7420&&size>=16)pcm=raw.getUint16(at,true)===1&&raw.getUint16(at+14,true)===16;
        if(pcm&&id===0x64617461){
          for(let j=at;j+1<at+size;j+=2)raw.setInt16(j,raw.getInt16(j,true)*guideGain,true);
          return raw;
        }
        at+=size+(size%2);
      }
    }
    // Encoded full recordings are decoded once per open lesson.
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    const rate=22050;
    const decoded=await new Offline(1,1,rate).decodeAudioData(bytes);
    const samples=decoded.getChannelData(0);
    const wav=new DataView(new ArrayBuffer(44+samples.length*2));
    function tag(at,str){for(let i=0;i<str.length;i++)wav.setUint8(at+i,str.charCodeAt(i))}
    tag(0,"RIFF");wav.setUint32(4,wav.byteLength-8,true);tag(8,"WAVEfmt ");
    wav.setUint32(16,16,true);wav.setUint16(20,1,true);wav.setUint16(22,1,true);
    wav.setUint32(24,rate,true);wav.setUint32(28,rate*2,true);
    wav.setUint16(32,2,true);wav.setUint16(34,16,true);
    tag(36,"data");wav.setUint32(40,samples.length*2,true);
    for(let i=0;i<samples.length;i++)wav.setInt16(44+2*i,samples[i]*32767*guideGain,true);
    return wav;
  }
  async function prepare(media){
    const source=media.src,token=opened;
    if(!source||guides.has(source))return;
    guides.set(source,"");
    try{
      const bytes=await (await fetch(source)).arrayBuffer();
      const wav=await quietWav(bytes);
      if(token!==opened)return;
      const url=URL.createObjectURL(new Blob([wav],{type:"audio/wav"}));
      guides.set(source,url);
      if(M.curMedia!==guide)guide.src=url;
      for(const [old,oldUrl] of guides){
        if(guides.size<=3)break;
        if(!oldUrl||guide.src===oldUrl)continue;
        URL.revokeObjectURL(oldUrl);guides.delete(old);
      }
    }catch{if(token===opened)guides.delete(source)} // Keep a silent turn if decoding is unavailable.
  }
  if(fixedVolume){
    // Play all starts from the home page, before any clip is loaded.
    M.readyGuide=()=>{refused=false;M.primeEl(guide)};
    screen.addEventListener("click",()=>{
      refused=false;
      if(!guide._primed&&M.current?.type!=="youtube"&&!M.playing){
        const src=M.current?.lines[M.playStartIndex()]?.url;
        if(src){guide.src=src;M.primeEl(guide)}
      }
    },true);
    $("practiceBack").addEventListener("click",releaseGuide);
  }
  function setVoice(name){
    guideGain=levels[name];
    releaseGuide(); // quiet copies are made at one loudness
    $("yourTurnVolume").value=fixedVolume?0:Math.round(guideGain*100);
    for(const b of $("turnVoice").children)
      b.setAttribute("aria-checked",String(b.dataset.voice===name));
    const waves={off:'<path d="m16.5 9.5 5 5m0-5-5 5"/>',soft:'<path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/>'};
    waves.medium=waves.soft+'<path d="M18 7a7 7 0 0 1 0 10"/>';
    waves.loud=waves.medium+'<path d="M20.5 4.5a10.5 10.5 0 0 1 0 15"/>';
    $("voiceBtn").innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path fill="currentColor" d="M3 9.5h3.5L12 5v14l-5.5-4.5H3Z"/>'+waves[name]+"</svg>";
  }
  /* A choice made while practising is heard at once. */
  async function changeVoice(name){
    const line=M.current?.type!=="youtube"&&M.current?.lines[M.playing?M.cur:M.playStartIndex()];
    const mine=!!line&&M.playing&&line.el?.classList.contains("waiting");
    if(fixedVolume&&mine)M.stopHere(); // its quiet copy is about to be replaced
    setVoice(name);
    if(!line?.mediaEl)return;
    if(!fixedVolume){if(mine)M.setGuide(M.curMedia,true);return}
    if(guideGain)await prepare(line.mediaEl);
    if(mine)M.resume();
  }
  function showVoices(on){
    $("voicePanel").classList.toggle("hidden",!on);
    $("voiceBtn").setAttribute("aria-expanded",String(on));
  }
  $("voiceBtn").onclick=()=>showVoices($("voicePanel").classList.contains("hidden"));
  document.addEventListener("pointerdown",e=>{if(!e.target.closest("#voicePanel,#voiceBtn"))showVoices(false)});
  $("practiceBack").addEventListener("click",()=>showVoices(false));
  for(const name of Object.keys(levels)){
    const button=document.createElement("button");
    button.type="button";button.dataset.voice=name;
    button.setAttribute("role","radio");
    button.textContent=name[0].toUpperCase()+name.slice(1);
    button.onclick=()=>{
      showVoices(false);
      changeVoice(name);
      try{M.preferences.meerlyTurnVoice=name}catch{}
    };
    $("turnVoice").append(button);
  }
  let voice;
  try{voice=M.preferences.meerlyTurnVoice}catch{}
  setVoice(Object.hasOwn(levels,voice||"")?voice:"soft");
  M.turnMedia=function(media,turn){
    if(!fixedVolume)return media;
    guide.onended=null;guide.pause();
    if(!turn&&guideGain&&M.mode()!=="along")prepare(media);
    const url=turn&&guideGain&&!refused&&guides.get(media.src);
    if(!url)return media;
    if(guide.src!==url)guide.src=url;
    return guide;
  };
  M.setGuide=function(media,quiet){
    if(!fixedVolume){media.volume=quiet ? guideGain : 1;media.muted=false}
    else media.muted=!!quiet&&media!==guide;
  };

  M.openView=()=>M.openSetup();
  M.paintView=function(){
    if(!M.current?.lines||screen.classList.contains("loading-lesson"))return;
    const quiet=M.playing&&M.current.lines.some(l=>l.el?.classList.contains("waiting"));
    screen.classList.toggle("running",!!M.playing);
    screen.classList.toggle("quiet",!!quiet);
    // No turns when reciting along, and an iPhone cannot quieten a video.
    $("voiceBtn").classList.toggle("hidden",M.mode()==="along"||(fixedVolume&&M.current.type==="youtube"));
    if($("voiceBtn").classList.contains("hidden"))showVoices(false);
    const text=M.phaseText();
    if($("phase").textContent!==text)$("phase").textContent=text;
    M.paintSetup();
  };
  const refresh=M.refreshButtons;
  M.refreshButtons=function(){
    refresh();
    if(!screen.classList.contains("hidden"))M.paintView();
  };
  // YouTube maintains its own segment clock and marks the active row.
  new MutationObserver(()=>{
    if(M.current?.type==="youtube"&&!screen.classList.contains("hidden"))M.paintView();
  }).observe($("lines"),{subtree:true,attributes:true,attributeFilter:["class"]});
})(window.MeerlyStudent);
