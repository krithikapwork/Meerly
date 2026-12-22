/* What to practise and when it is the learner's turn.
   Tapping a line loops just that line. Check marks choose one unbroken
   set for the Loop button. The player asks nextStep() what follows each
   clip: the voice recites a chunk, then the learner repeats it. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id);
  const sizes=[.5,1,2,0]; // lines before the learner's turn; 0 = no pause
  let size=1,pos=null,solo=null,wanted=null;
  try{
    const saved=M.preferences.meerlyChunk;
    if(saved!==null&&sizes.includes(Number(saved)))size=Number(saved);
  }catch{}
  M.mode=()=>size?"repeat":"along";

  const inScope=()=>M.current.lines.map((l,i)=>l.inScope!==false?i:-1).filter(i=>i>=0);
  let from=0,to=-1; // empty when to < from
  const isAll=()=>{const all=inScope();return from===all[0]&&to===all.at(-1)};

  /* Chunks are derived live, so a new run or size applies at once.
     half: 0 = whole line, 1 = first half, 2 = second half. */
  M.chunks=function(){
    const picked=solo!==null?[solo]:M.current.lines.map((l,i)=>l.sel&&!l.error&&l.inScope!==false?i:-1).filter(i=>i>=0);
    const by=size||1;
    if(by===.5)return picked.flatMap(idx=>[[{idx,half:1}],[{idx,half:2}]]);
    const out=[];
    for(let i=0;i<picked.length;i+=by)out.push(picked.slice(i,i+by).map(idx=>({idx,half:0})));
    return out;
  };
  M.chunkOf=idx=>M.chunks().find(c=>c.some(p=>p.idx===idx))||[];
  /* Start at the beginning of the chunk that holds this line. */
  M.beginStep=function(idx){
    pos=M.chunkOf(idx)[0]||{idx,half:0};
    return pos.idx;
  };
  /* turn: 0 = guide voice, 1 = the learner's turn. */
  M.nextStep=function(turn){
    const chunks=M.chunks();
    if(!chunks.length)return null;
    const same=p=>p.idx===pos.idx&&p.half===pos.half;
    let c=chunks.findIndex(x=>x.some(same));
    if(c<0)c=chunks.findIndex(x=>x.some(p=>p.idx===pos.idx));
    const chunk=chunks[c]||[],part=chunk.findIndex(same);
    const repeats=size?1:0;
    if(part>=0&&part<chunk.length-1)pos=chunk[part+1];
    else if(chunk.length&&turn<repeats){pos=chunk[0];turn++}
    else{pos=chunks[(c+1)%chunks.length][0];turn=0}
    return{idx:pos.idx,turn};
  };
  /* Called just before a clip plays. The cut is settled on first use so
     both halves of a line always meet at the same point. */
  M.applyPart=function(line){
    const half=pos&&M.current.lines[pos.idx]===line?pos.half:0;
    if(half&&!line.half)line.half=.5;
    line.start=half===2?line.half:0;
    line.end=half===1?line.half:1;
  };

  /* Cut at the quietest moment near the middle, normally a breath or the
     gap between words. Reads PCM16 WAV directly because decoding many
     clips can stall mobile WebKit. Other formats use the midpoint. */
  M.quietMiddle=function(bytes){
    const v=new DataView(bytes);
    if(v.byteLength<44||v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57415645)return .5;
    let step=0,rate=0;
    for(let at=12;at+8<=v.byteLength;){
      const id=v.getUint32(at),length=v.getUint32(at+4,true);
      at+=8;
      if(id===0x666d7420){
        if(v.getUint16(at,true)!==1||v.getUint16(at+14,true)!==16)return .5;
        step=v.getUint16(at+12,true);rate=v.getUint32(at+4,true);
      }
      if(id===0x64617461&&step){
        const samples=Math.floor(Math.min(length,v.byteLength-at)/step);
        const window=Math.floor(rate*.1),hop=Math.floor(rate*.02);
        let best=Infinity,cut=.5;
        for(let s=Math.floor(samples*.35);s+window<=samples*.65;s+=hop){
          let energy=0;
          for(let j=0;j<window;j+=4)energy+=v.getInt16(at+(s+j)*step,true)**2;
          const centre=(s+window/2)/samples;
          // Between equally quiet moments, prefer the one nearer the middle.
          const score=energy*(1+Math.abs(centre-.5))+Math.abs(centre-.5);
          if(score<best){best=score;cut=centre}
        }
        return cut;
      }
      at+=length+(length%2);
    }
    return .5;
  };
  M.findHalf=async function(line){
    if(line.half||line.segment)return;
    try{
      const cut=M.quietMiddle(await (await fetch(line.mediaEl.src)).arrayBuffer());
      if(!line.half)line.half=cut;
    }catch{}
  };

  function setRange(a,b){
    from=a;to=b;
    M.current.lines.forEach((line,i)=>{
      line.sel=line.inScope!==false&&!line.error&&i>=from&&i<=to;
      if(!line.el||line.error)return;
      line.el.classList.toggle("selected",line.sel);
      line.check?.setAttribute("aria-checked",String(line.sel));
    });
    M.resumeIdx=null;
    M.updateCount();
    // A looping line carries on while the set is being changed.
    if(!M.playing||solo!==null)return;
    // This runs inside the tap, so newly added clips may start later on iOS.
    M.primeSelected(null);
    if(!M.current.lines[pos.idx]?.sel){
      const first=M.nextSelected(-1);
      if(first<0)M.stop();else M.startFromLine(first,false);
    }
  }
  /* Tapping a check always changes that check, and never leaves a gap. */
  function toggle(i){
    if(to<from)setRange(i,i);
    else if(i<from)setRange(i,to);
    else if(i>to)setRange(from,i);
    else if(i===from)setRange(from+1,to);
    else setRange(from,i-1);
  }
  function all(){const lines=inScope();setRange(lines[0],lines.at(-1))}

  /* Drag down the checks to choose a set. Dragging the words still scrolls. */
  let drag=null;
  function dragTo(){
    if(!drag)return;
    const list=$("lines"),box=list.getBoundingClientRect(),edge=36;
    if(drag.y<box.top+edge)list.scrollTop-=6;
    else if(drag.y>box.bottom-edge)list.scrollTop+=6;
    const y=Math.max(box.top+2,Math.min(box.bottom-2,drag.y));
    const row=document.elementFromPoint(box.left+box.width/2,y)?.closest("#lines .line");
    const i=M.current.lines.findIndex(l=>l.el&&l.el===row);
    if(i>=0&&i!==drag.last&&(drag.moved||i!==drag.start)){
      drag.moved=true;drag.last=i;
      setRange(Math.min(drag.start,i),Math.max(drag.start,i));
    }
    drag.frame=requestAnimationFrame(dragTo);
  }
  function check(line,i){
    const box=document.createElement("button");
    let dragged=false;
    box.type="button";box.className="check";
    box.setAttribute("role","checkbox");
    box.setAttribute("aria-label","Line "+(i+1));
    box.onpointerdown=e=>{
      dragged=false;
      if(drag||!e.isPrimary||e.button)return;
      box.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,start:i,last:i,y:e.clientY,moved:false};
      drag.frame=requestAnimationFrame(dragTo);
    };
    box.onpointermove=e=>{if(drag?.id===e.pointerId)drag.y=e.clientY};
    box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{
      if(drag?.id!==e.pointerId)return;
      cancelAnimationFrame(drag.frame);
      dragged=drag.moved;drag=null;
    };
    box.onclick=e=>{
      e.stopPropagation();
      if(dragged)dragged=false;else toggle(i);
    };
    box.onkeydown=e=>e.stopPropagation();
    return box;
  }
  M.openSetup=function(){
    if(drag)cancelAnimationFrame(drag.frame);
    pos=solo=wanted=drag=null;
    M.current.lines.forEach((line,i)=>{
      line.check=null;
      if(!line.el||line.error)return;
      line.el.setAttribute("role","group");
      line.el.removeAttribute("aria-pressed");
      line.el.prepend(line.check=check(line,i));
    });
    if(inScope().length)all();else{from=0;to=-1}
  };

  /* Tap the words: loop that line. Tap it again: stop. */
  M.tapLine=function(i){
    const same=M.playing&&solo===i;
    if(M.playing)M.stop();
    if(same)return;
    // iOS only allows sound straight from a tap, so wait for the clip.
    wanted=M.current.lines[i].ready===false?i:null;
    if(wanted!==null){M.refreshButtons();return}
    solo=i;
    M.startFromLine(i,false);
  };

  const label=()=>from===to?"line "+(from+1):"lines "+(from+1)+"–"+(to+1);
  M.phaseText=function(quiet){
    if(M.playing){
      const half=pos&&pos.half?["first","second"][pos.half-1]+" half":"";
      return (!size?"Recite along":quiet?"Your turn":"Listen")+(half?" · "+half:"");
    }
    if(wanted!==null&&M.current.lines[wanted]?.ready===false)
      return "Line "+(wanted+1)+" is still loading";
    return "Tap a line to loop it";
  };
  M.paintSetup=function(){
    if(!M.playing)solo=null;
    const lines=inScope(),full=lines.length>0&&from===lines[0]&&to===lines.at(-1);
    $("allRow").classList.toggle("hidden",lines.length<2);
    $("allLines").setAttribute("aria-checked",full?"true":to<from?"false":"mixed");
    $("allText").textContent="All "+lines.length+" lines";
    if(!M.playing&&$("playLabel").textContent!=="Loading…")
      $("playLabel").textContent=to<from?"Choose lines":
        full&&lines.length>1?"Loop all "+lines.length:"Loop "+label();
    const now=M.playing&&pos?M.chunkOf(pos.idx).map(p=>p.idx):[];
    M.current.lines.forEach((l,i)=>l.el?.classList.toggle("in-chunk",now.includes(i)));
    document.querySelectorAll("#sizeRow button").forEach(b=>
      b.setAttribute("aria-pressed",String(Number(b.dataset.size)===size)));
  };
  $("allText").onclick=()=>$("allLines").click();
  $("allLines").onclick=()=>{
    if($("allLines").getAttribute("aria-checked")==="true")setRange(0,-1);else all();
  };
  M.setSize=function(next){
    if(next===size)return;
    size=next;
    try{M.preferences.meerlyChunk=size}catch{}
    if(M.playing)M.startFromLine(pos.idx,false);
    else M.refreshButtons();
  };
  document.querySelectorAll("#sizeRow button").forEach(b=>{
    b.onclick=()=>M.setSize(Number(b.dataset.size));
  });
  $("practiceSetup").classList.remove("hidden");
})(window.MeerlyStudent);
