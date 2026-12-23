/* The only file that talks to the online service. The passcode itself is
   never stored; the pass it returns is kept on this device for 7 days, or
   until Sign out. */
(function(T){
const root=()=>(window.MEERLY_R2_URL||"https://meerly-lessons.krithika-p-work.workers.dev").replace(/\/+$/,"");
/* {pass, owner, view}: view only reads the preview, for the student app in it. */
let me={};
try{me=JSON.parse(localStorage.meerlyTeach||"{}")}catch(e){}
function keep(x){me=x;try{x.pass?localStorage.meerlyTeach=JSON.stringify(x):delete localStorage.meerlyTeach}catch(e){}}
const WORDS={passcode:"That passcode isn’t right",wait:"Too many tries. Wait a minute, then try again",
  setup:"Publishing isn’t set up yet",changed:"Someone else changed this just now. Copy your text, refresh, and add it again",
  newer:"This was changed just now. Look at it again before you publish",lesson:"One of these lessons no longer exists. Refresh the page",
  first:"Publish the lesson first",practice:"Publish this week’s practice first",used:"This lesson is in this week’s practice. Take it out there first",owner:"Only the owner can publish",class:"Only the owner can add or delete a class",taken:"There is already a class with this name",tags:"Only the organizer can change tags",
  exists:"There is already a lesson with this name",size:"That file is too big"};
async function call(method,path,body,raw){
  /* A service that never answers must not leave the page waiting. */
  const size=body&&body.byteLength||0,stuck=new AbortController(),limit=raw?600:size?60+size/2e4:path==="login"?15:30,clock=setTimeout(()=>stuck.abort(),limit*1000);
  try{return await send(method,path,body,raw,stuck.signal)}
  catch(e){if(stuck.signal.aborted)throw Object.assign(new Error("No answer. Check your internet, then try again"),{code:"slow",retry:method==="PUT"||path==="finish"||path==="publish"||path==="discard"});throw e}
  finally{clearTimeout(clock)}
}
async function send(method,path,body,raw,signal){
  let r;
  try{
    r=await fetch(root()+"/teach/"+path,{method,signal,cache:"no-store",body:body==null?undefined:
      body instanceof ArrayBuffer||typeof body==="string"?body:JSON.stringify(body),
      headers:me.pass&&path!=="login"?{Authorization:"Bearer "+me.pass}:{}});
  }catch(e){throw Object.assign(new Error("Couldn’t connect. Check your internet, then try again"),{retry:true})}
  if(r.ok)return raw?r.arrayBuffer():r.json();
  let code="";try{code=(await r.json()).error}catch(e){}
  // The service that is live today has no teacher part and refuses these addresses.
  if(!code&&(r.status===403||r.status===405))code="setup";
  if(code==="pass")keep({});
  throw Object.assign(new Error(WORDS[code]||"Something went wrong. Try again"),{code,retry:r.status>=500&&code!=="setup"});
}
/* Phones drop connections; a repeated upload is harmless. */
async function patient(...a){
  for(let n=0;;n++)try{return await call(...a)}catch(e){
    if(!e.retry||n>=3)throw e;
    await new Promise(r=>setTimeout(r,600*2**n));
  }
}
/* Long work is done a few files at a time, under one id. */
async function steps(path,x){x={id:crypto.randomUUID(),...x};let r;do r=await patient("POST",path,x);while(r.more);return r}
const q=o=>"?"+new URLSearchParams(o);
T.cloud={
  signedIn:()=>!!me.pass,
  owner:()=>!!me.owner,
  signOut:()=>keep({}),
  signIn:async code=>keep(await call("POST","login",code)),
  /* Where the student app finds its lessons: live, or with every change in place. */
  students:preview=>preview?root()+"/teach/view/"+me.view:root(),
  home:()=>patient("GET","home"),
  lesson:name=>patient("GET","lesson"+q({name})),
  file:(name,file)=>patient("GET","file"+q({name,file}),null,true),
  model:file=>patient("GET","model"+q({file}),null,true),
  practice:x=>call("POST","practice",x),
  list:x=>call("POST","list",x),
  dropClass:code=>call("POST","dropclass",{code}),
  newClass:name=>call("POST","class",{name}),
  tags:x=>call("POST","tags",x),
  discard:x=>steps("discard",x),
  publish:x=>steps("publish",x),
  recording:(name,file,bytes)=>patient("PUT","recording"+q({name,file}),bytes),
  /* files: [[name, bytes or text]]. keep: clips that are already there, see
     finish in worker/teacher.mjs. The preview changes only when all are there. */
  save:async function(id,name,count,files,replace,progress,keep,shown){
    const queue=files.slice();let done=0;
    await Promise.all([0,1,2].map(async()=>{
      while(queue.length){const [file,make]=queue.shift();
        await patient("PUT","upload"+q({id,file}),make());progress(++done,files.length)}
    }));
    while((await patient("POST","finish",{id,name,count,replace,keep,...shown})).more);
  }
};
})(window.MeerlyTeach);
