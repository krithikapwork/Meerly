/* Sound and Words tabs for one lesson. T.editor.open(lesson, pcm, rate)
   edits lesson.state = {parts:[{a,b,L,src,moved}],p,cur,k}: a part is a
   stretch of the recording, src holds pasted rows until every row has a line. */
(function(T){
const $=i=>document.getElementById(i),MIN=T.MIN;
let S,P,lesson,pcm,rate,dur,peaks,quiet,pos=0,v0=0,vd=1,hist=[],step=1,one=true,speed=.75;
const au=new Audio();let url=null,playing=false,only=false,loop=-1,held=null,gap,stopAt=0,from0=0,run=0;
const L=()=>P.L,both=f=>[0,1].forEach(f),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const first=()=>S.parts.slice(0,S.p).reduce((n,p)=>n+p.L.length,0);

/* ---- opening, saving, undo ---- */
function fresh(){const w=T.trim(quiet,P.a,P.b);P.L=[T.line(w.s,w.e)];P.moved=false;S.cur=0}
const snap=()=>JSON.stringify(S);
function keep(was){was=was||snap();if(hist[hist.length-1]!==was)hist.push(was);if(hist.length>200)hist.shift();changed()}
let saveT;
function changed(){clearTimeout(saveT);saveT=setTimeout(save,300)}
function save(){clearTimeout(saveT);saveT=0;if(!lesson)return;lesson.state=JSON.parse(snap());lesson.updated=Date.now();T.onSave(lesson)}
function undo(){if(!hist.length)return;const p=S.p;S=JSON.parse(hist.pop());P=S.parts[S.p];if(p!==S.p)whole();changed();render();say("")}
function whole(){v0=P.a;vd=P.b-P.a;pos=P.a}
/* Many lines in one picture would be a wall of red: show about eight. */
function roomy(){if($("wave").clientWidth*(L()[0].e-L()[0].s)/vd<22||L().length>16){const n=Math.min(8,L().length);vd=Math.min(vd,Math.max(1.5,L()[n-1].e+.3-P.a));v0=P.a}}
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
function cut(){
  const late=playing?.15*speed:0,c=T.cutPoint(quiet,pos,late);
  let i=at(c.at);if(i<0)i=at(pos);
  const l=L()[i];
  if(!l||c.e-l.s<MIN)return say("Already cut here");
  const was=off();keep();
  if(l.e-c.s<MIN)l.e=Math.min(l.e,c.e);
  else{const n=T.line(c.s,l.e);l.e=c.e;L().splice(i+1,0,n);P.moved=true;rematch(was)}
  S.cur=Math.max(0,at(pos)<0?i:at(pos));render();say("");
}
const red=i=>(L()[i-1].e+L()[i].s)/2;
function near(){let b=-1,d=1e9;for(let i=1;i<L().length;i++){const x=Math.abs(red(i)-pos);if(x<d){d=x;b=i}}return b}
function glue(){
  const i=near();if(i<0)return;
  const was=off();keep();P.moved=true;both(k=>T.joinWords(L()[i-1],L()[i],k));
  L()[i-1].e=L()[i].e;L().splice(i,1);rematch(was);S.cur=Math.max(0,at(pos));render();say("");
}
function remove(i){
  if(L().length<2)return;
  const was=off();stop();keep();P.moved=true;L().splice(i,1);rematch(was);
  S.cur=Math.min(i,L().length-1);pos=L()[S.cur].s;render();say("");
}
function split(seconds){
  stop();keep();
  const words=[0,1].map(k=>P.src[k]||L().flatMap(l=>T.rows(l.w[k]))),n=Math.max(words[0].length,words[1].length);
  P.L=seconds?T.everySeconds(quiet,P.a,P.b,seconds):T.atPauses(quiet,P.a,P.b,n);
  both(k=>{P.src[k]=words[k].length>1?words[k]:null;T.fill(L(),words[k],k)});
  P.moved=!!seconds;S.cur=0;whole();pos=L()[0].s;roomy();render();say(L().length<2?"No clear pauses found":"");
}
/* ---- parts of a long recording ---- */
function moveRest(){
  const i=near();if(i<0)return;
  stop();keep();
  const t=red(i),rest={a:t,b:P.b,L:L().slice(i),src:[null,null],moved:true};
  P.b=t;P.L=L().slice(0,i);P.src=[null,null];P.moved=true;
  S.parts.splice(S.p+1,0,rest);S.cur=0;whole();render();say("");
}
function joinParts(){
  stop();keep();
  const i=Math.min(S.p,S.parts.length-2),x=S.parts[i],y=S.parts[i+1];
  x.b=y.b;x.L=x.L.concat(y.L);x.src=[null,null];x.moved=true;
  S.parts.splice(i+1,1);S.p=i;P=x;S.cur=0;whole();render();say("");
}
function part(i){stop();S.p=i;P=S.parts[i];S.cur=0;whole();changed();$("list").scrollTop=0;render();say("")}
function parts(){
  const many=S.parts.length>1;
  $("parts").replaceChildren(...(many?S.parts.map((p,i)=>{const b=mk("button","","Part "+(i+1),"",()=>part(i));b.setAttribute("aria-pressed",i===S.p);return b}):[]),
    ...(many?[mk("span","sp"),mk("button","","Join parts","",joinParts)]:[]));
  $("parts").hidden=!many;
  $("rest").textContent="Move the rest to part "+(S.p+2);$("rest").disabled=L().length<2;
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
  const go=loop>=0&&one;if(go){stop();S.cur=i+1}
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
  $("play").textContent=playing&&!only?"Stop":"Play";
  document.querySelectorAll(".pl").forEach(b=>{const i=+b.dataset.i,on=i===loop;b.innerHTML=on?PAUSE:PLAY;b.setAttribute("aria-label",(on?"Pause line ":"Play line ")+(first()+i+1))});
}
function tick(me){
  if(!playing||me!==run)return;
  if(!au.seeking)pos=clamp(au.currentTime,from0,stopAt);
  if(au.ended)pos=stopAt;
  if(!only){const i=at(pos);if(i>=0&&i!==S.cur){S.cur=i;mark()}}
  if(pos>v0+vd*.97||pos<v0)v0=view(pos-vd*.1);
  if(pos>=stopAt){
    if(loop<0)stop();
    else{const i=loop;playing=false;au.pause();
      gap=setTimeout(()=>{if(loop!==i)return;if(one)again(i);else if(L()[i+1]){S.cur=i+1;again(i+1);mark()}else{stop();draw()}},one?350:200)}
  }
  draw();requestAnimationFrame(()=>tick(me));
}
const view=x=>clamp(x,P.a,P.b-vd);
function zoom(f,c){if(c==null)c=pos;if(c<v0||c>v0+vd)c=v0+vd/2;const r=(c-v0)/vd;vd=Math.min(P.b-P.a,Math.max(1.5,vd*f));v0=view(c-r*vd);draw()}
function seek(t){t=clamp(t,P.a,P.b-.05);const on=playing&&!only;pos=t;const i=at(t);if(i>=0)S.cur=i;if(on)play(t,P.b);else stop();mark()}

/* ---- drawing ---- */
const icon=d=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="'+d+'"/></svg>',PLAY=icon("M7 4v16l13-8z"),PAUSE=icon("M6 4h4v16H6zM14 4h4v16h-4z");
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
function draw(){
  if(!P||step!==1)return;
  let [g,w,h]=fit($("wave"));if(!w)return;
  const X=t=>(t-v0)/vd*w,all=L(),target=near(),n0=first(),thick=clamp(w*(P.b-P.a)/vd/all.length*.15,1,5);
  all.forEach((l,i)=>{const a=X(l.s),b=X(l.e);if(b<0||a>w)return;g.fillStyle=i===S.cur?"#f3d48c":"#f8edd3";g.fillRect(a,0,b-a,h)});
  bars(g,w,h,v0,vd,3);
  all.forEach((l,i)=>{
    const a=i?X(red(i)):Math.max(0,X(l.s)),b=i<all.length-1?X(red(i+1)):w;
    if(i&&a>-20&&a<w+20){g.fillStyle="#d31f17";g.fillRect(a-thick/2,0,thick,h);if(i===target&&thick>2){g.strokeStyle="#d9a441";g.lineWidth=3;g.strokeRect(a-6,1.5,12,h-3)}}
    if(all.length>1&&b>0&&a<w){g.font="700 "+(b-a>40?20:14)+"px Figtree,sans-serif";const c=Math.max(0,a)+(i?7:4),t=String(n0+i+1),z=g.measureText(t).width;
      if(b-c>z+4){g.fillStyle="#fffdf6d9";g.fillRect(c,3,z+6,24);g.fillStyle="#a3120d";g.fillText(t,c+3,22)}}
  });
  const x=X(pos);g.fillStyle="#1d5fbf";g.fillRect(x-1,0,2.5,h);g.beginPath();g.moveTo(x-7,0);g.lineTo(x+7,0);g.lineTo(x,10);g.fill();
  const len=P.b-P.a;[g,w,h]=fit($("map"));bars(g,w,h,P.a,len,2);
  g.fillStyle="#d31f17";if(w/all.length>5)for(let i=1;i<all.length;i++)g.fillRect((red(i)-P.a)/len*w-1,0,2,h);
  g.strokeStyle="#6d1220";g.lineWidth=2;g.strokeRect(1+(v0-P.a)/len*(w-2),1,Math.max(6,vd/len*(w-2)),h-2);
  $("clock").textContent=fmt(pos-P.a)+" / "+fmt(len);
}
function mk(tag,c,text,label,f){const b=document.createElement(tag);if(c)b.className=c;if(text!=null)b.textContent=text;if(label)b.setAttribute("aria-label",label);if(f)b.onclick=e=>{e.stopPropagation();f()};return b}
T.mk=mk;
function mark(){
  if(step===2){const box=$("list");[...box.children].forEach((e,i)=>e.classList.toggle("on",i===S.cur));
    const on=document.activeElement.closest&&document.activeElement.closest(".c")||box.querySelector(".on");if(on)on.scrollIntoView({block:"nearest"})}
  draw();
}
function size(t){t.style.height="auto";t.style.height=t.scrollHeight+2+"px"}
function render(focus){
  S.cur=clamp(S.cur,0,L().length-1);parts();
  $("glue").disabled=L().length<2;$("undo").disabled=!hist.length;$("k0").setAttribute("aria-pressed",S.k===0);$("k1").setAttribute("aria-pressed",S.k===1);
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
    x.append(t);const d=mk("button","dl","Delete line","",()=>remove(i));d.disabled=L().length<2;
    c.append(mk("b","",n0+i+1),b,x,d);return c}));
  box.querySelectorAll("textarea").forEach(size);box.scrollTop=top;
  if(focus&&$("w"+focus[0])){const t=$("w"+focus[0]);t.focus();t.setSelectionRange(focus[1],focus[1])}
  icons();mark();
}
function tab(n){stop();step=n;$("editor").className=n===1?"st1":"st2";
  document.querySelectorAll("[data-step]").forEach(b=>+b.dataset.step===n?b.setAttribute("aria-current","step"):b.removeAttribute("aria-current"));
  $("go").textContent=n===1?"Next: words":"Publish";$("list").scrollTop=0;say("");render()}

/* ---- buttons ---- */
$("play").onclick=()=>{if(playing&&!only){stop();draw()}else play(pos>=P.b-.1?P.a:pos,P.b)};
$("cut").onclick=cut;$("glue").onclick=glue;$("auto").onclick=()=>split();$("rest").onclick=moveRest;
$("every").onclick=()=>{const n=clamp(parseFloat($("sec").value)||5,1,60);$("sec").value=n;split(n)};
$("speed").replaceChildren(...[.5,.75,1].map(v=>{const b=mk("button","",v+"×","Speed "+v,()=>{speed=v;au.defaultPlaybackRate=au.playbackRate=v;[...$("speed").children].forEach(x=>x.setAttribute("aria-pressed",x===b))});b.setAttribute("aria-pressed",v===speed);return b}));
const way=o=>{one=o;$("mone").setAttribute("aria-pressed",o);$("mall").setAttribute("aria-pressed",!o)};
$("mone").onclick=()=>way(true);$("mall").onclick=()=>way(false);way(true);
$("zi").onclick=()=>zoom(.6);$("zo").onclick=()=>zoom(1/.6);
$("undo").onclick=()=>{const on=step===2&&loop>=0&&one;stop();undo();if(on){again(S.cur);mark()}};
$("over").onclick=()=>{
  stop();if(L().length<2)return;keep();
  const words=[0,1].map(k=>P.src[k]||L().flatMap(l=>T.rows(l.w[k])));fresh();
  both(k=>{P.src[k]=words[k].length>1?words[k]:null;T.fill(L(),words[k],k)});whole();render();say("Cuts cleared. Undo brings them back.")};
$("k0").onclick=()=>{S.k=0;render();say("")};$("k1").onclick=()=>{S.k=1;render();say("")};
document.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>tab(+b.dataset.step));
$("go").onclick=()=>{if(step===1)return tab(2);stop();save();T.publish()};
document.addEventListener("keydown",e=>{
  if($("editor").hidden||e.target.matches("textarea,input")||document.querySelector("dialog[open]"))return;
  if((e.ctrlKey||e.metaKey)&&e.key==="z"){e.preventDefault();$("undo").click();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key===" "){e.preventDefault();if(loop>=0)toggle(loop);else if(step===1)$("play").click()}
  else if(step!==1)return;
  else if((e.key==="Enter"&&!e.target.matches("button")||e.key==="c")&&!e.repeat){e.preventDefault();cut()}
  else if(e.key==="g")glue();
  else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();seek(pos+(e.key==="ArrowLeft"?-.25:.25))}
});
/* the picture: tap to move, drag to slide, pinch or ctrl-wheel to zoom */
const cv=$("wave"),fingers=new Map();let drag=null,pinch=0;
const T0=e=>v0+(e.clientX-cv.getBoundingClientRect().left)/cv.clientWidth*vd;
cv.onpointerdown=e=>{try{cv.setPointerCapture(e.pointerId)}catch(x){}fingers.set(e.pointerId,e.clientX);
  if(fingers.size===2){const x=[...fingers.values()];pinch=Math.abs(x[0]-x[1])||1;drag=null}else drag={x:e.clientX,v:v0,moved:false}};
cv.onpointermove=e=>{if(!fingers.has(e.pointerId))return;fingers.set(e.pointerId,e.clientX);
  if(fingers.size===2){const x=[...fingers.values()],d=Math.abs(x[0]-x[1])||1;zoom(pinch/d,v0+((x[0]+x[1])/2-cv.getBoundingClientRect().left)/cv.clientWidth*vd);pinch=d;return}
  if(!drag||!drag.moved&&Math.abs(e.clientX-drag.x)<5)return;drag.moved=true;v0=view(drag.v-(e.clientX-drag.x)/cv.clientWidth*vd);draw()};
cv.onpointerup=cv.onpointercancel=e=>{fingers.delete(e.pointerId);const d=drag;drag=null;if(d&&!d.moved&&e.type==="pointerup")seek(T0(e))};
cv.addEventListener("wheel",e=>{e.preventDefault();if(e.ctrlKey||e.metaKey)zoom(e.deltaY>0?1.15:.87,T0(e));else{v0=view(v0+(e.deltaX||e.deltaY)/cv.clientWidth*vd);draw()}},{passive:false});
const mp=$("map"),slide=e=>{const r=mp.getBoundingClientRect();v0=view(P.a+(e.clientX-r.left)/r.width*(P.b-P.a)-vd/2);draw()};
mp.onpointerdown=e=>{mp.setPointerCapture(e.pointerId);slide(e)};mp.onpointermove=e=>{if(e.buttons)slide(e)};
new ResizeObserver(()=>{if(P&&!$("editor").hidden){draw();document.querySelectorAll(".tx textarea").forEach(size)}}).observe($("editor"));

T.editor={
  open(x,samples,hz){
    lesson=x;pcm=samples;rate=hz;dur=pcm.length/hz;({peaks,quiet}=T.listen(pcm,hz));
    if(url){URL.revokeObjectURL(url);url=null}
    hist=[];held=null;
    if(x.state)S=JSON.parse(JSON.stringify(x.state));
    else{S={parts:[{a:0,b:dur,L:[],src:[null,null],moved:false}],p:0,cur:0,k:0};P=S.parts[0];fresh()}
    P=S.parts[S.p];$("name").textContent=x.name;whole();tab(1);if(!x.state)save();
  },
  close(){stop();save();lesson=null;pcm=null;P=null;if(url){URL.revokeObjectURL(url);url=null;au.removeAttribute("src")}},
  save(){if(saveT)save()},
  say,
  sound:()=>({pcm,rate}),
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
