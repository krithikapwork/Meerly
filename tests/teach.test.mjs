import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import worker from "../worker/index.mjs";

/* ---- page rules ---- */
const el={textContent:"",src:""};
const window={};
vm.runInNewContext(["shared/helpers","teach/core","teach/writer"].map(f=>readFileSync(new URL("../js/"+f+".js",import.meta.url),"utf8")).join("\n"),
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
test("practice text: every mistake is named, good text is tidied",()=>{
  const ok=T.checkPractice("prahlada\r\n\n lines 1 – 10\nDhyana Slokam\n5",lessons);
  assert.deepEqual(plain(ok.problems),[]);assert.equal(ok.text,"Prahlada\n1-10\nDhyana Slokam\n5-5\n");
  const bad=T.checkPractice("Pralada\n1-4\nPrahlada\nDhyana Slokam\n9-30\n3-4\nPrahlada\n5-2",lessons).problems;
  assert.equal(bad.length,5);assert.match(bad[0],/Did you mean Prahlada/);assert.match(bad[2],/only 21 lines/);
  assert.equal(T.checkPractice("",lessons).text,"");
});
test("next lines move on, stop at the end, and report a finished lesson",()=>{
  const go=t=>T.nextLines(T.checkPractice(t,lessons).items,lessons);
  assert.deepEqual(plain(go("Prahlada\n1-10").items[0]),{lessonName:"Prahlada",start:11,end:20});
  assert.equal(go("Dhyana Slokam\n11-20").items[0].end,21);
  const f=go("Prahlada\n11-20");assert.equal(f.items[0].start,11);assert.deepEqual(plain(f.finished),["Prahlada"]);
});
test("lesson names that would break a folder or a practice list are refused",()=>{
  for(const n of ["","a/b",".x","1-10","12","x".repeat(81)])assert.ok(T.nameProblem(n),n);
  assert.equal(T.nameProblem("Bhishma Stuti"),"");
});

/* ---- the online service ---- */
const PASS="a long test passcode",CLASS="meerly-class-test-one",id="01234567-89ab-cdef-0123-456789abcdef";
function setup(){
  const m=new Map();let n=0,tries=0;
  const read=v=>typeof v==="string"?v:new TextDecoder().decode(v);
  const bucket={m,
    async get(k){const o=m.get(k);return o&&{etag:o.etag,body:o.v,text:async()=>read(o.v)}},
    async head(k){const o=m.get(k);return o?{etag:o.etag}:null},
    async put(k,v){if(v instanceof ReadableStream)v=new Uint8Array(await new Response(v).arrayBuffer());m.set(k,{v,etag:"e"+ ++n})},
    async delete(k){[].concat(k).forEach(x=>m.delete(x))},
    async list({prefix,cursor}){const all=[...m.keys()].filter(k=>k.startsWith(prefix)).sort(),i=+cursor||0;
      return{objects:all.slice(i,i+3).map(key=>({key})),truncated:i+3<all.length,cursor:String(i+3)}}};
  const env={LESSONS:bucket,TEACHER_PASSCODE:PASS,TEACHER_TRIES:{limit:async()=>({success:++tries<=5})}};
  let token="";
  const call=async(method,path,body,auth=token)=>{
    if(body!=null&&typeof body!=="string")body=JSON.stringify(body);
    const r=await worker.fetch(new Request("https://x.test/teach/"+path,{method,body,headers:{...(auth?{Authorization:"Bearer "+auth}:{}),...(body?{"Content-Length":String(body.length)}:{})}}),env);
    return{status:r.status,body:await r.json().catch(()=>null)}};
  return{env,m,call,text:k=>m.has(k)?read(m.get(k).v):undefined,login:async()=>{token=(await call("POST","login",PASS)).body.pass}};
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
  for(const [m,p] of [["GET","home"],["GET","lesson?name=Old"],["PUT","upload?id="+id+"&file=001.wav"],["POST","finish"],["POST","practice"]])
    assert.equal((await s.call(m,p,m==="GET"?null:"{}")).status,401,p);
  assert.equal((await s.call("POST","login","wrong")).status,401);
  await s.login();assert.equal((await s.call("GET","home")).status,200);
  const good=(await s.call("POST","login",PASS)).body.pass;
  assert.equal((await s.call("GET","home",null,"9"+good.slice(1))).status,401);
  assert.equal((await s.call("GET","home",null,"1000000000000."+good.slice(14))).status,401);
  s.env.TEACHER_PASSCODE="another long passcode";assert.equal((await s.call("GET","home",null,good)).status,401);
  s.env.TEACHER_PASSCODE="short";assert.equal((await s.call("POST","login","short")).status,503);
  s.env.TEACHER_PASSCODE=PASS;delete s.env.TEACHER_TRIES;assert.equal((await s.call("POST","login",PASS)).status,503);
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
test("a new lesson appears only when complete, and repeating is safe",async()=>{
  const s=await seed(),done={id,name:"New one",count:2,replace:false};
  await stage(s,1);assert.equal((await s.call("POST","finish",done)).status,409);
  assert.equal(s.text("lessons/New one/001.wav"),undefined);
  await stage(s,2);assert.equal((await s.call("POST","finish",done)).status,200);
  assert.equal(s.text("lessons/New one/002.wav"),"new2");
  assert.equal(s.text("classes/"+CLASS+"/lessons.txt"),"Old\n");assert.equal(s.text("classes/"+CLASS+"/version.txt"),"1");
  assert.equal((await s.call("POST","finish",done)).status,200);
  assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("uploads/")),["uploads/"+id+"/done"]);
});
test("replacing needs a yes, keeps the old copy, and leaves no old clips",async()=>{
  const s=await seed(),done={id,name:"Old",count:1};
  await stage(s,1);
  assert.equal((await s.call("POST","finish",done)).body.error,"exists");assert.equal(s.text("lessons/Old/wavs/001.wav"),"o1");
  // a connection lost half way must not back up the half-new lesson over the old one
  const put=s.env.LESSONS.put;let failed=false;
  s.env.LESSONS.put=async(k,v)=>{if(!failed&&k==="lessons/Old/captions.txt"){failed=true;throw new Error("lost")}return put(k,v)};
  assert.equal((await finish(s,{...done,replace:true})).status,503);
  assert.equal(s.text("lessons/Old/wavs/001.wav"),"o1");
  assert.equal((await finish(s,{...done,replace:true})).status,200);
  assert.deepEqual([...s.m.keys()].filter(k=>k.startsWith("lessons/Old/")).sort(),["lessons/Old/001.wav","lessons/Old/captions.txt"]);
  const kept=[...s.m.keys()].filter(k=>k.startsWith("originals/backup-"));
  assert.equal(kept.length,3);assert.equal(s.text(kept.find(k=>k.endsWith("captions.txt"))),"x\ny\n");
  assert.notEqual(s.text("classes/"+CLASS+"/version.txt"),"1");
});
test("practice: saved, lesson joins the class, old text kept, stale pages refused",async()=>{
  const s=await seed();await stage(s,1);await s.call("POST","finish",{id,name:"New one",count:1});
  const c=(await s.call("GET","home")).body.classes[0];
  const save=x=>s.call("POST","practice",{code:CLASS,base:c.base,assignment:"New one\n1-1\n",names:["New one"],...x});
  assert.equal((await save({names:["Nope"]})).status,409);assert.equal((await save({code:"meerly-class-other"})).status,404);
  const r=await save();assert.equal(r.status,200);assert.deepEqual(r.body.lessons,["Old","New one"]);
  assert.equal(s.text("classes/"+CLASS+"/lessons.txt"),"Old\nNew one\n");
  assert.equal(s.text([...s.m.keys()].find(k=>k.startsWith("originals/classes/")&&k.endsWith("assignment.txt"))),"Old\n1-2\n");
  assert.equal((await save()).body.error,"changed");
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
test("a long lesson is copied in steps, all backups before any replacement",async()=>{
  const s=await seed(),n=60;
  for(let i=1;i<=n;i++)await s.env.LESSONS.put("uploads/"+id+"/"+String(i).padStart(3,"0")+".wav","n"+i);
  await s.env.LESSONS.put("uploads/"+id+"/captions.txt","a");
  const x={id,name:"Old",count:n,replace:true};
  assert.equal((await s.call("POST","finish",x)).body.more,true);
  assert.equal(s.text("lessons/Old/captions.txt"),"x\ny\n");
  assert.equal([...s.m.keys()].filter(k=>k.startsWith("originals/backup-")).length,3);
  assert.equal((await finish(s,x)).status,200);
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
  const s=await seed(),send=async(uid,t)=>{await stage(s,1,uid);await s.call("PUT","upload?id="+uid+"&file=notes.json",t);return finish(s,{id:uid,name:"Noted",count:1,replace:true})};
  assert.equal((await send(id,'["a # one",""]')).status,200);
  assert.equal(s.text("lessons/Noted/notes.json"),undefined);
  assert.equal((await s.call("GET","lesson?name=Noted")).body.notes,'["a # one",""]');
  assert.equal((await send(id.replace("0","1"),'["a",""]')).status,200);
  assert.equal(s.text("originals/Noted/notes.json"),'["a",""]');
  assert.equal(s.text([...s.m.keys()].find(k=>/^originals\/backup-.*notes\.json$/.test(k))),'["a # one",""]');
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
test("the word model needs a pass, and only its own files can be read",async()=>{
  const s=await seed();await s.env.LESSONS.put("models/a-1.onnx","m");
  assert.equal((await s.call("GET","model?file=a-1.onnx",undefined,"")).status,401);
  assert.equal((await s.call("GET","model?file=a-1.onnx")).status,200);
  for(const f of ["../lessons/Old/captions.txt","b.onnx","a-1.txt"])assert.equal((await s.call("GET","model?file="+encodeURIComponent(f))).status,404);
});
