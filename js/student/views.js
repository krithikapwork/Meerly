/* R2 student presentation. Both views use the same player and selection. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id),screen=$("practiceScreen");
  document.body.classList.add("student");
  const settings=$("settingsBtn");
  screen.querySelector(".title-nav-row").append(settings);
  settings.className="gear-btn";
  settings.setAttribute("aria-label","Practice settings");
  settings.innerHTML=$("gearBtn").innerHTML;
  for(const id of ["views","rate","previous","next","restoreDefaults"])$(id).classList.remove("hidden");
  $("restoreDefaults").before($("scriptToggle"));
  $("settingsScreen").querySelector(".app-title").textContent="Practice settings";
  const mode=name=>document.querySelector('[data-mode="'+name+'"]');
  mode("along").lastElementChild.textContent="Recite along";
  mode("twice").lastElementChild.textContent="Repeat twice after teacher";
  $("yourTurnVolume").step="1";
  $("yourTurnVolume").value=4;
  let initial="twice";
  try{initial=M.preferences.meerlyMode||initial}catch{}
  document.querySelectorAll("#modeList .mode").forEach(button=>{
    button.setAttribute("aria-checked",String(button.dataset.mode===initial));
  });
  const rate=$("rate");
  rate.value=$("speed").value;
  if(!rate.value)rate.value="1";
  rate.onchange=()=>{
    $("speed").value=rate.value;
    $("speed").dispatchEvent(new Event("input"));
  };
  rate.onchange();
  $("restoreDefaults").onclick=()=>{
    mode("twice").click();
    $("scriptDevanagari").click();
    rate.value="1";rate.onchange();
    $("settingsDone").click();
  };
  settings.onclick=()=>{M.stop();M.show("settingsScreen")};

  // iOS can ignore HTMLMediaElement.volume. Prepare a quiet mono WAV
  // from the loaded clip, keeping the original media and Safari tap intact.
  const probe=new Audio();
  try{probe.volume=.04}catch{}
  const fixedVolume=Math.abs(probe.volume-.04)>.001;
  const guide=new Audio();
  guide.setAttribute("playsinline","");
  let source="",guideUrl="",pending=0;
  function releaseGuide(){
    pending++;source="";
    guide.onended=null;guide.pause();
    if(guideUrl)URL.revokeObjectURL(guideUrl);
    guideUrl="";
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
          for(let j=at;j+1<at+size;j+=2)raw.setInt16(j,raw.getInt16(j,true)*.04,true);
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
    for(let i=0;i<samples.length;i++)wav.setInt16(44+2*i,samples[i]*32767*.04,true);
    return wav;
  }
  async function prepare(media){
    if(!media.src||source===media.src)return;
    releaseGuide();
    const token=pending;
    source=media.src;
    try{
      const bytes=await (await fetch(source)).arrayBuffer();
      if(token!==pending)return;
      const wav=await quietWav(bytes);
      if(token!==pending)return;
      guideUrl=URL.createObjectURL(new Blob([wav],{type:"audio/wav"}));
      guide.src=guideUrl;
    }catch{source=""} // Keep a silent turn if decoding is unavailable.
  }
  if(fixedVolume){
    screen.addEventListener("click",()=>{
      if(!guide._primed&&M.current?.type!=="youtube"&&!guideUrl){
        const src=M.current?.lines[M.playStartIndex()]?.mediaEl?.src;
        if(src){guide.src=src;M.primeEl(guide)}
      }
    },true);
    $("practiceBack").addEventListener("click",releaseGuide);
  }
  M.turnMedia=function(media,turn){
    if(!fixedVolume)return media;
    guide.onended=null;guide.pause();
    if(!turn&&M.mode()!=="along")prepare(media);
    return turn&&guideUrl&&source===media.src?guide:media;
  };
  M.setGuide=function(media,quiet){
    if(!fixedVolume)media.volume=quiet ? .04 : 1;
    else media.muted=!!quiet&&media!==guide;
  };

  let focus=false,selecting=false,active=-1;
  function view(next,edit=selecting){
    focus=next;selecting=edit;
    screen.classList.toggle("single",focus);
    screen.classList.toggle("editing",edit);
    $("focusPanel").classList.toggle("hidden",!focus);
    $("listView").setAttribute("aria-pressed",String(!focus));
    $("focusView").setAttribute("aria-pressed",String(focus));

    $("chooseLines").setAttribute("aria-pressed",String(edit));
    M.paintView();
    if(!focus)M.current.lines[active]?.el?.scrollIntoView({block:"nearest"});
  }
  M.openView=range=>{active=-1;M.addTrims?.();view(!!range,false)};
  $("focusView").onclick=()=>view(true);
  $("listView").onclick=()=>view(false);
  $("chooseLines").onclick=()=>view(focus,!selecting);
  M.paintProgress=fraction=>{
    if(focus)$("verse").style.setProperty("--read",Math.min(100,Math.max(0,fraction*100))+"%");
  };
  M.paintView=function(){
    if(!M.current?.lines||screen.classList.contains("loading-lesson"))return;
    const lines=M.current.lines;
    const marked=M.playing&&lines.findIndex(l=>l.el?.matches(".playing-now,.waiting"));
    let i=M.playing&&marked>=0?marked:M.playStartIndex();
    const browsing=focus&&selecting&&!M.playing;
    if(browsing&&lines[active]?.el&&!lines[active].error)i=active;
    if(browsing&&i<0)i=lines.findIndex(l=>l.el&&!l.error);
    if(focus&&selecting)M.showTrim(lines[i],i);
    const line=lines[i],quiet=M.playing&&line?.el?.classList.contains("waiting");
    screen.classList.toggle("running",!!M.playing);
    screen.classList.toggle("quiet",!!quiet);
    $("phase").textContent=quiet?"Your turn":M.playing&&M.mode()!=="along"?"Listen":"";
    $("lineNo").textContent=line?"Line "+(i+1)+(line.start>0||line.end<1?" · ✂":""):"";
    const text=line?window.MeerlyScript.text(line,i,M.captionScript)||"Line "+(i+1):"Select lines to practise";
    if($("verse").textContent!==text)$("verse").textContent=text;
    if(active!==i||!M.playing)M.paintProgress(0);
    if(i!==active&&line&&M.playing&&selecting&&!focus)M.revealPortion(line);
    active=i;
    $("previous").disabled=$("next").disabled=lines.filter(l=>(browsing||l.sel)&&l.el&&!l.error).length<2;

  };
  for(const [id,step] of [["previous",-1],["next",1]]){
    $(id).onclick=()=>{
      const indices=M.current.lines.map((l,i)=>(l.sel||(focus&&selecting&&!M.playing))&&!l.error&&l.inScope!==false?i:-1).filter(i=>i>=0);
      if(!indices.length)return;
      const index=indices[(indices.indexOf(active)+step+indices.length)%indices.length];
      if(M.playing)M.startFromLine(index,false);
      else{active=index;M.resumeIdx=index;M.refreshButtons()}
    };
  }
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
