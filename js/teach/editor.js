/* Wave, Lines and Text: three views of one lesson. T.editor.open(lesson, pcm, rate)
   edits lesson.state = {parts:[{a,b,L,src,txt,moved}],p,cur,k}: a part is a
   stretch of the recording, src holds the rows of words until every row has a line,
   txt the text as it was typed (blank rows and all),
   and skip lists the pieces that are left out of the lesson. A line recorded
   again keeps its place and has t, see T.modified in core.js. */
(function(T){
const $=i=>document.getElementById(i),MIN=T.MIN;
let S,P,lesson,pcm,rate,dur,peaks,quiet,pos=0,v0=0,vd=1,hist=[],step=1,speed=1;
const au=new Audio();let url=null,playing=false,only=false,loop=-1,held=null,one=false,round=false,typing=0,gap,stopAt=0,from0=0,run=0;
const L=()=>P.L,both=f=>[0,1].forEach(f),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const first=()=>S.parts.slice(0,S.p).reduce((n,p)=>n+p.L.length,0);

/* ---- lines recorded again ---- */
/* The new takes lie behind the recording in pcm, each from its own whole second,
   so one player and one set of samples serve both. takes: id -> [from, length]. */
let takes=new Map();
function addTakes(list){
  if(!list.length)return;
  let end=Math.ceil(pcm.length/rate+.5);
  const at=list.map(([id,x])=>{const a=end;takes.set(id,[a,x.length/rate]);end=Math.ceil(a+x.length/rate+1);return a});
  const all=new Float32Array(end*rate),tops=new Float32Array(end*100);all.set(pcm);tops.set(peaks);
  list.forEach(([,x],i)=>{all.set(x,at[i]*rate);const h=T.listen(x,rate);tops.set(h.peaks,at[i]*100);quiet=quiet.concat(h.quiet.map(q=>q.map(t=>t+at[i])))});
  pcm=all;peaks=tops;if(url){au.pause();URL.revokeObjectURL(url);url=null}
}
/* Where the sound of a line is. */
const snd=l=>{const a=l.t&&takes.get(l.t.id);return a?{s:a[0]+l.t.s,e:a[0]+l.t.e}:{s:l.s,e:l.e}};
/* The place in the sound for a time in the recording. seg: the take being heard. */
let seg=null;
function place(t){
  const l=L()[at(t)];seg=l&&l.t?l:null;if(!seg)return t;
  const x=snd(l);return x.s+(t-l.s)/(l.e-l.s)*(x.e-x.s);
}
const fixed=l=>say("Line "+(first()+L().indexOf(l)+1)+" was recorded again. Go back to the original first");

/* ---- opening, saving, undo ---- */
function fresh(){const w=T.trim(quiet,P.a,P.b);P.L=[T.line(w.s,w.e)];P.skip=[];P.moved=false;S.cur=0}
const snap=()=>JSON.stringify(S);
/* Lines Auto generate just changed, with what they said before, until the next change. */
let made=new Map();
function keep(was){made.clear();was=was||snap();if(hist[hist.length-1]!==was)hist.push(was);if(hist.length>200)hist.shift();if(lesson)delete lesson.clean;changed()}
let saveT;
function changed(){clearTimeout(saveT);saveT=setTimeout(save,300)}
function save(){clearTimeout(saveT);saveT=0;if(!lesson)return;lesson.state=JSON.parse(snap());lesson.updated=Date.now();T.onSave(lesson)}
function undo(){if(!hist.length)return;made.clear();const p=S.p;S=JSON.parse(hist.pop());P=S.parts[S.p];if(p!==S.p)whole();pos=clamp(pos,P.a,P.b-.05);changed();render();say("")}
function whole(){v0=P.a;vd=P.b-P.a;pos=P.a}
/* Many lines in one picture would be a wall of red: show about eight, from line i. */
function roomy(i){
  const some=L().slice(i,i+8),a=i?some[0].s-.5:P.a,b=some[some.length-1].e+.3;
  if(L().length>16){vd=clamp(b-a,1.5,P.b-P.a);v0=view(a)}else if(!i){v0=P.a;vd=P.b-P.a}
}
let sayT;
function say(t,good){clearTimeout(sayT);if(!t)return status();$("say").textContent=t;$("say").className=good?"good":"bad";sayT=setTimeout(status,5000)}
const wordRows=(p,k)=>p.L.reduce((n,l)=>n+T.plain(l.w[k]).length,0);
function status(){const n=wordRows(P,S.k),s=L().length,bad=n&&n!==s;$("say").className=bad?"bad":"";
  $("say").textContent=s<2&&!n?"":s+(s===1?" line":" lines")+(bad?" of sound, "+n+" of words":"")}

/* ---- cutting ---- */
/* Students get the lines from S.from up to S.until, times in the recording. The rest waits here. */
const early=l=>S.from!=null&&(l.s+l.e)/2<S.from;
const later=l=>S.until!=null&&(l.s+l.e)/2>S.until;
const every=()=>S.parts.flatMap(p=>p.L);
const at=t=>L().findIndex(l=>t>=l.s&&t<l.e);
/* While the counts differ, every cut or join matches the pasted rows again. */
const off=()=>P.src.map(x=>!!x&&x.length!==L().length);
function rematch(was){both(k=>{if(was[k])T.fill(L(),P.src[k],k);else P.src[k]=null})}
/* After typing in a line, rows that still wait for a line of their own go on waiting. */
function resrc(k){
  const all=L(),used=all.filter(l=>T.plain(l.w[k]).length).length;
  const ok=P.src[k]&&all.every((l,i)=>i<used?i===all.length-1||T.chunks(l.w[k]).length===1:!l.w[k]);
  P.src[k]=ok?T.chunks(T.doc(all,k)):null;
}
/* Lines and left out pieces together, in the order they are heard. */
const seq=()=>L().map((l,i)=>({s:l.s,e:l.e,i,o:l})).concat(P.skip.map(x=>({s:x.s,e:x.e,i:-1,o:x}))).sort((a,b)=>a.s-b.s);
const red=(q,j)=>(q[j-1].e+q[j].s)/2;
function near(q){let b=-1,d=1e9;for(let j=1;j<q.length;j++){const x=Math.abs(red(q,j)-pos);if(x<d){d=x;b=j}}return b}
function cut(line){
  const late=playing?.15*speed:0,q=seq();let c=T.cutPoint(quiet,pos,late);
  // on a line's own scissors, a pause next to the line is not where to cut
  if(line&&(c.e-line.s<MIN||line.e-c.s<MIN)){const t=clamp(pos-late,line.s+MIN,line.e-MIN);if(line.e-line.s<MIN*2)return say("This line is too short to cut");c={e:t,s:t,at:t}}
  const holds=t=>q.find(x=>t>=x.s&&t<x.e);
  const it=holds(c.at)||holds(pos);
  if(it&&it.i>=0&&it.o.t)return fixed(it.o);
  if(!it||c.e-it.s<MIN)return say("Already cut here");
  const was=off(),i=it.i;keep();delete it.o.done;
  if(it.e-c.s<MIN)it.o.e=Math.min(it.e,c.e);
  else if(i<0){P.skip.push({s:c.s,e:it.e});it.o.e=c.e;delete it.o.t;P.moved=true}
  else{
    L().splice(i+1,0,T.line(c.s,it.e));it.o.e=c.e;P.moved=true;
    both(k=>{const w=T.chunks(it.o.w[k]);if(!was[k]&&i===L().length-2&&w.length>1)T.fill(L().slice(i),w,k)});
    rematch(was);if(loop>i)loop++;
  }
  here(i<0?S.cur:i);follow();render(null,true);say("");
}
/* Scissors on a line cut that line, at the point being heard. */
function cutLine(i){
  const l=L()[i];if(l.t)return fixed(l);
  if(pos<l.s+MIN||pos>l.e+.2)return say("Play line "+(first()+i+1)+", then cut where you hear the end");
  pos=Math.min(pos,l.e-.01);cut(l);
}
/* A line that repeats keeps repeating after a change to it. */
function follow(){if(loop>=0){S.cur=loop;stopAt=L()[loop].e}}
const here=i=>{const x=at(pos);S.cur=x<0?i:x};
/* Glue takes away the red line with the gold outline. Glued to a line, a left out piece is back in. */
function glue(j){
  const q=seq();if(j==null)j=near(q);if(j<0)return say("Nothing to glue here");
  const a=q[j-1],b=q[j],was=off(),t=[a,b].find(x=>x.i>=0&&x.o.t);if(t)return fixed(t.o);
  keep();P.moved=true;
  if(a.i>=0&&b.i>=0){
    if(!later(a.o)&&later(b.o))S.until=b.e;if(early(a.o)&&!early(b.o))S.from=a.s;
    both(k=>T.joinWords(a.o,b.o,k));a.o.e=b.e;delete a.o.done;L().splice(b.i,1);rematch(was);
    if(loop>=b.i)loop--;if(!playing&&S.cur>=b.i)S.cur--;
  }else{
    const gone=a.i<0?a:b,stays=a.i<0?b:a;
    P.skip.splice(P.skip.indexOf(gone.o),1);stays.o.s=Math.min(a.s,b.s);stays.o.e=Math.max(a.e,b.e);
  }
  here(S.cur);follow();render(null,true);say("");
}
/* Glue in Lines: line i and the one above. What was taken out between them is back in. */
function glueUp(i){
  const a=L()[i-1],b=L()[i],mid=P.skip.filter(x=>x.s>=a.s&&x.e<=b.e);
  if(!mid.length)return glue(seq().findIndex(z=>z.i===i));
  const t=[a,b].find(x=>x.t);if(t)return fixed(t);
  const was=off();keep();P.moved=true;P.skip=P.skip.filter(x=>!mid.includes(x));
  if(!later(a)&&later(b))S.until=b.e;if(early(a)&&!early(b))S.from=a.s;
  both(k=>T.joinWords(a,b,k));a.e=b.e;delete a.done;L().splice(i,1);rematch(was);
  if(loop>=i)loop--;if(!playing&&S.cur>=i)S.cur--;
  here(S.cur);follow();render(null,true);say("The part you took out between them is back in",true);
}
/* X: this piece is not part of the lesson. Its words, if any, belong to what is left. */
function leaveOut(i){
  if(L().length<2)return say("A lesson needs at least one line");
  keep();P.moved=true;
  const x=L()[i];
  both(k=>{if(!P.src[k])T.wordsUp(L(),i,k)});
  L().splice(i,1);P.skip.push({s:x.s,e:x.e,t:x.t});
  both(k=>{if(P.src[k])T.fill(L(),P.src[k],k)});
  if(S.cur>=i&&S.cur)S.cur--;
  if(pos>=x.s&&pos<x.e){if(all())from(x.e);else{pos=x.e;const n=L()[i];if(n)S.cur=i}}
  render();say("");
}
function putBack(x){
  keep();P.moved=true;
  P.skip.splice(P.skip.indexOf(x),1);
  let i=L().findIndex(l=>l.s>x.s);if(i<0)i=L().length;
  const l=T.line(x.s,x.e);if(x.t)l.t=x.t;L().splice(i,0,l);
  both(k=>{if(P.src[k]){if(x.w&&x.w[k])P.src[k].splice(i,0,...T.chunks(x.w[k]));T.fill(L(),P.src[k],k)}else if(x.w){l.w[k]=x.w[k];l.j[k]=x.j[k]}else T.wordsDown(L(),i,k)});
  S.cur=i;render();say("");
}
/* Trash in Lines: the line goes together with its words. Other lines play on. */
function remove(i){
  if(L().length<2)return;
  const was=off(),l=L()[i],now=playing&&pos>=l.s&&pos<l.e;keep();
  both(k=>{if(was[k])P.src[k].splice(i,1)}); // rows still waiting for a line are kept
  if(loop===i||now&&only)stop();P.moved=true;L().splice(i,1);
  P.skip.push({s:l.s,e:l.e,t:l.t,w:[0,1].map(k=>was[k]?T.chunks(l.w[k])[0]||"":l.w[k]),j:l.j});rematch(was);
  if(loop>i)loop--;
  if(now&&playing)from(l.e);
  if(playing){if(S.cur>i)S.cur--}else{S.cur=Math.min(i,L().length-1);pos=L()[S.cur].s}
  render(null,true);say("");
}
/* Move one end of a line. What touches it moves too; nothing overlaps. */
function edge(i,end,t){
  const q=seq(),j=q.findIndex(x=>x.i===i),l=L()[i],p=q[j-1],n=q[j+1];
  if(end==="s"){
    t=clamp(t,p?p.s+MIN:P.a,l.e-MIN);
    if(p&&(l.s-p.e<.02||p.e>t))p.o.e=t;
  }else{
    t=clamp(t,l.s+MIN,n?n.e-MIN:P.b);
    if(n&&(n.s-l.e<.02||n.s<t))n.o.s=t;
  }
  l[end]=t;
}
function nudge(i,end,d){
  const on=loop===i,other=loop>=0&&!on||all(),t=L()[i].t;keep();P.moved=true;
  if(t)t[end]=end==="s"?clamp(t.s+d,0,t.e-MIN):clamp(t.e+d,t.s+MIN,takes.get(t.id)[1]);else edge(i,end,L()[i][end]+d);
  if(other){if(loop>=0)stopAt=L()[loop].e;render(null,true);return} // heard later: something else is playing
  S.cur=i;render(null,true);
  const l=L()[i],bit=t?1.2*(l.e-l.s)/(t.e-t.s):1.2,from=end==="s"?l.s:Math.max(l.s,l.e-bit);
  if(on)again(i,from);else play(from,end==="s"?Math.min(l.e,l.s+bit):l.e,true);
}
/* Every line starts and ends at its sound. Pauses inside a line stay. */
function trimAll(){
  const was=snap();let n=0;
  S.parts.forEach(p=>p.L.forEach(l=>{
    const x=snd(l),w=T.trim(quiet,x.s,x.e);if(w.s-x.s<.02&&x.e-w.e<.02)return;
    if(l.t){l.t.s+=w.s-x.s;l.t.e-=x.e-w.e}else{l.s=w.s;l.e=w.e}p.moved=true;n++}));
  if(!n)return say("No pauses to trim");
  keep(was);if(!playing)pos=L()[S.cur].s;follow();render(null,true);say("Pauses trimmed on "+n+(n===1?" line":" lines"));
}
/* Split from the playing point on. Everything before it, and every left out piece, stays. */
const start=()=>L().findIndex(l=>l.e-.3>pos);
function split(seconds){
  stop();
  const i=start();if(i<0)return say("Move back to the part you want to split");
  keep();
  const l=L()[i],first=!i&&!P.skip.some(x=>x.s<l.s),a=first?P.a:l.s,all=!i&&pos<=l.s+.05;
  const words=[0,1].map(k=>P.src[k]?P.src[k].slice(i):L().slice(i).flatMap(x=>T.chunks(x.w[k])));
  const n=Math.max(words[0].length,words[1].length);
  /* Lines recorded again stay as they are. */
  const own=L().slice(i).filter(x=>x.t),out=P.skip.concat(own);let more;
  if(seconds){
    const c=T.cutPoint(quiet,pos,0),head=!all&&!l.t&&c.e-l.s>=1;
    more=T.everySeconds(quiet,head?c.s:a,P.b,seconds,out);
    if(head)more.unshift(T.line(l.s,c.e));
  }else more=T.atPauses(quiet,a,P.b,Math.max(n-own.length,n?2:0),all?0:pos,out);
  more=more.concat(own.map(x=>({...T.line(x.s,x.e),t:x.t}))).sort((x,y)=>x.s-y.s);
  const before=L().slice(0,i),found=more.length>L().length-i;
  P.L=before.concat(more);
  both(k=>{
    T.fill(more,words[k],k);
    const rows=before.flatMap(x=>T.chunks(x.w[k])).concat(words[k]);
    P.src[k]=words[k].length>1&&before.every(x=>T.chunks(x.w[k]).length===1)?rows:null;
  });
  P.moved=!!seconds||!all||out.length>0;
  if(all)pos=L()[0].s;
  here(i);roomy(all?0:S.cur);render();say(found||more.length>1?"":"No clear pauses found");
}
/* ---- parts of a long recording ---- */
function moveRest(){
  const q=seq(),j=near(q);if(j<0)return;
  const t=red(q,j),after=x=>x.s>=t,back=x=>!after(x);
  if(!L().some(after)||!L().some(back))return say("Each part needs at least one line");
  stop();keep();
  const rest={a:t,b:P.b,L:L().filter(after),skip:P.skip.filter(after),src:[null,null],txt:["",""],moved:true};
  P.b=t;P.L=L().filter(back);P.skip=P.skip.filter(back);P.src=[null,null];P.txt=["",""];P.moved=true;
  S.parts.splice(S.p+1,0,rest);S.cur=0;whole();render();say("");
}
function joinParts(){
  stop();keep();
  const i=Math.min(S.p,S.parts.length-2),x=S.parts[i],y=S.parts[i+1];
  x.b=y.b;x.L=x.L.concat(y.L);x.skip=x.skip.concat(y.skip);x.src=[null,null];x.txt=["",""];x.moved=true;
  S.parts.splice(i+1,1);S.p=i;P=x;S.cur=0;whole();render();say("");
}
function part(i){stop();S.p=i;P=S.parts[i];S.cur=0;whole();changed();$("list").scrollTop=0;render();say("")}
function parts(){
  const many=S.parts.length>1;
  $("parts").replaceChildren(...(many?S.parts.map((p,i)=>{const b=mk("button","","Part "+(i+1),"",()=>part(i));b.setAttribute("aria-pressed",i===S.p);return b}):[]),
    ...(many?[mk("span","sp"),mk("button","","Join parts","",joinParts)]:[]));
  $("parts").hidden=!many;
  $("rest").hidden=P.b-P.a<600;$("rest").disabled=L().length<2;
}

/* ---- words ---- */
function paste(i,text){
  const c=T.chunks(text);if(!c.length)return;
  keep();
  if(!i&&/[\u0900-\u097f]/.test(text)!==(S.k===1)&&!L().some(l=>l.w[S.k]))S.k=1-S.k;
  const k=S.k;
  if(i){c.forEach((y,n)=>{const l=L()[Math.min(L().length-1,i+n)];l.w[k]=i+n<L().length?y:l.w[k]+"\n"+y;l.j[k]=0});P.src[k]=null}
  else{
    if(L().length>1&&!P.moved&&c.length>1&&!L().some(l=>l.w[1-k])){stop();P.L=T.atPauses(quiet,P.a,P.b,c.length);S.cur=0}
    P.src[k]=c.length>1?c:null;P.txt[k]=text;T.fill(L(),c,k);
  }
  render();say("");
}
/* What is before the cursor stays, the rest moves down; if playing, so does the sound. */
function enter(i,a,b){
  const k=S.k,l=L()[i],n=L()[i+1],v=T.plain(l.w[k]).join("\n");
  if(!n)return say("There is no line below");
  keep();
  const rest=v.slice(b).trim(),middle=a>0&&a===b&&/\S/.test(v[a-1]||" ")&&/\S/.test(v[a]||" ");
  l.w[k]=T.reword(l.w[k],v.slice(0,a).trim());
  if(rest){
    const has=T.plain(n.w[k]).length,c=T.chunks(n.w[k]),top={w:[],j:[]},under={w:[],j:n.j};
    top.w[k]=rest;under.w[k]=c[0]||"";T.joinWords(top,under,k);
    n.w[k]=has?[top.w[k],...c.slice(1)].join("\n"):T.reword(n.w[k],rest);n.j[k]=middle?1:0;
  }
  resrc(k);
  const go=loop>=0;if(go){stop();S.cur=i+1}
  render([i+1,0]);say("");if(go){again(i+1);mark()}
}

/* ---- the whole text ---- */
/* The text as typed, as long as it still says the same as the lines. */
function text(k){
  const now=T.doc(L(),k),was=P.txt[k],same=(a,b)=>T.chunks(a).join("\n")===T.chunks(b).join("\n");
  return was&&same(was,now)?was:now;
}
function typed(){
  const k=S.k,v=$("text").value,c=T.chunks(v),old=L().map(l=>[l.w[k],l.j[k]]),now=Date.now();
  if(now-typing>800)keep();else changed();typing=now;
  P.txt[k]=v;P.src[k]=c.length>1&&c.length!==L().length?c:null;T.fill(L(),c,k);
  L().forEach((l,i)=>{if(l.w[k]===old[i][0])l.j[k]=old[i][1]});
  $("undo").disabled=false;paper();say("");
}
/* Behind the text box: row numbers, grey notes, and the line being heard. */
function paper(){
  const n0=first(),n=L().length;
  $("paper").replaceChildren(...T.scan($("text").value).map((x,j)=>{
    const raw=$("text").value.replace(/\r\n?/g,"\n").split("\n")[j],i=raw.indexOf("#"),d=mk("div",(x.row&&x.row-1===S.cur?"now":"")+(x.row>n?" over":"")+(x.row&&made.has(x.row-1)?" made":""),i<0?raw||"\u200b":raw.slice(0,i));
    if(x.row){d.dataset.n=n0+x.row;d.dataset.i=x.row-1}
    if(i>=0)d.append(mk("i","",raw.slice(i)));
    return d}));
}
function caret(){
  const t=$("text"),j=t.value.slice(0,t.selectionStart).split("\n").length-1,x=T.scan(t.value)[j];
  if(x&&x.row&&x.row<=L().length&&!playing&&loop<0&&x.row-1!==S.cur){S.cur=x.row-1;pos=L()[S.cur].s;held=null;mark(true)}
}
/* From the # on a line to the same row of the text. */
function toNote(i){
  tab(3);const t=$("text"),rows=T.scan(t.value),j=rows.findIndex(x=>x.row===i+1);if(j<0)return;
  const at=t.value.split("\n").slice(0,j).join("\n").length+(j?1:0);t.focus();t.setSelectionRange(at,at);
}

/* ---- playing: an audio element keeps the pitch at slow speed ---- */
function play(a,b,single){
  clearTimeout(gap);loop=-1;round=false;
  if(!url){url=URL.createObjectURL(new Blob([T.wav(pcm,rate,0,pcm.length/rate)],{type:"audio/wav"}));au.src=url;au.preservesPitch=au.webkitPreservesPitch=true}
  only=!!single;au.defaultPlaybackRate=au.playbackRate=speed;au.currentTime=place(a);
  const me=++run;au.play().catch(()=>{if(me===run){stop();draw()}});
  stopAt=b;playing=true;pos=from0=a;icons();tick(me);
}
function stop(){run++;au.pause();playing=round=false;clearTimeout(gap);loop=-1;icons()}
/* Play all is on, also in the short rest before it starts again. */
const all=()=>playing&&!only||round;
/* Only what the lines hold is heard: from t, or from the next line when t is
   between lines. After the last line it starts again at the first. */
const heard=t=>{if(at(t)>=0)return t;const n=L().find(l=>l.s>=t);return n?n.s:L()[0].s};
function from(t){
  if(!one)return play(heard(t),P.b);
  let i=at(t);if(i<0)i=at(heard(t));
  const l=L()[i];S.cur=i;again(i,t>l.s&&t<l.e-.15?t:l.s);mark();
}
/* Play all and Loop line: each starts, takes over from the other, and stops. */
function mode(v){
  if(v?loop>=0:all()){held=[S.cur,pos];stop();draw();return}
  const was=loop>=0,l=L()[S.cur];one=v;
  if(!v&&was&&playing){loop=-1;only=false;stopAt=P.b;from0=pos}
  else if(v&&all()&&at(pos)>=0){round=false;loop=S.cur=at(pos);only=true;stopAt=L()[loop].e}
  else if(v&&pos>=l.s-.01&&pos<=l.e+.01){again(S.cur,pos<l.e-.15?Math.max(pos,l.s):l.s)}
  else from(pos);
  icons();mark();
}
function again(i,t){const l=L()[i];play(t==null?l.s:t,l.e,true);loop=i;icons()}
/* The button on a line repeats that line, and goes on where it was paused. */
function toggle(i){
  if(sounds(i)){held=[i,pos];stop();draw();return}
  const l=L()[i],h=held;held=null;S.cur=i;one=true;again(i,h&&h[0]===i&&h[1]>l.s&&h[1]<l.e-.15?h[1]:l.s);mark();
}
const sounds=i=>loop>=0?loop===i:playing&&!only&&S.cur===i;
function icons(){
  const a=$("m0"),b=$("m1").querySelector("span"),on=loop>=0;
  a.textContent=all()?"Stop":"Play all";b.textContent=on?"Stop":"Loop line";a.classList.toggle("main",!on);$("m1").classList.toggle("main",on);
  document.querySelectorAll(".pl").forEach(b=>{const i=+b.dataset.i,on=sounds(i);if(b.dataset.on===String(on))return;b.dataset.on=on;b.innerHTML=on?PAUSE:PLAY;b.setAttribute("aria-label",(on?"Pause line ":"Play line ")+(first()+i+1))});
}
function tick(me){
  if(!playing||me!==run)return;
  if(!au.seeking){
    const c=au.currentTime;
    if(seg){const x=snd(seg);pos=c>=x.e-.01||au.ended?seg.e:clamp(seg.s+(c-x.s)/(x.e-x.s)*(seg.e-seg.s),Math.max(from0,seg.s),seg.e)}
    else pos=clamp(c,from0,stopAt);
  }
  if(au.ended&&!seg)pos=stopAt;
  /* Play all passes over whatever is between the lines. */
  if(!only&&!au.seeking&&pos<stopAt){
    const i=at(pos),n=i<0?L().find(l=>l.s>=pos):L()[i],go=t=>{pos=t;au.currentTime=place(t)};
    if(!n)pos=stopAt;else if(i<0){if(seg||n.s-pos>.06)go(n.s)}else if(n!==seg&&(seg||n.t))go(seg?pos:n.s);
  }
  if(!only){const i=at(pos);if(i>=0&&i!==S.cur){S.cur=i;icons();mark()}}
  if(pos>v0+vd*.97||pos<v0)v0=view(pos-vd*.1);
  if(pos>=stopAt){
    playing=false;au.pause();
    if(loop>=0){const i=loop;gap=setTimeout(()=>{if(loop===i)again(i)},350)}
    else if(!only){round=true;gap=setTimeout(()=>{if(round)play(L()[0].s,P.b)},700)}
    else stop();
  }
  draw();requestAnimationFrame(()=>tick(me));
}
const view=x=>clamp(x,P.a,P.b-vd);
function zoom(f,c){if(c==null)c=pos;if(c<v0||c>v0+vd)c=v0+vd/2;const r=(c-v0)/vd;vd=Math.min(P.b-P.a,Math.max(1.5,vd*f));v0=view(c-r*vd);draw()}
function seek(t){t=clamp(t,P.a,P.b-.05);const on=all()||loop>=0;held=null;pos=t;const i=at(t);if(i>=0)S.cur=i;if(on)from(t);else stop();mark()}

/* ---- drawing ---- */
const icon=d=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="'+d+'"/></svg>',PLAY=icon("M7 4v16l13-8z"),PAUSE=icon("M6 4h4v16H6zM14 4h4v16h-4z"),TRASH=icon("M9 3h6l1 2h5v2H3V5h5zM5 9h14l-1 12H6zM9 11v8h2v-8zM13 11v8h2v-8z");
const TICK='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="7"/><path d="M4.800 8.300l2.200 2.200 4.300-4.600"/></svg>';
const MICP="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11v1a6.500 6.500 0 0 0 13 0v-1M12 18.500V22";
const MIC='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+MICP+'"/></svg>';
const fmt=t=>{const c=Math.round(Math.max(0,t)*10);return Math.floor(c/600)+":"+String(Math.floor(c%600/10)).padStart(2,"0")+"."+c%10};
function fit(c){const r=devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
  const g=c.getContext("2d");g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);return[g,w,h]}
function bars(g,w,h,a,d,gapx){
  let line=0;const all=L();
  for(let x=0;x<w;x+=gapx){
    const t=a+x/w*d;let i=Math.floor(t*100),j=Math.max(i+1,Math.floor((a+(x+gapx)/w*d)*100)),p=0;
    while(line<all.length&&all[line].e<=t)line++;
    const o=all[line];if(o&&o.t&&t>=o.s){const y=snd(o),f=(y.e-y.s)/(o.e-o.s),n=(j-i)*f;i=Math.floor((y.s+(t-o.s)*f)*100);j=Math.max(i+1,Math.floor(i+n))}
    for(let n=i;n<j&&n<peaks.length;n++)p=Math.max(p,peaks[n]);
    const on=line<all.length&&t>=all[line].s,y=Math.max(1,p*h*.8);
    g.fillStyle=!on?"#c4b9a8":line===S.cur?"#6d1220":"#b0705f";g.fillRect(x,(h-y)/2,Math.max(1,gapx-1),y);
  }
}
/* The strip above the picture holds the cursor's handle. */
const TOP=32;
let buttons=[];
/* The sound of the line you are on, in Lines. Drag the blue line to find where to cut. */
const strip=mk("canvas","strip"),PAD=11;strip.tabIndex=0;strip.setAttribute("aria-label","Sound of this line. Left and right arrows move the playing point.");
{ let d=null;
  const to=e=>{const l=L()[S.cur],r=strip.getBoundingClientRect();pos=l.s+clamp((e.clientX-r.left-PAD)/(r.width-PAD*2),0,1)*(l.e-l.s-.02);held=[S.cur,pos];draw()};
  strip.onpointerdown=e=>{if(!e.isPrimary)return;try{strip.setPointerCapture(e.pointerId)}catch(x){}d={x:e.clientX,moved:false}};
  strip.onpointermove=e=>{if(!d||!e.isPrimary||!d.moved&&Math.abs(e.clientX-d.x)<5)return;
    if(!d.moved){d.moved=true;d.on=all()||loop>=0;stop()}to(e)};
  strip.onpointerup=strip.onpointercancel=e=>{const was=d;d=null;if(!was||!e.isPrimary)return;
    if(!was.moved){if(e.type!=="pointerup")return;was.on=all()||loop>=0;stop();to(e)}
    if(was.on)from(pos)};
}
function draw(){
  if(!P)return;
  $("clock").textContent=fmt(pos-P.a)+" / "+fmt(P.b-P.a);
  const f=start();$("from").textContent=!f&&pos<=L()[0].s+.05?"":"Split from "+fmt(pos-P.a);
  if(step===2){
    const l=L()[S.cur],c=cards()[S.cur];
    if(c&&l){
      if(strip.parentNode!==c)c.append(strip);
      const[g,w,h]=fit(strip),n=w-PAD*2,x=PAD+clamp((pos-l.s)/(l.e-l.s),0,1)*n;
      if(n>0){g.save();g.translate(PAD,0);bars(g,n,h,l.s,l.e-l.s,3);g.restore();
        g.fillStyle="#1d5fbf";g.fillRect(x-1.5,0,3,h);g.beginPath();g.arc(x,h/2,9,0,7);g.fill()}
    }
  }
  if(step>1)return;
  let [g,w,h]=fit($("wave"));if(!w)return;
  g.fillStyle="#ead7ac";g.fillRect(0,0,w,TOP);g.translate(0,TOP);h-=TOP;
  g.fillStyle="#e3dcd2";g.fillRect(0,0,w,h); // whatever no line holds is left out
  const X=t=>(t-v0)/vd*w,q=seq(),target=near(q),n0=first(),thick=clamp(w*(P.b-P.a)/vd/q.length*.15,1,5);
  q.forEach(l=>{const a=X(l.s),b=X(l.e);if(b<0||a>w||l.i<0)return;g.fillStyle=l.i===S.cur?"#f3d48c":"#f8edd3";g.fillRect(a,0,b-a,h)});
  bars(g,w,h,v0,vd,3);
  buttons=[];
  q.forEach((l,i)=>{
    const a=i?X(red(q,i)):Math.max(0,X(l.s)),b=i<q.length-1?X(red(q,i+1)):w,x0=Math.max(0,a),x1=Math.min(w,b);
    if(i&&a>-20&&a<w+20){g.fillStyle="#d31f17";g.fillRect(a-thick/2,0,thick,h);if(i===target&&thick>2){g.strokeStyle="#d9a441";g.lineWidth=3;g.strokeRect(a-6,1.5,12,h-3)}}
    if(q.length>1&&x1-x0>=22){
      const x=(x0+x1)/2,y=h-24,out=l.i<0;buttons.push({x,y:y+TOP,l});
      g.beginPath();g.arc(x,y,Math.min(13,(x1-x0)/2-2),0,7);g.fillStyle=out?"#6d1220":"#fffdf6";g.fill();g.strokeStyle="#6d1220";g.lineWidth=1.5;g.stroke();
      g.strokeStyle=out?"#fff":"#6d1220";g.lineWidth=2.5;g.beginPath();
      const d=out?6.5:4.5;if(out){g.moveTo(x-d,y);g.lineTo(x+d,y);g.moveTo(x,y-d);g.lineTo(x,y+d)}else{g.moveTo(x-d,y-d);g.lineTo(x+d,y+d);g.moveTo(x+d,y-d);g.lineTo(x-d,y+d)}g.stroke();
    }
    if(q.length>1&&l.i>=0&&b>0&&a<w){g.font="700 "+(b-a>40?20:14)+"px Figtree,sans-serif";const c=Math.max(0,a)+(i?7:4),t=String(n0+l.i+1),z=g.measureText(t).width;
      if(b-c>z+4){g.fillStyle="#fffdf6d9";g.fillRect(c,3,z+6,24);g.fillStyle="#a3120d";g.fillText(t,c+3,22);
        if(l.o.t&&b-c>z+30){g.fillStyle="#d9a441";g.fillRect(c+z+6,3,24,24);g.save();g.translate(c+z+8,5);g.scale(20/24,20/24);g.strokeStyle="#3d1a12";g.lineWidth=2.2;g.stroke(new Path2D(MICP));g.restore()}}}
  });
  const x=X(pos);
  if(x>=-1&&x<=w+1){
    const t=fmt(pos-P.a),wide=66,left=clamp(x-wide/2,0,w-wide);
    g.fillStyle="#1d5fbf";g.fillRect(x-1.5,-4,3,h+4);
    g.beginPath();if(g.roundRect)g.roundRect(left,2-TOP,wide,TOP-6,9);else g.rect(left,2-TOP,wide,TOP-6);g.fill();
    g.fillStyle="#fff";g.font="700 14px Figtree,sans-serif";g.textAlign="center";g.fillText(t,left+wide/2,-10);g.textAlign="left";
  }
  const len=P.b-P.a;[g,w,h]=fit($("map"));bars(g,w,h,P.a,len,2);
  g.fillStyle="#d31f17";if(w/q.length>5)for(let i=1;i<q.length;i++)g.fillRect((red(q,i)-P.a)/len*w-1,0,2,h);
  g.strokeStyle="#6d1220";g.lineWidth=2;g.strokeRect(1+(v0-P.a)/len*(w-2),1,Math.max(6,vd/len*(w-2)),h-2);
}
function mk(tag,c,text,label,f){const b=document.createElement(tag);if(c)b.className=c;if(text!=null)b.textContent=text;if(label)b.setAttribute("aria-label",label);if(f)b.onclick=e=>{e.stopPropagation();f()};return b}
T.mk=mk;
const cards=()=>[...$("list").querySelectorAll(".c")];
function mark(stay){
  if(step===3){let on;[...$("paper").children].forEach(d=>{const now=d.dataset.i===String(S.cur);d.classList.toggle("now",now);if(now)on=d});if(on&&!stay&&document.activeElement!==$("text"))on.scrollIntoView({block:"nearest"})}
  if(step===2){const box=$("list");cards().forEach((e,i)=>e.classList.toggle("on",i===S.cur));
    const on=document.activeElement.closest&&document.activeElement.closest(".c")||box.querySelector(".on");if(on&&!stay)on.scrollIntoView({block:"nearest"})}
  draw();
}
function size(t){t.style.height="auto";t.style.height=t.scrollHeight+2+"px"}
/* Which lines students see, as numbers of the whole lesson. */
function range(){const all=every(),a=all.findIndex(l=>!early(l)),b=all.filter(l=>!later(l)).length;return{a:a<0?all.length:a+1,b,total:all.length}}
function upTo(){
  const r=range();
  return mk("button","upto","Students see "+T.rangeText(r.a,r.b,r.total),"",async()=>{stop();const v=await T.askLines(lesson.name,r);if(v)T.editor.show(...v)});
}
function render(focus,stay){
  S.cur=clamp(S.cur,0,L().length-1);parts();
  $("glue").disabled=L().length+P.skip.length<2;$("undo").disabled=!hist.length;$("k0").setAttribute("aria-pressed",S.k===0);$("k1").setAttribute("aria-pressed",S.k===1);
  if(step===1){draw();return}
  if(step===3){const t=$("text"),v=text(S.k),a=t.selectionStart;if(t.value!==v){t.value=v;if(document.activeElement===t)t.setSelectionRange(a,a)}t.lang=S.k?"sa":"en";paper();icons();mark(stay);return}
  const box=$("list"),top=box.scrollTop,k=S.k,n0=first();
  box.replaceChildren(...L().flatMap((l,i)=>{
    const c=mk("div","c"+(i===S.cur?" on":"")+(T.plain(l.w[k]).length>1?" over":"")+(made.has(i)?" made":"")+(later(l)||early(l)?" later":"")),b=mk("button","sq pl","","",()=>toggle(i)),x=mk("div","tx"),t=mk("textarea");
    b.dataset.i=i;c.onclick=()=>{if(i!==S.cur&&loop<0){S.cur=i;pos=l.s;mark()}};
    t.rows=1;t.id="w"+i;t.value=T.plain(l.w[k]).join("\n");t.placeholder=!i&&L().every(q=>!q.w[k])?"Paste all the words here":" ";
    t.lang=k?"sa":"en";t.spellcheck=false;t.setAttribute("autocapitalize","off");t.setAttribute("aria-label","Words for line "+(n0+i+1));
    let was;const noted=l.w[k];
    t.onclick=e=>e.stopPropagation();
    t.onfocus=()=>{was=snap();if(i!==S.cur&&loop<0){S.cur=i;pos=l.s;mark()}};
    t.oninput=()=>{keep(was);was=snap();l.w[k]=T.reword(noted,t.value);resrc(k);size(t);$("undo").disabled=false;say("")};
    t.addEventListener("paste",e=>{const text=e.clipboardData.getData("text"),all=t.selectionEnd-t.selectionStart===t.value.length;
      if(!i&&all||i&&T.chunks(text).length>1&&L().every((q,n)=>n<i||!q.w[k])){e.preventDefault();paste(i,text)}});
    t.addEventListener("beforeinput",e=>{if(e.inputType==="insertLineBreak"||e.inputType==="insertParagraph"){e.preventDefault();enter(i,t.selectionStart,t.selectionEnd)}});
    t.onkeydown=e=>{
      if(e.key==="Backspace"&&!t.selectionStart&&!t.selectionEnd&&i){e.preventDefault();keep();const p=T.plain(L()[i-1].w[k]).join("\n").length;T.joinWords(L()[i-1],l,k);l.w[k]="";l.j[k]=0;resrc(k);render([i-1,p]);say("")}
      else if((e.key==="ArrowUp"||e.key==="ArrowDown")&&!e.shiftKey){const n=$("w"+(i+(e.key==="ArrowUp"?-1:1)));if(n&&t.scrollHeight<60){e.preventDefault();n.focus()}}};
    const d=mk("button","sq bin","","Delete line "+(n0+i+1),()=>remove(i));d.innerHTML=TRASH;d.disabled=L().length<2;
    const notes=T.notes(l.w[k]);if(notes.length){const h=mk("button","hash","#","Note: "+notes.join("; "),()=>toNote(i));h.title=notes.join("; ");x.append(h)}
    const ends=end=>{const v=mk("span","nud"),word=end==="s"?"Start":"End",name=word+" of line "+(n0+i+1);
      v.append(mk("button","sq","−",name+" earlier",()=>nudge(i,end,-.1)),mk("small","",word),mk("button","sq","+",name+" later",()=>nudge(i,end,.1)));return v};
    const e=mk("div","ends"),cutter=mk("button","sq cut","","Cut line "+(n0+i+1),()=>cutLine(i));cutter.innerHTML=$("cut").querySelector("svg").outerHTML;
    const mic=mk("button","sq mic"+(l.t?" new":""),"",l.t?"Line "+(n0+i+1)+" was recorded again":"Record line "+(n0+i+1)+" again",()=>{stop();save();T.recordLine(i,n0+i+1,!!l.t)});
    mic.innerHTML=MIC+(l.t?"<i>New</i>":"");mic.title=l.t?"Recorded again":"Record again";
    e.append(ends("s"),cutter,mic,ends("e"));const again=mk("button","sq gen","","Auto generate line "+(n0+i+1),()=>{stop();save();T.writeWords([i])}),field=mk("span","field2");again.innerHTML=$("write").innerHTML;again.title="Auto generate";
    const tick=mk("button","done","","Line "+(n0+i+1)+" is done",()=>{keep();if(l.done)delete l.done;else l.done=true;tick.setAttribute("aria-pressed",!!l.done);$("undo").disabled=false});
    tick.setAttribute("aria-pressed",!!l.done);tick.append(mk("b","",n0+i+1));tick.insertAdjacentHTML("beforeend",TICK);
    c.append(tick,b,x,e,d);field.append(t,again);if(made.get(i))field.append(mk("small","was","Was: "+made.get(i)));x.prepend(field);
    /* Between two lines that follow each other: glue. */
    if(!i)return[c];
    const g=mk("div","join");
    {const y=mk("button","","Glue","Glue lines "+(n0+i)+" and "+(n0+i+1),()=>glueUp(i));y.insertAdjacentHTML("afterbegin",$("glue").querySelector("svg").outerHTML);g.append(y)}
    return[g,c]}));
  if(every().length>1)box.prepend(upTo());
  if(S.p===S.parts.length-1)box.append(mk("button","addMore","+ Add recording","",()=>{stop();save();T.addMore()}));
  box.querySelectorAll("textarea").forEach(size);box.scrollTop=top;
  if(focus&&$("w"+focus[0])){const t=$("w"+focus[0]);t.focus();t.setSelectionRange(focus[1],focus[1])}
  icons();mark(stay);
}
function tab(n){stop();made.clear();step=n;typing=0;$("editor").className="st"+n;
  document.querySelectorAll("[data-step]").forEach(b=>+b.dataset.step===n?b.setAttribute("aria-current","step"):b.removeAttribute("aria-current"));
  say("");render()}

/* ---- buttons ---- */
$("m0").onclick=()=>mode(false);$("m1").onclick=()=>mode(true);
$("cut").onclick=()=>cut();$("glue").onclick=()=>glue();$("trim").onclick=trimAll;$("rest").onclick=moveRest;
/* One Split button: at pauses, or every so many seconds. */
const by=$("by");
function chosen(){$("how").className=by.value?"secs":"";try{localStorage.meerlyTeachSplit=by.value}catch(e){}}
try{by.value=localStorage.meerlyTeachSplit||""}catch(e){}
by.onchange=chosen;chosen();
$("auto").onclick=()=>{if(!by.value)return split();const n=clamp(parseFloat($("sec").value)||5,1,600);$("sec").value=n;split(n)};
function pace(v){speed=clamp(v,.5,2);au.defaultPlaybackRate=au.playbackRate=speed;
  $("rate").textContent=speed+"×";$("rate").setAttribute("aria-label","Speed "+speed+"×, back to normal");$("slow").disabled=speed<=.5;$("fast").disabled=speed>=2}
$("slow").onclick=()=>pace(speed-.25);$("fast").onclick=()=>pace(speed+.25);$("rate").onclick=()=>pace(1);
$("zi").onclick=()=>zoom(.6);$("zo").onclick=()=>zoom(1/.6);
$("undo").onclick=()=>{const on=step>1&&loop>=0;stop();typing=0;undo();if(on){again(S.cur);mark()}};
$("over").onclick=()=>{
  stop();if(L().length<2)return;keep();delete S.until;delete S.from;
  const words=[0,1].map(k=>P.src[k]||L().flatMap(l=>T.chunks(l.w[k])));fresh();
  both(k=>{P.src[k]=words[k].length>1?words[k]:null;T.fill(L(),words[k],k)});whole();render();say("Cuts cleared. Undo brings them back.")};
$("text").oninput=typed;$("text").onclick=$("text").onkeyup=caret;
$("text").onfocus=$("text").onblur=()=>$("page").classList.toggle("typing",document.activeElement===$("text"));
$("k0").onclick=()=>{made.clear();S.k=0;render();say("")};$("k1").onclick=()=>{made.clear();S.k=1;render();say("")};
document.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>tab(+b.dataset.step));
$("go").onclick=()=>{stop();save();T.save()};
$("write").onclick=()=>{stop();save();T.askWrite()};
document.addEventListener("keydown",e=>{
  if($("editor").hidden||e.target.matches("textarea,input")||document.querySelector("dialog[open]"))return;
  if((e.ctrlKey||e.metaKey)&&e.key==="z"){e.preventDefault();$("undo").click();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key===" "){e.preventDefault();mode(one)}
  else if((e.key==="Enter"&&!e.target.matches("button")||e.key==="c")&&!e.repeat){e.preventDefault();cut()}
  else if(e.key==="g"&&step===1)glue();
  else if(e.key==="x"&&step===1&&at(pos)>=0)leaveOut(at(pos));
  else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();seek(pos+(e.key==="ArrowLeft"?-.25:.25))}
});
/* the picture: tap or drag to move the cursor, pinch or ctrl-wheel to zoom.
   Near an edge the picture moves along. */
const cv=$("wave"),fingers=new Map();let drag=null,pinch=0;
const T0=e=>v0+(e.clientX-cv.getBoundingClientRect().left)/cv.clientWidth*vd;
/* A first finger means no other is down, even if a lift was never reported. */
cv.onpointerdown=e=>{if(e.isPrimary){fingers.clear();drag=null}try{cv.setPointerCapture(e.pointerId)}catch(x){}fingers.set(e.pointerId,e.clientX);
  if(fingers.size===2){const x=[...fingers.values()];pinch=Math.abs(x[0]-x[1])||1;drag=null}else drag={x:e.clientX,moved:false}};
cv.onpointermove=e=>{if(!fingers.has(e.pointerId))return;fingers.set(e.pointerId,e.clientX);
  if(fingers.size===2){const x=[...fingers.values()],d=Math.abs(x[0]-x[1])||1;zoom(pinch/d,v0+((x[0]+x[1])/2-cv.getBoundingClientRect().left)/cv.clientWidth*vd);pinch=d;return}
  if(!drag||!drag.moved&&Math.abs(e.clientX-drag.x)<5)return;
  if(!drag.moved){drag.moved=true;drag.on=all()||loop>=0;stop();scrub(drag)}
  drag.x=e.clientX};
function scrub(d){
  if(drag!==d)return;
  const r=cv.getBoundingClientRect(),x=d.x-r.left;
  if(x<24)v0=view(v0-vd*.012);else if(x>r.width-24)v0=view(v0+vd*.012);
  pos=clamp(v0+clamp(x,0,r.width)/r.width*vd,P.a,P.b-.05);const i=at(pos);if(i>=0)S.cur=i;
  draw();requestAnimationFrame(()=>scrub(d));
}
cv.onpointerup=cv.onpointercancel=e=>{fingers.delete(e.pointerId);const d=drag;drag=null;if(d&&d.moved&&d.on)from(pos);if(!d||d.moved||e.type!=="pointerup")return;
  const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,hit=buttons.filter(b=>Math.hypot(b.x-x,b.y-y)<22).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0];
  if(!hit)seek(T0(e));else if(hit.l.i<0)putBack(hit.l.o);else leaveOut(hit.l.i)};
cv.addEventListener("lostpointercapture",e=>{if(fingers.delete(e.pointerId))drag=null});
cv.addEventListener("wheel",e=>{e.preventDefault();if(e.ctrlKey||e.metaKey)zoom(e.deltaY>0?1.15:.87,T0(e));else{v0=view(v0+(e.deltaX||e.deltaY)/cv.clientWidth*vd);draw()}},{passive:false});
const mp=$("map"),slide=e=>{const r=mp.getBoundingClientRect();v0=view(P.a+(e.clientX-r.left)/r.width*(P.b-P.a)-vd/2);draw()};
mp.onpointerdown=e=>{mp.setPointerCapture(e.pointerId);slide(e)};mp.onpointermove=e=>{if(e.buttons)slide(e)};
new ResizeObserver(()=>{if(P&&!$("editor").hidden){draw();document.querySelectorAll(".tx textarea").forEach(size)}}).observe($("editor"));

T.editor={
  /* again: [[id, samples]] for the lines recorded again. */
  open(x,samples,hz,again){
    takes=new Map();seg=null;lesson=x;pcm=samples;rate=hz;dur=pcm.length/hz;({peaks,quiet}=T.listen(pcm,hz));
    if(url){URL.revokeObjectURL(url);url=null}
    hist=[];held=null;addTakes(again||[]);
    if(x.state)S=JSON.parse(JSON.stringify(x.state));
    else{S={parts:[{a:0,b:dur,L:[],src:[null,null],txt:["",""],moved:false}],p:0,cur:0,k:0};P=S.parts[0];fresh()}
    S.parts.forEach(p=>{p.skip=p.skip||[];p.txt=p.txt||["",""]});P=S.parts[S.p];$("name").textContent=x.name;whole();tab(1);if(!x.state)save();
  },
  close(){stop();save();lesson=null;pcm=null;P=null;if(url){URL.revokeObjectURL(url);url=null;au.removeAttribute("src")}},
  save(){if(saveT)save()},
  say,
  sound:()=>({pcm,rate,quiet}),
  /* Lines with no words in either script, and a way to fill them in one step. */
  bare:()=>L().map((l,i)=>({i,...snd(l)})).filter(({i})=>L()[i].w.every(w=>!T.plain(w).length)),
  line:i=>({i,...snd(L()[i])}),
  snd,
  take:id=>{const [a,n]=takes.get(id);return{s:a,e:a+n}},
  words:i=>T.plain(L()[i].w[S.k]).join(" ")||T.plain(L()[i].w[1-S.k]).join(" "),
  loud:i=>T.loud(pcm,rate,L()[i].s,L()[i].e),
  /* A new take for line i, or none: back to the original. One Undo. */
  retake(i,id,x,date){
    const l=L()[i];if(id)addTakes([[id,x]]);keep();P.moved=true;
    if(id){const [a,n]=takes.get(id),w=T.trim(quiet,a,a+n);l.t={id,s:w.s-a,e:w.e-a,at:date}}else delete l.t;delete l.done;
    S.cur=i;pos=l.s;held=null;render(null,true);say("");save();
  },
  /* Students see lines a to b. */
  show(a,b){
    keep();const all=every();if(b<all.length)S.until=all[b-1].e;else delete S.until;if(a>1)S.from=all[a-1].s;else delete S.from;render(null,true);say("")},
  /* Line n of the whole lesson, in Lines. */
  visit(n){
    if(!lesson)return;
    let i=0;while(i<S.parts.length-1&&n>=S.parts[i].L.length)n-=S.parts[i++].L.length;
    if(i!==S.p){S.p=i;P=S.parts[i];whole()}S.cur=clamp(n,0,L().length-1);pos=L()[S.cur].s;tab(2);
  },
  /* The recording with more behind it, after a short silence. */
  joined(more){
    const gap=Math.round(rate*.6),n=Math.round(dur*rate),out=new Float32Array(more.reduce((a,x)=>a+gap+x.length,n));out.set(pcm.subarray(0,n));
    let at=n;for(const x of more){out.set(T.level(x,rate,T.loud(pcm,rate,0,dur)),at+gap);at+=gap+x.length}
    return out;
  },
  /* x: from joined. What is new becomes lines after the last one, kept from students. One Undo. */
  extend(x){
    stop();const old=[...takes].map(([id,[a,n]])=>[id,pcm.slice(Math.round(a*rate),Math.round((a+n)*rate))]),was=dur;
    pcm=x;dur=x.length/rate;({peaks,quiet}=T.listen(pcm,rate));takes=new Map();seg=null;if(url){URL.revokeObjectURL(url);url=null}addTakes(old);
    keep();const all=every(),end=all[all.length-1].e,w=T.trim(quiet,was,dur);
    S.p=S.parts.length-1;P=S.parts[S.p];const waits=off(),n=L().length;
    if(S.until==null)S.until=end;
    P.b=dur;P.moved=true;
    const parts=T.atPauses(quiet,w.s,w.e,0,0,[]);L().push(...(parts.length?parts:[T.line(w.s,w.e)]));rematch(waits);
    S.cur=n;held=null;whole();pos=L()[n].s;tab(2);save();
    const add=L().length-n;say("Added "+add+(add===1?" line":" lines")+". Students don’t see "+(add===1?"it":"them")+" yet",true);
  },
  auto(){split();if(L().length>1)tab(2)},
  where:()=>({n0:first(),count:L().length,cur:S.cur}),
  /* How many of these lines have words, in this script or in either. */
  worded:(list,any)=>list.filter(i=>(any?[0,1]:[S.k]).some(k=>T.plain(L()[i].w[k]).length)).length,
  hush:()=>{stop();save()},
  /* New words for some lines, in the script on the screen. One Undo. */
  redo(found){
    const k=S.k,said=i=>T.plain(L()[i].w[k]).join(" "),n=found.length,news=[];keep();
    for(const [i,w] of found){const l=L()[i],was=said(i);l.w[k]=T.reword(l.w[k],w[k]);l.j[k]=0;if(said(i)!==was){news.push([i,was]);delete l.done}}
    resrc(k);S.cur=found[0][0];made=new Map(news);render(null,true);
    say(n===1?(news.length?"New words on line ":"It heard the same words on line ")+(first()+found[0][0]+1):news.length?"New words on "+news.length+" of "+n+" lines":"It heard the same words on every line",true)},
  /* All the words of this part, in both scripts. One Undo. */
  put(texts){
    keep();const c=texts.map(T.chunks);
    if(L().length>1&&!P.moved&&c[0].length>1&&!L().some(l=>l.w.some(Boolean))){P.L=T.atPauses(quiet,P.a,P.b,c[0].length);S.cur=0}
    both(k=>{P.src[k]=c[k].length>1?c[k]:null;P.txt[k]=texts[k];T.fill(L(),c[k],k)});
    S.k=1;render();say("");
  },
  draft(found){
    if(!found.length)return;
    keep();for(const [i,w] of found)both(k=>{const l=L()[i];l.w[k]=T.reword(l.w[k],w[k]);l.j[k]=0});
    both(k=>{P.src[k]=null});render();say("");
  },
  /* Go to the first line that keeps the lesson from being saved, and say why. */
  stuck(){
    const L=S.parts[0].L.filter(l=>!later(l)),k=[0,1].find(k=>L.some(l=>T.plain(l.w[k]).length>1));
    if(k==null)return say("Add the words of part 1 first");
    const bad=L.map((l,i)=>i).filter(i=>T.plain(L[i].w[k]).length>1),n=bad[0],more=bad.length-1;
    S.k=k;T.editor.visit(n);say("Line "+(n+1)+" has "+T.plain(L[n].w[k]).length+" rows of words. Give each its own line"+(more?", and "+more+" more to fix":""));
  },
  /* Parts that are ready, from the first one on: no line has more than one row
     of words. A line without words is fine, a whole part without them is not
     done yet when others have words. */
  ready(){
    const has=p=>p.L.some(l=>!later(l)&&l.w.some(w=>T.plain(w).length)),any=S.parts.length>1&&S.parts.some(has);
    const ok=p=>p.L.every(l=>later(l)||l.w.every(w=>T.plain(w).length<2))&&(!any||has(p)||p.L.every(later));
    let n=0;while(n<S.parts.length&&ok(S.parts[n]))n++;
    const mine=S.parts.slice(0,n).flatMap(p=>p.L),all=mine.filter(l=>!later(l)),rest=mine.filter(later);
    return{parts:n,of:S.parts.length,later:rest,from:all.findIndex(l=>!early(l))+1,lines:all.map(l=>({...l,w:l.w.map(w=>T.plain(w).join(" "))})),
      docs:T.docs(all,rest),notes:[0,1].reduce((s,k)=>s+T.notes(T.doc(all,k)).length,0)};
  }
};
addEventListener("pagehide",()=>T.editor.save());
document.addEventListener("visibilitychange",()=>{if(document.hidden)T.editor.save()});
})(window.MeerlyTeach);
