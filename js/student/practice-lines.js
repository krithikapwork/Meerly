/* The practice list. Checked lines play, others do not. Tapping a line checks
   it and plays from it. The active line shows a short waveform whose ends can
   be dragged to practise only part of it, and a long line that moves to any
   spot. The player asks nextStep() what
   follows each clip. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id);
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const BAR_COUNT=48,MIN=.08;
  let pos=-1,turnNow=0,wanted=null,dragging=null;
  /* Where the sound is in the active line, from 0 to 1, and where a paused
     line carries on: its number, whose turn it was, and that place. */
  let readAt=0,held=null;
  const repeats=()=>M.current?.whole?0:({along:0,repeat:1,twice:2})[M.mode()];

  const usable=()=>M.current.lines.flatMap((l,i)=>l.sel&&!l.error?[i]:[]);
  let checked=new Set();
  // Only the learner turns this on. Off, the checked lines play once.
  let repeat=false;
  const playable=()=>usable().filter(i=>checked.has(i));
  const allChecked=()=>usable().every(i=>checked.has(i));
  M.liveTrim=true;
  /* Only the active line, and lines cut short, show their waveform. */
  function setActive(i){
    pos=i;readAt=M.current.lines[i]?.start||0;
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
  /* Keep the playing line in the middle. Its own later turns do not scroll,
     so a list moved by hand stays put until the next line. */
  let centred=null;
  M.centreLine=function(el){
    if(turnNow&&centred===el)return;
    centred=el;
    const list=$("lines"),box=list.getBoundingClientRect(),row=el.getBoundingClientRect();
    const by=row.top+row.height/2-box.top-box.height/2;
    list.scrollTo({top:list.scrollTop+by,
      behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  };
  M.beginStep=function(i){
    const from=held?.idx===i&&held.lesson===M.current?held:null;
    held=null;
    setActive(i);
    turnNow=from?Math.min(from.turn,repeats()):0;
    const share=from&&turnNow===from.turn?shareOf(M.current.lines[i],from.at):0;
    M.resumeAt=share>0&&share<1?share:null;
    return i;
  };
  M.turnNow=()=>turnNow;
  const shareOf=(line,at)=>(at-line.start)/(line.end-line.start);
  /* turn: 0 = guide voice, then the learner's one or two turns. */
  M.nextStep=function(turn){
    if(turn<repeats())turnNow=turn+1;
    else{
      turnNow=0;
      const lines=playable();
      let next=lines.find(i=>i>pos);
      if(next===undefined){
        const card=nextCard();
        if(card&&!card.same){moveOn(card);return null}
        if(repeat||card)next=lines[0];
      }
      if(next===undefined)return null;
      setActive(next);
    }
    return pos<0?null:{idx:pos,turn:turnNow};
  };
  M.playStartIndex=()=>{
    const lines=playable();
    // After Stop, carry on from that line, or the next one still checked.
    return lines.find(i=>i>=(M.resumeIdx??0))??lines[0]??-1;
  };
  function hold(idx,turn,at){
    if(idx<0)return;
    M.resumeIdx=idx;
    held={lesson:M.current,idx,turn,at};
    M.refreshButtons();
  }
  // Pause: the next Play carries on from this very spot.
  M.stopHere=()=>{
    const idx=pos,turn=turnNow,at=readAt;
    M.stop();
    hold(idx,turn,at);
  };
  const heldIdx=()=>held?.lesson===M.current&&checked.has(held.idx)&&M.playStartIndex()===held.idx?held.idx:-1;
  // Carry on without a tap, for players that have already been started in one.
  M.resume=()=>{const i=heldIdx();if(i>=0&&!M.playing)M.startPlayback(i)};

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
  M.tapLine=function(i){held=null;checked.add(i);play(i)};
  /* The button on the active line. */
  const icons={pause:'<rect x="6" y="5" width="4.5" height="14" rx="1.5"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.5"/>',
    play:'<path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z"/>'};
  function lineButton(i){
    const button=document.createElement("button");
    button.type="button";button.className="lineGo";
    button.onclick=e=>{
      e.stopPropagation();
      if(M.playing&&pos===i)M.stopHere();
      else if(heldIdx()===i)play(i);
      else M.tapLine(i);
    };
    button.onkeydown=e=>e.stopPropagation();
    return button;
  }
  function paintLineButton(button,i){
    const now=M.playing&&pos===i?"Pause":heldIdx()===i?"Resume":"Play";
    if(button.dataset.now===now)return;
    button.dataset.now=now;
    button.setAttribute("aria-label",now+" line "+(i+1));
    button.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'+icons[now==="Pause"?"pause":"play"]+"</svg>";
  }
  function toggle(i){
    if(!checked.delete(i))checked.add(i);
    chosen();
  }
  /* The box above the lines: checks every line, or clears them all. */
  const all=document.createElement("button");
  all.type="button";all.id="checkAll";all.className="check";
  all.setAttribute("role","checkbox");
  all.onclick=()=>{
    checked=new Set(allChecked()?[]:usable());
    chosen();
  };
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
  function chosen(){
    // A line being played finishes its turns, unless nothing is left to play.
    if(M.playing&&!playable().length)M.stop();
    if(wanted!==null&&!checked.has(wanted))wanted=null;
    if(!M.playing&&playable().length)setActive(M.playStartIndex());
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
    if(!wave||line.segment||M.current.whole)return;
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
    const [left,right]=wave.querySelectorAll(".start,.end");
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
  /* Go to a spot in the active line. Paused, it waits there for Resume. */
  function moveTo(line,i,at){
    at=clamp(at,line.start,line.end);
    readAt=at;
    line.wave.querySelector(".read").setAttribute("aria-valuenow",Math.round(at*100));
    if(M.playing)M.seekTo?.(shareOf(line,at));
    else hold(i,heldIdx()===i?held.turn:0,at);
  }
  function waveform(line,i){
    const wave=document.createElement("div");
    wave.className="trimWave plain";
    wave.innerHTML='<div class="rail"><span class="bars"></span></div>';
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
    const head=document.createElement("span");
    head.className="read";head.tabIndex=0;
    head.setAttribute("role","slider");
    head.setAttribute("aria-label","Place in line "+(i+1));
    head.setAttribute("aria-valuemin","0");
    head.setAttribute("aria-valuemax","100");
    head.setAttribute("aria-valuenow","0");
    head.onkeydown=e=>{
      const step={ArrowLeft:-.05,ArrowDown:-.05,ArrowRight:.05,ArrowUp:.05}[e.key];
      e.stopPropagation();
      if(!step)return;
      e.preventDefault();
      if(pos===i)moveTo(line,i,readAt+step);
    };
    rail.append(head);
    // The handles sit just outside the part they mark, so a touch between
    // them moves the long line and one outside drags the nearer handle.
    let moved=false;
    const place=e=>{
      const box=rail.getBoundingClientRect();
      return {at:(e.clientX-box.left)/box.width,width:box.width};
    };
    function partAt({at,width}){
      const edge=3/width;
      if(at<line.start+edge)return "start";
      if(at>line.end-edge)return "end";
      return pos===i?"read":Math.abs(at-line.start)<=Math.abs(at-line.end)?"start":"end";
    }
    wave.onpointerdown=e=>{
      moved=false;
      if(dragging||!e.isPrimary||e.button||line.error)return;
      const spot=place(e),part=partAt(spot);
      dragging={wave,part,id:e.pointerId,x:e.clientX,width:spot.width,from:line[part]};
      wave.setPointerCapture(e.pointerId);
    };
    wave.onpointermove=e=>{
      const d=dragging;
      if(d?.wave!==wave||d.id!==e.pointerId)return;
      const dx=e.clientX-d.x;
      if(!moved&&Math.abs(dx)<5)return;
      moved=true;wave.classList.add("dragging");
      if(d.part==="read"){
        d.at=clamp(place(e).at,line.start,line.end);
        wave.style.setProperty("--read",d.at*100+"%");
      }else trim(line,d.part,d.from+dx/d.width,d.from+dx/d.width);
    };
    wave.onpointerup=wave.onpointercancel=wave.onlostpointercapture=e=>{
      const d=dragging;
      if(d?.wave!==wave||d.id!==e.pointerId)return;
      dragging=null;wave.classList.remove("dragging");
      // The line may have ended meanwhile; then there is nothing to move.
      if(d.at!==undefined&&pos===i)moveTo(line,i,d.at);
    };
    wave.onclick=e=>{
      if(moved){moved=false;e.stopPropagation();return}
      if(pos!==i)return; // plays the line, as a tap on its words does
      e.stopPropagation();
      const spot=place(e);
      if(partAt(spot)!=="read")return;
      moveTo(line,i,spot.at);
      if(!M.playing){checked.add(i);play(i)}
    };
    return wave;
  }

  /* A lesson that is not split into lines yet: its name, a slider and the time. */
  const song=document.createElement("div"),slider=document.createElement("input"),now=document.createElement("span"),long=document.createElement("span");
  const clock=s=>Number.isFinite(s)&&s>0?Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"):"0:00";
  let sliding=false;
  song.id="wholeSong";slider.type="range";slider.min=0;slider.max=1000;slider.step=1;slider.setAttribute("aria-label","Place in the song");
  song.append(slider,now,long);$("lines").before(song);
  function paintSong(at){
    const m=M.current.lines[0]?.mediaEl,all=m?.duration;
    if(!sliding)slider.value=Math.round(at*1000);else at=slider.value/1000;
    slider.style.setProperty("--at",at*100+"%");slider.disabled=!(all>0);
    now.textContent=clock(at*all);long.textContent=all>0?clock(all):"";
    slider.setAttribute("aria-valuetext",now.textContent+" of "+long.textContent);
  }
  slider.oninput=()=>{sliding=true;paintSong(0)};
  slider.onchange=()=>{sliding=false;const line=M.current.lines[0];if(line?.wave)moveTo(line,0,Math.min(.999,slider.value/1000));M.refreshButtons()};

  /* Set by Play all on the home page: go on to the next lesson after the last
     checked line, unless Loop is on. */
  let playAll=false,oneLesson=false; // oneLesson: only the parts of this one
  const again=document.createElement("button");
  again.type="button";again.id="repeatLesson";
  again.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2.5 20.5 6 17 9.5M3.5 11.5V10a4 4 0 0 1 4-4h13M7 21.5 3.5 18 7 14.5M20.5 12.5V14a4 4 0 0 1-4 4h-13"/></svg>Loop';
  again.onclick=()=>{repeat=!repeat;readySpare(-1);M.refreshButtons()};
  all.after(again);
  /* A card holds at most this many lines: enough to learn at once, and few
     enough for a phone to keep a player ready for each. */
  const MOST=12;
  const endsSloka=line=>/(॥|।।|\|\|)\s*$/.test(line.captionDevanagari||line.caption||"");
  /* A longer lesson becomes parts, cut where a sloka ends if one is marked
     within reach, and otherwise into even sizes. */
  M.lessonParts=function(lesson,start=lesson.from||1,end=lesson.lines.length){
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
    return parts.length>1||!range&&lesson.from>1?{...parts[0],library:!range||range.library}:range;
  };
  /* The cards of Current Lessons, or of All Lessons. A lesson not read yet
     is one card; opening it starts at its first part. */
  const listed=()=>!!M.openRange&&!M.openRange.library;
  function cardsOf(current){
    const cards=current?window.MeerlyAssignment.resolveAll(M.assignments,M.lessons):
      M.lessons.map((lesson,index)=>({lesson,index}));
    return cards.flatMap(card=>{
      const parts=card.lesson.lines.length?M.lessonParts(card.lesson,card.start,card.end):[];
      return parts.length>1||!card.start&&card.lesson.from>1?parts.map(p=>({...card,...p,library:!current})):[card];
    });
  }
  const rangeOf=card=>card.start?{start:card.start,end:card.end,library:card.library}:undefined;
  // Inside a tap, let a lesson that is still to load start by itself.
  M.readyToStart=function(){
    if(M.readyGuide)M.readyGuide();
    fillSpare(spare.length,[{}]);
  };
  /* From a tap on the home page, open a card and start it. */
  function begin(card){
    if(!card)return;
    arriving=card.lesson;
    M.readyToStart();
    $("lines").scrollTop=0;
    M.picked=card.index;
    M.openLesson(card.index,rangeOf(card));
  }
  M.startAll=function(current){
    playAll=true;oneLesson=false;
    begin(cardsOf(current)[0]);
  };
  /* One lesson: all its parts in order, or all its ranges in Current Lessons. */
  M.startLesson=function(current,lesson,start){
    playAll=oneLesson=true;
    const cards=cardsOf(current).filter(c=>c.lesson===lesson);
    begin(cards.find(c=>c.start===start)||cards[0]);
  };
  M.startPart=function(index,part){
    playAll=false;
    begin({lesson:M.lessons[index],index,...part,library:true});
  };
  function queue(){
    const cards=cardsOf(listed());
    return playAll&&oneLesson?cards.filter(c=>c.lesson===M.current):cards;
  }
  function nextCard(){
    if(!playAll||repeat)return null;
    // A video cannot start by itself, so it is passed over.
    const cards=queue(),at=cardAt(cards),plays=c=>c.lesson.type!=="youtube";
    const next=cards.slice(at+1).find(plays);
    if(next||oneLesson||!listed())return next||null;
    // Current Lessons go round until stopped, also when there is only one card.
    const first=cards.findIndex(plays);
    return first<0?null:{...cards[first],same:first===at};
  }
  function cardAt(cards){
    const range=M.openRange;
    return cards.findIndex(c=>c.lesson===M.current&&(!range||c.start===range.start&&c.end===range.end));
  }
  /* The lesson before or after this one, in the list it was opened from. */
  function beside(step){
    const list=cardsOf(listed()),at=cardAt(list);
    if(at<0||list.length<2)return null;
    return list[(at+step+list.length)%list.length];
  }
  function go(step){
    const card=beside(step);
    if(!card)return;
    arriving=card.lesson;
    readySpare(-1,card);
    openCard(card);
  }
  $("prevCard").onclick=()=>go(-1);
  $("nextCard").onclick=()=>go(1);
  /* A long lesson has pages: "2.3 of 2.8" is the third of eight pages of the
     second lesson in the list. Other lessons say "Playing 2 of 4" in Play all. */
  function paintPart(){
    const cards=queue(),at=cardAt(cards),names=[...new Set(cards.map(c=>c.lesson))];
    let first=at,last=at;
    if(M.openRange&&at>=0){
      while(cards[first-1]?.lesson===M.current)first--;
      while(cards[last+1]?.lesson===M.current)last++;
    }
    const place=[...new Set(cardsOf(listed()).map(c=>c.lesson))].indexOf(M.current)+1;
    const text=at<0?"":last>first?window.MeerlyAssignment.page(place,at-first+1,last-first+1):
      playAll&&names.length>1?"Playing "+(names.indexOf(M.current)+1)+" of "+names.length:"";
    $("lessonPart").textContent=text;
    $("lessonPart").classList.toggle("hidden",!text);
    again.setAttribute("aria-pressed",String(repeat));
  }
  M.paintArrows=function(){
    paintPart();
    for(const [id,step,word] of [["prevCard",-1,"Previous"],["nextCard",1,"Next"]]){
      const card=beside(step);
      $(id).style.visibility=card?"":"hidden";
      if(card)$(id).setAttribute("aria-label",word+": "+card.lesson.name+(card.start&&!card.lesson.whole?", "+window.MeerlyAssignment.label(card.start,card.end):""));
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
    if(!going&&!nextCard())return;
    let ready=spare.length;
    M.current.lines.forEach((line,i)=>{
      const m=line.mediaEl;
      if(!m||m.tagName!=="AUDIO")return;
      if(i!==starting&&!(M.playing&&i===M.cur))M.primeEl(m,line);
      if(m._primed)ready++;
    });
    fillSpare(ready,playAll?cardsOf(listed()):[going]);
  }
  function fillSpare(ready,cards){
    // A lesson not read yet has an unknown length, so allow for a long one.
    const most=Math.min(MOST,Math.max(...cards.map(c=>c.start?c.end-c.start+1:c.lesson?.loaded?c.lesson.lines.length:MOST)));
    for(;ready<most;ready++){
      const m=document.createElement("audio");
      M.primeEl(m);
      spare.push(m);
    }
  }
  $("playBtn").addEventListener("click",()=>readySpare(M.playStartIndex()),true);
  // Set while moving on by itself, until the next card is ready to play.
  let arriving=null;
  $("practiceBack").addEventListener("click",()=>{arriving=null;playAll=repeat=false},true);
  function moveOn(card){
    arriving=card.lesson;
    setTimeout(()=>{if(arriving===card.lesson&&!M.playing)openCard(card)});
  }

  M.openSetup=function(){
    $("practiceScreen").classList.toggle("whole",!!M.current.whole);sliding=false;
    pos=-1;turnNow=0;wanted=dragging=held=null;
    checked=new Set(usable());
    M.current.lines.forEach((line,i)=>{
      line.wave=line.check=line.go=null;
      if(!line.el||line.error)return;
      line.el.setAttribute("role","group");
      line.el.removeAttribute("aria-pressed");
      const button=document.createElement("button");
      button.type="button";button.className="check";
      button.setAttribute("role","checkbox");
      button.setAttribute("aria-label","Line "+(i+1));
      button.onclick=e=>{e.stopPropagation();toggle(i)};
      button.onkeydown=e=>e.stopPropagation();
      line.check=button;
      line.wave=waveform(line,i);
      line.el.prepend(button);
      line.go=lineButton(i);
      line.el.append(line.go,line.wave);
      paintTrim(line);
      if(line.waveBars)M.showWave(line);
      if(M.current.whole)line.mediaEl?.addEventListener("loadedmetadata",()=>{if(M.current.lines[0]===line&&!M.playing)M.refreshButtons()});
    });
    M.paintArrows();
    if(arriving===M.current&&M.current.type!=="youtube")setTimeout(()=>{
      const here=arriving&&arriving===M.current&&!$("practiceScreen").classList.contains("hidden");
      arriving=null;
      if(here&&!M.playing)M.startFromLine(M.playStartIndex(),true);
    });
    else{
      const card=arriving===M.current&&nextCard(); // past a video
      arriving=null;
      if(card&&!card.same)moveOn(card);
    }
    setActive(M.playStartIndex());
    M.refreshButtons();
  };

  M.phaseText=function(){
    if(M.playing&&M.current.whole)return "";
    if(M.playing)return !repeats()?"Recite along":!turnNow?"Listen":
      "Your turn"+(repeats()>1?" · "+turnNow+" of 2":"");
    if(wanted!==null&&M.current.lines[wanted]?.ready===false)
      return M.current.whole?"Still loading":"Line "+(wanted+1)+" is still loading";
    return "";
  };
  M.paintSetup=function(){
    paintWhole();
    paintPart();
    if(M.current.whole&&!M.playing)paintSong(heldIdx()===0?held.at:0);
    if(!M.playing&&$("playLabel").textContent!=="Loading…")
      $("playLabel").textContent=heldIdx()<0?"Play":"Resume";
    const some=playable().length>0,every=some&&allChecked();
    if(!some)$("playBtn").disabled=true;
    all.setAttribute("aria-checked",every?"true":some?"mixed":"false");
    all.textContent=every?"Clear all":"Select all";
    M.current.lines.forEach((l,i)=>{
      const on=n=>checked.has(n)&&!!M.current.lines[n]?.el;
      l.check?.setAttribute("aria-checked",String(on(i)));
      l.el?.classList.toggle("in-loop",on(i));
      l.el?.classList.toggle("loop-first",on(i)&&!on(i-1));
      l.el?.classList.toggle("loop-last",on(i)&&!on(i+1));
      if(l.go)paintLineButton(l.go,i);
      if(l.wave&&(!M.playing||pos!==i)&&dragging?.wave!==l.wave)
        l.wave.style.setProperty("--read",100*(heldIdx()===i?clamp(held.at,l.start,l.end):l.start)+"%");
    });
  };
  M.paintProgress=function(fraction){
    const line=M.playing&&M.current?.lines[pos];
    if(!line?.wave)return;
    readAt=line.start+clamp(fraction,0,1)*(line.end-line.start);
    if(dragging?.wave===line.wave&&dragging.at!==undefined)return;
    line.wave.style.setProperty("--read",100*readAt+"%");
    if(M.current.whole)paintSong(readAt);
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
