/* Home, this week's practice, and publishing. */
(function(T){
const $=i=>document.getElementById(i),mk=T.mk;
let home=null,lesson=null,group=null;
const unsaved={};
const RATES=[24000,44100],ONLINE=95e6;

function show(id){["home","practice","editor"].forEach(s=>$(s).hidden=s!==id);scrollTo(0,0)}
function forward(id){show(id);history.pushState({meerly:id},"")}
/* One dialog for every question. Resolves to the text typed, true, or null. */
function ask({title,text,button,input,secret,check,work}){
  return new Promise(done=>{
    const d=$("ask"),field=$("askField"),go=$("askGo");let out=null;
    $("askTitle").textContent=title;$("askText").textContent=text||"";$("askText").hidden=!text;$("askError").textContent="";
    field.hidden=input==null;field.value=input||"";field.type=secret?"password":"text";field.autocomplete=secret?"current-password":"off";
    field.setAttribute("aria-label",title);
    go.textContent=button;go.hidden=!button;go.disabled=false;$("askNo").textContent=button?"Cancel":"Close";
    $("askForm").onsubmit=async e=>{
      e.preventDefault();if(go.disabled)return;
      const v=input==null?true:secret?field.value:field.value.trim(),bad=check&&check(v);
      if(bad){$("askError").textContent=bad;return}
      if(work){go.disabled=true;$("askError").textContent="";try{await work(v)}catch(x){go.disabled=false;$("askError").textContent=x.message;return}}
      out=v;d.close();
    };
    $("askNo").onclick=()=>d.close();
    d.onclose=()=>done(out);d.showModal();if(input!=null&&!secret)field.select();
  });
}
const signIn=()=>T.cloud.signedIn()?Promise.resolve(true):ask({title:"Passcode",button:"Open",input:"",secret:true,
  check:v=>v?"":"Type your passcode",work:v=>T.cloud.signIn(v)});
/* Run something online, asking for the passcode first, or again when it has run out. */
async function online(work){
  for(let n=0;;n++){
    if(!await signIn())return null;
    try{return await work()}catch(e){if(e.code!=="pass"||n)throw e}
  }
}
const className=code=>{const m=code.match(/^meerly-class-(.+)$/);return m?m[1]:"Private link …"+code.slice(-4)};
const lines=n=>n+(n===1?" line":" lines");
const empty=text=>mk("p","empty",text);
function row(name,note,open,label){const b=mk("button","item","",label||null,open);b.append(mk("span","",name),mk("small","",note));return b}

/* ---- home ---- */
async function paintHome(){
  let drafts=[];
  try{drafts=(await T.store.list()).sort((a,b)=>b.updated-a.updated)}catch(e){}
  $("drafts").replaceChildren(...drafts.map(x=>{
    const n=x.state?x.state.parts.reduce((s,p)=>s+p.L.length,0):0,li=mk("div","pair");
    li.append(row(x.name,x.state&&x.state.parts.length>1?x.state.parts.length+" parts":n>1?lines(n):"",()=>openDraft(x)),
      mk("button","","Delete","Delete "+x.name,async()=>{
        if(await ask({title:"Delete "+x.name+"?",text:"This removes your unfinished work and its recording from this device.",button:"Delete"})){await T.store.remove(x.id);paintHome()}}));
    return li}));
  $("draftBox").hidden=!drafts.length;
  $("locked").hidden=T.cloud.signedIn();$("classBox").hidden=$("lessonBox").hidden=!home;
  if(!home)return;
  $("classes").replaceChildren(...home.classes.map(c=>row(className(c.code),c.code in unsaved?"Not saved":
    T.checkPractice(c.assignment,home.lessons).items.map(x=>x.lessonName).join(", ")||"Nothing yet",()=>openClass(c.code))));
  $("lessons").replaceChildren(...(home.lessons.length?home.lessons.map(l=>row(l.name,l.video?"Video":lines(l.count),()=>openPublished(l))):[empty("No lessons yet")]));
}
function note(t,bad){$("note").textContent=t||"";$("note").className=bad?"bad":""}
async function loadHome(){
  note("Loading…");
  try{const h=await online(()=>T.cloud.home());if(h)home=h;note("")}catch(e){note(e.message,true)}
  await paintHome();
}
$("unlock").onclick=loadHome;$("reload").onclick=loadHome;

/* ---- this week's practice ---- */
function openClass(code,add){
  group=home.classes.find(c=>c.code===code);if(!group)return;
  $("className").textContent=className(code);
  $("box").value=code in unsaved?unsaved[code]:group.assignment.trim()?group.assignment.trimEnd()+"\n":"";
  if(add){$("box").value=($("box").value.trim()+"\n"+add).trim()+"\n";typed()}
  told("");forward("practice");size();suggest();
}
function size(){const b=$("box");b.style.height="auto";b.style.height=b.scrollHeight+2+"px"}
function told(list,good){$("told").className=good?"":"bad";$("told").replaceChildren(...[].concat(list).filter(Boolean).map(t=>mk("div","",t)))}
function typed(){unsaved[group.code]=$("box").value;told("");size();suggest()}
/* The row being typed, unless it is already a lesson or a range. */
function current(){
  const b=$("box"),a=b.value.lastIndexOf("\n",b.selectionStart-1)+1,z=(b.value+"\n").indexOf("\n",b.selectionStart),t=b.value.slice(a,z).trim();
  return{a,z,t:/^(lines?\s*)?\d[\d\s\-–—]*$/i.test(t)||home.lessons.some(l=>l.name===t)?"":t};
}
function suggest(){
  const t=current().t.toLowerCase(),match=home.lessons.filter(l=>l.name.toLowerCase().includes(t)),list=match.length?match:home.lessons;
  $("suggest").replaceChildren(...list.map(l=>row(l.name,l.video&&!l.count?"Video":lines(l.count),()=>addLesson(l),"Add "+l.name)));
}
function addLesson(l){
  const b=$("box"),c=current(),text=l.name+"\n1-"+Math.min(10,l.count||1);
  b.value=c.t?b.value.slice(0,c.a)+text+b.value.slice(c.z):(b.value.trim()+"\n"+text).trim()+"\n";
  const end=c.t?c.a+text.length:b.value.length-1,from=c.t?c.a+l.name.length+1:end-text.length+l.name.length+1;
  typed();b.focus();b.setSelectionRange(from,end);
}
$("box").oninput=typed;$("box").onclick=$("box").onkeyup=()=>suggest();
$("next").onclick=()=>{
  const r=T.checkPractice($("box").value,home.lessons);
  if(r.problems.length)return told(r.problems);
  const n=T.nextLines(r.items,home.lessons);
  $("box").value=n.items.length?window.MeerlyAssignment.serialize(n.items):"";typed();
  if(n.finished.length)told(n.finished.map(x=>x+" is at its last line"));
};
$("save").onclick=async()=>{
  const r=T.checkPractice($("box").value,home.lessons);
  if(r.problems.length)return told(r.problems);
  const code=group.code;$("save").disabled=true;told("Saving…",true);
  try{
    const c=await online(()=>T.cloud.practice({code,assignment:r.text,base:group.base,names:[...new Set(r.items.map(x=>x.lessonName))]}));
    if(!c)return told("Not saved");
    home.classes=home.classes.map(x=>x.code===code?c:x);
    group=c;delete unsaved[code];$("box").value=c.assignment;size();suggest();told("Saved",true);
  }catch(e){told(e.message)}finally{$("save").disabled=false}
};

/* ---- opening a lesson ---- */
async function decode(bytes){
  const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;let last;
  for(const rate of RATES)try{
    const b=await new O(1,1,rate).decodeAudioData(bytes.slice(0)),out=new Float32Array(b.length);
    for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<out.length;i++)out[i]+=d[i]/b.numberOfChannels}
    return{pcm:out,rate:b.sampleRate};
  }catch(e){last=e}
  throw last;
}
const extension=f=>{const m=/\.(wav|mp3|m4a|aac|ogg|flac|mp4|webm)$/i.exec(f);return m?m[1].toLowerCase():""};
function begin(x,sound){lesson=x;forward("editor");T.editor.open(x,sound.pcm,sound.rate)}
T.onSave=x=>{T.store.save(x).catch(()=>T.editor.say("This device can’t keep unfinished work. Publish before you close"))};
async function busy(work,failed){
  note("Opening…");
  try{await work();note("")}catch(e){note(e.code||e.retry?e.message:failed,true)}
}
$("file").onchange=e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  busy(async()=>{
    const bytes=await f.arrayBuffer(),sound=await decode(bytes);
    if(!sound.pcm.length)throw new Error("empty");
    const x={id:crypto.randomUUID(),name:f.name.replace(/\.[^.]+$/,"").trim()||"New lesson",ext:extension(f.name),size:bytes.byteLength,updated:Date.now()};
    try{await T.store.saveSound(x.id,bytes)}catch(err){}
    if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
    begin(x,sound);
  },"Couldn’t open this file. Try an m4a, mp3 or wav");
};
const openDraft=x=>busy(async()=>begin(x,await decode(await T.store.sound(x.id))),"This recording is no longer on this device. Add it again");
/* A published lesson opens from its full recording when that was kept,
   otherwise from its clips joined with short silences. */
async function openPublished(l){
  if(l.video)return note("Video lessons can’t be changed here yet",true);
  const draft=(await T.store.list().catch(()=>[])).find(x=>x.from===l.name);
  if(draft)return openDraft(draft);
  busy(async()=>{
    const d=await online(()=>T.cloud.lesson(l.name));if(!d)return;
    const C=window.MeerlyCaptions,words=[C.parse(d.captions),C.parse(d.devanagari)],times=d.lines.split(/\r?\n/).map(window.MeerlyTime.parseRow).filter(Boolean);
    const x={id:crypto.randomUUID(),name:l.name,from:l.name,updated:Date.now()};let sound,L,bytes;
    if(d.source&&times.length){
      bytes=await T.cloud.file(l.name,d.source);sound=await decode(bytes);
      L=times.map(t=>T.line(t.start,t.end));x.ext=extension(d.source);x.size=bytes.byteLength;x.source=d.source;x.sourceName=l.name;
    }else{
      if(!d.clips.length)throw new Error("empty");
      const clips=new Array(d.clips.length),queue=d.clips.map((f,i)=>[f,i]);
      await Promise.all([0,1,2,3].map(async()=>{while(queue.length){const [f,i]=queue.shift();clips[i]=await decode(await T.cloud.file(l.name,f))}}));
      const rate=clips[0].rate,gap=Math.round(rate*.6),pcm=new Float32Array(clips.reduce((n,c)=>n+c.pcm.length+gap,gap));let at=gap;
      L=clips.map(c=>{pcm.set(c.pcm,at);const n=T.line(at/rate,(at+c.pcm.length)/rate);at+=c.pcm.length+gap;return n});
      sound={pcm,rate};bytes=T.wav(pcm,rate,0,pcm.length/rate);x.joined=true;
    }
    let notes=[];try{notes=JSON.parse(d.notes)||[]}catch(e){}
    L.forEach((n,i)=>{n.w=[0,1].map(k=>{const c=T.chunks(notes[k]);return c.length===L.length?T.reword(c[i],words[k][i]||""):words[k][i]||""})});
    x.state={parts:[{a:0,b:sound.pcm.length/sound.rate,L,src:[null,null],moved:true}],p:0,cur:0,k:words[0].some(Boolean)?0:1};
    await T.store.saveSound(x.id,bytes).catch(()=>{});await T.store.save(x).catch(()=>{});
    begin(x,sound);
  },"Couldn’t open this lesson. Try again");
}

/* ---- write the words ---- */
$("write").hidden=!T.cloud.model;
T.writeWords=async function(){
  const bare=T.editor.bare(),{pcm,rate,quiet}=T.editor.sound(),found=[];
  if(!bare.length)return T.editor.say("Every line has words already");
  if(!await ask({title:"Write the words",button:"Write",
    text:"This makes a first draft for "+(bare.length===1?"1 line":bare.length+" lines")+" without words. Check every line. The first time, it downloads about 140 MB."}))return;
  const tell=t=>{$("busyText").textContent=t};let go=true;
  $("busyStop").onclick=()=>{go=false;tell("Stopping…")};
  try{
    if(!await online(async()=>{
      tell("Getting ready…");$("busyStop").hidden=true;$("busy").showModal();
      try{await T.write(pcm,rate,quiet,bare,(n,said)=>{
        if(said)found.push([bare[n].i,[T.english(said),said]]);
        $("busyStop").hidden=false;if(go)tell((n+1)+" of "+bare.length);return go})}
      finally{$("busy").close();$("busyStop").hidden=true}
      return true}))return;
    T.editor.draft(found);
  }catch(e){T.editor.draft(found);T.editor.say(e.code==="model"?"This isn’t set up yet":e.code||e.retry?e.message:"This device couldn’t do it. Try a computer")}
};

/* ---- publishing ---- */
T.publish=async function(){
  const r=T.editor.ready();
  if(!r.parts)return T.editor.say("Every line needs its own words first");
  if(r.lines.length>200)return T.editor.say("A lesson can have up to 200 lines");
  const x=lesson;let done=false;
  const name=await ask({title:"Publish",input:x.name,button:"Publish",
    text:(r.parts<r.of?(r.parts===1?"Part 1":"Parts 1 to "+r.parts)+" of "+r.of+", ":"")+lines(r.lines.length)+(r.notes?", "+r.notes+(r.notes===1?" note":" notes")+" left":""),check:T.nameProblem});
  if(!name)return;
  const tell=t=>{$("busyText").textContent=t};
  try{
    const h=await online(()=>T.cloud.home());if(!h)return;home=h;
    const same=home.lessons.find(l=>l.name.toLowerCase()===name.toLowerCase());
    if(same&&same.name!==name)return T.editor.say("There is already a lesson called "+same.name);
    if(same&&x.from!==name&&!await ask({title:"Replace "+name+"?",text:"Students will get this one instead. The old one is kept in your storage.",button:"Replace"}))return;
    tell("Publishing…");$("busy").showModal();
    await online(async()=>{
      let source="";
      if(!x.joined&&x.ext&&x.size<=ONLINE){
        if(!x.source)x.source=x.id.slice(0,8)+"-recording."+x.ext;
        source=x.source;
        if(x.sourceName!==name){
          const bytes=await T.store.sound(x.id).catch(()=>null);
          if(bytes){await T.cloud.recording(name,source,bytes);x.sourceName=name}else source="";
        }
      }
      const {pcm,rate}=T.editor.sound(),texts=T.texts(r.lines,source);
      const files=r.lines.map((l,i)=>[String(i+1).padStart(3,"0")+".wav",()=>T.wav(pcm,rate,l.s,l.e)])
        .concat(Object.keys(texts).map(f=>[f,()=>texts[f]]),[["notes.json",()=>JSON.stringify(r.docs)]]);
      await T.cloud.publish(crypto.randomUUID(),name,r.lines.length,files,!!same,(n,of)=>tell("Saving "+n+" of "+of));
      done=!!(source||x.joined)&&r.parts===r.of;
    });
    x.name=x.from=name;$("name").textContent=name;
  }catch(e){$("busy").close();return T.editor.say(e.message)}
  $("busy").close();
  T.editor.close();lesson=null;
  /* Nothing left to finish here, and it can be opened again from the list. */
  if(done)await T.store.remove(x.id).catch(()=>{});else await T.store.save(x).catch(()=>{});
  history.back();await loadHome();
  if(home.classes.length)offer(name,r.lines.length);
};
function offer(name,count){
  $("offerTitle").textContent=name+" is published";
  $("offerList").replaceChildren(...home.classes.map(c=>mk("button","",className(c.code),"",()=>{$("offer").close();
    openClass(c.code,T.checkPractice(c.assignment,home.lessons).items.some(x=>x.lessonName===name)?"":name+"\n1-"+Math.min(10,count))})));
  $("offer").showModal();
}
$("offerNo").onclick=()=>$("offer").close();
$("busy").oncancel=e=>e.preventDefault();

document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>history.back());
addEventListener("popstate",()=>{
  if(!$("editor").hidden&&lesson){T.editor.close();lesson=null}
  show("home");paintHome();
});
addEventListener("beforeunload",e=>{if($("busy").open||Object.keys(unsaved).length)e.preventDefault()});
history.replaceState(null,"");show("home");
if(T.cloud.signedIn())loadHome();else paintHome();
})(window.MeerlyTeach);
