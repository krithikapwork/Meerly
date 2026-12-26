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

/* Words can carry notes for teachers: from # to the end of a row. A row that
   is only a note belongs to the row below it. GAP, which nobody sees, holds
   the place of a line that has no words yet. */
const GAP="\u200b";
T.scan=function(text){
  let n=0;
  return String(text||"").replace(/\r\n?/g,"\n").split("\n").map(raw=>{
    const t=raw.replace(/[\u200b\ufeff]/g,"").trim(),i=t.indexOf("#"),w=(i<0?t:t.slice(0,i)).trim(),gap=!t&&raw.includes(GAP);
    return{t,w,note:i<0?"":t.slice(i+1).trim(),own:i===0,gap,row:w||gap?++n:0};
  });
};
/* One entry for each row of words, together with its notes. */
T.chunks=function(text){
  const out=[];let own=[];
  for(const x of T.scan(text)){
    if(x.row){out.push([...own,x.gap?GAP:x.t].join("\n"));own=[]}else if(x.own)own.push(x.t);
  }
  if(own.length)out.length?out.push([out.pop(),...own].join("\n")):out.push([...own,GAP].join("\n"));
  return out;
};
T.plain=text=>T.scan(text).map(x=>x.w).filter(Boolean);
T.notes=text=>T.scan(text).filter(x=>x.t.includes("#")).map(x=>x.note);
const mix=(own,w,end)=>[...own,w+(end.length?(w?"  ":"")+"# "+end.join("; "):"")].filter(Boolean).join("\n");
const part=c=>{const x=T.scan(c).filter(x=>x.t);return{own:x.filter(x=>x.own).map(x=>x.t),w:x.map(x=>x.w).filter(Boolean).join("\n"),end:x.filter(x=>!x.own&&x.t.includes("#")).map(x=>x.note)}};
/* New words for a line that keeps its notes. */
T.reword=function(text,words){
  if(!String(text).includes("#"))return words;
  const c=T.chunks(text),w=words.split("\n");
  if(c.length>1&&c.length===w.length)return c.map((x,i)=>{const p=part(x);return mix(p.own,w[i],p.end)}).join("\n");
  const p=part(text);return mix(p.own,words,p.end);
};
/* All the words as one text, a row for each line. */
T.doc=function(L,k){
  let n=L.length;while(n&&!L[n-1].w[k])n--;
  return L.slice(0,n).map(l=>T.plain(l.w[k]).length?l.w[k]:(l.w[k]?l.w[k]+"\n":"")+GAP).join("\n");
};

/* notes.json: the words with their notes in both scripts, the numbers of the
   lines checked as done, and the lines at the end that students do not get yet. */
T.docs=(L,later=[])=>[T.doc(L,0),T.doc(L,1),L.map((l,i)=>l.done?i+1:0).filter(Boolean),
  ...(later.length?[later.map(l=>({s:r3(l.s),e:r3(l.e),w:l.w,...(l.done?{done:true}:{}),...(l.t?{t:{id:l.t.id,s:r3(l.t.s),e:r3(l.t.e),at:l.t.at}}:{})}))]:[])];
T.readLater=function(notes,from,end){
  const all=Array.isArray(notes)&&Array.isArray(notes[3])?notes[3]:[];let at=from-.05;
  return all.filter(x=>x&&x.s>=at&&x.e>x.s&&x.e<=end+.05&&Array.isArray(x.w)&&(at=x.e-.05,true)).map(x=>{
    const l={...T.line(x.s,x.e),w:[0,1].map(k=>String(x.w[k]||""))},t=x.t;if(x.done)l.done=true;
    if(t&&/^[0-9a-f]{8}$/.test(t.id)&&t.e>t.s&&t.s>=0)l.t={id:t.id,s:t.s,e:t.e,at:String(t.at||"")};return l});
};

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
/* Seconds of sound in a stretch. Less than SOME is a click or a breath, not a line. */
const SOME=.2;
T.sound=(quiet,s,e)=>e-s-quiet.reduce((n,q)=>n+Math.max(0,Math.min(q[1],e)-Math.max(q[0],s)),0);
/* Lines between pauses. Given a number of lines, only the longest pauses
   count. Pauses before "after" are ignored and left out parts stay out.
   Silence goes from both ends of a line but stays in the middle of one, and
   a piece that is only silence joins the pause around it. */
T.atPauses=function(quiet,a,b,lines,after,skips){
  const parts=kept(quiet,a,b,skips).map(w=>{
    let s=w.s,e=w.e;const c=[];
    for(const x of quiet){
      if(x[1]-x[0]<.3||x[1]<=(after||0)||x[0]<=s+.01||x[1]>=e-.01)continue;
      const last=c[c.length-1],from=last?last[1]:s;
      if(T.sound(quiet,from,x[0])>=SOME)c.push([x[0],x[1]]);
      else if(last)last[1]=x[1];
      else s=x[1]-PAD;
    }
    const last=c[c.length-1];
    if(last&&T.sound(quiet,last[1],e)<SOME){e=last[0]+PAD;c.pop()}
    return{s,e,c};
  });
  let use=parts.flatMap(w=>w.c);
  if(lines>1)use=use.sort((x,y)=>(y[1]-y[0])-(x[1]-x[0])).slice(0,Math.max(0,lines-parts.length));
  use=new Set(use);
  return parts.flatMap(w=>{
    const out=[];let from=w.s;
    for(const p of w.c)if(use.has(p)){out.push(T.line(from,p[0]+PAD));from=p[1]-PAD}
    out.push(T.line(from,w.e));return out;
  });
};
/* A cut every so many seconds, moved into a pause when one is right there. */
T.everySeconds=function(quiet,a,b,seconds,skips){
  const all=kept(quiet,a,b,skips).flatMap(w=>steps(quiet,w,seconds));
  const real=all.filter(l=>T.sound(quiet,l.s,l.e)>=SOME).map(l=>{const w=T.trim(quiet,l.s,l.e);return T.line(w.s,w.e)});
  return real.length?real:all;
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
  const own=x=>x.split("\n").filter(r=>r!==GAP).join("\n");
  L.forEach((l,i)=>{l.w[k]=own(i<L.length-1?rows[i]||"":rows.slice(i).join("\n"));l.j[k]=0});
};
/* Add line b's words to line a. */
T.joinWords=function(a,b,k){
  const x=a.w[k],y=b.w[k];
  if(x&&y&&(x+y).includes("#")&&T.chunks(x).length<2&&T.chunks(y).length<2){
    const p=part(x),q=part(y);a.w[k]=mix([...p.own,...q.own],p.w&&q.w?p.w+(b.j[k]?"":" ")+q.w:p.w+q.w,[...p.end,...q.end]);return;
  }
  a.w[k]=x&&y?x+(b.j[k]?"":/\n/.test(x+y)?"\n":" ")+y:x+y;
};
/* Leaving out a piece of sound keeps every word: they move up to the lines
   that remain, and anything over waits in the last line. */
T.wordsUp=function(L,i,k){
  const w=L.map(l=>[l.w[k],l.j[k]]),n=w.length;
  if(!T.chunks(w[i][0]).length)return;
  const last=[[w[n-2][0],w[n-1][0]].filter(Boolean).join("\n"),0];
  const rest=L.filter((_,x)=>x!==i);
  const flow=[...w.slice(0,n-2),last];
  rest.forEach((l,x)=>{[l.w[k],l.j[k]]=flow[x]});
};
/* The reverse: waiting words move down again, otherwise the new line is empty. */
T.wordsDown=function(L,i,k){
  const w=L.filter((_,x)=>x!==i).map(l=>[l.w[k],l.j[k]]),over=T.chunks(w[w.length-1][0]);
  const flow=over.length>1?[...w.slice(0,-1),[over[0],w[w.length-1][1]],[over.slice(1).join("\n"),0]]:[...w.slice(0,i),["",0],...w.slice(i)];
  L.forEach((l,x)=>{[l.w[k],l.j[k]]=flow[x]});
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
/* How loud the sung part of a stretch is, so a new take can match the line it replaces. */
T.loud=function(pcm,rate,s,e){
  const n=Math.max(1,Math.round(rate*.05)),all=[];
  for(let i=Math.round(s*rate),end=Math.min(pcm.length,Math.round(e*rate));i+n<=end;i+=n){let q=0;for(let j=i;j<i+n;j++)q+=pcm[j]*pcm[j];all.push(q/n)}
  all.sort((a,b)=>b-a);const top=all.slice(0,Math.ceil(all.length/2));
  return top.length?Math.sqrt(top.reduce((a,b)=>a+b,0)/top.length):0;
};
T.level=function(pcm,rate,like){
  const own=T.loud(pcm,rate,0,pcm.length/rate);if(!(own>1e-4&&like>1e-4))return pcm;
  let top=0;for(const x of pcm)top=Math.max(top,Math.abs(x));
  const by=Math.min(8,Math.max(.1,like/own),.97/top);return pcm.map(x=>x*by);
};
/* Every lesson gets the same loudness. L: the stretches [{s,e,t}] of a lesson.
   Gives how much to turn each up, in dB. The lesson moves as one, so its soft
   and loud lines stay; only a line more than 3 dB from the others is brought
   closer (but not a near silence), and one recorded again (t) goes to the middle. 0 is close enough. */
const EVEN=.17,NEAR=1;
T.volumes=function(pcm,rate,L){
  const own=L.map(l=>T.loud(pcm,rate,l.s,l.e)),heard=own.filter(x=>x>5e-4).sort((a,b)=>a-b),mid=heard[heard.length>>1];
  return own.map((x,i)=>{
    if(!(x>5e-4))return 0;
    const far=20*Math.log10(x/mid),off=L[i].t?0:far<-15?far:Math.max(-3,Math.min(3,far)),by=Math.max(-20,Math.min(18,20*Math.log10(EVEN/x)+off));
    return Math.abs(by)<NEAR?0:Math.round(by*10)/10;
  });
};
/* Whether a clip that was turned up by a is right for b. */
T.nearVolume=(a,b)=>Math.abs(a-b)<NEAR;
/* Turned up by db. Peaks that would be cut off are eased down over 10 ms. */
T.louder=function(pcm,rate,db){
  const by=10**(db/20),out=pcm.map(x=>x*by),n=Math.max(1,Math.round(rate*.002)),top=.89,m=Math.ceil(out.length/n)+1,need=new Float32Array(m).fill(1);
  for(let i=0;i<out.length;i++){const a=Math.abs(out[i]);if(a>top)need[i/n|0]=Math.min(need[i/n|0],top/a)}
  if(need.every(x=>x===1))return out;
  const low=need.map((_,i)=>Math.min(...need.subarray(Math.max(0,i-3),i+4))),ease=low.map((_,i)=>{const w=low.subarray(Math.max(0,i-2),i+3);return w.reduce((a,b)=>a+b,0)/w.length});
  for(let i=0;i<out.length;i++){const j=i/n|0,f=i/n-j;out[i]*=ease[j]*(1-f)+ease[Math.min(m-1,j+1)]*f}
  return out;
};
/* modified.json: which lines were recorded again. A line is then
   {..., t:{id,s,e,at}}: s and e of the line stay its place in the original, and
   t.s and t.e are what is used of take-<id>.wav. Without a full recording the
   original is a clip of its own. */
const r3=x=>Math.round(x*1000)/1000;
T.modified=(L,source)=>L.map((l,i)=>l.t&&{line:i+1,change:"recorded again",take:"take-"+l.t.id+".wav",start:r3(l.t.s),end:r3(l.t.e),
  original:source?{start:r3(l.s),end:r3(l.e)}:{clip:"original-"+l.t.id+".wav"},date:l.t.at}).filter(Boolean);
T.readModified=function(text,count){
  let all=[];try{all=JSON.parse(text||"[]")}catch(e){}
  return new Map((Array.isArray(all)?all:[]).map(x=>{
    const m=x&&/^take-([0-9a-f]{8})\.wav$/.exec(x.take),o=x&&x.original||{};
    if(!m||!(x.line>=1&&x.line<=count)||!(x.end>x.start&&x.start>=0))return null;
    const clip=/^original-[0-9a-f]{8}\.wav$/.test(o.clip)?o.clip:"";
    return clip||o.end>o.start?[x.line-1,{t:{id:m[1],s:x.start,e:x.end,at:String(x.date||"")},take:x.take,clip,s:o.start,e:o.end}]:null}).filter(Boolean));
};
/* The text files of a lesson, in the format the student app reads. A line
   recorded again has the length of its new take, which students see. */
T.texts=function(L,source,from=1){
  const C=window.MeerlyCaptions,file=k=>C.serialize(L.map(l=>l.w[k])),out={"captions.txt":file(0)};
  if(L.some(l=>l.w[1].trim()))out["captions-devanagari.txt"]=file(1);
  const time=window.MeerlyTime.fmt;
  if(source||from>1)out["lines.txt"]=MeerlyRules.linesFile(source,{from,times:source?L.map(l=>time(l.s)+"-"+time(l.t?l.s+l.t.e-l.t.s:l.e)):[]});
  return out;
};
const {RANGE,MAX_LINES,nameProblem}=MeerlyRules;
T.nameProblem=nameProblem;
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
/* The same names the student app takes: "NJ GK Level 1" becomes nj-gk-level-1. */
T.className=t=>t.trim().toLowerCase().replace(/[\s-]+/g,"-");
T.classProblem=function(name){
  if(!name)return "Give the class a name";
  if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name))return "Use only English letters, numbers and dashes";
  if(!/[a-z]/.test(name))return "Use at least one letter";
  if(name.length<4)return "Use a longer name";
  return name.length>(name.includes("-")?30:15)?"Use a shorter name":"";
};
/* ---- a class's list: lessons, and "# Name" where a folder starts ---- */
T.isFolder=r=>r[0]==="#";
T.folderName=r=>r.slice(1).trim();
/* Add lessons at the end of a folder, or before the first folder. */
T.placeIn=function(rows,folder,names){
  const from=folder?rows.indexOf(folder):-1;let i=rows.findIndex((r,k)=>k>from&&T.isFolder(r));if(i<0)i=rows.length;
  if(folder&&from<0)i=Math.max(0,rows.findIndex(T.isFolder));
  return[...rows.slice(0,i),...names,...rows.slice(i)];
};
/* Folders in a new order bring their lessons along. */
T.orderFolders=function(rows,heads){
  const all=new Map([["",[]]]);let at="";
  for(const r of rows)if(T.isFolder(r))all.set(at=r,[r]);else all.get(at).push(r);
  return["",...heads].flatMap(h=>all.get(h));
};
const letters=t=>t.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu,"");
/* "GK Level 2" is meant for the class nj-gk-level2. */
T.tagFits=(tag,name)=>{const a=letters(tag),b=letters(name);return a.length>3&&b.includes(a)};
/* Lessons whose name or tags have every word typed, or a name close to it. */
T.findLessons=function(text,lessons,tags){
  const words=text.split(/\s+/).map(letters).filter(Boolean),near=closest(text.trim(),lessons);
  return lessons.filter(l=>l.name===near||words.every(w=>letters([l.name,...(tags[l.name]||[])].join(" ")).includes(w)));
};
/* This week's practice: a lesson name, then its lines. A lesson that doesn't
   exist is an error and nothing is saved. Line problems are warnings that say
   what students will get. The student app reads only ranges of numbers, so
   "all lines" is saved as 1 to the last line. */
/* "11-20", "11" or "all" of so many lines, as [first, last]. */
T.readRange=function(text,total){
  const t=text.trim();if(!t||/^all/i.test(t))return[1,total];
  const m=t.match(RANGE),a=m&&+m[1],b=m&&(m[2]==null?a:+m[2]);return m&&a>=1&&b>=a&&b<=total?[a,b]:null;
};
T.rangeText=(a,b,total)=>total===1?"1 line":a===1&&b===total?"all "+total+" lines":(a===b?"line "+a:"lines "+a+"-"+b)+" of "+total;
T.checkPractice=function(text,lessons){
  const rows=T.rows(text),items=[],errors=[],warnings=[],ALL=/^all(?:\s+(?:the\s+)?lines?)?$/i,isLines=r=>RANGE.test(r)||ALL.test(r);
  for(let i=0;i<rows.length;i++){
    const name=rows[i];
    if(isLines(name)){errors.push("“"+name+"” has no lesson name above it");continue}
    const lesson=lessons.find(l=>l.name===name)||lessons.find(l=>l.name.toLowerCase()===name.toLowerCase());
    const said=isLines(rows[i+1]||"")?rows[++i]:"";
    if(!lesson){
      const near=closest(name,lessons);
      errors.push("There is no lesson called “"+name+"”"+(near?". Did you mean "+near+"?":""));continue;
    }
    const n=lesson.count||999,f=lesson.from||1,m=said.match(RANGE);
    /* Not split yet: 1 to MAX_LINES, which is still all of it once there are lines. */
    if(lesson.whole){
      if(m&&+m[2]!==MAX_LINES)warnings.push(lesson.name+" isn’t split yet, so students get the whole recording");
      items.push({lessonName:lesson.name,start:1,end:MAX_LINES,whole:true});continue;
    }
    const start=m?+m[1]:f,end=m&&+m[2]!==MAX_LINES?m[2]==null?start:+m[2]:n,some=(a,b)=>a===b?"line "+a:"lines "+a+"-"+b;
    if(!said)warnings.push(lesson.name+" has no lines below it, so students get all lines");
    else if(start<1||end<start||start>n||end<f)warnings.push(lesson.name+" doesn’t have "+some(start,end)+", so students won’t see it. It has "+some(f,n));
    else if(end>n)warnings.push(lesson.name+" has only "+n+(n===1?" line":" lines")+", so students get "+some(start,n));
    else if(start<f)warnings.push("Students see "+lesson.name+" from line "+f+", so they get "+some(f,end));
    items.push({lessonName:lesson.name,start,end});
  }
  return{items,errors,warnings,text:items.length?window.MeerlyAssignment.serialize(items):""};
};
/* The saved text as a teacher would type it. */
T.showPractice=(text,lessons)=>T.rows(text).map((r,i,all)=>{
  const l=i&&lessons.find(l=>l.name===all[i-1]),m=r.match(RANGE);
  return!m?r:l&&+m[1]===(l.from||1)&&(+m[2]===(l.count||999)||+m[2]===MAX_LINES)?"all lines":m[2]===m[1]?m[1]:r}).join("\n");
})(window.MeerlyTeach);
