/* What is different between live and the preview. Reads both through the same
   read-only service the student app uses. */
(function(T){
/* Rows of a and b in one list: [mark, i, j]. Mark is "same", "gone" or "new". */
T.diff=function(a,b){
  const n=a.length,m=b.length,t=Array.from({length:n+1},()=>new Uint16Array(m+1)),out=[];
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)t[i][j]=a[i]===b[j]?t[i+1][j+1]+1:Math.max(t[i+1][j],t[i][j+1]);
  let i=0,j=0;
  while(i<n||j<m){
    if(i<n&&j<m&&a[i]===b[j])out.push(["same",i++,j++]);
    else if(i<n&&(j>=m||t[i+1][j]>=t[i][j+1]))out.push(["gone",i++,-1]);
    else out.push(["new",-1,j++]);
  }
  return out;
};
/* The lines of two versions, side by side. Lines with the same words belong
   together; what is left between them is paired in order, so an edited line
   is one change and not a removed and a new one. */
T.pairLines=function(a,b){
  const key=l=>l.w.join("\n"),out=[];let old=[],now=[];
  const flush=()=>{for(let k=0;k<Math.max(old.length,now.length);k++)out.push([old[k]??-1,now[k]??-1]);old=[];now=[]};
  for(const [mark,i,j] of T.diff(a.map(key),b.map(key))){
    if(mark==="same"){flush();out.push([i,j])}else if(mark==="gone")old.push(i);else now.push(j);
  }
  flush();return out;
};
/* Two recordings of a line are the same when they are as long and sound alike:
   saving again changes the samples a little, never by this much. */
T.sameSound=function(a,b){
  if(Math.abs(a.pcm.length/a.rate-b.pcm.length/b.rate)>.03||a.rate!==b.rate)return false;
  const n=Math.min(a.pcm.length,b.pcm.length);let off=0,all=0;
  for(let i=0;i<n;i++){off+=Math.abs(a.pcm[i]-b.pcm[i]);all+=Math.abs(a.pcm[i])}
  return off<=all*.1+n*1e-4;
};
const get=async(url,kind)=>{
  const r=await fetch(url,{cache:"no-store"}).catch(()=>null);
  if(!r||!r.ok)throw new Error("Couldn’t load the changes. Check your internet, then try again");
  return r[kind]();
};
async function version(preview,code,name){
  const base=T.cloud.students(preview)+"/",q="&class="+encodeURIComponent(code),C=window.MeerlyCaptions;
  const files=await get(base+"?folder="+encodeURIComponent(name)+q,"json"),named=f=>files.find(x=>x.name===f);
  const read=f=>named(f)?get(base+named(f).id+q,"text"):"";
  const [en,dev,rows]=await Promise.all([read("captions.txt"),read("captions-devanagari.txt"),read("lines.txt")]);
  const clips=files.filter(f=>/^\d{3,}\.wav$/i.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name)),w=[C.parse(en),C.parse(dev)];
  const times=rows.split(/\r?\n/).map(window.MeerlyTime.parseRow).filter(Boolean),source=T.rows(rows)[1]||"";
  return clips.map((f,i)=>{let bytes;return{
    w:w.map(x=>(x[i]||"").trim()),time:times.length===clips.length?times[i]:null,source,
    bytes:()=>bytes||(bytes=get(base+f.id+q,"arrayBuffer").catch(e=>{bytes=null;throw e}))}});
}
/* Every line that differs: {old, now, from, to, words, sound}. */
T.compare=async function(name,classes,isNew,decode,tell){
  const a=isNew?null:classes.find(c=>c.lessons.includes(name)),b=classes.find(c=>c.next.lessons.includes(name));
  if(!b||!a&&!isNew)return null;
  const [old,now]=await Promise.all([a?version(false,a.code,name):[],version(true,b.code,name)]);
  const all=T.pairLines(old,now).map(([i,j])=>({old:old[i],now:now[j],from:i+1,to:j+1,words:i<0||j<0||old[i].w.join("\n")!==now[j].w.join("\n"),sound:false}));
  const queue=all.filter(x=>x.old&&x.now),of=queue.length;let done=0;
  await Promise.all([0,1,2,3].map(async()=>{
    while(queue.length){
      const x=queue.shift(),s=x.old.time,t=x.now.time;
      if(s&&t&&x.old.source===x.now.source)x.sound=Math.abs(s.start-t.start)>.02||Math.abs(s.end-t.end)>.02;
      else{const [p,q]=await Promise.all([x.old,x.now].map(async v=>decode(await v.bytes())));x.sound=!T.sameSound(p,q)}
      if(tell(++done,of)===false)return;
    }
  }));
  return all.filter(x=>x.words||x.sound);
};
})(window.MeerlyTeach);
