/* The practice list. Play goes through every line. Tapping a line, or
   checking a few in a row, loops just those. The active line shows a short
   waveform whose ends can be dragged to practise only part of it. The player asks
   nextStep() what follows each clip. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id);
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const BAR_COUNT=48,MIN=.08;
  let pos=-1,turnNow=0,loop=null,wanted=null,dragging=null;
  const repeats=()=>({along:0,repeat:1,twice:2})[M.mode()];

  const usable=()=>M.current.lines.flatMap((l,i)=>l.sel&&!l.error?[i]:[]);
  const inLoop=i=>!!loop&&i>=loop.from&&i<=loop.to;
  /* The loop's next playable line after this one, wrapping to its first. */
  function loopNext(after){
    // The choice may still be from the last lesson while the next one opens.
    const lines=usable().filter(inLoop);
    return lines.find(i=>i>after)??lines[0]??-1;
  }
  M.liveTrim=true;
  /* Only the active line, and lines cut short, show their waveform. */
  function setActive(i){
    pos=i;
    M.current.lines.forEach((l,n)=>l.el?.classList.toggle("active",n===i));
  }
  /* Three clips load at a time, beginning with the line being waited for
     or played, then those after it. */
  let loads={};
  M.queueLoad=function(line,task){
    if(loads.lesson!==M._srcLoads)loads={lesson:M._srcLoads,list:[],busy:0};
    const mine=loads;
    return new Promise((resolve,reject)=>{
      mine.list.push({line,run:()=>task().then(resolve,reject)});
      loadNext(mine);
    });
  };
  function loadNext(queue){
    while(queue.busy<3&&queue.list.length){
      const lines=M.current.lines,from=Math.max(0,wanted??pos);
      const wait=x=>(lines.indexOf(x.line)-from+lines.length)%lines.length;
      const next=queue.list.reduce((a,b)=>wait(b)<wait(a)?b:a);
      queue.list.splice(queue.list.indexOf(next),1);
      queue.busy++;
      next.run().finally(()=>{queue.busy--;loadNext(queue)});
    }
  }
  M.beginStep=function(i){setActive(i);turnNow=0;return i};
  /* turn: 0 = guide voice, then the learner's one or two turns. */
  M.nextStep=function(turn){
    if(turn<repeats())turnNow=turn+1;
    else{
      turnNow=0;
      // The whole card has been heard: go on to the next one.
      const after=loop?loopNext(pos):M.nextSelected(pos);
      const card=(!loop||allChosen())&&after<=pos&&nextCard();
      if(card){moveOn(card);return null}
      if(!stay&&after<=pos)return null; // nothing to go on to
      setActive(loop?loopNext(inLoop(pos)?pos:-1):M.nextSelected(pos));
    }
    return pos<0?null:{idx:pos,turn:turnNow};
  };
  const firstLine=M.playStartIndex;
  M.playStartIndex=()=>loop?loopNext(-1):firstLine();

  function play(i){
    if(i<0)return;
    readySpare(i);
    const line=M.current.lines[i];
    if(M.playing)M.stop();
    wanted=line.ready===false?i:null;
    if(wanted!==null){
      // Get every player ready in this tap, then start once the clip is here.
      setActive(i);
      M.current.lines.forEach(l=>{if(l.sel&&!l.error)M.primeEl(l.mediaEl,l)});
      const lesson=M.current,load=line._loadPromise;
      load.then(ok=>{
        if(wanted!==i||M.current!==lesson||line._loadPromise!==load)return;
        wanted=null;
        if(ok&&!M.playing&&!$("practiceScreen").classList.contains("hidden"))M.startFromLine(i,true);
        else M.refreshButtons();
      });
      M.refreshButtons();
      return;
    }
    // Inside this tap, allow every later line to start on its own.
    M.current.lines.forEach((l,n)=>{if(n!==i&&l.sel&&!l.error)M.primeEl(l.mediaEl,l)});
    M.startFromLine(i,false);
  }
  M.tapLine=function(i){
    // Repeating: narrow to the pressed line, unless it is in a block they
    // chose. Otherwise play on from it.
    if(!stay)chooseAll();
    else if(!inLoop(i)||allChosen())loop={from:i,to:i};
    play(i);
  };
  /* Check boxes choose a block of lines in a row; nothing checked means
     every line. Checking a line stretches the block to it, filling any gap.
     Unchecking the first line drops it; unchecking another drops it and
     those after it. The line being played always finishes its turns. */
  function toggle(i){
    if(!loop)loop={from:i,to:i};
    else if(i<loop.from)loop={from:i,to:loop.to};
    else if(i>loop.to)loop={from:loop.from,to:i};
    else if(i===loop.from)loop={from:i+1,to:loop.to};
    else loop={from:loop.from,to:i-1};
    if(loop.to<loop.from)loop=null;
    if(loop&&!allChosen())stay=true; // lines are chosen to be repeated
    chosen();
  }
  function chooseAll(){
    const lines=usable();
    loop=lines.length?{from:lines[0],to:lines.at(-1)}:null;
  }
  function allChosen(){
    const lines=usable();
    return !!loop&&loop.from<=lines[0]&&loop.to>=lines.at(-1);
  }
  /* The box above the lines: checks every line, or clears them all. */
  const all=document.createElement("button");
  all.type="button";all.id="checkAll";all.className="check";
  all.setAttribute("role","checkbox");
  /* Beside it, only while some line is cut short. */
  const whole=$("clearPortions"),tools=document.createElement("div");
  tools.id="lineTools";tools.append(all,whole);
  $("lines").before(tools);
  whole.onclick=()=>{
    for(const line of M.current.lines){line.start=0;line.end=1;if(line.wave)paintTrim(line)}
    M.refreshButtons();
  };
  function paintWhole(){
    const cut=M.current.lines.some(l=>l.wave&&(l.start>0||l.end<1));
    whole.disabled=!cut;
    whole.classList.toggle("hidden",!cut);
  }
  all.onclick=()=>{
    if(allChosen())loop=null;else chooseAll();
    chosen();
  };
  function chosen(){
    if(!M.playing)setActive(M.playStartIndex());
    M.refreshButtons();
  }

  /* Read PCM16 WAV samples directly because decoding many clips can stall
     mobile WebKit. Other formats get a plain bar with the same handles. */
  M.wavBars=function(bytes){
    const v=new DataView(bytes);
    if(v.byteLength<44||v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57415645)return null;
    let step=0;
    for(let at=12;at+8<=v.byteLength;){
      const id=v.getUint32(at),length=v.getUint32(at+4,true);
      at+=8;
      if(id===0x666d7420){
        if(v.getUint16(at,true)!==1||v.getUint16(at+14,true)!==16)return null;
        step=v.getUint16(at+12,true);
      }
      if(id===0x64617461&&step){
        const samples=Math.floor(Math.min(length,v.byteLength-at)/step),bars=[];
        for(let b=0;b<BAR_COUNT;b++){
          const end=Math.floor((b+1)*samples/BAR_COUNT);
          let top=0;
          for(let j=Math.floor(b*samples/BAR_COUNT);j<end;j+=8)
            top=Math.max(top,Math.abs(v.getInt16(at+j*step,true)));
          bars.push(top);
        }
        const loudest=Math.max(...bars);
        return loudest?bars.map(n=>n/loudest):null;
      }
      at+=length+(length%2);
    }
    return null;
  };
  M.showWave=async function(line){
    const wave=line.wave;
    if(!wave||line.segment)return;
    try{
      if(!line.waveBars)line.waveBars=M.wavBars(await (await fetch(line.url)).arrayBuffer());
      if(!line.waveBars||line.wave!==wave)return;
      wave.querySelector(".bars").replaceChildren(...line.waveBars.map(n=>{
        const bar=document.createElement("i");
        bar.style.height=Math.max(10,Math.round(n*100))+"%";
        return bar;
      }));
      wave.classList.remove("plain");
      paintTrim(line);
    }catch{}
  };

  function paintTrim(line){
    const {wave,start,end}=line;
    wave.style.setProperty("--a",start*100+"%");
    wave.style.setProperty("--b",end*100+"%");
    wave.classList.toggle("trimmed",start>0||end<1);
    wave.querySelectorAll("i").forEach((bar,n)=>{
      const mid=(n+.5)/BAR_COUNT;
      bar.classList.toggle("out",mid<start||mid>end);
    });
    const [left,right]=wave.querySelectorAll("[role=slider]");
    left.setAttribute("aria-valuenow",Math.round(start*100));
    right.setAttribute("aria-valuenow",Math.round(end*100));
    paintWhole();
  }
  function trim(line,part,a,b){
    // Snap to the ends, so the whole line is easy to get back.
    if(part==="start")line.start=a<.03?0:clamp(a,0,line.end-MIN);
    else line.end=b>.97?1:clamp(b,line.start+MIN,1);
    paintTrim(line);
  }
  function waveform(line,i){
    const wave=document.createElement("div");
    wave.className="trimWave plain";
    wave.innerHTML='<div class="rail"><span class="bars"></span><span class="read"></span></div>';
    const rail=wave.firstChild;
    for(const part of ["start","end"]){
      const thumb=document.createElement("span");
      thumb.className=part;thumb.tabIndex=0;
      thumb.setAttribute("role","slider");
      thumb.setAttribute("aria-label","Line "+(i+1)+" "+part);
      thumb.setAttribute("aria-valuemin","0");
      thumb.setAttribute("aria-valuemax","100");
      thumb.onkeydown=e=>{
        const step={ArrowLeft:-.05,ArrowDown:-.05,ArrowRight:.05,ArrowUp:.05,Home:-1,End:1}[e.key];
        e.stopPropagation();
        if(!step)return;
        e.preventDefault();
        trim(line,part,line.start+step,line.end+step);
      };
      rail.append(thumb);
    }
    // Drag either end. A plain tap here plays the line like the words do.
    let moved=false;
    wave.onpointerdown=e=>{
      moved=false;
      if(dragging||!e.isPrimary||e.button||line.error)return;
      const box=rail.getBoundingClientRect(),at=(e.clientX-box.left)/box.width;
      const part=Math.abs(at-line.start)<=Math.abs(at-line.end)?"start":"end";
      dragging={wave,part,id:e.pointerId,x:e.clientX,width:box.width,from:line[part]};
      wave.setPointerCapture(e.pointerId);
    };
    wave.onpointermove=e=>{
      const d=dragging;
      if(d?.wave!==wave||d.id!==e.pointerId)return;
      const dx=e.clientX-d.x;
      if(!moved&&Math.abs(dx)<5)return;
      moved=true;wave.classList.add("dragging");
      trim(line,d.part,d.from+dx/d.width,d.from+dx/d.width);
    };
    wave.onpointerup=wave.onpointercancel=wave.onlostpointercapture=e=>{
      if(dragging?.wave!==wave||dragging.id!==e.pointerId)return;
      dragging=null;wave.classList.remove("dragging");
    };
    wave.onclick=e=>{if(moved){moved=false;e.stopPropagation()}};
    return wave;
  }

  /* The loop icon: on, this lesson or the chosen lines repeat; off, every lesson in the list
     it was opened from plays in turn, round and round. Opening a lesson by
     its name starts with it on, Play all on the home page with it off. */
  let stay=true;
  const again=document.createElement("button");
  again.type="button";again.id="repeatLesson";
  again.setAttribute("aria-label","Repeat this lesson");
  again.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2.5 20.5 6 17 9.5M3.5 11.5V10a4 4 0 0 1 4-4h13M7 21.5 3.5 18 7 14.5M20.5 12.5V14a4 4 0 0 1-4 4h-13"/></svg>';
  again.onclick=()=>{
    stay=!stay;
    if(!stay)chooseAll(); // play on past the chosen lines
    readySpare(-1);M.refreshButtons();
  };
  $("stopBtn").after(again);
  /* A card holds at most this many lines: enough to learn at once, and few
     enough for a phone to keep a player ready for each. */
  const MOST=12;
  const endsSloka=line=>/(॥|।।|\|\|)\s*$/.test(line.captionDevanagari||line.caption||"");
  /* A longer lesson becomes parts, cut where a sloka ends if one is marked
     within reach, and otherwise into even sizes. */
  M.lessonParts=function(lesson,start=1,end=lesson.lines.length){
    const parts=[];
    for(let from=start;from<=end;){
      const left=end-from+1;
      let to=end;
      if(left>MOST){
        for(to=from+MOST-1;to>from+2&&!endsSloka(lesson.lines[to-1]);)to--;
        if(to<=from+2)to=from+Math.ceil(left/Math.ceil(left/MOST))-1;
      }
      parts.push({start:from,end:to});
      from=to+1;
    }
    return parts;
  };
  M.firstPart=(lesson,range)=>{
    const parts=M.lessonParts(lesson,range?.start,range?.end);
    return parts.length>1?{...parts[0],library:!range||range.library}:range;
  };
  /* The cards of Current Lessons, or of All Lessons. A lesson not read yet
     is one card; opening it starts at its first part. */
  const listed=()=>!!M.openRange&&!M.openRange.library;
  function cardsOf(current){
    const cards=current?window.MeerlyAssignment.resolveAll(M.assignments,M.lessons):
      M.lessons.map((lesson,index)=>({lesson,index}));
    return cards.flatMap(card=>{
      const parts=card.lesson.lines.length?M.lessonParts(card.lesson,card.start,card.end):[];
      return parts.length>1?parts.map(p=>({...card,...p,library:!current})):[card];
    });
  }
  const rangeOf=card=>card.start?{start:card.start,end:card.end,library:card.library}:undefined;
  M.startAll=function(current){
    const cards=cardsOf(current),first=cards[0];
    if(!first)return;
    stay=false;
    arriving=first.lesson;
    if(M.readyGuide)M.readyGuide();
    fillSpare(spare.length,cards);
    $("lines").scrollTop=0;
    M.picked=first.index;
    M.openLesson(first.index,rangeOf(first));
  };
  function nextCard(){
    if(stay)return null;
    // A video cannot start by itself, so it is passed over.
    for(let step=1;;step++){
      const card=beside(step);
      if(!card||card.lesson===M.current&&card.start===M.openRange?.start&&card.end===M.openRange?.end)return null;
      if(card.lesson.type!=="youtube")return card;
    }
  }
  /* The lesson before or after this one, in the list it was opened from. */
  function beside(step){
    const range=M.openRange;
    const list=cardsOf(listed());
    const at=list.findIndex(c=>c.lesson===M.current&&(!range||c.start===range.start&&c.end===range.end));
    if(at<0||list.length<2)return null;
    return list[(at+step+list.length)%list.length];
  }
  function go(step){
    const card=beside(step);
    if(!card)return;
    // Keep the sound going if it was already on.
    arriving=M.playing?card.lesson:null;
    if(arriving)readySpare(-1,card);
    openCard(card);
  }
  $("prevCard").onclick=()=>go(-1);
  $("nextCard").onclick=()=>go(1);
  /* "Playing 2 of 4" or "Repeating this lesson". A long lesson in
     sections says which part is repeating. */
  function paintPart(){
    const cards=cardsOf(listed()),range=M.openRange;
    const at=cards.findIndex(c=>c.lesson===M.current&&(!range||c.start===range.start&&c.end===range.end));
    let first=at,last=at;
    if(range&&at>=0){
      while(cards[first-1]?.lesson===M.current)first--;
      while(cards[last+1]?.lesson===M.current)last++;
    }
    $("lessonPart").textContent=
      loop&&!allChosen()?"Repeating line"+(loop.from===loop.to?" "+(loop.from+1):"s "+(loop.from+1)+"–"+(loop.to+1)):
      !stay?at>=0&&cards.length>1?"Playing "+(at+1)+" of "+cards.length:"Playing once":
      last>first?"Repeating part "+(at-first+1)+" of "+(last-first+1):"Repeating this lesson";
    $("lessonPart").classList.remove("hidden");
    again.setAttribute("aria-pressed",String(stay));
  }
  M.paintArrows=function(){
    paintPart();
    for(const [id,step,word] of [["prevCard",-1,"Previous"],["nextCard",1,"Next"]]){
      const card=beside(step);
      $(id).style.visibility=card?"":"hidden";
      if(card)$(id).setAttribute("aria-label",word+": "+card.lesson.name+(card.start?", "+window.MeerlyAssignment.label(card.start,card.end):""));
    }
  };
  function openCard(card){
    M.stop();
    // iOS lets these start without a tap, so the next card reuses them.
    for(const line of M.current.lines){
      const m=line.mediaEl;
      if(!m?._primed||m.tagName!=="AUDIO")continue;
      line.mediaEl=null;
      m.onended=m.onerror=null;m.pause();m.remove();
      m.removeAttribute("src");m.load();
      spare.push(m);
    }
    $("lines").scrollTop=0;
    M.picked=card.index;
    M.openLesson(card.index,rangeOf(card));
  }
  const spare=[];
  M.takeAudio=()=>spare.pop()||document.createElement("audio");
  /* Inside a tap, get enough players ready for the longest card.
     `starting` is the line this tap plays, which needs no help. */
  function readySpare(starting,going){
    if(stay?!going:!nextCard())return;
    let ready=spare.length;
    M.current.lines.forEach((line,i)=>{
      const m=line.mediaEl;
      if(!m||m.tagName!=="AUDIO")return;
      if(i!==starting&&!(M.playing&&i===M.cur))M.primeEl(m,line);
      if(m._primed)ready++;
    });
    fillSpare(ready,stay?[going]:cardsOf(listed()));
  }
  function fillSpare(ready,cards){
    // A lesson not read yet has an unknown length, so allow for a long one.
    const most=Math.min(MOST,Math.max(...cards.map(c=>c.start?c.end-c.start+1:c.lesson.loaded?c.lesson.lines.length:MOST)));
    for(;ready<most;ready++){
      const m=document.createElement("audio");
      M.primeEl(m);
      spare.push(m);
    }
  }
  $("playBtn").addEventListener("click",()=>readySpare(M.playStartIndex()),true);
  all.addEventListener("click",()=>readySpare(-1));
  // Set while moving on by itself, until the next card is ready to play.
  let arriving=null;
  $("practiceBack").addEventListener("click",()=>{arriving=null;stay=true},true);
  function moveOn(card){
    arriving=card.lesson;
    setTimeout(()=>{if(arriving===card.lesson&&!M.playing)openCard(card)});
  }

  M.openSetup=function(){
    pos=-1;turnNow=0;loop=wanted=dragging=null;
    M.current.lines.forEach((line,i)=>{
      line.wave=line.check=null;
      if(!line.el||line.error)return;
      line.el.setAttribute("role","group");
      line.el.removeAttribute("aria-pressed");
      const button=document.createElement("button");
      button.type="button";button.className="check";
      button.setAttribute("role","checkbox");
      button.setAttribute("aria-label","Loop line "+(i+1));
      button.onclick=e=>{e.stopPropagation();toggle(i)};
      button.onkeydown=e=>e.stopPropagation();
      line.check=button;
      line.wave=waveform(line,i);
      line.el.prepend(button);
      line.el.append(line.wave);
      paintTrim(line);
      if(line.waveBars)M.showWave(line);
    });
    chooseAll();
    M.paintArrows();
    if(arriving===M.current&&M.current.type!=="youtube")setTimeout(()=>{
      const here=arriving&&arriving===M.current&&!$("practiceScreen").classList.contains("hidden");
      arriving=null;
      if(here&&!M.playing)M.startFromLine(M.playStartIndex(),true);
    });
    else{
      const card=arriving===M.current&&nextCard(); // past a video
      arriving=null;
      if(card)moveOn(card);
    }
    setActive(M.playStartIndex());
    M.refreshButtons();
  };

  M.phaseText=function(){
    if(M.playing)return !repeats()?"Recite along":!turnNow?"Listen":
      "Your turn"+(repeats()>1?" · "+turnNow+" of 2":"");
    if(wanted!==null&&M.current.lines[wanted]?.ready===false)
      return "Line "+(wanted+1)+" is still loading";
    return "";
  };
  M.paintSetup=function(){
    const every=allChosen();
    paintWhole();
    paintPart();
    if(!M.playing&&loop&&$("playLabel").textContent!=="Loading…")
      $("playLabel").textContent=every?nextCard()?"Play all":"Play":
        "Play "+(loop.from+1)+(loop.to>loop.from?"–"+(loop.to+1):"");
    all.setAttribute("aria-checked",every?"true":loop?"mixed":"false");
    all.textContent=every?"Clear all":"Select all";
    M.current.lines.forEach((l,i)=>{
      l.check?.setAttribute("aria-checked",String(inLoop(i)));
      l.el?.classList.toggle("in-loop",inLoop(i));
      l.el?.classList.toggle("loop-first",loop?.from===i);
      l.el?.classList.toggle("loop-last",loop?.to===i);
      if(l.wave&&(!M.playing||pos!==i))l.wave.style.setProperty("--read",l.start*100+"%");
    });
  };
  M.paintProgress=function(fraction){
    const line=M.playing&&M.current?.lines[pos];
    if(!line?.wave)return;
    line.wave.style.setProperty("--read",
      100*(line.start+clamp(fraction,0,1)*(line.end-line.start))+"%");
  };

  // The three choices sit on the practice screen instead of in settings.
  const modes=$("modeList");
  for(const [mode,text] of [["twice","Repeat twice"],["repeat","Repeat once"],["along","Recite along"]]){
    const button=modes.querySelector('[data-mode="'+mode+'"]');
    button.lastElementChild.textContent=text;
    modes.append(button);
  }
  $("practiceSetup").append(modes);
  let saved;
  try{saved=M.preferences.meerlyMode}catch{}
  if(!["repeat","along"].includes(saved))saved="twice";
  M.showMode=mode=>modes.querySelectorAll(".mode").forEach(b=>
    b.setAttribute("aria-checked",String(b.dataset.mode===mode)));
  M.showMode(saved);
  modes.addEventListener("click",()=>M.refreshButtons());
  $("practiceSetup").classList.remove("hidden");
})(window.MeerlyStudent);
