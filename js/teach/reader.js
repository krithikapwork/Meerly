/* Words from a photo, screenshot or PDF: choose, frame, read, check. The
   picture is read on this device and is never sent anywhere. */
(function(T){
const $=i=>document.getElementById(i),ENGINE="tesseract-7.0.0.wasm",LETTERS="devanagari-1.traineddata";
let worker;
const SLOW="This device couldn’t read it. Try a computer";
function talk(w,message,move,progress){
  return new Promise((yes,no)=>{
    w.onmessage=e=>{const x=e.data;if(x.done!=null)progress&&progress(x.done);else x.error?no(new Error(SLOW)):yes(x)};
    w.onerror=()=>no(new Error(SLOW));w.postMessage(message,move||[]);
  });
}
async function ready(){
  if(worker)return worker;
  const engine=await T.modelFile(ENGINE),letters=await T.modelFile(LETTERS),w=new Worker("js/teach/reader-worker.js?v="+encodeURIComponent(window.MEERLY_BUILD||""));
  try{await talk(w,{engine,letters})}catch(e){w.terminate();throw e}
  return worker=w;
}
T.canRead=()=>worker?Promise.resolve(true):T.store.has(LETTERS).catch(()=>false);
const end=()=>{if(worker){worker.terminate();worker=null}};
async function read(canvas,like,progress){
  const w=await ready(),g=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data,grey=new Uint8Array(canvas.width*canvas.height);
  for(let i=0;i<grey.length;i++)grey[i]=g[i*4]*.3+g[i*4+1]*.59+g[i*4+2]*.11;
  try{return(await talk(w,{grey,like,w:canvas.width,h:canvas.height},[grey.buffer],progress)).rows}catch(e){end();throw e}
}

/* ---- the picture: {w, h, draw(ctx, w, h)}, one for each page ---- */
let pdf;
async function open(file){
  if(/\.pdf$/i.test(file.name)||file.type==="application/pdf"){
    pdf=pdf||import(new URL("js/teach/vendor/pdf.min.mjs",document.baseURI).href);
    const lib=await pdf;lib.GlobalWorkerOptions.workerSrc=new URL("js/teach/vendor/pdf.worker.min.mjs",document.baseURI).href;
    const doc=await lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
    return{count:doc.numPages,close:()=>doc.destroy(),page:async n=>{
      const page=await doc.getPage(n),one=page.getViewport({scale:1}),v=page.getViewport({scale:Math.min(4,2000/one.width)}),c=document.createElement("canvas");
      c.width=v.width;c.height=v.height;await page.render({canvasContext:c.getContext("2d"),viewport:v}).promise;return c}};
  }
  const url=URL.createObjectURL(file),img=new Image();
  try{await new Promise((yes,no)=>{img.onload=yes;img.onerror=no;img.src=url})}finally{URL.revokeObjectURL(url)}
  /* Phones refuse very large canvases. */
  const k=Math.min(1,3200/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement("canvas");
  c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
  const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
  return{count:1,close(){},page:async()=>c};
}

/* ---- the dialog ---- */
const d=$("photo"),seen=$("photoSeen"),view=$("photoView"),MIN=.06;
let source=null,page=null,at=1,box=null,working=false,run=0;
const say=(t,bad)=>{$("photoSay").textContent=t||"";$("photoSay").className=bad?"bad":""};
function step(n){
  d.classList.remove("p1","p2");d.classList.add("p"+n);$("photoTitle").textContent=n===1?"Which part?":"Check the words";
  $("photoPages").hidden=n!==1||!source||source.count<2;say("");
}
function paint(){
  if(!page)return;
  const wide=$("photoArea").clientWidth,k=Math.min(wide/page.width,Math.max(180,innerHeight*.55)/page.height),r=devicePixelRatio||1;
  view.style.width=page.width*k+"px";view.style.height=page.height*k+"px";view.width=page.width*k*r;view.height=page.height*k*r;
  const g=view.getContext("2d"),w=view.width,h=view.height;g.drawImage(page,0,0,w,h);
  const [a,b,x,y]=[box[0]*w,box[1]*h,box[2]*w,box[3]*h];
  g.fillStyle="#3d0a1399";g.beginPath();g.rect(0,0,w,h);g.rect(a,y,x-a,b-y);g.fill("evenodd");
  g.strokeStyle="#d9a441";g.lineWidth=3*r;g.strokeRect(a,b,x-a,y-b);
  g.fillStyle="#d9a441";for(const [p,q] of [[a,b],[x,b],[a,y],[x,y]]){g.beginPath();g.arc(p,q,9*r,0,7);g.fill()}
}
async function turn(n){
  const me=++run;say("Opening…");$("photoRead").disabled=true;
  const c=await source.page(n);if(me!==run)return;
  at=n;page=c;box=[.03,.03,.97,.97];$("photoPage").textContent=n+" of "+source.count;$("photoBack").disabled=n<2;$("photoNext").disabled=n>=source.count;
  $("photoRead").disabled=false;say("");paint();
}
const failed="Couldn’t open this file. Try a photo or a PDF";
async function choose(file){
  if(!file)return;
  if(source)source.close();source=page=null;view.width=view.height=0;$("photoWords").value=d.open?$("photoWords").value:"";
  step(1);$("photoRead").disabled=true;if(!d.open)d.showModal();say("Opening…");
  try{source=await open(file);step(1);await turn(1)}catch(e){say(failed,true)}
}
/* Drag a corner, a side, or the whole frame. */
let grip=null;
view.onpointerdown=e=>{
  if(!page||working)return;view.setPointerCapture(e.pointerId);
  const r=view.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height,nx=28/r.width,ny=28/r.height;
  const side=(v,a,b,n)=>Math.abs(v-a)<n&&Math.abs(v-a)<=Math.abs(v-b)?0:Math.abs(v-b)<n?1:-1;
  grip={x,y,sx:side(x,box[0],box[2],nx),sy:side(y,box[1],box[3],ny),was:box.slice()};
};
view.onpointermove=e=>{
  if(!grip)return;
  const r=view.getBoundingClientRect(),dx=(e.clientX-r.left)/r.width-grip.x,dy=(e.clientY-r.top)/r.height-grip.y,w=grip.was,to=(v,a,b)=>Math.max(a,Math.min(b,v));
  if(grip.sx<0&&grip.sy<0){const mx=to(dx,-w[0],1-w[2]),my=to(dy,-w[1],1-w[3]);box=[w[0]+mx,w[1]+my,w[2]+mx,w[3]+my]}
  else{
    if(grip.sx===0)box[0]=to(w[0]+dx,0,w[2]-MIN);if(grip.sx===1)box[2]=to(w[2]+dx,w[0]+MIN,1);
    if(grip.sy===0)box[1]=to(w[1]+dy,0,w[3]-MIN);if(grip.sy===1)box[3]=to(w[3]+dy,w[1]+MIN,1);
  }
  paint();
};
view.onpointerup=view.onpointercancel=()=>{grip=null};
$("photoRead").onclick=async()=>{
  if(!page||working)return;
  const me=++run,c=document.createElement("canvas"),w=(box[2]-box[0])*page.width,h=(box[3]-box[1])*page.height;c.width=Math.max(1,w);c.height=Math.max(1,h);
  c.getContext("2d").drawImage(page,box[0]*page.width,box[1]*page.height,w,h,0,0,c.width,c.height);
  /* A page with both scripts: the one read so far, or the one on the Text tab. */
  const had=$("photoWords").value.trim(),like=had?MeerlyPage.script(had):T.editor.where().k;
  working=true;for(const b of ["photoRead","photoBack","photoNext"])$(b).disabled=true;
  say(await T.canRead()?"Reading…":"Getting ready. The first time, it downloads about 22 MB");
  try{
    const rows=await T.online(()=>read(c,like,n=>{if(me===run)say("Reading… "+Math.round(n)+"%")}));
    if(me!==run)return;
    if(!rows)return say("");
    if(!rows.length)return say("No words found. Move the frame, or try a sharper photo",true);
    const t=$("photoWords"),more=!!t.value.trim();t.value=[t.value.trim(),rows.join("\n")].filter(Boolean).join("\n");t.lang=MeerlyPage.script(t.value)?"sa":"en";step(2);
    /* The page stays above its words, to compare. */
    if(!more)seen.replaceChildren();seen.append(c);seen.className="p2";
    t.scrollTop=more?t.scrollHeight:0;seen.scrollTop=more?c.offsetTop-seen.offsetTop:0;
  }catch(e){if(me===run)say(e.code==="model"?"This isn’t set up yet":e.message,true)}
  finally{if(me===run){working=false;$("photoRead").disabled=false;$("photoBack").disabled=at<2;$("photoNext").disabled=!source||at>=source.count}}
};
$("photoBack").onclick=()=>turn(at-1).catch(()=>say(failed,true));$("photoNext").onclick=()=>turn(at+1).catch(()=>say(failed,true));
for(const id of ["photoFile","photoMore"])$(id).onchange=e=>{const f=e.target.files[0];e.target.value="";if(id==="photoFile")T.editor.hush();choose(f)};
$("photoNo").onclick=()=>d.close();
d.onclose=()=>{run++;if(working)end();working=false;if(source)source.close();source=page=null;view.width=view.height=0;$("photoWords").value="";seen.replaceChildren()};
/* The picture moves along with the words; tap it for bigger letters. */
$("photoWords").onscroll=e=>{const t=e.target,far=t.scrollHeight-t.clientHeight;if(far>0)seen.scrollTop=t.scrollTop/far*(seen.scrollHeight-seen.clientHeight)};
seen.onclick=e=>{
  const r=seen.getBoundingClientRect(),x=e.clientX?e.clientX-r.left:0,y=e.clientX?e.clientY-r.top:0,a=(seen.scrollLeft+x)/seen.scrollWidth,b=(seen.scrollTop+y)/seen.scrollHeight;
  seen.classList.toggle("big");seen.scrollLeft=a*seen.scrollWidth-x;seen.scrollTop=b*seen.scrollHeight-y;
};
seen.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();seen.click()}};
/* With the phone's keyboard up, everything fits in what is left. */
const vv=window.visualViewport;
function fit(){const up=vv&&d.open&&vv.height<innerHeight*.8&&vv.scale<1.05;d.style.top=up?vv.offsetTop+4+"px":"";d.style.maxHeight=up?vv.height-8+"px":"";d.classList.toggle("up",!!up)}
if(vv){vv.addEventListener("resize",fit);vv.addEventListener("scroll",fit)}
$("photoUse").onclick=async()=>{
  const rows=T.rows($("photoWords").value);if(!rows.length)return say("There are no words",true);
  /* English words leave the Devanagari ones as they are. */
  const k=MeerlyPage.script(rows.join(" ")),lost=T.editor.worded(Array.from({length:T.editor.where().count},(_,i)=>i),true,k?null:0);
  if(lost&&!await T.ask({title:"Use these words?",text:"This replaces the words on "+lost+(lost===1?" line":" lines")+".",button:"Replace"}))return;
  d.close();T.editor.put(k?[rows.map(T.english).join("\n"),rows.join("\n")]:[rows.join("\n"),null]);
};
addEventListener("resize",()=>{if(d.open)paint()});
})(window.MeerlyTeach);
