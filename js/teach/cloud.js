/* The only file that talks to the online service. The passcode itself is
   never stored; the pass it returns lasts until the tab closes or 12 hours. */
(function(T){
const base=()=>(window.MEERLY_R2_URL||"https://meerly-lessons.krithika-p-work.workers.dev").replace(/\/+$/,"")+"/teach/";
let pass="";
try{pass=sessionStorage.meerlyTeachPass||""}catch(e){}
function keep(p){pass=p;try{p?sessionStorage.meerlyTeachPass=p:delete sessionStorage.meerlyTeachPass}catch(e){}}
const WORDS={passcode:"That passcode isn’t right",wait:"Too many tries. Wait a minute, then try again",
  setup:"Publishing isn’t set up yet",changed:"This class was changed somewhere else. Go back and open it again",
  exists:"There is already a lesson with this name",size:"That file is too big"};
async function call(method,path,body,raw){
  /* A service that never answers must not leave the page waiting. */
  const size=body&&body.byteLength||0,stuck=new AbortController(),limit=raw?600:size?60+size/2e4:path==="login"?15:30,clock=setTimeout(()=>stuck.abort(),limit*1000);
  try{return await send(method,path,body,raw,stuck.signal)}
  catch(e){if(stuck.signal.aborted)throw Object.assign(new Error("No answer. Check your internet, then try again"),{code:"slow",retry:method==="PUT"||path==="finish"});throw e}
  finally{clearTimeout(clock)}
}
async function send(method,path,body,raw,signal){
  let r;
  try{
    r=await fetch(base()+path,{method,signal,cache:"no-store",body:body==null?undefined:
      body instanceof ArrayBuffer||typeof body==="string"?body:JSON.stringify(body),
      headers:pass&&path!=="login"?{Authorization:"Bearer "+pass}:{}});
  }catch(e){throw Object.assign(new Error("Couldn’t connect. Check your internet, then try again"),{retry:true})}
  if(r.ok)return raw?r.arrayBuffer():r.json();
  let code="";try{code=(await r.json()).error}catch(e){}
  // The service that is live today has no teacher part and refuses these addresses.
  if(!code&&(r.status===403||r.status===405))code="setup";
  if(code==="pass")keep("");
  throw Object.assign(new Error(WORDS[code]||"Something went wrong. Try again"),{code,retry:r.status>=500&&code!=="setup"});
}
/* Phones drop connections; a repeated upload is harmless. */
async function patient(...a){
  for(let n=0;;n++)try{return await call(...a)}catch(e){
    if(!e.retry||n>=3)throw e;
    await new Promise(r=>setTimeout(r,600*2**n));
  }
}
const q=o=>"?"+new URLSearchParams(o);
T.cloud={
  signedIn:()=>!!pass,
  signIn:async code=>keep((await call("POST","login",code)).pass),
  home:()=>patient("GET","home"),
  lesson:name=>patient("GET","lesson"+q({name})),
  file:(name,file)=>patient("GET","file"+q({name,file}),null,true),
  model:file=>patient("GET","model"+q({file}),null,true),
  practice:x=>call("POST","practice",x),
  recording:(name,file,bytes)=>patient("PUT","recording"+q({name,file}),bytes),
  /* files: [[name, bytes or text]]. Nothing students see changes until finish. */
  publish:async function(id,name,count,files,replace,progress){
    const queue=files.slice();let done=0;
    await Promise.all([0,1,2].map(async()=>{
      while(queue.length){const [file,make]=queue.shift();
        await patient("PUT","upload"+q({id,file}),make());progress(++done,files.length)}
    }));
    while((await patient("POST","finish",{id,name,count,replace})).more);
  }
};
})(window.MeerlyTeach);
