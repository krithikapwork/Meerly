/* Teach page: sound and text rules with no screen, so tests can run them.
   Times are seconds in the whole recording. A line is
   {s,e,w:[English,Devanagari],j:[..]}; j marks words that continue the
   line above in the middle of a word. */
window.MeerlyTeach=window.MeerlyTeach||{};
(function(T){
const MIN=.15,PAD=.06;
T.MIN=MIN;
T.line=(s,e)=>({s,e,w:["",""],j:[0,0]});
T.rows=t=>String(t||"").replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split("\n").map(x=>x.trim()).filter(Boolean);

/* Loudness every 10 ms, and where the recording is quiet. */
T.listen=function(pcm,rate){
  const n=Math.ceil(pcm.length/rate*100),w=rate/100,env=new Float32Array(n),peaks=new Float32Array(n);
  let top=0;
  for(let i=0;i<n;i++){
    let sum=0,peak=0,count=0;
    for(let j=Math.floor(i*w),end=Math.min(pcm.length,Math.floor((i+1)*w));j<end;j++){
      sum+=pcm[j]*pcm[j];peak=Math.max(peak,Math.abs(pcm[j]));count++;
    }
    env[i]=Math.sqrt(sum/(count||1));peaks[i]=peak;top=Math.max(top,peak);
  }
  const sorted=Float32Array.from(env).sort(),high=sorted[Math.floor(n*.95)]||.01,low=sorted[Math.floor(n*.05)]||0;
  const limit=Math.max(high*.07,Math.min(low*2.2,high*.3)),quiet=[];
  for(let i=0;i<n;i++)peaks[i]/=top||1;
  let from=-1;
  for(let i=0;i<=n;i++){
    const still=i<n&&env[i]<limit;
    if(still&&from<0)from=i;
    if(!still&&from>=0){if(i-from>=8)quiet.push([from/100,i/100]);from=-1}
  }
  return{peaks,quiet};
};
/* Leave out silence at both ends of a stretch. */
T.trim=function(quiet,a,b){
  let s=a,e=b;
  for(const [from,to] of quiet){
    if(from<=s+.02&&to>s)s=Math.max(s,to-PAD);
    if(to>=e-.02&&from<e)e=Math.min(e,from+PAD);
  }
  return e-s<=MIN?{s:a,e:b}:{s:Math.max(a,s),e:Math.min(b,e)};
};
/* Stretches of a..b that hold sound and are not left out. */
function kept(quiet,a,b,skips){
  const out=[];let from=a;
  for(const x of (skips||[]).filter(x=>x.e>a&&x.s<b).sort((x,y)=>x.s-y.s)){if(x.s-from>MIN)out.push([from,x.s]);from=Math.max(from,x.e)}
  if(b-from>MIN)out.push([from,b]);
  const loud=out.filter(([s,e])=>!quiet.some(q=>q[0]<=s+.05&&q[1]>=e-.05));
  return(loud.length?loud:out).map(([s,e])=>T.trim(quiet,s,e));
}
/* Lines between pauses. Given a number of lines, only the longest pauses
   count. Pauses before "after" are ignored and left out parts stay out. */
T.atPauses=function(quiet,a,b,lines,after,skips){
  const parts=kept(quiet,a,b,skips);
  let c=quiet.filter(x=>x[1]-x[0]>=.3&&x[1]>(after||0)&&parts.some(w=>x[0]>w.s+MIN&&x[1]<w.e-MIN));
  if(lines>1)c=c.sort((x,y)=>(y[1]-y[0])-(x[1]-x[0])).slice(0,Math.max(0,lines-parts.length)).sort((x,y)=>x[0]-y[0]);
  return parts.flatMap(w=>{
    const out=[];let from=w.s;
    for(const p of c)if(p[0]>w.s&&p[1]<w.e){out.push(T.line(from,p[0]+PAD));from=p[1]-PAD}
    out.push(T.line(from,w.e));return out;
  });
};
/* A cut every so many seconds, moved into a pause when one is right there. */
T.everySeconds=function(quiet,a,b,seconds,skips){
  return kept(quiet,a,b,skips).flatMap(w=>steps(quiet,w,seconds));
};
function steps(quiet,w,seconds){
  const out=[];let from=w.s;
  for(let t=w.s+seconds;t<w.e-MIN*2;t+=seconds){
    let pause=null,best=.31;
    for(const q of quiet){const d=Math.max(0,q[0]-t,t-q[1]);if(d<best){best=d;pause=q}}
    const e=pause?pause[0]+PAD:t,s=pause?Math.max(e,pause[1]-PAD):t;
    if(e-from<MIN||w.e-s<MIN)continue;
    out.push(T.line(from,e));from=s;
  }
  out.push(T.line(from,w.e));
  return out;
}
/* Where scissors at time t really cut: inside a pause when one is near.
   "late" allows for the hand being slower than the ear. */
T.cutPoint=function(quiet,t,late){
  let pause=null,best=9;
  for(const q of quiet){
    if(q[1]<t-.3-late*3||q[0]>t+.3)continue;
    const d=Math.max(0,q[0]-t,t-q[1]);if(d<best){best=d;pause=q}
  }
  return pause?{e:pause[0]+PAD,s:Math.max(pause[1]-PAD,pause[0]+PAD),at:pause[0]-.01}:{e:t-late,s:t-late,at:t};
};
/* Each row of words to its own line; anything over stays in the last line. */
T.fill=function(L,rows,k){
  L.forEach((l,i)=>{l.w[k]=i<L.length-1?rows[i]||"":rows.slice(i).join("\n");l.j[k]=0});
};
/* Add line b's words to line a. */
T.joinWords=function(a,b,k){
  const x=a.w[k],y=b.w[k];
  a.w[k]=x&&y?x+(b.j[k]?"":/\n/.test(x+y)?"\n":" ")+y:x+y;
};
/* Leaving out a piece of sound keeps every word: they move up to the lines
   that remain, and anything over waits in the last line. */
T.wordsUp=function(L,i,k){
  const w=L.map(l=>[l.w[k],l.j[k]]),n=w.length;
  if(!T.rows(w[i][0]).length)return;
  const last=[[w[n-2][0],w[n-1][0]].filter(Boolean).join("\n"),0];
  const rest=L.filter((_,x)=>x!==i);
  const flow=[...w.slice(0,n-2),last];
  rest.forEach((l,x)=>{[l.w[k],l.j[k]]=flow[x]});
};
/* The reverse: waiting words move down again, otherwise the new line is empty. */
T.wordsDown=function(L,i,k){
  const w=L.filter((_,x)=>x!==i).map(l=>[l.w[k],l.j[k]]),over=T.rows(w[w.length-1][0]);
  const flow=over.length>1?[...w.slice(0,-1),[over[0],w[w.length-1][1]],[over.slice(1).join("\n"),0]]:[...w.slice(0,i),["",0],...w.slice(i)];
  L.forEach((l,x)=>{[l.w[k],l.j[k]]=flow[x]});
};
/* A stretch without its silences: every quiet spell of .3 s or more goes,
   apart from a moment at each side so the voice isn't clipped. */
T.silences=quiet=>quiet.filter(q=>q[1]-q[0]>=.3).map(q=>[q[0]+PAD,q[1]-PAD]);
T.pieces=function(quiet,s,e){
  const out=[];let from=s;
  for(const [a,b] of T.silences(quiet)){
    if(b<=s||a>=e||Math.min(b,e)-Math.max(a,s)<.1)continue;
    if(a-from>.02)out.push([from,a]);
    from=Math.max(from,b);
  }
  if(e-from>.02)out.push([from,e]);
  return out.length?out:[[s,e]];
};
/* One line's clip, with or without its silences. */
T.clip=function(pcm,rate,l,quiet){
  if(!quiet)return T.wav(pcm,rate,l.s,l.e);
  const parts=T.pieces(quiet,l.s,l.e).map(([a,b])=>pcm.subarray(Math.round(a*rate),Math.round(b*rate)));
  const all=new Float32Array(parts.reduce((n,p)=>n+p.length,0));let at=0;
  for(const p of parts){all.set(p,at);at+=p.length}
  return T.wav(all,rate,0,all.length/rate);
};
/* 16-bit mono WAV of one stretch. */
T.wav=function(pcm,rate,s,e){
  const a=Math.max(0,Math.round(s*rate)),n=Math.max(0,Math.min(pcm.length,Math.round(e*rate))-a);
  const d=new DataView(new ArrayBuffer(44+n*2)),word=(o,t)=>{for(let i=0;i<t.length;i++)d.setUint8(o+i,t.charCodeAt(i))};
  word(0,"RIFF");d.setUint32(4,36+n*2,true);word(8,"WAVEfmt ");d.setUint32(16,16,true);
  d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);
  d.setUint16(32,2,true);d.setUint16(34,16,true);word(36,"data");d.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)d.setInt16(44+i*2,Math.max(-1,Math.min(1,pcm[a+i]))*32767,true);
  return d.buffer;
};
/* The text files of a lesson, in the format the student app reads. */
T.TIGHT="Silences removed";
T.texts=function(L,source,tight){
  const C=window.MeerlyCaptions,file=k=>C.serialize(L.map(l=>l.w[k])),out={"captions.txt":file(0)};
  if(L.some(l=>l.w[1].trim()))out["captions-devanagari.txt"]=file(1);
  if(source)out["lines.txt"]=["Meerly full-song lesson",source].concat(L.map(l=>window.MeerlyTime.fmt(l.s)+"-"+window.MeerlyTime.fmt(l.e)),tight?[T.TIGHT]:[]).join("\n")+"\n";
  return out;
};
const RANGE=/^(?:lines?\s*)?(\d+)\s*(?:[-–—]\s*(\d+))?$/i;
T.nameProblem=function(name){
  if(!name)return "Give the lesson a name";
  if(name.length>80)return "Use a shorter name";
  if(/^\.|[\/\\\u0000-\u001f]/.test(name))return "Don’t use / or \\ in the name, or start it with a dot";
  if(RANGE.test(name))return "A name can’t be only a number";
  return "";
};
function closest(name,lessons){
  const a=name.toLowerCase();let best=null,bd=Math.max(2,Math.floor(a.length/3))+1;
  for(const l of lessons){
    const b=l.name.toLowerCase();
    if(a.length>2&&(b.startsWith(a)||a.startsWith(b)))return l.name;
    let row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const next=[i];
      for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));
      row=next;
    }
    if(row[b.length]<bd){bd=row[b.length];best=l.name}
  }
  return best;
}
/* Read this week's practice strictly: the student app silently skips
   anything it can't match, so every mistake is named here first. */
T.checkPractice=function(text,lessons){
  const rows=T.rows(text),items=[],problems=[];
  for(let i=0;i<rows.length;i++){
    const name=rows[i];
    if(RANGE.test(name)){problems.push("“"+name+"” has no lesson name above it");continue}
    const lesson=lessons.find(l=>l.name===name)||lessons.find(l=>l.name.toLowerCase()===name.toLowerCase());
    const m=(rows[i+1]||"").match(RANGE);
    if(m)i++;
    if(!lesson){
      const near=closest(name,lessons);
      problems.push("“"+name+"” isn’t a lesson"+(near?". Did you mean "+near+"?":""));continue;
    }
    if(!m){problems.push(lesson.name+" needs its lines below it, such as 1-10");continue}
    const start=+m[1],end=m[2]==null?start:+m[2];
    if(start<1||end<start){problems.push(lesson.name+": "+rows[i]+" isn’t a range of lines");continue}
    if(lesson.count&&end>lesson.count){problems.push(lesson.name+" has only "+lesson.count+(lesson.count===1?" line":" lines"));continue}
    items.push({lessonName:lesson.name,start,end});
  }
  return{items,problems,text:items.length?window.MeerlyAssignment.serialize(items):""};
};
/* 1-10 becomes 11-20. A finished lesson stays as it is and is reported. */
T.nextLines=function(items,lessons){
  const finished=[],next=items.map(x=>{
    const lesson=lessons.find(l=>l.name===x.lessonName),count=lesson&&lesson.count||Infinity;
    if(x.end>=count){finished.push(x.lessonName);return x}
    return{lessonName:x.lessonName,start:x.end+1,end:Math.min(count,x.end+x.end-x.start+1)};
  });
  return{items:next,finished};
};
})(window.MeerlyTeach);
