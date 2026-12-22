/* Auto generate: a first draft of what is sung, made on this device.
   The model (Vakyansh Sanskrit, MIT licence) writes Devanagari; the plain
   English spelling follows from it. Its files are fetched once and kept. */
(function(T){
const MODEL="sanskrit-1.onnx",ENGINE="ort-1.31.1.wasm",RATE=16000;

const VOWELS={"अ":"a","आ":"a","इ":"i","ई":"i","उ":"u","ऊ":"u","ऋ":"ri","ॠ":"ri","ऌ":"l","ए":"e","ऐ":"ai","ओ":"o","औ":"au"},
  SIGNS={"ा":"a","ि":"i","ी":"i","ु":"u","ू":"u","ृ":"ri","ॄ":"ri","ॢ":"l","े":"e","ै":"ai","ो":"o","ौ":"au"},
  LETTERS={"क":"k","ख":"kh","ग":"g","घ":"gh","ङ":"n","च":"ch","छ":"chh","ज":"j","झ":"jh","ञ":"n","ट":"t","ठ":"th","ड":"d","ढ":"dh","ण":"n","त":"t","थ":"th","द":"d","ध":"dh","न":"n","प":"p","फ":"ph","ब":"b","भ":"bh","म":"m","य":"y","र":"r","ल":"l","ळ":"l","व":"v","श":"sh","ष":"sh","स":"s","ह":"h"};
T.english=function(text){
  const c=[...String(text).normalize("NFC")];let out="";
  c.forEach((x,i)=>{
    const n=c[i+1]||"";
    if(LETTERS[x])out+=LETTERS[x]+(n==="्"||SIGNS[n]?"":"a");
    else if(VOWELS[x]||SIGNS[x])out+=VOWELS[x]||SIGNS[x];
    else if(x==="ः")out+="h";
    else if(x==="ं"||x==="ँ")out+=/[क-न]/.test(n)?"n":"m";
    else if(x==="ॐ")out+="om";
    else if(/[\s०-९0-9a-z]/i.test(x))out+=/[०-९]/.test(x)?String(x.charCodeAt(0)-0x966):x;
  });
  return out.replace(/\s+/g," ").trim();
};
/* What the model says for each moment, without repeats and silence. */
T.reading=function(data,frames,size,letters){
  let last=-1,out="";
  for(let i=0;i<frames;i++){
    let best=0;for(let j=1;j<size;j++)if(data[i*size+j]>data[i*size+best])best=j;
    if(best!==last)out+=letters[best]||"";last=best;
  }
  // a letter can't have both a vowel sign and the "no vowel" mark, or that mark twice
  return out.replace(/\|/g," ").replace(/\u094d+(?=[\u093e-\u094c])/g,"").replace(/\u094d+/g,"\u094d").replace(/\s+/g," ").trim();
};
/* One stretch of the recording as the model wants it: 16 kHz, even loudness. */
T.forModel=function(pcm,rate,s,e){
  const step=rate/RATE,a=Math.round(s*rate),n=Math.floor((Math.min(pcm.length,Math.round(e*rate))-a)/step),out=new Float32Array(Math.max(0,n)),wide=Math.max(1,step),reach=Math.ceil(8*wide);
  let sum=0,power=0;
  for(let i=0;i<n;i++){
    const x=a+i*step,m=Math.floor(x);let v=0,weight=0;
    for(let j=m-reach+1;j<=m+reach;j++){
      const d=(x-j)/wide;if(Math.abs(d)>=8)continue;
      const w=(d?Math.sin(Math.PI*d)/(Math.PI*d):1)*(.5+.5*Math.cos(Math.PI*d/8));
      weight+=w;if(j>=0&&j<pcm.length)v+=pcm[j]*w;
    }
    out[i]=v/weight;sum+=out[i];
  }
  const mean=sum/(n||1);for(let i=0;i<n;i++)power+=(out[i]-mean)**2;
  const scale=Math.sqrt(power/(n||1))+1e-7;for(let i=0;i<n;i++)out[i]=(out[i]-mean)/scale;
  return out;
};

let ready;
const script=src=>new Promise((yes,no)=>{const s=document.createElement("script");s.src=src;s.onload=yes;s.onerror=()=>no(new Error("Couldn’t connect. Check your internet, then try again"));document.head.append(s)});
async function part(name){
  let b=await T.store.sound(name).catch(()=>null);
  if(!b){b=await T.cloud.model(name);await T.store.saveSound(name,b).catch(()=>{})}
  return b;
}
T.modelFile=part;
T.canWrite=()=>ready?Promise.resolve(true):T.store.has(MODEL).catch(()=>false);
function load(){
  return ready||(ready=(async()=>{
    const engine=await part(ENGINE),model=await part(MODEL),letters=JSON.parse(new TextDecoder().decode(await part("sanskrit-1.json")));
    if(!window.ort)await script("js/teach/vendor/ort.wasm.min.js");
    const wasm=window.ort.env.wasm;wasm.numThreads=1;wasm.wasmBinary=engine;
    wasm.wasmPaths={mjs:new URL("js/teach/vendor/ort-wasm-simd-threaded.mjs",document.baseURI).href};
    return{letters,session:await window.ort.InferenceSession.create(model,{executionProviders:["wasm"]})};
  })().catch(e=>{ready=null;throw e}));
}
/* lines: [{s,e}]. Calls each(i, devanagari) line by line until it returns false. */
T.write=async function(pcm,rate,quiet,lines,each){
  const{letters,session}=await load();
  for(let i=0;i<lines.length;i++){
    const l=lines[i],bits=l.e-l.s>16?T.everySeconds(quiet,l.s,l.e,12):[l],said=[];
    for(const b of bits){
      const a=T.forModel(pcm,rate,b.s,b.e);if(a.length<1600)continue;
      const y=(await session.run({x:new window.ort.Tensor("float32",a,[1,a.length])})).y;
      said.push(T.reading(y.data,y.dims[1],y.dims[2],letters));
    }
    const go=each(i,said.filter(Boolean).join(" "));
    await new Promise(r=>setTimeout(r,20)); // lets the page show how far it is
    if(go===false)return;
  }
};
})(window.MeerlyTeach);
