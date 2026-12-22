/* What to practise and how much to repeat at a time.
   The learner picks one unbroken run of lines, then half a line, one line
   or two lines. The existing player asks nextStep() what follows each clip:
   the guide recites a whole chunk, then the learner repeats that chunk. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id);
  const sizes=[.5,1,2];
  let size=1,pos=null;
  try{const saved=Number(M.preferences.meerlyChunk);if(sizes.includes(saved))size=saved}catch{}

  const inScope=()=>M.current.lines.map((l,i)=>l.inScope!==false?i:-1).filter(i=>i>=0);
  let from=0,to=0;
  const isAll=()=>{const all=inScope();return from===all[0]&&to===all.at(-1)};

  /* Chunks are derived live, so a new run or size applies at once.
     half: 0 = whole line, 1 = first half, 2 = second half. */
  M.chunks=function(){
    const picked=M.current.lines.map((l,i)=>l.sel&&!l.error&&l.inScope!==false?i:-1).filter(i=>i>=0);
    const by=M.mode()==="along"?1:size;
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
  /* turn: 0 = guide voice, 1 and 2 = the learner's repeats. */
  M.nextStep=function(turn){
    const chunks=M.chunks();
    if(!chunks.length)return null;
    const same=p=>p.idx===pos.idx&&p.half===pos.half;
    let c=chunks.findIndex(x=>x.some(same));
    if(c<0)c=chunks.findIndex(x=>x.some(p=>p.idx===pos.idx));
    const chunk=chunks[c]||[],part=chunk.findIndex(same);
    const repeats={along:0,repeat:1,twice:2}[M.mode()];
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
  M.partLabel=idx=>pos&&pos.idx===idx&&M.playing?["",", first half",", second half"][pos.half]:"";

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
    from=Math.min(a,b);to=Math.max(a,b);
    M.current.lines.forEach((line,i)=>{
      line.sel=line.inScope!==false&&!line.error&&i>=from&&i<=to;
      if(!line.el||line.error)return;
      line.el.classList.toggle("selected",line.sel);
      line.el.setAttribute("aria-pressed",String(line.sel));
    });
    M.resumeIdx=null;
    M.updateCount();
    if(!M.playing)return;
    // This runs inside the tap, so newly added clips may start later on iOS.
    M.primeSelected(null);
    if(!M.current.lines[pos.idx]?.sel){
      const first=M.nextSelected(-1);
      if(first<0)M.stop();else M.startFromLine(first,false);
    }
  }
  M.resetRange=function(){
    pos=null;
    const all=inScope();
    if(all.length)setRange(all[0],all.at(-1));
  };
  /* First tap = first line. Second tap = last line. Another tap starts over. */
  M.pickLine=function(i){
    if(from!==to)setRange(i,i);
    else if(i===from)M.resetRange();
    else setRange(from,i);
  };
  /* Hold-to-play outside the run extends it, never leaving a gap. */
  M.includeLine=i=>setRange(Math.min(from,i),Math.max(to,i));

  M.paintSetup=function(){
    const many=inScope().length>1,list=$("practiceScreen").classList.contains("listMode");
    const label=from===to?"Line "+(from+1):"Lines "+(from+1)+"–"+(to+1);
    $("rangeText").textContent=!list||!many?label:
      isAll()?"All "+inScope().length+" lines. Tap to choose fewer":
      from===to?label+". Now tap the last line":label;
    $("rangeBtn").textContent=list?"All lines":"Change";
    $("rangeBtn").classList.toggle("hidden",!many||(list&&isAll()));
    $("sizeRow").classList.toggle("hidden",M.mode()==="along");
    document.querySelectorAll("#sizeRow button").forEach(b=>
      b.setAttribute("aria-pressed",String(Number(b.dataset.size)===size)));
  };
  $("rangeBtn").onclick=()=>{
    if($("practiceScreen").classList.contains("listMode"))M.resetRange();
    else $("listView").click();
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
