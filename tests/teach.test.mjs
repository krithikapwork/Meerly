import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import worker from "../worker/index.mjs";
import "../js/teach/page.js";

/* ---- page rules ---- */
const el={textContent:"",src:""};
const window={};
vm.runInNewContext(["../worker/rules","shared/ui","shared/helpers","teach/core","teach/writer","teach/compare"].map(f=>readFileSync(new URL("../js/"+f+".js",import.meta.url),"utf8")).join("\n"),
  {window,location:{hash:""},navigator:{},document:{querySelectorAll:()=>[el],querySelector:()=>null},Float32Array,DataView,ArrayBuffer});
const T=window.MeerlyTeach,plain=x=>JSON.parse(JSON.stringify(x));
/* tones with silences: [seconds of sound, seconds of silence] */
function chant(list,rate=8000){
  const out=[];
  for(const [on,off] of list){for(let i=0;i<on*rate;i++)out.push(Math.sin(i*.2)*.5);for(let i=0;i<off*rate;i++)out.push(0)}
  return [Float32Array.from(out),rate];
}
const song=chant([[0,.5],[2,1],[1,.4],[1,1],[2,.5]]); // the .4 is a breath inside line 2
const {quiet}=T.listen(...song);
test("pauses make lines, and the number of rows ignores a breath",()=>{
  assert.equal(T.atPauses(quiet,0,8.4,0).length,4);
  const L=T.atPauses(quiet,0,8.4,3);
  assert.equal(L.length,3);
  assert.ok(Math.abs(L[1].s-3.44)<.05&&Math.abs(L[1].e-5.96)<.05,JSON.stringify(L[1]));
});
test("split every n seconds covers the sound in order and uses a pause close by",()=>{
  const L=T.everySeconds(quiet,0,8.4,2);
  assert.ok(L.length>=3);
  L.forEach((l,i)=>{assert.ok(l.e>l.s);if(i)assert.ok(l.s>=L[i-1].e)});
  assert.ok(L[1].s-L[0].e>.5);
});
test("a cut near a pause moves into it, elsewhere it stays put",()=>{
  const c=T.cutPoint(quiet,2.4,0);assert.ok(c.e<2.7&&c.s>3.3);
  assert.deepEqual(plain(T.cutPoint(quiet,1.5,0)),{e:1.5,s:1.5,at:1.5});
});
test("wav clips and lesson files match what the student app reads",()=>{
  const b=T.wav(song[0],8000,.5,1.5),d=new DataView(b);
  assert.equal(b.byteLength,44+16000);assert.equal(d.getUint32(24,true),8000);
  const L=[T.line(0,1.5),T.line(2,3)];T.fill(L,["a","b","c"],0);
  assert.equal(L[1].w[0],"b\nc");
  const t=T.texts(L,"x.m4a");
  assert.equal(t["captions.txt"],"a\nb c\n");assert.equal(t["captions-devanagari.txt"],undefined);
  assert.equal(t["lines.txt"],"Meerly full-song lesson\nx.m4a\n0:00.00-0:01.50\n0:02.00-0:03.00\n");
});
const lessons=[{name:"Prahlada",count:20},{name:"Dhyana Slokam",count:21},{name:"Film",count:0}];
test("practice text: a wrong name is an error, wrong lines only warn",()=>{
  const ok=T.checkPractice("prahlada\r\n\n lines 1 – 10\nDhyana Slokam\n5\nPrahlada\nAll lines",lessons);
  assert.deepEqual(plain([ok.errors,ok.warnings]),[[],[]]);assert.equal(ok.text,"Prahlada\n1-10\nDhyana Slokam\n5-5\nPrahlada\n1-20\n");
  assert.equal(T.showPractice(ok.text,lessons),"Prahlada\n1-10\nDhyana Slokam\n5\nPrahlada\nall lines");
  const bad=T.checkPractice("none\n1-10\nPralada\n1-4\nDhyana Slokam\n9-30\n3-4",lessons).errors;
  assert.equal(bad.length,3);assert.match(bad[0],/no lesson called “none”$/);assert.match(bad[1],/Did you mean Prahlada/);
  const w=T.checkPractice("Prahlada\n15-30\nPrahlada\n25-30\nPrahlada\n5-2\nDhyana Slokam",lessons);
  assert.deepEqual(plain(w.errors),[]);assert.equal(w.warnings.length,4);
  assert.match(w.warnings[0],/only 20 lines, so students get lines 15-20/);assert.match(w.warnings[1],/won’t see it/);assert.match(w.warnings[3],/get all lines/);
  // what the student app makes of it
  const got=window.MeerlyAssignment.resolveAll(window.MeerlyAssignment.parseAll(w.text),lessons.map(l=>({name:l.name,lines:Array(l.count).fill({})})));
  assert.deepEqual(plain(got.map(x=>[x.start,x.end])),[[15,20],[1,21]]);
  assert.equal(T.checkPractice("",lessons).text,"");
});
test("lesson names that would break a folder or a practice list are refused",()=>{
  for(const n of ["","a/b",".x","1-10","12","x".repeat(81)])assert.ok(T.nameProblem(n),n);
  assert.equal(T.nameProblem("Bhishma Stuti"),"");
});

test("changes: lines are matched by their words, not their place",()=>{
  const al=(a,b)=>plain(T.align(a,b));
  // a removed title above an edited line, as in a real lesson
  assert.deepEqual(al(["shrimad bhagavata dhyana shlokam","shuklambara dharam vishnum","shashi varnam"],["shuklam baradharam vishnum","shashi varnam"]),[[0,-1],[1,0],[2,1]]);
  assert.deepEqual(al(["aaa bbb","ccc ddd"],["aaa bbb","new one","ccc ddd"]),[[0,0],[-1,1],[1,2]]);
  assert.deepEqual(al(["aaa","bbb","ccc"],["aaa","xyz","ccc"]),[[0,0],[1,1],[2,2]]);
  assert.deepEqual(al([],["a"]),[[-1,0]]);assert.deepEqual(al(["",""],["",""]),[[0,0],[1,1]]);
});
test("changes: words that went to the next line are moved, not removed and added",()=>{
  const r=plain(T.sideBySide(["guruh sakshat param","brahma tasmai","shri"],["guruh sakshat","param brahma tasmai","shree"]));
  assert.deepEqual(r.map(x=>x.same),[false,false,false]);
  assert.deepEqual(r[0].a,[["guruh",""],["sakshat",""],["param","moved"]]);assert.deepEqual(r[1].b,[["param","moved"],["brahma",""],["tasmai",""]]);
  assert.deepEqual([r[2].a,r[2].b],[[["shri","gone"]],[["shree","new"]]]);
  const split=plain(T.sideBySide(["one two three four","end"],["one two","three four","end"]));
  assert.ok(split.every(x=>[...(x.a||[]),...(x.b||[])].every(w=>w[1]!=="gone"&&w[1]!=="new")));
});
test("changes: saving a clip again sounds the same, a moved cut does not",()=>{
  const rate=24000,pcm=Float32Array.from({length:rate*2},(_,i)=>Math.sin(i*.05)*Math.sin(i*.0007)*.4),cut=(a,b)=>({pcm:pcm.slice(a,b),rate});
  const again={rate,pcm:Float32Array.from(cut(0,rate).pcm,x=>Math.round(x*32767)/32768)};
  assert.equal(T.sameSound(cut(0,rate),again),true);
  assert.equal(T.sameSound(cut(0,rate),cut(0,rate+2400)),false);assert.equal(T.sameSound(cut(0,rate),cut(2400,rate+2400)),false);
});
/* ---- the online service ---- */
const PASS="a long test passcode",TEACH="a teachers passcode",CLASS="meerly-class-test-one",id="01234567-89ab-cdef-0123-456789abcdef";
function setup(){
  const m=new Map();let n=0,tries=0;
  const read=v=>typeof v==="string"?v:new TextDecoder().decode(v);
  const bucket={m,
    async get(k){const o=m.get(k);return o&&{etag:o.etag,body:o.v,text:async()=>read(o.v)}},
    async head(k){const o=m.get(k);return o?{etag:o.etag}:null},
    async put(k,v){if(v instanceof ReadableStream)v=new Uint8Array(await new Response(v).arrayBuffer());m.set(k,{v,etag:"e"+ ++n})},
    async delete(k){[].concat(k).forEach(x=>m.delete(x))},
    async list({prefix,cursor,limit}){const all=[...m.keys()].filter(k=>k.startsWith(prefix)).sort(),i=+cursor||0;
      return{objects:all.slice(i,i+(limit||3)).map(key=>({key,etag:m.get(key).etag,size:1})),truncated:i+3<all.length,cursor:String(i+3)}}};
  const env={LESSONS:bucket,OWNER_PASSCODE:PASS,TEACHER_PASSCODE:TEACH,TEACHER_TRIES:{limit:async()=>({success:++tries<=5})}};
  let token="";
  const call=async(method,path,body,auth=token)=>{
    if(body!=null&&typeof body!=="string")body=JSON.stringify(body);
    const r=await worker.fetch(new Request("https://x.test/teach/"+path,{method,body,headers:{...(auth?{Authorization:"Bearer "+auth}:{}),...(body?{"Content-Length":String(body.length)}:{})}}),env);
    return{status:r.status,body:await r.json().catch(()=>null)}};
  return{env,m,call,text:k=>m.has(k)?read(m.get(k).v):undefined,login:async(as=PASS)=>{const b=(await call("POST","login",as)).body;token=b.pass;return b}};
}
async function seed(){
  const s=setup(),put=(k,v)=>s.env.LESSONS.put(k,v);
  await put("lessons/Old/wavs/001.wav","o1");await put("lessons/Old/wavs/002.wav","o2");await put("lessons/Old/captions.txt","x\ny\n");
  await put("classes/"+CLASS+"/lessons.txt","Old\n");await put("classes/"+CLASS+"/assignment.txt","Old\n1-2\n");await put("classes/"+CLASS+"/version.txt","1");
  await s.login();return s;
}
const finish=async(s,x)=>{let r;do r=await s.call("POST","finish",x);while(r.body&&r.body.more);return r};
const stage=async(s,n,uid=id)=>{for(let i=1;i<=n;i++)assert.equal((await s.call("PUT","upload?id="+uid+"&file=00"+i+".wav","new"+i)).status,200);
  await s.call("PUT","upload?id="+uid+"&file=captions.txt","a\n")};

test("nothing works without the passcode, a long secret and the limiter",async()=>{
  const s=setup();
  for(const [m,p] of [["GET","home"],["GET","lesson?name=Old"],["PUT","upload?id="+id+"&file=001.wav"],["POST","finish"],["POST","practice"],["POST","list"],["POST","publish"],["POST","discard"]])
    assert.equal((await s.call(m,p,m==="GET"?null:"{}")).status,401,p);
  assert.equal((await s.call("POST","login","wrong")).status,401);
  await s.login();assert.equal((await s.call("GET","home")).status,200);
  const good=(await s.call("POST","login",PASS)).body.pass;
  assert.ok(Math.abs(+good.split(".")[1]-Date.now()-7*864e5)<1e4,"a pass lasts 7 days");
  assert.equal((await s.call("GET","home",null,good.replace(/\.\d/,".9"))).status,401);
  assert.equal((await s.call("GET","home",null,good.replace(/\d{13}/,"1000000000000"))).status,401);
  assert.equal((await s.call("GET","home",null,good.replace("owner","teacher"))).status,401);
  s.env.OWNER_PASSCODE="another long passcode";assert.equal((await s.call("GET","home",null,good)).status,401);
  delete s.env.TEACHER_PASSCODE;s.env.OWNER_PASSCODE="short";assert.equal((await s.call("POST","login","short")).status,503);
  s.env.OWNER_PASSCODE=PASS;delete s.env.TEACHER_TRIES;assert.equal((await s.call("POST","login",PASS)).status,503);
  assert.equal(s.m.size,0);
});
test("guessing is slowed down",async()=>{
  const s=setup();for(let i=0;i<5;i++)await s.call("POST","login","no");
  assert.equal((await s.call("POST","login",PASS)).status,429);
});
test("student links still cannot write",async()=>{
  const s=await seed(),r=await worker.fetch(new Request("https://x.test/?class="+CLASS,{method:"PUT",body:"x"}),s.env);
  assert.equal(r.status,405);
});
const home=async s=>(await s.call("GET","home")).body,one=async s=>(await home(s)).classes[0];
const publish=async(s,x)=>{let r;do r=await s.call("POST","publish",{id:x.id||id.replace("0","9"),...x});while(r.body&&r.body.more);return r};
const drop=async(s,x)=>{let r;x={id:crypto.randomUUID(),...x};do r=await s.call("POST","discard",x);while(r.body&&r.body.more);return r};
const lessonAt=async(s,n)=>(await home(s)).lessons.find(l=>l.name===n).change.at;
const add=async(s,name,n=1,uid=id)=>{await stage(s,n,uid);const r=await finish(s,{id:uid,name,count:n});assert.equal(r.status,200);
  const c=await one(s);assert.equal((await s.call("POST","list",{code:CLASS,base:c.base.list,rows:[...c.next.rows,name]})).status,200)};
const students=s=>JSON.stringify([...s.m.keys()].filter(k=>/^(lessons|classes)\//.test(k)).sort().map(k=>[k,s.text(k)]));
const view=async(s,pass,q)=>worker.fetch(new Request("https://x.test/teach/view/"+pass+"/?class="+CLASS+q),s.env);

test("nothing a teacher saves reaches students, and a teacher can't publish",async()=>{
  const s=await seed(),was=students(s),who=await s.login(TEACH);assert.equal(who.owner,false);
  await stage(s,1);assert.equal((await s.call("POST","finish",{id,name:"New one",count:2})).status,409);
  await add(s,"New one",2);
  assert.equal(s.text("preview/lessons/New one/002.wav"),"new2");
  let c=await one(s);
  c=(await s.call("POST","practice",{code:CLASS,base:c.base.practice,assignment:"New one\n1-1\n",note:"Slowly"})).body;
  assert.deepEqual(c.next,{rows:["Old","New one"],lessons:["Old","New one"],assignment:"New one\n1-1\n",note:"Slowly"});assert.deepEqual(c.lessons,["Old"]);
  for(const x of [{what:"lesson",name:"New one",at:await lessonAt(s,"New one")},{what:"practice",code:CLASS,at:c.practice.at},{what:"list",code:CLASS,at:c.list.at}])
    assert.equal((await publish(s,x)).status,403);
  assert.equal(students(s),was);
  assert.equal((await worker.fetch(new Request("https://x.test/?class="+CLASS+"&folder=New one"),s.env)).status,404);
  s.env.TEACHER_PASSCODE=PASS;assert.equal((await s.call("POST","login",PASS)).body.owner,false);
});
test("the owner publishes one change at a time, the lesson before the practice that needs it",async()=>{
  const s=await seed();await add(s,"New one",2);
  let c=await one(s);c=(await s.call("POST","practice",{code:CLASS,base:c.base.practice,assignment:"New one\n1-1\n",note:"Slowly"})).body;
  const p={what:"practice",code:CLASS,at:c.practice.at},l={what:"lesson",name:"New one",at:await lessonAt(s,"New one")};
  assert.equal((await publish(s,p)).body.error,"first");
  assert.equal((await publish(s,{...l,at:"2020"})).body.error,"newer");
  assert.equal((await publish(s,l)).status,200);assert.equal((await publish(s,l)).status,200);
  assert.equal(s.text("lessons/New one/002.wav"),"new2");assert.equal(s.text("classes/"+CLASS+"/lessons.txt"),"Old\nNew one\n");
  c=await one(s);assert.equal(c.list,null);assert.equal(s.text("classes/"+CLASS+"/assignment.txt"),"Old\n1-2\n");
  assert.equal((await publish(s,p)).status,200);c=await one(s);
  assert.equal(c.assignment,"New one\n1-1\n");assert.equal(c.note,"Slowly");assert.equal(c.practice,null);
  assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("preview/")),[]);
  assert.equal(s.text([...s.m.keys()].find(k=>/^backup\/[^/]+\/classes\/.*assignment\.txt$/.test(k))),"Old\n1-2\n");
  assert.notEqual(s.text("classes/"+CLASS+"/version.txt"),"1");
});
test("publishing over a lesson keeps the old copy, also after a lost connection",async()=>{
  const s=await seed();await stage(s,1);
  await s.env.LESSONS.put("classes/"+CLASS+"/assignment.txt","Old\n1\n");
  assert.equal((await finish(s,{id,name:"Old",count:1})).body.error,"exists");
  assert.equal((await finish(s,{id,name:"Old",count:1,replace:true})).status,200);
  assert.equal(s.text("lessons/Old/wavs/001.wav"),"o1");
  const x={what:"lesson",name:"Old",at:await lessonAt(s,"Old")},put=s.env.LESSONS.put;let failed=false;
  s.env.LESSONS.put=async(k,v)=>{if(!failed&&k==="lessons/Old/captions.txt"){failed=true;throw new Error("lost")}return put(k,v)};
  assert.equal((await publish(s,x)).status,503);assert.equal(s.text("lessons/Old/wavs/001.wav"),"o1");
  assert.equal((await publish(s,x)).status,200);
  assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("lessons/Old/")).sort(),["lessons/Old/001.wav","lessons/Old/captions.txt"]);
  const kept=[...s.m.keys()].filter(k=>k.startsWith("backup/"));
  assert.equal(kept.length,3);assert.equal(s.text(kept.find(k=>k.endsWith("captions.txt"))),"x\ny\n");
});
test("practice: unknown lessons and stale pages are refused, live text means no change",async()=>{
  const s=await seed(),c=await one(s),save=x=>s.call("POST","practice",{code:CLASS,base:c.base.practice,assignment:"Old\n2-2\n",note:"",...x});
  assert.equal((await save({assignment:"Nope\n1-2\n"})).body.error,"lesson");assert.equal((await save({code:"meerly-class-other"})).status,404);
  assert.equal((await save({note:"x".repeat(501)})).status,400);
  const d=(await save()).body;assert.ok(d.practice);assert.equal((await save()).body.error,"changed");
  assert.equal((await save({base:d.base.practice,assignment:"Old\n1-2\n"})).body.practice,null);
});
test("the list: order, taking a lesson out and bringing it back",async()=>{
  const s=await seed();for(const n of ["A","B"])await s.env.LESSONS.put("lessons/"+n+"/001.wav","x");
  await s.env.LESSONS.put("classes/"+CLASS+"/lessons.txt","Old\nA\nB\n");
  const save=async rows=>s.call("POST","list",{code:CLASS,base:(await one(s)).base.list,rows});
  assert.equal((await save(["A","B"])).body.error,"used");assert.equal((await save(["Old","Nope"])).body.error,"lesson");assert.equal((await save(["Old","Old"])).status,400);
  let c=(await save(["B","Old"])).body;assert.deepEqual(c.next.lessons,["B","Old"]);
  assert.equal((await publish(s,{what:"list",code:CLASS,at:c.list.at})).status,200);
  assert.equal(s.text("classes/"+CLASS+"/lessons.txt"),"B\nOld\n");assert.equal(s.text("lessons/A/001.wav"),"x");
  c=(await save(["B","A","Old"])).body;c=(await save(["B","Old"])).body;assert.equal(c.list,null);
  // a new lesson keeps its place while the rest of the list goes live
  await add(s,"New one");c=(await save(["New one","Old","B"])).body;
  assert.equal((await publish(s,{what:"list",code:CLASS,at:c.list.at})).status,200);
  assert.equal(s.text("classes/"+CLASS+"/lessons.txt"),"Old\nB\n");assert.deepEqual((await one(s)).next.lessons,["New one","Old","B"]);
  await publish(s,{what:"lesson",name:"New one",at:await lessonAt(s,"New one")});
  assert.equal(s.text("classes/"+CLASS+"/lessons.txt"),"New one\nOld\nB\n");assert.equal((await one(s)).list,null);
  // taken out of the preview practice and the list, but students still practise it
  c=await one(s);await s.call("POST","practice",{code:CLASS,base:c.base.practice,assignment:"B\n1-1\n",note:""});
  c=(await save(["New one","B"])).body;assert.equal((await publish(s,{what:"list",code:CLASS,at:c.list.at})).body.error,"practice");
});
test("folders: students get them only when published, and a lesson lands in its own",async()=>{
  const s=await seed();for(const n of ["A","B"])await s.env.LESSONS.put("lessons/"+n+"/001.wav","x");
  await s.env.LESSONS.put("classes/"+CLASS+"/lessons.txt","Old\nA\nB\n");
  const save=async rows=>s.call("POST","list",{code:CLASS,base:(await one(s)).base.list,rows}),live="classes/"+CLASS+"/lessons.txt";
  const student=async()=>(await (await worker.fetch(new Request("https://x.test/?class="+CLASS),s.env)).json()).filter(f=>f.mimeType==="folder").map(f=>[f.name,f.group]);
  for(const bad of ["#","# ","#Slokas","# a\nb","# "+"x".repeat(41)])assert.equal((await save(["Old",bad])).status,400,bad);
  assert.equal((await save(["# X","Old","# x"])).status,400);
  let c=(await save(["Old","# Slokas","B","# Veena","A"])).body;assert.deepEqual(c.next.lessons,["Old","B","A"]);
  assert.deepEqual(await student(),[["Old",undefined],["A",undefined],["B",undefined]]);
  // a new lesson brings its folder, the rest of the change still waits
  await add(s,"New one");c=(await save(["Old","# Slokas","B","New one","# Veena","A"])).body;
  await publish(s,{what:"lesson",name:"New one",at:await lessonAt(s,"New one")});
  assert.equal(s.text(live),"Old\nA\nB\n# Slokas\nNew one\n");
  c=await one(s);assert.equal((await publish(s,{what:"list",code:CLASS,at:c.list.at})).status,200);
  assert.deepEqual(await student(),[["Old",undefined],["B","Slokas"],["New one","Slokas"],["A","Veena"]]);assert.equal((await one(s)).list,null);
  const r=await worker.fetch(new Request("https://x.test/?class="+CLASS+"&folder="+encodeURIComponent("# Slokas")),s.env);assert.equal(r.status,404);
  // now the folder is live, a second new lesson goes inside it
  await add(s,"Two",1,"11234567-89ab-cdef-0123-456789abcdef");await save(["Old","# Slokas","Two","B","New one","# Veena","A"]);
  await publish(s,{what:"lesson",id:"21234567-89ab-cdef-0123-456789abcdef",name:"Two",at:await lessonAt(s,"Two")});
  assert.equal(s.text(live),"Old\n# Slokas\nTwo\nB\nNew one\n# Veena\nA\n");
});
test("checked lines are kept beside the notes, as line numbers",()=>{
  const L=[0,1,2].map(i=>({...T.line(i,i+1),w:["w"+i,""]}));assert.equal(T.docs(L)[2].length,0);
  L[0].done=L[2].done=true;assert.equal(JSON.stringify(T.docs(L)),JSON.stringify(["w0\nw1\nw2","",[1,3]]));
  assert.equal(T.texts(L,"")["captions.txt"],"w0\nw1\nw2\n");
});
test("lines for later stay with the notes, never in what students read",()=>{
  const L=[0,1,2,3].map(i=>({...T.line(i,i+1),w:["w"+i,""]})),J=JSON.stringify;L[3].done=true;L[3].t={id:"0123abcd",s:0,e:1.5,at:"d"};L[2].w[0]="x\ny # n";
  const docs=T.docs(L.slice(0,2),L.slice(2)),back=T.readLater(JSON.parse(J(docs)),2,4);
  assert.equal(docs[0],"w0\nw1");assert.equal(J(back.map(l=>[l.s,l.e,l.w,!!l.done,l.t||0])),J([[2,3,["x\ny # n",""],false,0],[3,4,["w3",""],true,L[3].t]]));
  assert.equal(J(T.docs(L.slice(0,2),back)),J(docs));
  for(const bad of [null,["",""],["","",[],"x"],["","",[],[{s:1,e:3,w:["",""]}]],["","",[],[{s:3,e:9,w:["",""]}]]])assert.equal(T.readLater(bad,2,4).length,0);
});
test("a whole recording: saved without lines, published, then split",async()=>{
  const s=await seed(),B=s.env.LESSONS,ID="31234567-89ab-cdef-0123-456789abcdef",src="0123abcd-recording.m4a",name="Song";
  const lines="Meerly full-song lesson\n"+src+"\nnot split yet\n",finish=x=>s.call("POST","finish",{id:ID,name,count:1,replace:false,keep:{},whole:src,...x});
  await B.put("uploads/"+ID+"/captions.txt","\n");await B.put("uploads/"+ID+"/lines.txt",lines);
  assert.equal((await finish()).body.error,"incomplete"); // the recording is not there yet
  await B.put("originals/Song/"+src,"SOUND");
  for(const x of [{whole:"../x.m4a"},{whole:"0123abcd-recording.webm"},{count:2}])assert.equal((await finish(x)).status,400);
  assert.equal((await finish()).status,200);
  assert.equal(s.text("preview/lessons/Song/000 - full.m4a"),"SOUND");
  const get=async()=>(await s.call("GET","home")).body.lessons.find(l=>l.name===name);
  let l=await get();assert.deepEqual([l.whole,l.liveWhole,l.count,l.live],[true,false,1,false]);
  assert.equal((await s.call("GET","lesson?name=Song")).body.source,src);
  let c=await one(s);await s.call("POST","list",{code:CLASS,base:c.base.list,rows:["Old","Song"]});
  await publish(s,{what:"lesson",name,at:await lessonAt(s,name)});
  assert.equal(s.text("lessons/Song/000 - full.m4a"),"SOUND");l=await get();assert.deepEqual([l.whole,l.liveWhole,l.count,l.live,l.change],[true,true,1,true,null]);
  const files=await (await worker.fetch(new Request("https://x.test/?class="+CLASS+"&folder=Song"),s.env)).json();
  assert.deepEqual(files.map(f=>f.name).sort(),["000 - full.m4a","captions.txt","lines.txt"]);
  // split later: the lines take its place, the full recording stays with the originals
  const ID2="41234567-89ab-cdef-0123-456789abcdef";for(const f of ["001.wav","002.wav","captions.txt","lines.txt"])await B.put("uploads/"+ID2+"/"+f,f==="lines.txt"?"Meerly full-song lesson\n"+src+"\n0:00-0:01\n0:01-0:02\n":"x");
  assert.equal((await s.call("POST","finish",{id:ID2,name,count:2,replace:true,keep:{}})).status,200);
  l=await get();assert.deepEqual([l.whole,l.liveWhole,l.count],[false,true,2]);
  await publish(s,{what:"lesson",id:"51234567-89ab-cdef-0123-456789abcdef",name,at:await lessonAt(s,name)});
  assert.equal(s.text("lessons/Song/000 - full.m4a"),undefined);assert.equal(s.text("lessons/Song/002.wav"),"x");assert.equal(s.text("originals/Song/"+src),"SOUND");
  l=await get();assert.deepEqual([l.whole,l.liveWhole,l.count],[false,false,2]);
});
test("practice of a whole recording is all of it, also once it is split",()=>{
  const whole=[{name:"Song",count:1,whole:true}],split=[{name:"Song",count:20}],r=T.checkPractice("Song",whole);
  assert.equal(r.text,"Song\n1-200\n");assert.equal(r.warnings.length,0);assert.equal(T.showPractice(r.text,whole),"Song\nall lines");
  assert.match(T.checkPractice("Song\n5-9",whole).warnings[0],/isn.t split yet/);
  const later=T.checkPractice(r.text,split);assert.equal(later.text,"Song\n1-20\n");assert.equal(later.warnings.length,0);assert.equal(T.showPractice(r.text,split),"Song\nall lines");
});
test("a range of lines: read, written for students, and checked in practice",()=>{
  const J=JSON.stringify,L=[0,1,2].map(i=>({...T.line(i,i+1),w:["w"+i,""]})),r=t=>J(T.readRange(t,20));
  assert.deepEqual(["11-20","5"," All lines ","","0-3","7-3","5-21","x"].map(r),["[11,20]","[5,5]","[1,20]","[1,20]","null","null","null","null"]);
  assert.equal(T.texts(L,"0123abcd-recording.wav",2)["lines.txt"].split("\n")[2],"from line 2");assert.equal(T.texts(L,"",2)["lines.txt"],"Meerly full-song lesson\n-\nfrom line 2\n");
  assert.equal(T.texts(L,"")["lines.txt"],undefined);
  const lessons=[{name:"Song",count:20,from:11,total:30}],c=t=>T.checkPractice(t,lessons);
  assert.equal(c("Song\nall").text,"Song\n11-20\n");assert.equal(T.showPractice("Song\n11-20\n",lessons),"Song\nall lines");
  assert.match(c("Song\n5-15").warnings[0],/from line 11, so they get lines 11-15/);assert.match(c("Song\n1-5").warnings[0],/won.t see it. It has lines 11-20/);
});
test("teach.html carries the version of its files: run node tools/teach-version.mjs",async()=>{
  const {stamped}=await import("../tools/teach-version.mjs"),[now,want]=stamped();assert.equal(now,want);assert.ok((now.match(/\?v=\w{8}"/g)||[]).length>9);
});
test("a new class: owner only, empty, open to students, never over another one",async()=>{
  const s=await seed(),make=name=>s.call("POST","class",{name}),was=students(s);
  for(const bad of ["","abc","1234","nj gk!","nj--gk","../x","nj-gk/a","abcdefghijklmnop"]){assert.equal((await make(bad)).status,400,bad);assert.ok(T.classProblem(bad),bad)}
  assert.equal((await make("test-one")).body.error,"taken");
  const c=(await make(T.className(" NJ GK Level1 "))).body;assert.deepEqual([c.code,c.lessons],["meerly-class-nj-gk-level1",[]]);
  const r=await worker.fetch(new Request("https://x.test/?class="+c.code),s.env);assert.equal(r.status,200);assert.deepEqual((await r.json()).map(f=>f.name),["version.txt"]);
  const l=await s.call("POST","list",{code:c.code,base:c.base.list,rows:["# Slokas","Old"]});assert.equal(l.status,200);
  assert.equal((await publish(s,{what:"list",code:c.code,at:l.body.list.at})).status,200);assert.equal(s.text("classes/"+c.code+"/lessons.txt"),"# Slokas\nOld\n");
  const now=students(s);assert.notEqual(now,was);await s.login(TEACH);assert.equal((await make("nj-gk-level3")).status,403);assert.equal(students(s),now);
});
test("deleting a class: owner only, kept in backup, lessons and other classes stay",async()=>{
  const s=await seed(),live="classes/"+CLASS+"/",mine=()=>[...s.m.keys()].filter(k=>k.includes(CLASS)&&!k.startsWith("backup/"));
  const c=(await s.call("POST","class",{name:"other"})).body;
  const first=(await home(s)).classes.find(x=>x.code===CLASS);assert.equal((await s.call("POST","list",{code:CLASS,base:first.base.list,rows:["# Slokas","Old"]})).status,200);
  const n=mine().length;await s.login(TEACH);assert.equal((await s.call("POST","dropclass",{code:CLASS})).status,403);assert.equal(mine().length,n);
  await s.login();assert.equal((await s.call("POST","dropclass",{code:"meerly-class-nope"})).status,404);assert.equal((await s.call("POST","dropclass",{code:CLASS})).status,200);
  assert.deepEqual(mine(),[]);assert.equal([...s.m.keys()].filter(k=>k.startsWith("backup/")).length,n);assert.equal(s.text("lessons/Old/captions.txt"),"x\ny\n");
  assert.deepEqual((await home(s)).classes.map(x=>x.code),[c.code]);assert.equal((await worker.fetch(new Request("https://x.test/?class="+CLASS),s.env)).status,403);
  assert.deepEqual((await s.call("POST","class",{name:"test-one"})).body.next.rows,[]);
});
test("tags: only the organizer sets them, in use at once, students untouched",async()=>{
  const s=await seed(),was=students(s);
  assert.deepEqual((await s.call("POST","tags",{name:"Old",tags:["GK Level 2","Veena"]})).body,{Old:["GK Level 2","Veena"]});
  assert.deepEqual((await home(s)).tags,{Old:["GK Level 2","Veena"]});assert.equal((await s.call("POST","tags",{name:"Nope",tags:["a"]})).status,409);
  await s.login(TEACH);assert.equal((await s.call("POST","tags",{name:"Old",tags:[]})).status,403);assert.equal(students(s),was);
});
test("finding lessons and placing them in a folder",()=>{
  const all=["Kunti Stuti","Dhyana Slokam","Vamana Part 1"].map(name=>({name})),tags={"Dhyana Slokam":["GK Level 2"]},find=t=>plain(T.findLessons(t,all,tags).map(l=>l.name));
  assert.deepEqual(find("kunti stutis"),["Kunti Stuti"]);assert.deepEqual(find("level 2"),["Dhyana Slokam"]);assert.deepEqual(find("part vam"),["Vamana Part 1"]);assert.deepEqual(find("zzzzzzzz"),[]);
  assert.ok(T.tagFits("GK Level 2","nj-gk-level2")&&!T.tagFits("GK Level 1","nj-gk-level2"));
  const rows=["a","# X","b","# Y","c"];
  assert.deepEqual(plain(T.placeIn(rows,"# X",["n"])),["a","# X","b","n","# Y","c"]);assert.deepEqual(plain(T.placeIn(rows,"",["n"])),["a","n","# X","b","# Y","c"]);
  assert.deepEqual(plain(T.placeIn(rows,"# Y",["n"])),["a","# X","b","# Y","c","n"]);assert.deepEqual(plain(T.placeIn(["a"],"# gone",["n"])),["n","a"]);
  assert.deepEqual(plain(T.orderFolders(rows,["# Y","# X"])),["a","# Y","c","# X","b"]);
});
test("going back to live removes only the change, and a new lesson in use stays",async()=>{
  const s=await seed(),was=students(s);await add(s,"New one");
  let c=await one(s);c=(await s.call("POST","practice",{code:CLASS,base:c.base.practice,assignment:"New one\n1-1\n",note:""})).body;
  const x={what:"lesson",name:"New one",at:await lessonAt(s,"New one")};
  assert.equal((await drop(s,x)).body.error,"used");
  assert.equal((await drop(s,{what:"practice",code:CLASS,at:"old"})).body.error,"newer");
  assert.equal((await drop(s,{what:"practice",code:CLASS,at:c.practice.at})).status,200);
  assert.equal((await drop(s,x)).status,200);
  assert.deepEqual((await one(s)).next.lessons,["Old"]);assert.equal(students(s),was);
  assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("preview/")),[]);
});
test("deleted or reverted work is kept in backup, in steps, with the recording left alone",async()=>{
  const s=await seed(),n=40;await s.env.LESSONS.put("originals/New one/01234567-recording.m4a","rec");
  for(let i=1;i<=n;i++)await s.env.LESSONS.put("uploads/"+id+"/"+String(i).padStart(3,"0")+".wav","n"+i);
  await s.env.LESSONS.put("uploads/"+id+"/captions.txt","mine");await finish(s,{id,name:"New one",count:n});
  const x={id:id.replace("0","8"),what:"lesson",name:"New one",at:await lessonAt(s,"New one")};
  assert.equal((await s.call("POST","discard",x)).body.more,true);assert.equal(s.text("preview/lessons/New one/040.wav"),"n40");
  assert.equal((await drop(s,x)).status,200);assert.equal((await drop(s,x)).status,200);
  const kept=[...s.m.keys()].filter(k=>/^backup\/[^/]+\/preview\/lessons\/New one\//.test(k));
  assert.equal(kept.length,n+2);assert.equal(s.text(kept.find(k=>k.endsWith("captions.txt"))),"mine");
  assert.equal(s.text("originals/New one/01234567-recording.m4a"),"rec");assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("preview/")),[]);
  let c=await one(s);c=(await s.call("POST","practice",{code:CLASS,base:c.base.practice,assignment:"Old\n2-2\n",note:"Hi"})).body;
  await drop(s,{what:"practice",code:CLASS,at:c.practice.at});
  assert.equal(s.text([...s.m.keys()].find(k=>/^backup\/.*\/preview\/classes\/.*note\.txt$/.test(k))),"Hi");
});
test("the preview answers like the student service, with the changes in place",async()=>{
  const s=await seed(),{view:pass}=await s.login();await stage(s,1);await finish(s,{id,name:"Old",count:1,replace:true});
  const top=await(await view(s,pass,"&folder=")).json();assert.deepEqual(top.map(f=>f.name),["Old","assignment.txt","version.txt"]);
  const files=await(await view(s,pass,"&folder=Old")).json();assert.equal(files.length,2);
  const clip=files.find(f=>/wav$/.test(f.name));
  assert.equal(await(await view(s,pass,clip.id.startsWith("?")?clip.id.replace("?","&"):"&file="+clip.id)).text(),"new1");
  assert.equal((await view(s,pass,"&file=Old/notes.json")).status,404);
  assert.equal((await view(s,pass.replace("view","owner"),"&folder=")).status,403);
  assert.equal((await s.call("GET","home",undefined,pass)).status,401);
  const r=await worker.fetch(new Request("https://x.test/teach/view/"+pass+"/?class="+CLASS,{method:"PUT",body:"x"}),s.env);assert.equal(r.status,401);
});
test("only the paths a lesson needs can be written or read",async()=>{
  const s=await seed(),n=s.m.size;
  for(const p of ["upload?id=x&file=001.wav","upload?id="+id+"&file=../x.wav","upload?id="+id+"&file=page.html","recording?name=../x&file=01234567-recording.m4a","recording?name=Old&file=001.wav"])
    assert.equal((await s.call("PUT",p,"x")).status,400,p);
  for(const f of ["captions.txt","../../classes/"+CLASS+"/lessons.txt"])assert.equal((await s.call("GET","file?name=Old&file="+encodeURIComponent(f))).status,404);
  assert.equal(s.m.size,n);
  const rec="recording?name=Old&file=01234567-recording.m4a";
  await s.call("PUT",rec,"first");await s.call("PUT",rec,"second");
  assert.equal(s.text("originals/Old/01234567-recording.m4a"),"first");
});
test("only changed clips are uploaded, and kept ones may change places",async()=>{
  const s=await seed(),up=(id,f,v)=>s.call("PUT","upload?id="+id+"&file="+f,v),ids=["1","2","3","4"].map(n=>id.slice(0,-1)+n);
  const finish=async x=>{let r;do r=await s.call("POST","finish",{name:"Old",replace:true,...x});while(r.body.more);return r};
  let l=(await s.call("GET","lesson?name=Old")).body;assert.deepEqual(l.clips,["wavs/001.wav","wavs/002.wav"]);
  // from live: line 1 is new, line 2 was line 1, line 3 was line 2
  await up(ids[0],"001.wav","new");await up(ids[0],"captions.txt","n\nx\ny\n");
  assert.equal((await finish({id:ids[0],count:3,keep:{"002.wav":[l.clips[0],l.tags[0]],"003.wav":[l.clips[1],l.tags[1]]}})).status,200);
  const clips=()=>["001","002","003"].map(n=>s.text("preview/lessons/Old/"+n+".wav"));
  assert.deepEqual(clips(),["new","o1","o2"]);assert.equal(s.text("lessons/Old/wavs/001.wav"),"o1");
  // from the preview, in place: all three trade places, nothing uploaded but words
  l=(await s.call("GET","lesson?name=Old")).body;await up(ids[1],"captions.txt","y\nn\nx\n");
  await finish({id:ids[1],count:3,keep:{"001.wav":[l.clips[2],l.tags[2]],"002.wav":[l.clips[0],l.tags[0]],"003.wav":[l.clips[1],l.tags[1]]}});
  assert.deepEqual(clips(),["o2","new","o1"]);assert.equal([...s.m.keys()].filter(k=>/^uploads.*wav$/.test(k)).length,0);
  // only words changed: no sound is copied again
  const q=(await s.call("GET","lesson?name=Old")).body,uid="0123abcd-0000-4000-8000-00000000beef",wavs=[],was=s.env.LESSONS.put;
  s.env.LESSONS.put=function(k,...a){if(/wav$/.test(k))wavs.push(k);return was.call(this,k,...a)};
  await up(uid,"captions.txt","q\nn\nx\n");assert.equal((await finish({id:uid,count:3,keep:Object.fromEntries([1,2,3].map((n,i)=>["00"+n+".wav",[q.clips[i],q.tags[i]]]))})).status,200);
  s.env.LESSONS.put=was;assert.deepEqual(wavs,[]);assert.deepEqual(clips(),["o2","new","o1"]);assert.equal(s.text("preview/lessons/Old/captions.txt"),"q\nn\nx\n");
  // a clip that is no longer the one that was opened is refused, and the preview stays
  await up(ids[2],"captions.txt","a\n");
  const bad=await finish({id:ids[2],count:1,keep:{"001.wav":["001.wav",l.tags[0]]}});assert.deepEqual([bad.status,bad.body.error],[409,"stale"]);
  assert.deepEqual(clips(),["o2","new","o1"]);assert.ok(s.text("preview/lessons/Old/about.json"));
  // no reading outside the lesson, and a missing line is still noticed
  for(const k of [["../x/001.wav","e1"],["001.wav"],["captions.txt","e1"]])assert.equal((await finish({id:ids[3],count:1,keep:{"001.wav":k}})).status,400);
  await up(ids[3],"captions.txt","a\n");assert.equal((await finish({id:ids[3],count:2,keep:{"001.wav":["001.wav","e1"]}})).body.error,"incomplete");
});
test("changes that need each other are published in the right order",async()=>{
  const s=await seed(),ids=["1","2","3","4"].map(n=>id.slice(0,-1)+n),home=async()=>(await s.call("GET","home")).body;
  const save=async(i,n)=>{for(let k=1;k<=n;k++)await s.call("PUT","upload?id="+ids[i]+"&file=00"+k+".wav","c"+k);await s.call("PUT","upload?id="+ids[i]+"&file=captions.txt","a");let r;do r=await s.call("POST","finish",{id:ids[i],name:"Old",count:n,replace:true});while(r.body.more)};
  const lesson=async i=>{const x={what:"lesson",id:ids[i],name:"Old",at:(await home()).lessons.find(l=>l.name==="Old").change.at};let r;do r=await s.call("POST","publish",x);while(r.body.more);return r};
  const practice=async t=>{const c=(await home()).classes[0];assert.equal((await s.call("POST","practice",{code:c.code,assignment:t,note:"",base:c.base.practice})).status,200)};
  const push=async()=>{const c=(await home()).classes[0];return s.call("POST","publish",{what:"practice",code:c.code,at:c.practice.at})};
  // line 3 is only in the waiting lesson
  await save(0,3);assert.equal((await home()).lessons.find(l=>l.name==="Old").liveCount,2);await practice("Old\n3\n");
  assert.equal((await push()).body.error,"first");assert.equal((await lesson(1)).status,200);assert.equal((await push()).status,200);
  // students practise line 3, and the new version has one line
  await save(2,1);assert.equal((await lesson(3)).body.error,"practice");await practice("Old\n1\n");assert.equal((await push()).status,200);assert.equal((await lesson(3)).status,200);
});
test("a line recorded again: teachers' files stay apart, and unused takes go to backup",async()=>{
  const s=await seed(),up=(id,f,v)=>s.call("PUT","upload?id="+id+"&file="+f,v),ids=["1","2","3","4","5"].map(n=>id.slice(0,-1)+n);
  const run=async(path,x)=>{let r;do r=await s.call("POST",path,{name:"Old",...x});while(r.body.more);return r};
  const open=async()=>(await s.call("GET","lesson?name=Old")).body,publish=async id=>run("publish",{what:"lesson",id,at:(await open(),(await s.call("GET","home")).body.lessons.find(l=>l.name==="Old").change.at)});
  let l=await open();assert.equal(l.modified,"");
  // the live clip becomes the kept original, unopened
  for(const [f,v] of [["002.wav","new2"],["take-0000000a.wav","whole take"],["captions.txt","x\ny\n"],["modified.json","[1]"]])assert.equal((await up(ids[0],f,v)).status,200);
  assert.equal((await run("finish",{id:ids[0],count:2,replace:true,keep:{"001.wav":[l.clips[0],l.tags[0]],"original-0000000a.wav":[l.clips[1],l.tags[1]]}})).status,200);
  assert.equal(s.text("preview/lessons/Old/original-0000000a.wav"),"o2");assert.equal((await open()).modified,"[1]");assert.equal((await open()).clips.length,2);
  assert.equal((await publish(ids[1])).status,200);
  assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("lessons/Old/")).sort(),["lessons/Old/001.wav","lessons/Old/002.wav","lessons/Old/captions.txt"]);
  assert.equal(s.text("originals/Old/take-0000000a.wav"),"whole take");assert.equal((await open()).modified,"[1]");
  // words only: the take is taken along from originals/
  l=await open();await up(ids[2],"captions.txt","x\nz\n");await up(ids[2],"modified.json","[1]");
  const tk=["take-0000000a.wav","original-0000000a.wav"];
  await run("finish",{id:ids[2],count:2,replace:true,keep:{"001.wav":[l.clips[0],l.tags[0]],"002.wav":[l.clips[1],l.tags[1]],...Object.fromEntries(tk.map(f=>[f,[f]]))}});
  assert.equal(s.text("preview/lessons/Old/take-0000000a.wav"),"whole take");
  // back to the original: the line is that clip again, and publishing puts the take in backup
  l=await open();await up(ids[3],"captions.txt","x\ny\n");
  await run("finish",{id:ids[3],count:2,replace:true,keep:{"001.wav":[l.clips[0],l.tags[0]],"002.wav":["original-0000000a.wav"]}});
  assert.equal(s.text("preview/lessons/Old/002.wav"),"o2");await publish(ids[4]);
  assert.equal(s.text("lessons/Old/002.wav"),"o2");assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("originals/Old/")),[]);
  for(const f of [...tk,"modified.json"])assert.ok([...s.m.keys()].some(k=>k.startsWith("backup/")&&k.endsWith("lessons/Old/"+f)),f);
});
test("a line recorded again keeps its place, and students get its new length",()=>{
  const L=[T.line(1,3),T.line(3.5,5)];L[1].t={id:"0000000a",s:.5,e:4.25,at:"2026-12-23"};
  assert.equal(T.texts(L,"a.m4a")["lines.txt"].trim().split("\n")[3],"0:03.50-0:07.25");
  const m=plain(T.modified(L,"a.m4a"));assert.deepEqual(m,[{line:2,change:"recorded again",take:"take-0000000a.wav",start:.5,end:4.25,original:{start:3.5,end:5},date:"2026-12-23"}]);
  assert.deepEqual(plain([...T.readModified(JSON.stringify(m),2)]),[[1,{t:{id:"0000000a",s:.5,e:4.25,at:"2026-12-23"},take:"take-0000000a.wav",clip:"",s:3.5,e:5}]]);
  assert.equal(plain(T.modified(L,""))[0].original.clip,"original-0000000a.wav");
  for(const bad of ["","{}","null","[null]",JSON.stringify(m.map(x=>({...x,take:"../x"}))),JSON.stringify(m.map(x=>({...x,line:3})))])assert.equal(T.readModified(bad,2).size,0);
  const p=Float32Array.from({length:24000},(_,i)=>Math.sin(i*.1)*.1),q=T.level(p,24000,T.loud(p,24000,0,1)*3);assert.ok(Math.abs(q[100]/p[100]-3)<.01);
  assert.ok(Math.max(...T.level(p,24000,5))<.98);
});
test("a long lesson is copied in steps, all backups before any replacement",async()=>{
  const s=await seed(),n=60;
  for(let i=1;i<=n;i++)await s.env.LESSONS.put("uploads/"+id+"/"+String(i).padStart(3,"0")+".wav","n"+i);
  await s.env.LESSONS.put("uploads/"+id+"/captions.txt","a");
  assert.equal((await finish(s,{id,name:"Old",count:n,replace:true})).status,200);
  const x={what:"lesson",name:"Old",at:await lessonAt(s,"Old"),id:id.replace("0","9")};
  assert.equal((await s.call("POST","publish",x)).body.more,true);
  assert.equal(s.text("lessons/Old/captions.txt"),"x\ny\n");
  assert.equal([...s.m.keys()].filter(k=>k.startsWith("backup/")).length,3);
  assert.equal((await publish(s,x)).status,200);
  assert.equal([...s.m.keys()].filter(k=>k.startsWith("lessons/Old/")).length,n+1);
});
test("splitting from a point leaves earlier pauses and left out parts alone",()=>{
  const L=T.atPauses(quiet,0,8.4,0,5.2);           // after the breath and the first pause
  assert.equal(L.length,2);assert.ok(L[0].s<.6&&Math.abs(L[0].e-5.96)<.05);
  const S=T.atPauses(quiet,0,8.4,0,0,[{s:0,e:3}]); // the first line is left out
  assert.equal(S.length,3);assert.ok(S[0].s>=3);
  assert.equal(T.atPauses(quiet,0,8.4,2,0,[{s:0,e:3}]).length,2);
  T.everySeconds(quiet,0,8.4,1,[{s:3,e:6}]).forEach(l=>assert.ok(l.e<=3||l.s>=6,JSON.stringify(l)));
});
test("leaving out a piece keeps every word, and putting it back undoes that",()=>{
  const L=[0,1,2,3].map(i=>T.line(i,i+1));T.fill(L,["a","b","c","d"],0);
  T.wordsUp(L,0,0);const gone=L.shift();
  assert.deepEqual(L.map(l=>l.w[0]),["a","b","c\nd"]);
  L.unshift(gone);T.wordsDown(L,0,0);assert.deepEqual(L.map(l=>l.w[0]),["a","b","c","d"]);
  T.wordsUp(L,3,0);L.pop();assert.deepEqual(L.map(l=>l.w[0]),["a","b","c\nd"]);
  L.push(T.line(3,4));T.wordsDown(L,3,0);assert.deepEqual(L.map(l=>l.w[0]),["a","b","c","d"]);
});
test("no line starts, ends or consists of silence, and a pause inside stays",()=>{
  // a click alone between two pauses, then a line with a breath, then a click at the end
  const [pcm,rate]=chant([[0,1],[.05,1],[2,1],[1,.4],[1,1.2],[.05,1],[2,1],[.05,.5]]),q=T.listen(pcm,rate).quiet,end=pcm.length/rate;
  const close=(l,s,e)=>assert.ok(Math.abs(l.s-s)<.1&&Math.abs(l.e-e)<.1,JSON.stringify([l.s,l.e,s,e]));
  let L=T.atPauses(q,0,end,3);
  assert.equal(L.length,3);close(L[0],2.05,4.05);close(L[1],5.05,7.45);close(L[2],9.7,11.7);
  assert.equal(T.atPauses(q,0,end,0).length,4);
  L=T.everySeconds(q,0,end,1);
  L.forEach(l=>{assert.ok(T.sound(q,l.s,l.e)>=.2);const w=T.trim(q,l.s,l.e);assert.ok(Math.abs(w.s-l.s)<.07&&Math.abs(w.e-l.e)<.07,JSON.stringify(l))});
});
test("notes after # stay with their row and never count as words",()=>{
  const text="# ask\na one\n\nb  # fix\n\u200b\nd\n# last";
  const c=T.chunks(text);
  assert.deepEqual(plain(c),["# ask\na one","b  # fix","\u200b","d\n# last"]);
  assert.deepEqual(plain(T.plain(text)),["a one","b","d"]);assert.deepEqual(plain(T.notes(text)),["ask","fix","last"]);
  const L=[0,1,2,3].map(i=>T.line(i,i+1));T.fill(L,c,0);
  assert.deepEqual(plain(L.map(l=>l.w[0])),["# ask\na one","b  # fix","","d\n# last"]);
  assert.deepEqual(plain(T.chunks(T.doc(L,0))),plain(c));
  assert.equal(T.reword("# ask\nb  # fix","new"),"# ask\nnew  # fix");
  T.joinWords(L[0],L[1],0);assert.equal(L[0].w[0],"# ask\na one b  # fix");
});
test("rows without a cut wait in the last line, and notes alone are kept",()=>{
  const L=[0,1,2,3].map(i=>T.line(i,i+1));T.fill(L,T.chunks("a\nb\nc\nd\ne  # check\nf"),0);
  assert.equal(L[3].w[0],"d\ne  # check\nf");
  T.fill(L,T.chunks("# only a note"),0);assert.equal(L[0].w[0],"# only a note");
  assert.deepEqual(plain(T.plain(T.doc(L,0))),[]);assert.match(T.doc(L,0),/# only a note/);
});
test("notes are kept for teachers, backed up, and out of the students' folder",async()=>{
  const s=await seed(),send=async(uid,t)=>{await stage(s,1,uid);await s.call("PUT","upload?id="+uid+"&file=notes.json",t);await finish(s,{id:uid,name:"Noted",count:1,replace:true});
    assert.equal((await s.call("GET","lesson?name=Noted")).body.notes,t);return publish(s,{what:"lesson",name:"Noted",id:uid.replace("4","5"),at:await lessonAt(s,"Noted")})};
  assert.equal((await send(id,'["a # one",""]')).status,200);
  assert.equal(s.text("lessons/Noted/notes.json"),undefined);
  assert.equal((await s.call("GET","lesson?name=Noted")).body.notes,'["a # one",""]');
  assert.equal((await send(id.replace("0","1"),'["a",""]')).status,200);
  assert.equal(s.text("originals/Noted/notes.json"),'["a",""]');
  assert.equal(s.text([...s.m.keys()].find(k=>/^backup\/.*notes\.json$/.test(k))),'["a # one",""]');
});
test("written words: Devanagari becomes the spelling the lessons use",()=>{
  for(const [d,e] of [["वनमालाधारिणम्","vanamaladharinam"],["शुक्लाम्बरधरं विष्णुं","shuklambaradharam vishnum"],["गुरुः साक्षात् परं ब्रह्म","guruh sakshat param brahma"],["कृष्णाय","krishnaya"],["संकीर्तनं यस्य","sankirtanam yasya"],["ॐ नमः । १०","om namah 10"],["",""]])assert.equal(T.english(d),e);
  // moments: 1 1 0 1 2 2 with letters x, y
  const m=[1,1,0,1,2,2].flatMap(i=>[0,1,2].map(j=>+(i===j)));
  assert.equal(T.reading(m,6,3,["","x","|"]),"xx");
  assert.equal(T.reading([0,1,2,1,3].flatMap(i=>[0,1,2,3].map(j=>+(i===j))),5,4,["क","्","्","े"]),"के");
  const a=T.forModel(song[0],8000,.5,1.5);assert.equal(a.length,16000);
  assert.ok(Math.abs(a.reduce((n,x)=>n+x*x,0)/a.length-1)<.01);
});
test("a photo of a page: shade goes, bent rows are level again, letters get one size",()=>{
  const P=globalThis.MeerlyPage,w=700,h=500,grey=new Uint8Array(w*h);
  // eight rows of strokes that sag to the right, on paper that gets darker
  const sag=x=>Math.round(18*(x/w)**2);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=y-sag(x)-30,ink=v>=0&&v%55<20&&v<440&&x>40&&x<660&&x%14<5;grey[y*w+x]=(ink?60:200)-x*.08}
  const c=P.clean(grey,w,h),dark=y=>{let n=0;for(let x=0;x<c.w;x++)n+=c.d[y*c.w+x]<128;return n},full=[...Array(c.h).keys()].map(dark),top=Math.max(...full);
  // level rows are either full or empty; bent ones would be in between nearly everywhere
  const between=full.filter(n=>n>top*.15&&n<top*.85).length/c.h;assert.ok(between<.12,"between "+between);
  assert.ok(c.w>w&&c.d.length===c.w*c.h);assert.equal(new TextDecoder().decode(P.pgm(c).slice(0,3)),"P5\n");
  assert.ok(P.clean(new Uint8Array(100*80).fill(200),100,80).d.every(v=>v===255),"an empty page stays empty");
});
test("what was read from a page is only words, a row for each printed line",()=>{
  const P=globalThis.MeerlyPage;
  assert.deepEqual(plain(P.tidy("श्रीमद्भागवत ध्यानम्\u200c “~\n\n)\n| गोविन्द ॥ गोविन्द ॥ जय u\nनमो नमः ॥ १२ ॥\nक\nॐ")),["श्रीमद्भागवत ध्यानम्","गोविन्द गोविन्द जय","नमो नमः","ॐ"]);
  assert.deepEqual(plain(P.tidy("शशिवर्ण॑ चतुर्भुजम्")),["शशिवर्णं चतुर्भुजम्"]);
});
test("the word model needs a pass, and only its own files can be read",async()=>{
  const s=await seed();await s.env.LESSONS.put("models/a-1.onnx","m");
  assert.equal((await s.call("GET","model?file=a-1.onnx",undefined,"")).status,401);
  assert.equal((await s.call("GET","model?file=a-1.onnx")).status,200);
  for(const f of ["../lessons/Old/captions.txt","b.onnx","a-1.txt"])assert.equal((await s.call("GET","model?file="+encodeURIComponent(f))).status,404);
});

test("volume: lessons end up alike, once, and only the volume changes",()=>{
  const rate=24000,tone=(by,n=rate)=>Float32Array.from({length:n},(_,i)=>Math.sin(i*.1)*by*(i%4000<3000?1:.2)),glue=a=>{const o=new Float32Array(a.length*rate);a.forEach((x,i)=>o.set(x,i*rate));return o};
  const L=n=>Array.from({length:n},(_,i)=>({s:i,e:i+1})),loud=x=>T.loud(x,rate,0,1);
  const run=a=>{const v=T.volumes(glue(a),rate,L(a.length));return[v,a.map((x,i)=>v[i]?T.louder(x,rate,v[i]):x)]};
  const [v,soft]=run([.05,.06,.05].map(x=>tone(x))),[,high]=run([.7,.8,.7].map(x=>tone(x)));
  assert.ok(Math.abs(20*Math.log10(loud(soft[0])/loud(high[0])))<1);
  assert.equal(v[0],v[1],"the lesson moves as one, so a louder line stays louder");
  assert.deepEqual([...run(soft)[0]],[0,0,0],"saving again changes nothing");
  const [w]=run([.05,.05,.01,.0008].map(x=>tone(x)));assert.equal(w[2],18,"up to a limit");assert.ok(Math.abs(w[3]-w[0])<.2,"a near silence is not pulled up");
  assert.deepEqual([...T.volumes(new Float32Array(rate),rate,L(1))],[0]);
  const spiky=tone(.1);for(let i=5000;i<5040;i++)spiky[i]*=9;const up=T.louder(spiky,rate,12);
  assert.ok(Math.max(...up.map(Math.abs))<.9);assert.ok(Math.abs(up[15]/spiky[15]-10**(12/20))<.01);
  const p={pcm:tone(.1),rate},q={pcm:T.louder(tone(.1),rate,6),rate};
  assert.equal(T.sameSound(p,q),false);assert.equal(T.sameButVolume(p,q),true);
  assert.equal(T.sameButVolume(p,{pcm:Float32Array.from({length:rate},(_,i)=>Math.sin(i*.23)*.1),rate}),false);
});

test("a page is read in Devanagari or in English letters",()=>{
  const P=globalThis.MeerlyPage;
  const en="Shuklambaradharam vishnum\nśaśivarṇaṃ caturbhujam |\n|| 1 ||\n\nHari-om 'smi 12 u",dev="शशिवर्णं चतुर्भुजम् ।\nनमो नमः ॥";
  assert.deepEqual(plain(P.choose(en,1)),["Shuklambaradharam vishnum","sasivarnam caturbhujam","Hari-om 'smi u"]);
  assert.deepEqual(plain(P.choose(dev+"\nab",0)),["शशिवर्णं चतुर्भुजम्","नमो नमः"]);
  assert.equal(P.choose(dev+"\n"+en,1).length,2);assert.equal(P.choose(dev+"\n"+en,0).length,3);
  assert.deepEqual([P.script(en),P.script(dev),P.script("")],[0,1,0]);
});
