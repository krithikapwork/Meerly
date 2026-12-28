/* Live, Preview and Edit. Live and Preview are the student app itself, in a
   frame (preview.html). Edit saves to the preview; publishing is in Preview. */
(function(T){
const $=i=>document.getElementById(i),mk=T.mk;
let home=null,lesson=null,group=null,view="live";
const unsaved={};
const RATES=[24000,44100],ONLINE=MeerlyRules.MAX_RECORDING;

function show(id){["home","editor"].forEach(s=>$(s).hidden=s!==id);scrollTo(0,0)}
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
const signIn=()=>T.cloud.signedIn()?Promise.resolve(true):ask({title:"Enter your passcode",button:"Sign in",input:"",secret:true,
  check:v=>v?"":"Type your passcode",work:v=>T.cloud.signIn(v)});
/* Run something online, asking for the passcode first, or again when it has run out. */
async function online(work){
  for(let n=0;;n++){
    if(!await signIn())return null;
    try{return await work()}catch(e){if(e.code!=="pass"||n)throw e}
  }
}
T.ask=ask;T.online=online;
const className=code=>{const m=code.match(/^meerly-class-(.+)$/);return m?m[1]:"Private link …"+code.slice(-4)};
const lines=n=>n+(n===1?" line":" lines");
const empty=text=>mk("p","empty",text);
function row(name,note,open,label){const b=mk("button","item","",label||null,open);b.append(mk("span","",name),mk("small","",note));return b}

/* A drawn icon as a button. */
function icon(kind,label,act){const b=mk("button","ic","",label,act);b.title=label;b.innerHTML=MeerlyUI.icon(kind,22);return b}
const tag=t=>mk("span","tag",t);

/* ---- the three views ---- */
const KIND={live:"Live view",preview:"Preview of proposed changes",edit:"Edit"};
const find=n=>home.lessons.find(l=>l.name===n);
const isLive=n=>{const l=find(n);return!!l&&l.live};
const inPractice=c=>T.checkPractice(c.next.assignment,home.lessons).items.map(x=>x.lessonName);
function note(t,bad){$("note").textContent=t||"";$("note").className=bad?"bad":""}
function show3(v){
  view=v;const open=!!home;
  $("home").dataset.view=open?v:"";$("kind").textContent=open?KIND[v]:"";
  $("className").textContent=open&&group?className(group.code):"Meerly Teacher";
  $("locked").hidden=open;$("views").hidden=!open;$("edit").hidden=!open||v!=="edit";
  document.querySelectorAll("[data-view]").forEach(b=>b.tagName==="BUTTON"&&(b.dataset.view===v?b.setAttribute("aria-current","true"):b.removeAttribute("aria-current")));
  const s=$("group");s.hidden=!open||home.classes.length<2&&!T.cloud.owner();
  if(open)s.replaceChildren(...(group?[]:[new Option("Class","")]),...home.classes.map(c=>{const o=mk("option","",className(c.code));o.value=c.code;o.selected=c===group;return o}),...(T.cloud.owner()?[new Option("+ New class","+"),...(group?[new Option("Delete this class","-")]:[])]:[]));
  /* A new frame each time: always the latest, and leaving it stops the sound. */
  const look=open&&v!=="edit"&&group;$("student").hidden=!look;$("student").replaceChildren();
  if(look){const f=document.createElement("iframe");f.name=v;f.title=KIND[v];f.allow="autoplay";f.src="preview.html?class="+encodeURIComponent(group.code.replace(/^meerly-class-/,""));$("student").append(f)}
  const n=open?waiting().length:0;$("bar").hidden=!open||v!=="preview";
  $("changes").textContent=n?n+(n===1?" change":" changes"):"No changes";$("changes").disabled=!n;
  if(open&&!group)note("No classes yet");
  if(open&&v==="edit")paintEdit();
}
$("views").onclick=e=>{const v=e.target.dataset.view;if(v){note("");show3(v)}};
$("group").onchange=()=>{if($("group").value==="+")return newClass();if($("group").value==="-")return dropClass();group=home.classes.find(c=>c.code===$("group").value);note("");told();show3(view)};
function take(h){home=h;home.tags=h.tags||{};group=home.classes.find(c=>group&&c.code===group.code)||home.classes[0]||null}
function took(c){home.classes=home.classes.map(x=>x.code===c.code?c:x);if(group.code===c.code)group=c}
async function loadHome(){
  note("Loading…");
  try{const h=await online(()=>T.cloud.home());if(h)take(h);note("")}catch(e){note(e.message,true)}
  show3(view);
}
async function dropClass(){
  const c=group,name=className(c.code);$("group").value=c.code;
  if(!await ask({title:"Delete "+name+"?",text:"Students can’t open this class any more, right away. Its folders and practice are deleted. The lessons are kept. Type "+name+" to delete it.",input:"",button:"Delete",
    check:v=>T.className(v)===T.className(name)?"":"Type "+name,work:async()=>{if(!await online(()=>T.cloud.dropClass(c.code)))throw new Error("Not deleted")}}))return;
  delete unsaved[c.code];told();await loadHome();note(name+" is deleted");
}
async function newClass(){
  $("group").value=group?group.code:"";
  const v=await ask({title:"New class",text:"Students type this name to join, such as nj-gk-level1.",input:"",button:"Create",check:v=>T.classProblem(T.className(v)),
    work:async v=>{const c=await online(()=>T.cloud.newClass(T.className(v)));if(!c)throw new Error("Not created");
      home.classes=[...home.classes,c].sort((a,b)=>a.code.localeCompare(b.code));group=c}});
  if(v){told();show3("edit");note(className(group.code)+" is ready. Add lessons to it");scrollTo(0,0)}
}
$("signOut").onclick=()=>{T.cloud.signOut();home=group=null;note("");show3("live")};
$("locked").onsubmit=async e=>{
  e.preventDefault();const say=t=>{$("codeError").textContent=t},v=$("code").value;
  if(!v)return say("Type your passcode");
  say("");$("unlock").disabled=true;
  try{await T.cloud.signIn(v);$("code").value="";await loadHome()}catch(x){say(x.message)}finally{$("unlock").disabled=false}
};

/* ---- edit: this week's practice ---- */
function size(){for(const b of [$("box"),$("message")]){b.style.height="auto";b.style.height=b.scrollHeight+2+"px"}}
function told(errors,warnings,good){
  $("told").replaceChildren(...[[errors,"bad"],[warnings,"warn"],[good,"good"]].filter(([l])=>l&&l.length).map(([l,c])=>{const d=mk("div",c);d.append(...l.map(t=>mk("p","",t)));return d}));
}
function paintEdit(){
  const u=group&&unsaved[group.code];
  $("box").disabled=$("message").disabled=$("save").disabled=!group;
  if(group){
    $("box").value=u?u.box:T.showPractice(group.next.assignment,home.lessons);
    $("message").value=u?u.message:group.next.note;
  }
  $("boxTag").hidden=$("revert").hidden=!group||!group.practice;
  size();paintLessons();paintDrafts();
}
$("box").oninput=$("message").oninput=()=>{unsaved[group.code]={box:$("box").value,message:$("message").value};told();size()};
$("save").onclick=async()=>{
  const r=T.checkPractice($("box").value,home.lessons),c=group;
  if(r.errors.length)return told(r.errors);
  $("save").disabled=true;told(null,null,["Saving…"]);
  try{
    const got=await online(()=>T.cloud.practice({code:c.code,assignment:r.text,note:$("message").value.trim(),base:c.base.practice}));
    if(!got)return told(["Not saved"]);
    delete unsaved[c.code];took(got);
    if(group===got){show3("edit");told(null,r.warnings,[got.practice?"Saved. See it in Preview":"Saved. Same as live"])}
  }catch(e){told([e.message])}finally{$("save").disabled=false}
};
const undoPractice=c=>back({title:"Revert to live?",text:"This week’s practice and its note go back to what students have now.",x:{what:"practice",code:c.code,at:c.practice.at},then:()=>{delete unsaved[c.code];told()}});
$("revert").onclick=()=>undoPractice(group);
/* Take one change out of the preview. */
async function back({title,text,button="Revert",x,then}){
  if(!await ask({title,text,button,work:async()=>{if(!await online(()=>T.cloud.discard(x)))throw new Error("Not done")}}))return false;
  if(then)await then();await loadHome();return true;
}

/* ---- edit: this class's lessons, in folders ---- */
const isFolder=T.isFolder,opened=new Set(),keyOf=f=>group.code+f;
function adder(folder){
  const b=mk("button","plus","+ Add lesson",folder?"Add lesson to "+T.folderName(folder):"Add lesson",()=>addLesson(folder));
  if(folder)b.classList.add("in");else b.id="plus";return b}
function folderRow(r,shut,n){
  const name=T.folderName(r),d=mk("div","lesson folder"),h=icon("dots","Move folder "+name),b=mk("button","nm",(shut?"▸ ":"▾ ")+name,null,()=>{shut?opened.add(keyOf(r)):opened.delete(keyOf(r));paintLessons()});
  h.classList.add("dots");d.dataset.n=r;b.setAttribute("aria-expanded",!shut);b.append(mk("small","","\u00a0\u00a0"+n));
  d.append(h,b,icon("edit","Rename folder "+name,()=>nameFolder(r)),icon("trash","Delete folder "+name,()=>dropFolder(r)));drag(d,h);return d}
function lessonRow(n){
  const l=find(n),d=mk("div","lesson"),words=mk("div","nm"),t=home.tags[n]||[];d.dataset.n=n;
  if(group){const h=icon("dots","Move "+n);h.classList.add("dots");d.append(h);drag(d,h)}
  words.append(mk("div","",n));
  if(l&&T.cloud.owner())words.append(mk("button","link tags",t.join(", ")||"Add tags","Tags for "+n,()=>tagLesson(n)));else if(t.length)words.append(mk("small","",t.join(", ")));
  if(l&&l.whole)words.append(mk("small","todo","Not split yet"));
  else if(l&&!l.video&&l.count)words.append(mk("button","link tags sees","Students see "+T.rangeText(l.from,l.count,l.total),"Lines of "+n+" that students see",()=>showLines(l)));
  d.append(words);
  if(l&&!l.live)d.append(tag("New"));else if(l&&l.change)d.append(tag("Changed"));
  if(l)d.append(icon("edit","Edit "+n,()=>openPublished(l)));
  if(group)d.append(icon("trash","Delete "+n,()=>trash(n)));
  return d}
/* Which lines students see: asked here and in Lines. Resolves to [first, last], or null. */
T.askLines=async(name,{a,b,total})=>{
  const v=await ask({title:"Students see",text:name+" has "+lines(total)+". Type the lines, such as 1-"+Math.max(1,Math.ceil(total/2))+", or all.",input:a===1&&b===total?"all":a===b?""+a:a+"-"+b,button:"Save",
    check:v=>T.readRange(v,total)?"":"Type lines from 1 to "+total+", such as 1-"+total});
  const r=v&&T.readRange(v,total);return r&&(r[0]!==a||r[1]!==b)?r:null;
};
/* The new clips are cut from the full recording, so the lesson is opened and saved. */
async function showLines(l){
  const draft=(await T.store.list().catch(()=>[])).find(x=>x.from===l.name&&x.state);let r={a:l.from,b:l.count,total:l.total};
  if(!draft)try{note("Opening…");const d=await online(()=>T.cloud.lesson(l.name));note("");if(!d)return;
    let more=[];try{more=JSON.parse(d.notes)[3]||[]}catch(e){}r.total=d.clips.length+(d.source?more.length:0)}catch(e){return note(e.message,true)}
  else r.total=draft.state.parts.reduce((n,p)=>n+p.L.length,0);
  r.b=Math.min(r.b,r.total);const v=await T.askLines(l.name,r);if(!v)return;
  await openPublished(l);if(!lesson||lesson.from!==l.name)return;
  T.editor.show(...v);
  if(draft)return T.editor.say("You have unfinished work here. Tap Save when it is ready");
  await $("go").onclick();
}
function paintLessons(){
  const all=group?group.next.rows:home.lessons.map(l=>l.name),first=all.findIndex(isFolder),out=[];let folder="",shut=false;
  const end=()=>{if(folder?!shut:first)out.push(adder(folder))}; // none on top when every lesson is in a folder
  all.forEach((r,i)=>{
    if(isFolder(r)){end();folder=r;shut=!opened.has(keyOf(r));const n=all.slice(i+1).findIndex(isFolder);out.push(folderRow(r,shut,n<0?all.length-i-1:n))}
    else{const d=lessonRow(r);d.hidden=shut;if(folder)d.classList.add("in");out.push(d)}});
  end();if(!all.length)out.unshift(empty("No lessons yet"));
  $("lessons").replaceChildren(...out);$("newFolder").hidden=!group;
  $("listTag").hidden=$("revertList").hidden=!(group&&listChange(group));
}
async function setList(rows){
  const c=group;note("Saving…");
  try{const got=await online(()=>T.cloud.list({code:c.code,rows,base:c.base.list}));if(got){took(got);note("Saved. See it in Preview")}else note("Not saved",true)}
  catch(e){note(e.message,true)}
  show3(view);
}
async function nameFolder(old){
  const name=await ask({title:old?"Rename folder":"New folder",input:old?T.folderName(old):"",button:"Save",
    check:v=>!v?"Give the folder a name":v[0]==="#"?"Don’t start the name with #":v.length>40?"Use a shorter name":group.next.rows.some(r=>r!==old&&r.toLowerCase()==="# "+v.toLowerCase())?"There is already a folder with this name":""});
  if(!name||"# "+name===old)return;
  const r="# "+name;if(!old||opened.has(keyOf(old)))opened.add(keyOf(r));
  setList(old?group.next.rows.map(x=>x===old?r:x):[...group.next.rows,r]);
}
$("newFolder").onclick=()=>nameFolder();
async function dropFolder(r){
  const rows=group.next.rows,i=rows.indexOf(r),n=rows.slice(i+1).findIndex(isFolder),mine=rows.slice(i+1,n<0?undefined:i+1+n);
  if(mine.length&&!await ask({title:"Delete folder "+T.folderName(r)+"?",text:"Its lessons stay in the class, above the folders.",button:"Delete"}))return;
  setList(T.placeIn(rows.filter(x=>x!==r&&!mine.includes(x)),"",mine));
}
async function trash(n){
  if(inPractice(group).includes(n))return ask({title:n+" is in this week’s practice",text:"Take it out there first, then remove it."});
  const l=find(n);
  if(l&&!l.live&&!home.classes.some(c=>c!==group&&c.next.lessons.includes(n)))return undoLesson(l);
  if(await ask({title:"Remove "+n+" from this class?",text:"The lesson itself is kept, and you can add it again. Students keep it until you publish.",button:"Remove"}))setList(group.next.rows.filter(x=>x!==n));
}
const undoList=c=>back({title:"Revert list to live?",text:"Folders, their order and the lessons in them return to what students have now.",x:{what:"list",code:c.code,at:c.list.at},
  /* New lessons are not part of this: they stay in the class. */
  then:async()=>{const fresh=c.next.lessons.filter(n=>!isLive(n));if(!fresh.length)return;
    take(await T.cloud.home());const now=home.classes.find(x=>x.code===c.code);await T.cloud.list({code:c.code,base:now.base.list,rows:T.placeIn(now.rows,"",fresh)})}});
$("revertList").onclick=()=>undoList(group);

/* ---- add lessons to a folder: these are shared, so nothing is copied ---- */
let into="",picked=new Set();
function addLesson(folder){came=null;into=folder;picked=new Set();$("find").value="";$("addTitle").textContent=folder?"Add to "+T.folderName(folder):"Add lesson";paintFound();$("add").showModal()}
function paintFound(){
  const text=$("find").value.trim(),name=group?className(group.code):"",free=home.lessons.filter(l=>!group||!group.next.lessons.includes(l.name));
  const meant=free.filter(l=>(home.tags[l.name]||[]).some(t=>T.tagFits(t,name))),list=text?T.findLessons(text,home.lessons,home.tags):meant.length?meant:free;
  $("foundSay").textContent=!list.length?text?"No lesson found":"":text?"":meant.length?"Tagged for "+name:"All other lessons";
  $("found").replaceChildren(...list.slice(0,30).map(l=>{
    const d=mk("div","lesson"),w=mk("label","nm"),c=document.createElement("input"),here=!free.includes(l);c.type="checkbox";c.checked=here||picked.has(l.name);c.disabled=here;
    c.onchange=()=>{c.checked?picked.add(l.name):picked.delete(l.name);count()};
    const t=mk("span","",l.name);t.append(mk("small","",[(home.tags[l.name]||[]).join(", "),here?"already in this class":""].filter(Boolean).join(" · ")));w.append(c,t);d.append(w);
    if(T.cloud.owner())d.append(icon("tag","Tags for "+l.name,()=>tagLesson(l.name)));return d}),
    ...(list.length>30?[mk("p","empty",list.length-30+" more. Type part of the name")]:[]));
  count();
}
function count(){$("addGo").disabled=!picked.size;$("addGo").textContent=picked.size?"Add "+picked.size:"Add"}
$("find").oninput=paintFound;$("addNo").onclick=()=>$("add").close();
$("addForm").onsubmit=e=>{e.preventDefault();if(!picked.size)return;$("add").close();if(into)opened.add(keyOf(into));setList(T.placeIn(group.next.rows,into,[...picked]))};

/* ---- tags: only the organizer changes them, only teachers see them ---- */
function tagLesson(n){
  const mine=new Set(home.tags[n]||[]),known=new Set(Object.values(home.tags).flat()),names=home.classes.map(c=>className(c.code)).filter(x=>!/^Private/.test(x)&&![...known].some(t=>T.tagFits(t,x)));
  const paint=()=>$("tagList").replaceChildren(...[...known,...names].sort((a,b)=>a.localeCompare(b)).map(t=>{const b=mk("button","",t,null,()=>{mine.has(t)?mine.delete(t):mine.add(t);paint()});b.type="button";b.setAttribute("aria-pressed",mine.has(t));return b}));
  $("tagTitle").textContent="Tags for "+n;$("tagNew").value="";$("tagError").textContent="";$("tagGo").disabled=false;paint();
  $("tagForm").onsubmit=async e=>{
    e.preventDefault();const more=$("tagNew").value.trim();if(more)mine.add([...known,...names].find(t=>t.toLowerCase()===more.toLowerCase())||more);
    $("tagGo").disabled=true;
    try{const t=await online(()=>T.cloud.tags({name:n,tags:[...mine]}));if(!t)throw new Error("Not saved");home.tags=t;$("tagBox").close();if(view==="edit")paintLessons();if($("add").open)paintFound()}
    catch(x){$("tagError").textContent=x.message;$("tagGo").disabled=false}
  };
  $("tagBox").showModal();
}
$("tagNo").onclick=()=>$("tagBox").close();
/* A lesson with a change, or a new one. Unfinished work on it goes too. */
const undoLesson=l=>back({...(l.live?{title:"Revert to live?",text:l.name+" goes back to what students have now."}:{title:"Delete "+l.name+"?",text:"Students never had this lesson. It can’t be brought back.",button:"Delete"}),
  x:{what:"lesson",name:l.name,at:l.change.at},then:async()=>{for(const x of await T.store.list().catch(()=>[]))if(x.from===l.name)await T.store.remove(x.id).catch(()=>{})}});

/* The other rows move around the one being dragged. Arrow keys do the same.
   A folder moves among folders, with its lessons folded away meanwhile. */
function drag(row,h){
  const box=$("lessons"),head=isFolder(row.dataset.n),names=()=>[...box.children].map(x=>x.dataset.n).filter(Boolean);
  const next=way=>{let x=row;do x=x[way];while(x&&(x.hidden||head&&!(x.dataset.n&&isFolder(x.dataset.n))));return x},mid=x=>x.getBoundingClientRect().top+x.offsetHeight/2;
  const done=()=>{
    box.classList.remove("sorting");const rows=head?T.orderFolders(group.next.rows,names().filter(isFolder)):names();
    if(rows.join("\n")===group.next.rows.join("\n"))return head?undefined:paintLessons();
    if(!head){const f=rows.slice(0,rows.indexOf(row.dataset.n)).filter(isFolder).pop();if(f)opened.add(keyOf(f))}
    return setList(rows)};
  h.onpointerdown=e=>{
    if(e.button)return;e.preventDefault();h.focus();row.classList.add("drag");if(head)box.classList.add("sorting");
    let y=e.clientY;const off=head?y-mid(row):0;
    const place=()=>{for(;;){const p=next("previousElementSibling"),q=next("nextElementSibling");
      if(p&&y-off<mid(p))p.before(row);else if(q&&y-off>mid(q))q.after(row);else break}};
    const t=setInterval(()=>{const d=y<90?-8:y>innerHeight-60?8:0;if(d){scrollBy(0,d);place()}},16);
    const move=e=>{y=e.clientY;place()},end=()=>{clearInterval(t);removeEventListener("pointermove",move);removeEventListener("pointerup",end);removeEventListener("pointercancel",end);row.classList.remove("drag");done()};
    addEventListener("pointermove",move);addEventListener("pointerup",end);addEventListener("pointercancel",end);
  };
  h.onkeydown=async e=>{
    const up=e.key==="ArrowUp",x=next(up?"previousElementSibling":"nextElementSibling");
    if(!up&&e.key!=="ArrowDown")return;e.preventDefault();if(!x)return;
    up?x.before(row):x.after(row);await done();
    const now=[...box.children].find(r=>r.dataset.n===row.dataset.n);if(now)now.querySelector(".dots").focus();
  };
}
async function paintDrafts(){
  let drafts=[];
  try{drafts=(await T.store.list()).sort((a,b)=>b.updated-a.updated)}catch(e){}
  $("drafts").replaceChildren(...drafts.map(x=>{
    const n=x.state?x.state.parts.reduce((s,p)=>s+p.L.length,0):0,li=mk("div","lesson");
    li.append(mk("span","nm",x.name),mk("small","",x.state&&x.state.parts.length>1?x.state.parts.length+" parts":n>1?lines(n):""),icon("edit","Continue "+x.name,()=>openDraft(x)),
      icon("trash","Delete unfinished "+x.name,async()=>{
        if(await ask({title:"Delete "+x.name+"?",text:"This removes your unfinished work and its recording from this device.",button:"Delete"})){await T.store.remove(x.id);paintDrafts()}}));
    return li}));
  $("draftBox").hidden=!drafts.length;
}

/* ---- preview: what is waiting ---- */
/* New lessons join a class when they are published, so they are not a change to its list. */
function listChange(c){
  if(!c.list)return null;
  const next=c.next.rows.filter(r=>isFolder(r)||isLive(r));
  return next.join("\n")===c.rows.join("\n")?null:{gone:c.rows.filter(n=>!next.includes(n)),came:next.filter(n=>!c.rows.includes(n)),next};
}
const listRows=(c,d)=>rowsOf(c.rows,d.next).filter(([m,n])=>m!=="gone"||d.gone.includes(n)).map(([m,n])=>{
  const f=isFolder(n),here=f?mk("b","",T.folderName(n)):n;
  return m==="gone"?[m,here,f?"Folder deleted":"Removed"]:m==="new"?d.came.includes(n)?[m,here,f?"New folder":"Added"]:["moved",here,"Moved"]:[m,here]});
/* The practice and its note as rows, to set live and new side by side. */
const said=(r,message)=>[...r.items.map(x=>x.lessonName+", "+(x.whole?"whole recording":x.start===x.end?"line "+x.start:"lines "+x.start+"-"+x.end)),...(message?["Note: "+message]:[])];
const rowsOf=(a,b)=>T.diff(a,b).map(([m,i,j])=>[m,m==="gone"?a[i]:b[j]]);
const SIGN={gone:"−",new:"+",moved:"↕",same:""},SAY={gone:"Removed",new:"Added",moved:"Moved",same:""};
function diffRow([m,text,why]){
  const d=mk("div","d "+m),s=mk("span","sign",SIGN[m]);if(SAY[m])s.setAttribute("aria-label",SAY[m]);
  const t=mk("span","");t.append(...[].concat(text));d.append(s,t);if(why)d.append(mk("small","",why));return d}
/* Live on the left, new on the right. Lines that are the same are folded away,
   apart from one on each side of a change. */
function sideTable(rows,go){
  const d=mk("div","side"),near=rows.map((r,n)=>[n-1,n,n+1].some(k=>rows[k]&&!rows[k].same));let folded=0;
  const head=t=>d.append(mk("b","",t));head("Live");head("New");
  const cell=(n,words,cls)=>{const link=cls==="now"&&words,c=link?mk("button",cls,null,"Edit line "+(n+1)+": "+words.map(w=>w[0]).join(" "),()=>go(n)):mk("div",words?cls:"none"),t=mk("span","");
    if(words)words.forEach(([w,m],k)=>{if(k)t.append(" ");t.append(m?mk("mark",m,w):w)});c.append(mk("i","",words?n+1:""),t);return c};
  const fold=()=>{if(folded)d.append(mk("div","fold",folded+(folded===1?" same line":" same lines")));folded=0};
  rows.forEach((r,n)=>{if(!near[n]){folded++;return}fold();d.append(cell(r.i,r.a,r.same?"":"was"),cell(r.j,r.b,r.same?"":"now"))});
  fold();return d;
}
const HUSH=URL.createObjectURL(new Blob([T.wav(new Float32Array(240),24000,0,.01)],{type:"audio/wav"})),player=new Audio();let hearing=null;
function hear(b,label,v){
  const stop=()=>{if(hearing){hearing.textContent=hearing.dataset.label;hearing=null}player.pause()};
  const same=hearing===b;stop();if(same)return;
  hearing=b;b.dataset.label=label;b.textContent="Stop";
  /* Phones only allow sound that starts with the tap, before the clip is here. */
  player.src=HUSH;player.play().catch(()=>{});
  v.bytes().then(async bytes=>{if(hearing!==b)return;const url=URL.createObjectURL(new Blob([bytes],{type:"audio/wav"}));
    player.onended=()=>{URL.revokeObjectURL(url);if(hearing===b)stop()};player.src=url;await player.play()}).catch(e=>{if(hearing===b){stop();b.textContent="Couldn’t play"}});
}
/* The words side by side at once, then the sounds when they are compared.
   Kept, so opening Changes again is quick. */
const compared=new Map();
async function lessonDiff(l,box){
  if(l.whole)return;const first=!l.live||l.liveWhole;
  const id=l.name+"\n"+l.change.at,status=mk("p","empty","Comparing…"),here=()=>box.isConnected&&$("changeBox").open;box.replaceChildren(status);let drawn=false;
  const draw=texts=>{if(!drawn)box.replaceChildren(...texts.map(t=>sideTable(t,n=>visit(l,n))),status);drawn=true};
  try{
    if(!compared.has(id)){
      const r=await T.compare(l.name,home.classes,first,decode,(n,of,texts)=>{if(!here())return false;draw(texts);status.textContent="Comparing the sound, "+n+" of "+of});
      if(!here())return;
      compared.set(id,r);
    }
    const r=compared.get(id);
    if(!r)return status.textContent="This lesson isn’t in a class, so it can’t be compared";
    draw(r.texts);
    if(!r.sounds.length)return status.textContent=r.texts.length?"The sound is the same":l.live&&l.from!==l.liveFrom?"Only which lines students see":"Nothing changes for students";
    status.remove();if(!first)box.append(mk("h4","","Sound"));
    /* One line is enough to hear a new volume. */
    const even=r.sounds.filter(x=>x.volume);if(even.length)box.append(mk("p","","Only the volume changed on "+lines(even.length)));
    box.append(...r.sounds.filter(x=>!x.volume||x===even[0]).map(x=>{
      const d=mk("div","heard"),v=x.now||x.old,n=x.now?x.to:x.from,t=x.now?mk("button","link",null,"Edit line "+n,()=>visit(l,n-1)):mk("span","");
      t.append(mk("b","",n+(first||x.old&&x.now?"":x.now?" added":" removed")+(x.again?", recorded again":"")+" "),v.w[0]||v.w[1]);d.append(t);
      const button=(label,v)=>{const b=mk("button","",label,label+", line "+n,()=>hear(b,label,v));d.append(b)};
      if(x.old)button("Play old",x.old);if(x.now)button(first?"Play":"Play new",x.now);return d}));
  }catch(e){status.textContent=e.message;status.className="bad";box.append(status)}
}
/* Lines that students are asked to practise now must stay until that has changed. */
function shrinks(l){
  const c=l.live&&home.classes.find(c=>T.checkPractice(c.assignment,home.lessons.map(x=>x===l?{...l,count:l.liveCount}:x)).items.some(x=>x.lessonName===l.name&&(x.end>l.count&&x.end<=l.liveCount||x.start<l.from&&x.start>=l.liveFrom)));
  return!c?"":c.practice?"Publish this week’s practice first":"This week’s practice uses a line that is gone. Change it first";
}
function waiting(){
  const many=home.classes.length>1,out=[],of=c=>many?className(c.code)+": ":"";
  for(const l of home.lessons)if(l.change)out.push({title:l.name,tag:l.live?"Changed":"New",text:[l.whole?"Whole recording, not split yet":l.liveWhole?lines(l.count)+". Live now: the whole recording":l.from>1||l.total>l.count||l.live&&(l.liveFrom>1||l.liveTotal>l.liveCount)?"Students see "+T.rangeText(l.from,l.count,l.total)+(l.live?". Live now: "+T.rangeText(l.liveFrom,l.liveCount,l.liveTotal):""):lines(l.count)],lesson:l,wait:shrinks(l),undo:()=>undoLesson(l),x:{what:"lesson",name:l.name,at:l.change.at}});
  for(const c of home.classes){
    if(c.practice){
      const r=T.checkPractice(c.next.assignment,home.lessons),first=r.items.filter(x=>{const l=find(x.lessonName);return!isLive(x.lessonName)||l.change&&x.end>l.liveCount&&x.end<=l.count}).map(x=>x.lessonName).filter((n,i,a)=>a.indexOf(n)===i);
      out.push({title:of(c)+"This week’s practice",text:[],rows:rowsOf(said(T.checkPractice(c.assignment,home.lessons),c.note),said(r,c.next.note)),
        warn:[...r.errors,...r.warnings],wait:first.length?"Publish "+first.join(" and ")+" first":"",undo:()=>undoPractice(c),x:{what:"practice",code:c.code,at:c.practice.at}});
    }
    const d=listChange(c);
    if(d)out.push({title:of(c)+"Lesson list",text:[],rows:listRows(c,d),
      wait:T.checkPractice(c.assignment,home.lessons).items.some(x=>d.gone.includes(x.lessonName))?"Publish this week’s practice first":"",undo:()=>undoList(c),x:{what:"list",code:c.code,at:c.list.at}});
  }
  return out;
}
/* From a change to the place where it was made. */
let came=null;
function visit(l,line){came=l?$("changeBox").scrollTop:null;$("changeBox").close();if(l)return openPublished(l,line);show3("edit");scrollTo(0,0)}
/* And back to the same spot in Changes. */
async function resume(){
  const y=came;came=null;if(y==null||!$("editor").hidden||!waiting().length)return;
  $("changeNote").textContent="";$("changeBox").showModal();const all=paintChanges();$("changeBox").scrollTop=y;await all;$("changeBox").scrollTop=y;
}
async function paintChanges(){
  const all=waiting(),queue=[];
  $("changeList").replaceChildren(...(all.length?all.map(w=>{
    const d=mk("section","change"),top=mk("div","top");const h=mk("h3","");h.append(mk("button","link",w.title,"Edit "+w.title,()=>visit(w.lesson)));top.append(h);if(w.tag)top.append(tag(w.tag));
    d.append(top,...w.text.map(t=>mk("p","",t)));
    if(w.rows)d.append(...(w.rows.length?w.rows.map(diffRow):[mk("p","empty","No practice")]));
    if(w.lesson){const b=mk("div","lines");d.append(b);queue.push([w.lesson,b])}if(w.warn&&w.warn.length){const b=mk("div","warn");b.append(...w.warn.map(t=>mk("p","",t)));d.append(b)}
    if(w.wait)d.append(mk("p","wait",w.wait));
    const row=mk("div","row"),name=w.lesson&&!w.lesson.live?"Delete":"Revert to live";
    row.append(mk("button","",name,name+": "+w.title,async()=>{if(await w.undo())paintChanges()}));
    if(!w.wait&&T.cloud.owner())row.append(mk("button","main","Publish","Publish "+w.title,()=>publish(w)));
    d.append(row);
    return d}):[empty("No changes")]));
  for(const [l,b] of queue)if(b.isConnected)await lessonDiff(l,b);
}
$("changes").onclick=()=>{came=null;$("changeNote").textContent="";$("changeBox").showModal();paintChanges()};
$("changeNo").onclick=()=>$("changeBox").close();
$("changeBox").onclose=()=>{player.pause();hearing=null};
async function publish(w){
  const say=(t,bad)=>{$("changeNote").textContent=t;$("changeNote").className=bad?"bad":""};
  $("changeList").querySelectorAll("button").forEach(b=>b.disabled=true);$("changeNo").disabled=true;say("Publishing "+w.title+"…");
  let failed="";
  try{if(!await online(async()=>{await T.cloud.publish(w.x);return true}))failed="Not published"}catch(e){failed=e.message}
  try{const h=await online(()=>T.cloud.home());if(h)take(h)}catch(e){}
  $("changeNo").disabled=false;show3("preview");paintChanges();say(failed||w.title+" is live",!!failed);
}

/* ---- opening a lesson ---- */
async function decode(bytes,like){
  const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;let last;
  for(const rate of like?[like,...RATES]:RATES)try{
    const b=await new O(1,1,rate).decodeAudioData(bytes.slice(0)),out=new Float32Array(b.length);
    for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<out.length;i++)out[i]+=d[i]/b.numberOfChannels}
    return{pcm:out,rate:b.sampleRate};
  }catch(e){last=e}
  throw last;
}
const extension=f=>{const m=/\.(wav|mp3|m4a|aac|ogg|flac|mp4|webm)$/i.exec(f);return m?m[1].toLowerCase():""};
/* ---- new lessons from files or a recording: whole for now, or split now ---- */
const PLAYS={m4a:"m4a",mp4:"m4a",mp3:"mp3",wav:"wav"};
/* Asks for the names and what to do. items: [{name}]. Resolves to "whole", "split" or "". */
function askHow(items){
  return new Promise(done=>{
    const d=$("howBox");let out="";
    $("howTitle").textContent=items.length>1?items.length+" new lessons":"New lesson";$("howError").textContent="";
    $("howNames").replaceChildren(...items.map((x,i)=>{const f=mk("input","");f.value=x.name;f.setAttribute("aria-label",items.length>1?"Name "+(i+1):"Name");f.oninput=()=>x.name=f.value.trim();return f}));
    const go=kind=>{
      const bad=items.findIndex((x,i)=>T.nameProblem(x.name)||taken(x.name)||items.findIndex(y=>y.name.toLowerCase()===x.name.toLowerCase())!==i);
      if(kind==="whole"&&bad>=0){const n=items[bad].name;$("howError").textContent=T.nameProblem(n)||(taken(n)?"There is already a lesson called "+n:"Two lessons are called "+n);$("howNames").children[bad].focus();return}
      out=kind;d.close()};
    $("howWhole").onclick=()=>go("whole");$("howSplit").onclick=()=>go("split");$("howNo").onclick=()=>d.close();
    d.onclose=()=>done(out);d.showModal();
  });
}
const taken=n=>!!home&&home.lessons.some(l=>l.name.toLowerCase()===n.toLowerCase());
/* A file this device can't play is no lesson. No answer is no verdict. */
const playable=bytes=>new Promise(yes=>{
  const a=new Audio(),url=URL.createObjectURL(new Blob([bytes])),end=ok=>{clearTimeout(t);a.onloadedmetadata=a.onerror=null;a.removeAttribute("src");URL.revokeObjectURL(url);yes(ok)},t=setTimeout(()=>end(true),6000);
  a.onloadedmetadata=()=>end(true);a.onerror=()=>end(false);a.preload="metadata";a.src=url;a.load();
});
/* items: [{name, ext, folder, bytes()}]. Each is saved by itself, so one that
   fails doesn't stop the others. Resolves to the names that were saved. */
async function saveWhole(items){
  const saved=[],bad=[];let go=true,awake=null;
  const tell=t=>{$("busyText").textContent=t};
  $("busyStop").hidden=items.length<2;$("busyStop").onclick=()=>{go=false;$("busyStop").hidden=true;tell("Stopping after this one…")};
  tell("Saving…");$("busy").showModal();
  try{awake=await navigator.wakeLock.request("screen")}catch(e){}
  try{
    for(const x of items){
      if(!go){bad.push([x.name,"stopped"]);continue}
      tell("Saving "+(items.length>1?(saved.length+bad.length+1)+" of "+items.length+": ":"")+x.name);
      try{
        let bytes=await x.bytes(),ext=PLAYS[x.ext];
        if(!ext||x.rec){const s=await decode(bytes).catch(()=>null);if(!s||!s.pcm.length)throw new Error("this file can’t be opened");bytes=T.wav(s.pcm,s.rate,0,s.pcm.length/s.rate);ext="wav"}
        else if(!await playable(bytes))throw new Error("this file can’t be opened");
        if(bytes.byteLength>ONLINE)throw new Error("too big, more than 95 MB");
        /* Students get it at the usual volume; the recording itself is kept as it is.
           A long one stays as it is until it is split. */
        let even=null;
        if(bytes.byteLength<(ext==="wav"?25e6:12e6))try{
          const s=await decode(bytes),all=s.pcm.length/s.rate,[by]=T.volumes(s.pcm,s.rate,[{s:0,e:all}]);
          if(by&&s.pcm.length*2<24e6)even=T.wav(T.louder(s.pcm,s.rate,by),s.rate,0,all);
        }catch(e){}
        const source=crypto.randomUUID().slice(0,8)+"-recording."+ext;
        if(!await online(async()=>{
          await T.cloud.recording(x.name,source,bytes);
          await T.cloud.save(crypto.randomUUID(),x.name,1,[["captions.txt",()=>"\n"],["lines.txt",()=>MeerlyRules.linesFile(source,{whole:true})],...(even?[["000 - full.wav",()=>even]]:[])],false,()=>{},{},{whole:source});return true}))throw new Error("not signed in");
        saved.push(x);
      }catch(e){bad.push([x.name,e.message])}
    }
    if(saved.length){
      tell("Saving…");take(await T.cloud.home());
      for(let n=0;group;n++){
        let rows=group.next.rows;const mine=saved.filter(x=>!group.next.lessons.includes(x.name));if(!mine.length)break;
        for(const f of new Set(mine.map(x=>x.folder||"")))rows=T.placeIn(rows,f,mine.filter(x=>(x.folder||"")===f).map(x=>x.name));
        try{took(await T.cloud.list({code:group.code,base:group.base.list,rows}));break}
        catch(e){if(n>4||e.code!=="changed")throw e;take(await T.cloud.home())}
      }
      saved.forEach(x=>{if(x.folder)opened.add(keyOf(x.folder))});
    }
  }catch(e){bad.push(["The class list",e.message])}
  $("busy").close();$("busyStop").hidden=true;if(awake)awake.release().catch(()=>{});
  show3(view);
  note([saved.length===1?saved[0].name+" is saved. See it in Preview":saved.length?saved.length+" lessons are saved. See them in Preview":"",...bad.map(([n,why])=>n+": "+why)].filter(Boolean).join(". "),!!bad.length);
  if(items.length===1&&saved.length&&T.cloud.owner())tagLesson(saved[0].name);
  return saved;
}
function begin(x,sound,again){
  const l=x.from&&home&&find(x.from);lesson=x;note("");told();$("undoAll").hidden=!(l&&l.live);
  forward("editor");T.editor.open(x,sound.pcm,sound.rate,again)}
T.onSave=x=>{T.store.save(x).catch(()=>T.editor.say("This device can’t keep unfinished work. Save before you close"))};
async function busy(work,failed){
  note("Opening…");
  try{await work();note("")}catch(e){came=null;note(e.code||e.retry?e.message:failed,true)}
}
const inOrder=files=>[...files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
const titleOf=f=>f.name.replace(/\.[^.]+$/,"").trim()||"New lesson";
/* Several files: each waits under On this device as a lesson of its own. */
async function addMany(files,names){
  const bad=[],t=Date.now();let n=0;
  for(const [i,f] of files.entries()){
    note("Adding "+(n+bad.length+1)+" of "+files.length+"…");
    const x={id:crypto.randomUUID(),name:names[i]||titleOf(f),folder:into,ext:extension(f.name),size:f.size,updated:t-n};
    try{const bytes=await f.arrayBuffer();if(!(await decode(bytes)).pcm.length)throw new Error("empty");await T.store.saveSound(x.id,bytes);await T.store.save(x);n++}
    catch(e){await T.store.remove(x.id).catch(()=>{});bad.push(f.name)}
  }
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  await paintDrafts();if(n)$("draftBox").scrollIntoView({block:"center"});
  note((n?n+(n===1?" lesson is":" lessons are")+" under On this device. Open each one to finish it":"")+(bad.length?(n?". ":"")+"Couldn’t add "+bad.join(", "):""),!!bad.length);
}
$("file").onchange=async e=>{
  const all=inOrder(e.target.files),f=all[0];e.target.value="";if(!f)return;$("add").close();
  const folder=into,items=all.map(f=>({name:titleOf(f),ext:extension(f.name),folder,bytes:()=>f.arrayBuffer()})),how=await askHow(items);
  if(!how)return;if(how==="whole")return saveWhole(items);
  if(all.length>1)return addMany(all,items.map(x=>x.name));
  busy(async()=>{
    const bytes=await f.arrayBuffer(),sound=await decode(bytes);
    if(!sound.pcm.length)throw new Error("empty");
    const x={id:crypto.randomUUID(),name:items[0].name||titleOf(f),folder,ext:extension(f.name),size:bytes.byteLength,updated:Date.now()};
    try{await T.store.saveSound(x.id,bytes)}catch(err){}
    if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
    begin(x,sound);
  },"Couldn’t open this file. Try an m4a, mp3 or wav");
};
const GONE="This recording is no longer on this device. Add it again";
const openDraft=x=>x.rec?busy(()=>made(x),GONE):busy(async()=>{
  const sound=await decode(await T.store.sound(x.id)),again=new Map();let lost=false;
  for(const p of x.state?x.state.parts:[])for(const l of p.L.concat(p.skip||[]))if(l.t){
    const id=l.t.id;if(!again.has(id))again.set(id,await T.store.sound(x.id+"/"+id).then(b=>samples(b,sound.rate)).catch(()=>null));
    if(!again.get(id)){delete l.t;lost=true}
  }
  begin(x,sound,[...again].filter(a=>a[1]));if(lost)T.editor.say("A line recorded again is no longer on this device");
},GONE);

/* ---- recording ---- */
/* Decoded for this lesson: one rate for everything in it. */
async function samples(bytes,rate){
  const {pcm,rate:hz}=await decode(bytes,rate);if(hz===rate)return pcm;
  const out=new Float32Array(Math.floor(pcm.length*rate/hz));for(let i=0;i<out.length;i++){const t=i*hz/rate,j=Math.floor(t);out[i]=pcm[j]+((pcm[j+1]||0)-pcm[j])*(t-j)}return out;
}
/* Kept in pieces while it is being recorded, so it survives a closed page. */
const keepPieces=x=>async(bytes,n,ext)=>{await T.store.saveSound(x.id+"/c"+String(n).padStart(5,"0"),bytes);if(!x.ext){x.ext=ext;await T.store.save(x)}};
$("addRec").onclick=async()=>{
  $("add").close();
  const x={id:crypto.randomUUID(),name:"Recording "+new Date().toLocaleDateString(undefined,{day:"numeric",month:"short"}),folder:into,rec:true,updated:Date.now()};
  const ok=await T.record({title:"New lesson",text:"Pause between lines",
    chunk:keepPieces(x),
    sure:()=>ask({title:"Delete this recording?",button:"Delete"}),
    check:async(bytes,ext)=>{x.ext=ext;x.bytes=bytes;return true}});
  if(!ok&&!x.bytes){await T.store.remove(x.id).catch(()=>{});return}
  /* Kept on this device whatever the answer is, until it is saved online. */
  await T.store.save(x).catch(()=>{});
  const all=x.bytes||await new Blob(await T.store.pieces(x.id+"/c")).arrayBuffer(),it={name:x.name,ext:x.ext,folder:x.folder,rec:true,bytes:async()=>all},how=await askHow([it]);
  if(it.name)x.name=it.name;
  if(how==="whole"){if((await saveWhole([it])).length)await T.store.remove(x.id).catch(()=>{});return paintDrafts()}
  if(!how){delete x.bytes;await T.store.save(x).catch(()=>{});await paintDrafts();return note(x.name+" is under On this device")}
  busy(()=>made(x),"Couldn’t open this recording. It is still under On this device");
};
async function made(x){
  const bytes=x.bytes||await new Blob(await T.store.pieces(x.id+"/c")).arrayBuffer();delete x.bytes;
  const sound=await decode(bytes);if(!sound.pcm.length)throw new Error("empty");
  x.size=bytes.byteLength;delete x.rec;
  try{await T.store.saveSound(x.id,bytes);await T.store.save(x);await T.store.drop(x.id+"/c")}catch(e){}
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  begin(x,sound);T.editor.auto();
}
/* More sound at the end of the open lesson: files, or a recording. Together with
   what was there it becomes a new full recording; the old one stays as it is. */
T.addMore=()=>$("more").showModal();
$("moreNo").onclick=()=>$("more").close();
async function addSound(list){
  const x=lesson,{rate}=T.editor.sound();if(!x)return;
  $("busyText").textContent="Adding…";$("busyStop").hidden=true;$("busy").showModal();
  try{
    const more=[];for(const get of list){const s=await samples(await get(),rate);if(!s.length||T.loud(s,rate,0,s.length/rate)<5e-4)throw new Error("empty");more.push(s)}
    const pcm=T.editor.joined(more),bytes=T.wav(pcm,rate,0,pcm.length/rate);
    if(bytes.byteLength>ONLINE)throw new Error("long");
    /* First the sound: with it, the work so far is still right. */
    try{await T.store.saveSound(x.id,bytes)}catch(e){throw new Error("full")}
    x.joined=false;x.ext="wav";x.size=bytes.byteLength;x.source=crypto.randomUUID().slice(0,8)+"-recording.wav";x.sourceName="";
    T.editor.extend(pcm);return true;
  }catch(e){T.editor.say(e.message==="long"?"Too long for one lesson. Make a new lesson for this part":e.message==="full"?"No room left on this device":e.message==="empty"?"Nothing was heard in this recording":"Couldn’t open this file. Try an m4a, mp3 or wav")}
  finally{$("busy").close()}
}
$("moreFile").onchange=e=>{const all=inOrder(e.target.files);e.target.value="";$("more").close();if(all.length)addSound(all.map(f=>()=>f.arrayBuffer()))};
/* Kept as a lesson of its own until it is added, so a closed page loses nothing. */
$("moreRec").onclick=async()=>{
  $("more").close();
  const x={id:crypto.randomUUID(),name:lesson.name+", more",folder:lesson.folder||"",rec:true,updated:Date.now()};
  const got=await T.record({title:"Add recording",text:"Pause between lines",chunk:keepPieces(x),sure:()=>ask({title:"Delete this recording?",button:"Delete"}),check:async bytes=>bytes});
  if(!got||await addSound([async()=>got]))await T.store.remove(x.id).catch(()=>{});
};
T.recordLine=async function(i,n,again){
  if(again){
    const v=await new Promise(done=>{let v="";const d=$("took"),b=(id,x)=>$(id).onclick=()=>{v=x;d.close()};
      $("tookTitle").textContent="Line "+n+" was recorded again";b("tookAgain","again");b("tookBack","back");b("tookNo","");d.onclose=()=>done(v);d.showModal()});
    if(v==="back")return T.editor.retake(i);if(!v)return;
  }
  const x=lesson,{rate}=T.editor.sound(),like=T.editor.loud(i);
  const r=await T.record({title:"Line "+n,text:T.editor.words(i),now:true,hear:true,check:async bytes=>{
    let pcm;try{pcm=await samples(bytes,rate)}catch(e){throw new Error("Nothing was recorded. Try again")}
    const {quiet}=T.listen(pcm,rate),all=pcm.length/rate,w=T.trim(quiet,0,all);
    if(all<.3||T.loud(pcm,rate,0,all)<5e-4)throw new Error("Nothing was heard. Try again");
    pcm=T.level(pcm.slice(Math.max(0,Math.round((w.s-1)*rate)),Math.round((w.e+1)*rate)),rate,like);
    const s=Math.min(1,w.s);return{pcm,seconds:w.e-w.s,wav:T.wav(pcm,rate,s,s+w.e-w.s)}}});
  if(!r||lesson!==x)return;
  const id=crypto.randomUUID().slice(0,8);
  try{await T.store.saveSound(x.id+"/"+id,T.wav(r.pcm,rate,0,r.pcm.length/rate))}catch(e){T.onSave(x)}
  T.editor.retake(i,id,r.pcm,new Date().toISOString().slice(0,10));
};
/* What is online, to save only what differs: each line's place in the sound
   with its clip, all the words and notes, and the takes. */
const takeOf=l=>l.t?[l.t.id,Math.round(l.t.s*1000),Math.round(l.t.e*1000)].join():"";
/* The volume of each clip that is online, from notes.json. A lesson opened from
   its clips has them as they sound, so there it is 0, but for a take. */
const volumesOf=(d,L,joined)=>{let v=[];try{v=JSON.parse(d.notes)[4]||[]}catch(e){}return L.map((l,i)=>joined&&!l.t?0:+v[i]||0)};
const online0=(at,said,L,d,rest=[],joined)=>{const m=T.readModified(d.modified,L.length),v=volumesOf(d,L,joined);
  return{at,said,clips:L.map((l,i)=>[l.s,l.e,d.clips[i],(d.tags||[])[i],takeOf(l),(m.get(i)||{}).clip,v[i]]),takes:[...m.values()].flatMap(x=>[x.take,x.clip]).concat(rest.map(l=>l.t&&"take-"+l.t.id+".wav")).filter(Boolean)}};
const allSaid=(L,rest,from)=>JSON.stringify([L.map(l=>l.w.map(w=>T.plain(w).join(" "))),T.docs(L,rest),from]);
function remember(x,L,d,rest,from){x.base=online0(x.at,allSaid(L,rest,from),L,d,rest,x.joined)}
/* A published lesson opens from its full recording when that was kept,
   otherwise from its clips joined with short silences. */
async function openPublished(l,line){
  const go=()=>{if(line!=null)T.editor.visit(line)};
  if(l.video)return note("Video lessons can’t be changed here yet",true);
  const draft=(await T.store.list().catch(()=>[])).find(x=>x.from===l.name);
  if(draft)return openDraft(draft).then(go);
  return busy(async()=>{
    const d=await online(()=>T.cloud.lesson(l.name));if(!d)return;
    const C=window.MeerlyCaptions,words=[C.parse(d.captions),C.parse(d.devanagari)],times=d.lines.split(/\r?\n/).map(window.MeerlyTime.parseRow).filter(Boolean);
    const x={id:crypto.randomUUID(),name:l.name,from:l.name,at:l.change?l.change.at:"",clean:true,updated:Date.now()};let sound,L,bytes;
    if(l.whole){
      if(!d.source)throw new Error("empty");
      bytes=await T.cloud.file(l.name,d.source);sound=await decode(bytes);x.ext=extension(d.source);x.size=bytes.byteLength;x.source=d.source;x.sourceName=l.name;
      await T.store.saveSound(x.id,bytes).catch(()=>{});return begin(x,sound);
    }
    const again=T.readModified(d.modified,d.source&&times.length?times.length:d.clips.length);
    if(d.source&&times.length){
      bytes=await T.cloud.file(l.name,d.source);sound=await decode(bytes);
      L=times.map((t,i)=>{const m=again.get(i);if(m&&m.clip)again.delete(i);return m&&!m.clip?T.line(m.s,m.e):T.line(t.start,t.end)});if(d.clips.length!==L.length)d.clips=[];x.ext=extension(d.source);x.size=bytes.byteLength;x.source=d.source;x.sourceName=l.name;
    }else{
      if(!d.clips.length)throw new Error("empty");
      const clips=new Array(d.clips.length),queue=d.clips.map((f,i)=>{const m=again.get(i);if(m&&!m.clip)again.delete(i);return[m&&m.clip||f,i]});
      await Promise.all([0,1,2,3].map(async()=>{while(queue.length){const [f,i]=queue.shift();clips[i]=await decode(await T.cloud.file(l.name,f))}}));
      const rate=clips[0].rate,gap=Math.round(rate*.6),pcm=new Float32Array(clips.reduce((n,c)=>n+c.pcm.length+gap,gap));let at=gap;
      L=clips.map(c=>{pcm.set(c.pcm,at);const n=T.line(at/rate,(at+c.pcm.length)/rate);at+=c.pcm.length+gap;return n});
      sound={pcm,rate};bytes=T.wav(pcm,rate,0,pcm.length/rate);x.joined=true;
    }
    const takes=[];
    await Promise.all([...again].map(async([i,m])=>{const b=await T.cloud.file(l.name,m.take);takes.push([m.t.id,await samples(b,sound.rate)]);L[i].t=m.t;await T.store.saveSound(x.id+"/"+m.t.id,b).catch(()=>{})}));
    let notes=[];try{notes=JSON.parse(d.notes)||[]}catch(e){}
    L.forEach((n,i)=>{n.w=[0,1].map(k=>{const c=T.chunks(notes[k]);return c.length&&c.length<=L.length?T.reword(c[i]||"",words[k][i]||""):words[k][i]||""})});
    for(const n of Array.isArray(notes[2])?notes[2]:[])if(L[n-1])L[n-1].done=true;
    /* The lines students do not get yet need the full recording. */
    const end=sound.pcm.length/sound.rate,rest=x.source?T.readLater(notes,L[L.length-1].e,end):[];
    await Promise.all(rest.filter(l=>l.t).map(async l=>{const b=await T.cloud.file(x.from,"take-"+l.t.id+".wav");takes.push([l.t.id,await samples(b,sound.rate)]);await T.store.saveSound(x.id+"/"+l.t.id,b).catch(()=>{})}));
    const from=Math.min(L.length,MeerlyRules.firstLine(d.lines));
    x.state={...(from>1?{from:L[from-1].s}:{}),...(rest.length?{until:L[L.length-1].e}:{}),parts:[{a:0,b:end,L:L.concat(rest),src:[null,null],moved:true}],p:0,cur:0,k:words[0].some(Boolean)?0:1};
    remember(x,L,d,rest,from);
    await T.store.saveSound(x.id,bytes).catch(()=>{});await T.store.save(x).catch(()=>{});
    begin(x,sound,takes);go();
  },"Couldn’t open this lesson. Try again");
}

/* ---- write the words ---- */
$("write").hidden=!T.cloud.model;
/* list: line numbers to write again, in the script on the screen. Without a
   list: every line without words, in both scripts. ask: check first when words
   would be replaced. */
T.writeWords=async function(list,careful){
  const todo=list?list.map(T.editor.line):T.editor.bare(),{pcm,rate,quiet}=T.editor.sound(),found=[],many=todo.length>1;
  if(!todo.length)return T.editor.say("Every line has words already");
  const here=await T.canWrite(),lost=careful&&list?T.editor.worded(list):0;
  const text=[lost?"This replaces the words on "+lines(lost)+".":list?"":"This makes a first draft for "+lines(todo.length)+". Check every line.",here?"":"The first time, it downloads about 140 MB."].filter(Boolean).join(" ");
  if(text&&!await ask({title:"Auto generate",button:lost?"Replace":"Auto generate",text}))return;
  const tell=t=>{$("busyText").textContent=t};let go=true;
  $("busyStop").onclick=()=>{go=false;tell("Stopping…")};
  const fill=()=>{if(!found.length)T.editor.say("No words heard");else if(list)T.editor.redo(found);else T.editor.draft(found)};
  try{
    if(!await online(async()=>{
      tell("Getting ready…");$("busyStop").hidden=true;$("busy").showModal();
      try{await T.write(pcm,rate,quiet,todo,(n,said)=>{
        if(said)found.push([todo[n].i,[T.english(said),said]]);
        if(many)$("busyStop").hidden=false;if(go&&many)tell((n+1)+" of "+todo.length);return go})}
      finally{$("busy").close();$("busyStop").hidden=true}
      return true}))return;
    fill();
  }catch(e){if(found.length)fill();T.editor.say(e.code==="model"?"This isn’t set up yet":e.code||e.retry?e.message:"This device couldn’t do it. Try a computer")}
};
/* The sparkle in Text: which lines? */
T.askWrite=function(){
  const {n0,count,cur}=T.editor.where(),bare=T.editor.bare().length,d=$("which"),pick=(list,careful)=>{d.close();T.writeWords(list,careful)};
  const span=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
  $("wBare").querySelector("small").textContent=bare||"none";$("wBare").disabled=!bare;$("wBare").onclick=()=>pick();
  $("wOne").querySelector("small").textContent="line "+(n0+cur+1);$("wOne").onclick=()=>pick([cur],true);
  $("wAll").querySelector("small").textContent=count;$("wAll").onclick=()=>pick(span(0,count-1),true);
  $("wA").value=n0+cur+1;$("wB").value=Math.min(n0+count,n0+cur+4);$("wError").textContent="";
  $("wSome").onsubmit=e=>{e.preventDefault();const a=+$("wA").value-n0-1,b=+$("wB").value-n0-1;
    if(!(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=a&&b<count))return $("wError").textContent="Choose from line "+(n0+1)+" to "+(n0+count);
    pick(span(a,b),true)};
  $("wNo").onclick=()=>d.close();d.showModal();
};

/* ---- saving a lesson to the preview ---- */
T.save=async function(){
  const r=T.editor.ready();
  if(!r.parts)return T.editor.stuck();
  if(r.lines.length>MeerlyRules.MAX_LINES)return T.editor.say("A lesson can have up to "+MeerlyRules.MAX_LINES+" lines");
  const total=r.lines.length+r.later.length,part=r.from>1||r.later.length>0,blank=r.lines.slice(r.from-1).filter(l=>!l.w.some(Boolean)).length,x=lesson;let done=false,name=x.from,fresh=false;
  /* The clip that is online for a line that did not move. */
  const base=x.base&&x.base.at===x.at?x.base:null,near=(a,b)=>Math.abs(a-b)<.001;
  const spot=l=>base?base.clips.findIndex(c=>near(c[0],l.s)&&near(c[1],l.e)):-1,clipOf=l=>{const i=spot(l);return i>=0&&base.clips[i][4]===takeOf(l)?i:-1};
  if(!r.lines.length||!r.from)return T.editor.say("Let students see at least one line");
  if(base&&r.parts===r.of&&r.lines.length===base.clips.length&&r.lines.every((l,i)=>clipOf(l)===i)&&JSON.stringify([r.lines.map(l=>l.w),r.docs,r.from])===base.said)
    return T.editor.say("Nothing has changed");
  const left=(r.parts<r.of?(r.parts===1?"Part 1":"Parts 1 to "+r.parts)+" of "+r.of+", ":"")+(part?"students see "+T.rangeText(r.from,r.lines.length,total):lines(r.lines.length))+(r.notes?", "+r.notes+(r.notes===1?" note":" notes")+" left":"");
  if(!name)name=await ask({title:"Name",input:x.name,button:"Save",text:left,check:T.nameProblem});
  else if(r.parts<r.of&&!await ask({title:"Save "+name+"?",text:left,button:"Save"}))return;
  if(!name)return;
  const tell=t=>{$("busyText").textContent=t};
  try{
    const h=await online(()=>T.cloud.home());if(!h)return;take(h);
    const same=home.lessons.find(l=>l.name.toLowerCase()===name.toLowerCase());
    if(same&&x.from!==same.name)return T.editor.say("There is already a lesson called "+same.name);
    if(same&&(same.change?same.change.at:"")!==(x.at||"")&&!await ask({title:"Replace "+name+"?",text:"It was changed since you opened it. Yours will take its place in the preview.",button:"Replace"}))return;
    fresh=!same;tell("Saving…");$("busy").showModal();
    await online(async()=>{
      let source="";
      /* Lines kept for later live in the full recording, so one is needed. */
      if(x.joined&&r.later.length){const n=T.editor.sound();x.joined=false;x.ext="wav";x.size=n.pcm.length*2+44}
      if(!x.joined&&x.ext&&x.size<=ONLINE){
        if(!x.source)x.source=x.id.slice(0,8)+"-recording."+x.ext;
        source=x.source;
        if(x.sourceName!==name){
          const bytes=await T.store.sound(x.id).catch(()=>null);
          if(bytes){await T.cloud.recording(name,source,bytes);x.sourceName=name}else source="";
        }
      }
      const {pcm,rate}=T.editor.sound(),texts=T.texts(r.lines,source,r.from);
      const volume=T.volumes(pcm,rate,r.lines.map(l=>({...T.editor.snd(l),t:l.t})));
      const keep={},clip=i=>String(i+1).padStart(3,"0")+".wav",now=same&&same.change?same.change.at:"";
      if(base&&same&&now===base.at){
        r.lines.forEach((l,i)=>{const c=base.clips[clipOf(l)],o=base.clips[spot(l)];
          if(c&&c[2]&&c[3]&&T.nearVolume(c[6]||0,volume[i])){keep[clip(i)]=[c[2],c[3]];volume[i]=c[6]||0}else if(!l.t&&o&&o[5]&&!volume[i])keep[clip(i)]=[o[5]];
          /* Without a full recording the live clip itself becomes the original. */
          if(l.t&&!source&&o&&!o[4]&&o[2]&&o[3])keep["original-"+l.t.id+".wav"]=[o[2],o[3]];else if(l.t&&!source&&o&&o[5])keep["original-"+l.t.id+".wav"]=[o[5]]});
        base.takes.forEach(f=>{keep[f]=[f]});
      }
      const list=T.modified(r.lines,source),whole=id=>{const a=T.editor.take(id);return T.wav(pcm,rate,a.s,a.e)};
      const cut=(l,by)=>{const a=T.editor.snd(l);if(!by)return T.wav(pcm,rate,a.s,a.e);
        const s=T.louder(pcm.slice(Math.max(0,Math.round(a.s*rate)),Math.round(a.e*rate)),rate,by);return T.wav(s,rate,0,s.length/rate)};
      const docs=()=>{const d=r.docs.slice();d[3]=d[3]||[];d[4]=volume;return JSON.stringify(d)};
      const sounds=r.lines.map((l,i)=>[clip(i),()=>cut(l,volume[i])]),words=Object.keys(texts).map(f=>[f,()=>texts[f]]).concat([["notes.json",docs]]);
      const sent=new Set(sounds.map(s=>s[0]));
      const add=(f,make)=>{if(!sent.has(f)){sent.add(f);sounds.push([f,make])}};
      r.lines.forEach(l=>{if(!l.t)return;add("take-"+l.t.id+".wav",()=>whole(l.t.id));if(!source)add("original-"+l.t.id+".wav",()=>T.wav(pcm,rate,l.s,l.e))});
      if(source)r.later.forEach(l=>{if(l.t)add("take-"+l.t.id+".wav",()=>whole(l.t.id))});
      if(list.length)words.push(["modified.json",()=>JSON.stringify(list,null,1)]);
      Object.keys(keep).forEach(f=>{if(!sent.has(f))delete keep[f]});
      const send=keep=>T.cloud.save(crypto.randomUUID(),name,r.lines.length,sounds.filter(([f])=>!keep[f]).concat(words),!!same,(n,of)=>tell(n<of?"Saving "+n+" of "+of:"Finishing…"),keep,{from:r.from,total});
      /* A clip changed since this was opened: send every line. */
      try{await send(keep)}catch(e){if(e.code!=="stale"&&e.code!=="missing")throw e;await send({})}
      done=!!(source||x.joined)&&r.parts===r.of;
    });
    take(await T.cloud.home());x.name=x.from=name;const now=find(name);x.at=now&&now.change?now.change.at:"";
    x.base=null;try{const d=await T.cloud.lesson(name);if(d.clips.length===r.lines.length)x.base=online0(x.at,JSON.stringify([r.lines.map(l=>l.w),r.docs,r.from]),r.lines,d,r.later)}catch(e){}
    /* Someone else may change the class list at this moment: add to theirs. */
    for(let n=0;!same&&group&&!group.next.lessons.includes(name);n++)
      try{took(await T.cloud.list({code:group.code,base:group.base.list,rows:T.placeIn(group.next.rows,x.folder||"",[name])}))}
      catch(e){if(n>4||e.code!=="changed")throw e;take(await T.cloud.home())}
  }catch(e){$("busy").close();return T.editor.say(e.message)}
  $("busy").close();
  /* The lesson stays open. When nothing is left to finish, it is only looked at
     from here on: closing it takes it off this device, unless it is changed. */
  T.editor.save();if(done)x.clean=true;await T.store.save(x).catch(()=>{});
  $("name").textContent=name;$("undoAll").hidden=!(find(name)||{}).live;
  T.editor.say("Saved. See it in Preview"+(part?". Students see "+T.rangeText(r.from,r.lines.length,total):"")+(blank?". "+lines(blank)+(blank===1?" has":" have")+" no words":""),true);
  if(fresh&&x.folder)opened.add(keyOf(x.folder));
  if(fresh&&T.cloud.owner())tagLesson(name);
};
$("undoAll").onclick=async()=>{
  const x=lesson,l=find(x.from),gone=()=>T.store.remove(x.id).catch(()=>{});
  if(!await ask({title:"Revert to live?",text:x.from+" goes back to what students have now.",button:"Revert",
    work:async()=>{if(l.change&&!await online(()=>T.cloud.discard({what:"lesson",name:x.from,at:l.change.at})))throw new Error("Not done")}}))return;
  T.editor.close();lesson=null;await gone();history.back();await loadHome();
};
$("busy").oncancel=e=>e.preventDefault();

document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>history.back());
addEventListener("popstate",()=>{
  /* Only looked at: nothing to keep on this device. */
  if(!$("editor").hidden&&lesson){const x=lesson;T.editor.close();lesson=null;if(x.clean)T.store.remove(x.id).then(paintDrafts).catch(()=>{})}
  show("home");show3(view);resume();
});
addEventListener("beforeunload",e=>{if($("busy").open||Object.keys(unsaved).length)e.preventDefault()});
history.replaceState(null,"");show("home");
if(T.cloud.signedIn())loadHome();else show3("live");
})(window.MeerlyTeach);
