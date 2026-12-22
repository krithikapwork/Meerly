/* Wave and Lines: two views of one lesson over the same controls. T.editor.open(lesson, pcm, rate)
   edits lesson.state = {parts:[{a,b,L,src,moved}],p,cur,k,tight}: a part is a
   stretch of the recording, src holds pasted rows until every row has a line,
   and skip lists the pieces that are left out of the lesson. tight means
   silences are left out of every line. */
(function(T){
const $=i=>document.getElementById(i),MIN=T.MIN;
let S,P,lesson,pcm,rate,dur,peaks,quiet,pos=0,v0=0,vd=1,hist=[],step=1,speed=1,hush=[];
const au=new Audio();let url=null,playing=false,only=false,loop=-1,held=null,gap,stopAt=0,from0=0,run=0;
const L=()=>P.L,both=f=>[0,1].forEach(f),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const first=()=>S.parts.slice(0,S.p).reduce((n,p)=>n+p.L.length,0);

/* ---- opening, saving, undo ---- */
function fresh(){const w=T.trim(quiet,P.a,P.b);P.L=[T.line(w.s,w.e)];P.skip=[];P.moved=false;S.cur=0}
const snap=()=>JSON.stringify(S);
function keep(was){was=was||snap();if(hist[hist.length-1]!==was)hist.push(was);if(hist.length>200)hist.shift();changed()}
let saveT;
function changed(){clearTimeout(saveT);saveT=setTimeout(save,300)}
function save(){clearTimeout(saveT);saveT=0;if(!lesson)return;lesson.state=JSON.parse(snap());lesson.updated=Date.now();T.onSave(lesson)}
function undo(){if(!hist.length)return;const p=S.p;S=JSON.parse(hist.pop());P=S.parts[S.p];if(p!==S.p)whole();changed();render();say("")}
function whole(){v0=P.a;vd=P.b-P.a;pos=P.a}
/* Many lines in one picture would be a wall of red: show about eight, from line i. */
function roomy(i){
  const some=L().slice(i,i+8),a=i?some[0].s-.5:P.a,b=some[some.length-1].e+.3;
  if(L().length>16){vd=clamp(b-a,1.5,P.b-P.a);v0=view(a)}else if(!i){v0=P.a;vd=P.b-P.a}
}
let sayT;
function say(t){clearTimeout(sayT);if(!t)return status();$("say").textContent=t;$("say").className="bad";sayT=setTimeout(status,5000)}
const wordRows=(p,k)=>p.src[k]?p.src[k].length:p.L.reduce((n,l)=>n+T.rows(l.w[k]).length,0);
function status(){const n=wordRows(P,S.k),s=L().length,bad=n&&n!==s;$("say").className=bad?"bad":"";
  $("say").textContent=s<2&&!n?"":s+(s===1?" line":" lines")+(bad?" of sound, "+n+" of words":"")}

/* ---- cutting ---- */
const at=t=>L().findIndex(l=>t>=l.s&&t<l.e);
/* While the counts differ, every cut or join matches the pasted rows again. */
const off=()=>P.src.map(x=>!!x&&x.length!==L().length);
function rematch(was){both(k=>{if(was[k])T.fill(L(),P.src[k],k);else P.src[k]=null})}
/* Lines and left out pieces together, in the order they are heard. */
const seq=()=>L().map((l,i)=>({s:l.s,e:l.e,i,o:l})).concat(P.skip.map(x=>({s:x.s,e:x.e,i:-1,o:x}))).sort((a,b)=>a.s-b.s);
const red=(q,j)=>(q[j-1].e+q[j].s)/2;
/* Lines shows no left out pieces, so there only two lines can be glued. */
function near(q){let b=-1,d=1e9;for(let j=1;j<q.length;j++){if(step===2&&(q[j-1].i<0||q[j].i<0))continue;const x=Math.abs(red(q,j)-pos);if(x<d){d=x;b=j}}return b}
function cut(){
  const late=playing?.15*speed:0,c=T.cutPoint(quiet,pos,late),q=seq(),holds=t=>q.find(x=>t>=x.s&&t<x.e);
  const it=holds(c.at)||holds(pos);
  if(!it||c.e-it.s<MIN)return say("Already cut here");
  const was=off(),i=it.i;keep();
  if(it.e-c.s<MIN)it.o.e=Math.min(it.e,c.e);
  else if(i<0){P.skip.push({s:c.s,e:it.e});it.o.e=c.e;P.moved=true}
  else{L().splice(i+1,0,T.line(c.s,it.e));it.o.e=c.e;P.moved=true;rematch(was)}
  here(i<0?S.cur:i);render();say("");
}
const here=i=>{const x=at(pos);S.cur=x<0?i:x};
/* Glue takes away the red line with the gold outline. Glued to a line, a left out piece is back in. */
function glue(){
  const q=seq(),j=near(q);if(j<0)return say("Nothing to glue here");
  const a=q[j-1],b=q[j],was=off();keep();P.moved=true;
  if(a.i>=0&&b.i>=0){both(k=>T.joinWords(a.o,b.o,k));a.o.e=b.e;L().splice(b.i,1);rematch(was)}
  else{
    const gone=a.i<0?a:b,stays=a.i<0?b:a;
    P.skip.splice(P.skip.indexOf(gone.o),1);stays.o.s=Math.min(a.s,b.s);stays.o.e=Math.max(a.e,b.e);
  }
  here(S.cur);render();say("");
}
/* X: this piece is not part of the lesson. Its words, if any, belong to what is left. */
function leaveOut(i){
  if(L().length<2)return say("A lesson needs at least one line");
  keep();P.moved=true;
  const x=L()[i];
  both(k=>{if(!P.src[k])T.wordsUp(L(),i,k)});
  L().splice(i,1);P.skip.push({s:x.s,e:x.e});
  both(k=>{if(P.src[k])T.fill(L(),P.src[k],k)});
  if(S.cur>=i&&S.cur)S.cur--;
  if(pos>=x.s&&pos<x.e){if(playing&&!only)play(x.e,P.b);else{pos=x.e;const n=L()[i];if(n)S.cur=i}}
  render();say("");
}
function putBack(x){
  keep();P.moved=true;
  P.skip.splice(P.skip.indexOf(x),1);
  let i=L().findIndex(l=>l.s>x.s);if(i<0)i=L().length;
  const l=T.line(x.s,x.e);L().splice(i,0,l);
  both(k=>{if(P.src[k])T.fill(L(),P.src[k],k);else if(x.w){l.w[k]=x.w[k];l.j[k]=x.j[k]}else T.wordsDown(L(),i,k)});
  S.cur=i;render();say("");
}
/* Trash in Lines: the line goes together with its words. Other lines play on. */
function remove(i){
  if(L().length<2)return;
  const was=off(),l=L()[i],now=playing&&pos>=l.s&&pos<l.e;keep();
  if(loop===i||now&&only)stop();else if(now)play(l.e,P.b);P.moved=true;L().splice(i,1);
  P.skip.push({s:l.s,e:l.e,w:l.w,j:l.j});rematch(was);
  if(loop>i)loop--;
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
  const on=loop===i,other=loop>=0&&!on||playing&&!only;keep();P.moved=true;edge(i,end,L()[i][end]+d);
  if(other){if(loop>=0)stopAt=L()[loop].e;render(null,true);return} // heard later: something else is playing
  S.cur=i;render(null,true);
  const l=L()[i],from=end==="s"?l.s:Math.max(l.s,l.e-1.2);
  if(on)again(i,from);else play(from,end==="s"?Math.min(l.e,l.s+1.2):l.e,true);
}
/* Split from the playing point on. Everything before it, and every left out piece, stays. */
const start=()=>L().findIndex(l=>l.e-.3>pos);
function split(seconds){
  stop();
  const i=start();if(i<0)return say("Move back to the part you want to split");
  keep();
  const l=L()[i],first=!i&&!P.skip.some(x=>x.s<l.s),a=first?P.a:l.s,all=!i&&pos<=l.s+.05;
  const words=[0,1].map(k=>P.src[k]?P.src[k].slice(i):L().slice(i).flatMap(x=>T.rows(x.w[k])));
  const n=Math.max(words[0].length,words[1].length);
  let more;
  if(seconds){
    const c=T.cutPoint(quiet,pos,0),head=!all&&c.e-l.s>=1;
    more=T.everySeconds(quiet,head?c.s:a,P.b,seconds,P.skip);
    if(head)more.unshift(T.line(l.s,c.e));
  }else more=T.atPauses(quiet,a,P.b,n,all?0:pos,P.skip);
  const before=L().slice(0,i),found=more.length>L().length-i;
  P.L=before.concat(more);
  both(k=>{
    T.fill(more,words[k],k);
    const rows=before.flatMap(x=>T.rows(x.w[k])).concat(words[k]);
    P.src[k]=words[k].length>1&&before.every(x=>T.rows(x.w[k]).length===1)?rows:null;
  });
  P.moved=!!seconds||!all||P.skip.length>0;
  if(all)pos=L()[0].s;
  here(i);roomy(all?0:S.cur);render();say(found||more.length>1?"":"No clear pauses found");
}
/* ---- parts of a long recording ---- */
function moveRest(){
  const q=seq(),j=near(q);if(j<0)return;
  const t=red(q,j),after=x=>x.s>=t,back=x=>!after(x);
  if(!L().some(after)||!L().some(back))return say("Each part needs at least one line");
  stop();keep();
  const rest={a:t,b:P.b,L:L().filter(after),skip:P.skip.filter(after),src:[null,null],moved:true};
  P.b=t;P.L=L().filter(back);P.skip=P.skip.filter(back);P.src=[null,null];P.moved=true;
  S.parts.splice(S.p+1,0,rest);S.cur=0;whole();render();say("");
}
function joinParts(){
  stop();keep();
  const i=Math.min(S.p,S.parts.length-2),x=S.parts[i],y=S.parts[i+1];
  x.b=y.b;x.L=x.L.concat(y.L);x.skip=x.skip.concat(y.skip);x.src=[null,null];x.moved=true;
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
  const c=T.rows(text);if(!c.length)return;
  keep();
  if(!i&&/[\u0900-\u097f]/.test(text)!==(S.k===1)&&!L().some(l=>l.w[S.k]))S.k=1-S.k;
  const k=S.k;
  if(i){c.forEach((y,n)=>{const l=L()[Math.min(L().length-1,i+n)];l.w[k]=i+n<L().length?y:l.w[k]+"\n"+y;l.j[k]=0});P.src[k]=null}
  else{
    if(L().length>1&&!P.moved&&c.length>1&&!L().some(l=>l.w[1-k])){stop();P.L=T.atPauses(quiet,P.a,P.b,c.length);S.cur=0}
    P.src[k]=c.length>1?c:null;T.fill(L(),c,k);
  }
  render();say("");
}
/* What is before the cursor stays, the rest moves down; if playing, so does the sound. */
function enter(i,a,b){
  const k=S.k,l=L()[i],n=L()[i+1],v=l.w[k];
  if(!n)return say("There is no line below");
  keep();P.src[k]=null;
  const rest=v.slice(b).trim(),middle=a>0&&a===b&&/\S/.test(v[a-1]||" ")&&/\S/.test(v[a]||" ");
  l.w[k]=v.slice(0,a).trim();
  if(rest){n.w[k]=(rest+(n.w[k]?n.j[k]?"":/\n/.test(rest)?"\n":" ":"")+n.w[k]).trim();n.j[k]=middle?1:0}
  const go=loop>=0;if(go){stop();S.cur=i+1}
  render([i+1,0]);say("");if(go){again(i+1);mark()}
}

/* ---- playing: an audio element keeps the pitch at slow speed ---- */
function play(a,b,single){
  clearTimeout(gap);loop=-1;
  if(!url){url=URL.createObjectURL(new Blob([T.wav(pcm,rate,0,dur)],{type:"audio/wav"}));au.src=url;au.preservesPitch=au.webkitPreservesPitch=true}
  only=!!single;au.defaultPlaybackRate=au.playbackRate=speed;au.currentTime=a;
  const me=++run;au.play().catch(()=>{if(me===run){stop();draw()}});
  stopAt=b;playing=true;pos=from0=a;icons();tick(me);
}
function stop(){run++;au.pause();playing=false;clearTimeout(gap);loop=-1;icons()}
function again(i,t){const l=L()[i];play(t==null?l.s:t,l.e,true);loop=i;icons()}
function toggle(i){
  if(loop===i){held=[i,pos];stop();draw();return}
  const l=L()[i],h=held;held=null;S.cur=i;again(i,h&&h[0]===i&&h[1]>l.s&&h[1]<l.e-.15?h[1]:l.s);mark();
}
function icons(){
  $("play").textContent=playing||loop>=0?"Stop":"Play";
  document.querySelectorAll(".pl").forEach(b=>{const i=+b.dataset.i,on=i===loop;b.innerHTML=on?PAUSE:PLAY;b.setAttribute("aria-label",(on?"Pause line ":"Play line ")+(first()+i+1))});
}
function tick(me){
  if(!playing||me!==run)return;
  if(!au.seeking)pos=clamp(au.currentTime,from0,stopAt);
  if(au.ended)pos=stopAt;
  /* playing on from a line passes over what is left out */
  if(S.tight&&!au.seeking){const x=hush.find(x=>pos>=x[0]&&pos<x[1]-.03);if(x){pos=Math.min(stopAt,x[1]);if(x[1]<stopAt)au.currentTime=x[1]}}
  if(!only&&!au.seeking){const x=P.skip.find(x=>pos>=x.s&&pos<x.e-.05&&from0<x.s);if(x){if(x.e>=P.b-.1)pos=stopAt;else{pos=x.e;au.currentTime=x.e}}}
  if(!only){const i=at(pos);if(i>=0&&i!==S.cur){S.cur=i;mark()}}
  if(pos>v0+vd*.97||pos<v0)v0=view(pos-vd*.1);
  if(pos>=stopAt){
    if(loop<0)stop();
    else{const i=loop;playing=false;au.pause();
      gap=setTimeout(()=>{if(loop===i)again(i)},350)}
  }
  draw();requestAnimationFrame(()=>tick(me));
}
const view=x=>clamp(x,P.a,P.b-vd);
function zoom(f,c){if(c==null)c=pos;if(c<v0||c>v0+vd)c=v0+vd/2;const r=(c-v0)/vd;vd=Math.min(P.b-P.a,Math.max(1.5,vd*f));v0=view(c-r*vd);draw()}
function seek(t){t=clamp(t,P.a,P.b-.05);const on=playing&&!only;pos=t;const i=at(t);if(i>=0)S.cur=i;if(on)play(t,P.b);else stop();mark()}

/* ---- drawing ---- */
const icon=d=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="'+d+'"/></svg>',PLAY=icon("M7 4v16l13-8z"),PAUSE=icon("M6 4h4v16H6zM14 4h4v16h-4z"),TRASH=icon("M9 3h6l1 2h5v2H3V5h5zM5 9h14l-1 12H6zM9 11v8h2v-8zM13 11v8h2v-8z");
const fmt=t=>{const c=Math.round(Math.max(0,t)*10);return Math.floor(c/600)+":"+String(Math.floor(c%600/10)).padStart(2,"0")+"."+c%10};
function fit(c){const r=devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
  const g=c.getContext("2d");g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);return[g,w,h]}
function bars(g,w,h,a,d,gapx){
  let line=0;const all=L();
  for(let x=0;x<w;x+=gapx){
    const t=a+x/w*d,i=Math.floor(t*100),j=Math.max(i+1,Math.floor((a+(x+gapx)/w*d)*100));let p=0;
    for(let n=i;n<j&&n<peaks.length;n++)p=Math.max(p,peaks[n]);
    while(line<all.length&&all[line].e<=t)line++;
    const on=line<all.length&&t>=all[line].s,y=Math.max(1,p*h*.8);
    g.fillStyle=!on?"#d8c6a8":line===S.cur?"#6d1220":"#b0705f";g.fillRect(x,(h-y)/2,Math.max(1,gapx-1),y);
  }
}
/* The strip above the picture holds the cursor's handle. */
const TOP=32;
let buttons=[];
function draw(){
  if(!P)return;
  $("clock").textContent=fmt(pos-P.a)+" / "+fmt(P.b-P.a);
  const f=start();$("from").textContent=!f&&pos<=L()[0].s+.05?"":"Split from "+fmt(pos-P.a);
  if(step===2){
    const l=L()[S.cur],c=$("list").children[S.cur],q=seq(),j=near(q),under=j<0?-1:q[j].i;
    if(c)c.style.setProperty("--at",clamp((pos-l.s)/(l.e-l.s),0,1)*100+"%");
    [...$("list").children].forEach((x,i)=>x.classList.toggle("glue",i===under));
    return;
  }
  let [g,w,h]=fit($("wave"));if(!w)return;
  g.fillStyle="#ead7ac";g.fillRect(0,0,w,TOP);g.translate(0,TOP);h-=TOP;
  const X=t=>(t-v0)/vd*w,q=seq(),target=near(q),n0=first(),thick=clamp(w*(P.b-P.a)/vd/q.length*.15,1,5);
  q.forEach(l=>{const a=X(l.s),b=X(l.e);if(b<0||a>w)return;g.fillStyle=l.i<0?"#e3dcd2":l.i===S.cur?"#f3d48c":"#f8edd3";g.fillRect(a,0,b-a,h)});
  bars(g,w,h,v0,vd,3);
  if(S.tight){g.fillStyle="#fffdf6e8";hush.forEach(([a,b])=>{if(X(b)>0&&X(a)<w)g.fillRect(X(a),0,X(b)-X(a),h)})}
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
      if(b-c>z+4){g.fillStyle="#fffdf6d9";g.fillRect(c,3,z+6,24);g.fillStyle="#a3120d";g.fillText(t,c+3,22)}}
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
function mark(stay){
  if(step===2){const box=$("list");[...box.children].forEach((e,i)=>e.classList.toggle("on",i===S.cur));
    const on=document.activeElement.closest&&document.activeElement.closest(".c")||box.querySelector(".on");if(on&&!stay)on.scrollIntoView({block:"nearest"})}
  draw();
}
function size(t){t.style.height="auto";t.style.height=t.scrollHeight+2+"px"}
function render(focus,stay){
  S.cur=clamp(S.cur,0,L().length-1);parts();
  $("glue").disabled=L().length+P.skip.length<2;$("undo").disabled=!hist.length;$("k0").setAttribute("aria-pressed",S.k===0);$("k1").setAttribute("aria-pressed",S.k===1);$("tight").setAttribute("aria-pressed",!!S.tight);
  if(step===1){draw();return}
  const box=$("list"),top=box.scrollTop,k=S.k,n0=first();
  box.replaceChildren(...L().map((l,i)=>{
    const c=mk("div","c"+(i===S.cur?" on":"")),b=mk("button","sq pl","","",()=>toggle(i)),x=mk("div","tx"),t=mk("textarea");
    b.dataset.i=i;c.onclick=()=>{if(i!==S.cur&&loop<0){S.cur=i;pos=l.s;mark()}};
    t.rows=1;t.id="w"+i;t.value=l.w[k];t.placeholder=!i&&L().every(q=>!q.w[k])?"Paste all the words here":" ";
    t.lang=k?"sa":"en";t.spellcheck=false;t.setAttribute("autocapitalize","off");t.setAttribute("aria-label","Words for line "+(n0+i+1));
    let was;
    t.onclick=e=>e.stopPropagation();
    t.onfocus=()=>{was=snap();if(i!==S.cur&&loop<0){S.cur=i;pos=l.s;mark()}};
    t.oninput=()=>{keep(was);was=snap();l.w[k]=t.value;P.src[k]=null;size(t);$("undo").disabled=false;say("")};
    t.addEventListener("paste",e=>{const text=e.clipboardData.getData("text"),all=t.selectionEnd-t.selectionStart===t.value.length;
      if(!i&&all||i&&T.rows(text).length>1&&L().every((q,n)=>n<i||!q.w[k])){e.preventDefault();paste(i,text)}});
    t.addEventListener("beforeinput",e=>{if(e.inputType==="insertLineBreak"||e.inputType==="insertParagraph"){e.preventDefault();enter(i,t.selectionStart,t.selectionEnd)}});
    t.onkeydown=e=>{
      if(e.key==="Backspace"&&!t.selectionStart&&!t.selectionEnd&&i){e.preventDefault();keep();P.src[k]=null;const p=L()[i-1].w[k].length;T.joinWords(L()[i-1],l,k);l.w[k]="";l.j[k]=0;render([i-1,p]);say("")}
      else if((e.key==="ArrowUp"||e.key==="ArrowDown")&&!e.shiftKey){const n=$("w"+(i+(e.key==="ArrowUp"?-1:1)));if(n&&t.scrollHeight<60){e.preventDefault();n.focus()}}};
    x.append(t);const d=mk("button","sq bin","","Delete line "+(n0+i+1),()=>remove(i));d.innerHTML=TRASH;d.disabled=L().length<2;
    /* The line's own times: start on the left, end on the right. */
    const time=end=>{const v=mk("span","nud"),name=(end==="s"?"Start":"End")+" of line "+(n0+i+1);
      v.append(mk("button","sq","−",name+" earlier",()=>nudge(i,end,-.1)),mk("time","",fmt(l[end]-P.a)),mk("button","sq","+",name+" later",()=>nudge(i,end,.1)));return v};
    const e=mk("div","ends");e.append(time("s"),time("e"));
    c.append(mk("b","",n0+i+1),b,x,e,d);return c}));
  box.querySelectorAll("textarea").forEach(size);box.scrollTop=top;
  if(focus&&$("w"+focus[0])){const t=$("w"+focus[0]);t.focus();t.setSelectionRange(focus[1],focus[1])}
  icons();mark(stay);
}
function tab(n){stop();step=n;$("editor").className=n===1?"st1":"st2";
  document.querySelectorAll("[data-step]").forEach(b=>+b.dataset.step===n?b.setAttribute("aria-current","step"):b.removeAttribute("aria-current"));
  say("");render()}

/* ---- buttons ---- */
/* Play goes on from the cursor; the button on a line repeats that line. */
$("play").onclick=()=>{if(playing||loop>=0){stop();draw()}else play(pos>=P.b-.1?P.a:pos,P.b)};
$("cut").onclick=cut;$("glue").onclick=glue;$("auto").onclick=()=>split();$("rest").onclick=moveRest;
$("every").onclick=()=>{const n=clamp(parseFloat($("sec").value)||5,1,600);$("sec").value=n;split(n)};
$("speed").replaceChildren(...[.5,.75,1].map(v=>{const b=mk("button","",v+"×","Speed "+v,()=>{speed=v;au.defaultPlaybackRate=au.playbackRate=v;[...$("speed").children].forEach(x=>x.setAttribute("aria-pressed",x===b))});b.setAttribute("aria-pressed",v===speed);return b}));
$("tight").onclick=()=>{keep();S.tight=!S.tight;render(null,true);say("")};
$("zi").onclick=()=>zoom(.6);$("zo").onclick=()=>zoom(1/.6);
$("undo").onclick=()=>{const on=step===2&&loop>=0;stop();undo();if(on){again(S.cur);mark()}};
$("over").onclick=()=>{
  stop();if(L().length<2)return;keep();
  const words=[0,1].map(k=>P.src[k]||L().flatMap(l=>T.rows(l.w[k])));fresh();
  both(k=>{P.src[k]=words[k].length>1?words[k]:null;T.fill(L(),words[k],k)});whole();render();say("Cuts cleared. Undo brings them back.")};
$("k0").onclick=()=>{S.k=0;render();say("")};$("k1").onclick=()=>{S.k=1;render();say("")};
document.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>tab(+b.dataset.step));
$("go").onclick=()=>{stop();save();T.publish()};
let savedT;
$("keep").onclick=()=>{save();$("keep").textContent="Saved";clearTimeout(savedT);savedT=setTimeout(()=>{$("keep").textContent="Save"},1500)};
document.addEventListener("keydown",e=>{
  if($("editor").hidden||e.target.matches("textarea,input")||document.querySelector("dialog[open]"))return;
  if((e.ctrlKey||e.metaKey)&&e.key==="z"){e.preventDefault();$("undo").click();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key===" "){e.preventDefault();if(loop>=0)toggle(loop);else $("play").click()}
  else if((e.key==="Enter"&&!e.target.matches("button")||e.key==="c")&&!e.repeat){e.preventDefault();cut()}
  else if(e.key==="g")glue();
  else if(e.key==="x"&&at(pos)>=0)leaveOut(at(pos));
  else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();seek(pos+(e.key==="ArrowLeft"?-.25:.25))}
});
/* the picture: tap or drag to move the cursor, pinch or ctrl-wheel to zoom.
   Near an edge the picture moves along. */
const cv=$("wave"),fingers=new Map();let drag=null,pinch=0;
const T0=e=>v0+(e.clientX-cv.getBoundingClientRect().left)/cv.clientWidth*vd;
cv.onpointerdown=e=>{try{cv.setPointerCapture(e.pointerId)}catch(x){}fingers.set(e.pointerId,e.clientX);
  if(fingers.size===2){const x=[...fingers.values()];pinch=Math.abs(x[0]-x[1])||1;drag=null}else drag={x:e.clientX,moved:false}};
cv.onpointermove=e=>{if(!fingers.has(e.pointerId))return;fingers.set(e.pointerId,e.clientX);
  if(fingers.size===2){const x=[...fingers.values()],d=Math.abs(x[0]-x[1])||1;zoom(pinch/d,v0+((x[0]+x[1])/2-cv.getBoundingClientRect().left)/cv.clientWidth*vd);pinch=d;return}
  if(!drag||!drag.moved&&Math.abs(e.clientX-drag.x)<5)return;
  if(!drag.moved){drag.moved=true;drag.on=playing&&!only;stop();scrub(drag)}
  drag.x=e.clientX};
function scrub(d){
  if(drag!==d)return;
  const r=cv.getBoundingClientRect(),x=d.x-r.left;
  if(x<24)v0=view(v0-vd*.012);else if(x>r.width-24)v0=view(v0+vd*.012);
  pos=clamp(v0+clamp(x,0,r.width)/r.width*vd,P.a,P.b-.05);const i=at(pos);if(i>=0)S.cur=i;
  draw();requestAnimationFrame(()=>scrub(d));
}
cv.onpointerup=cv.onpointercancel=e=>{fingers.delete(e.pointerId);const d=drag;drag=null;if(d&&d.moved&&d.on)play(pos,P.b);if(!d||d.moved||e.type!=="pointerup")return;
  const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,hit=buttons.filter(b=>Math.hypot(b.x-x,b.y-y)<22).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0];
  if(!hit)seek(T0(e));else if(hit.l.i<0)putBack(hit.l.o);else leaveOut(hit.l.i)};
cv.addEventListener("wheel",e=>{e.preventDefault();if(e.ctrlKey||e.metaKey)zoom(e.deltaY>0?1.15:.87,T0(e));else{v0=view(v0+(e.deltaX||e.deltaY)/cv.clientWidth*vd);draw()}},{passive:false});
const mp=$("map"),slide=e=>{const r=mp.getBoundingClientRect();v0=view(P.a+(e.clientX-r.left)/r.width*(P.b-P.a)-vd/2);draw()};
mp.onpointerdown=e=>{mp.setPointerCapture(e.pointerId);slide(e)};mp.onpointermove=e=>{if(e.buttons)slide(e)};
new ResizeObserver(()=>{if(P&&!$("editor").hidden){draw();document.querySelectorAll(".tx textarea").forEach(size)}}).observe($("editor"));

T.editor={
  open(x,samples,hz){
    lesson=x;pcm=samples;rate=hz;dur=pcm.length/hz;({peaks,quiet}=T.listen(pcm,hz));hush=T.silences(quiet);
    if(url){URL.revokeObjectURL(url);url=null}
    hist=[];held=null;
    if(x.state)S=JSON.parse(JSON.stringify(x.state));
    else{S={parts:[{a:0,b:dur,L:[],src:[null,null],moved:false}],p:0,cur:0,k:0,tight:false};P=S.parts[0];fresh()}
    S.parts.forEach(p=>{p.skip=p.skip||[]});P=S.parts[S.p];$("name").textContent=x.name;whole();tab(1);if(!x.state)save();
  },
  close(){stop();save();lesson=null;pcm=null;P=null;if(url){URL.revokeObjectURL(url);url=null;au.removeAttribute("src")}},
  save(){if(saveT)save()},
  say,
  sound:()=>({pcm,rate,quiet:S.tight?quiet:null}),
  /* Parts that are ready, from the first one on: every line has words and nothing is left over. */
  ready(){
    const ok=p=>{const k=[0,1].filter(k=>p.L.some(l=>l.w[k].trim()));
      return k.length>0&&k.every(k=>p.L.every(l=>T.rows(l.w[k]).length===1))};
    let n=0;while(n<S.parts.length&&ok(S.parts[n]))n++;
    return{parts:n,of:S.parts.length,lines:S.parts.slice(0,n).flatMap(p=>p.L)};
  }
};
addEventListener("pagehide",()=>T.editor.save());
document.addEventListener("visibilitychange",()=>{if(document.hidden)T.editor.save()});
})(window.MeerlyTeach);
