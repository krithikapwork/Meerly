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
/* How alike two lines are, 0 to 1, by the pairs of letters they share. */
const pairs=t=>{const s=t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,""),m=new Map();for(let i=0;i<s.length-1;i++){const k=s.slice(i,i+2);m.set(k,(m.get(k)||0)+1)}return{m,n:Math.max(0,s.length-1)}};
function alike(a,b){let both=0;for(const [k,n] of a.m)both+=Math.min(n,b.m.get(k)||0);return a.n+b.n?2*both/(a.n+b.n):0}
/* Which line became which: the order that keeps the most words together. A
   line rewritten between two known ones still belongs to its old one. */
T.align=function(a,b){
  const n=a.length,m=b.length,A=a.map(pairs),B=b.map(pairs),t=Array.from({length:n+1},()=>new Float32Array(m+1)),out=[];
  const fit=(i,j)=>{if(a[i]===b[j])return 1.01;const s=alike(A[i],B[j]);return s>=.4?s:-1};
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)t[i][j]=Math.max(t[i+1][j+1]+fit(i,j),t[i+1][j],t[i][j+1]);
  let i=0,j=0,old=[],now=[];
  const flush=()=>{if(old.length===now.length)old.forEach((x,k)=>out.push([x,now[k]]));else out.push(...old.map(x=>[x,-1]),...now.map(x=>[-1,x]));old=[];now=[]};
  while(i<n||j<m){
    if(i<n&&j<m&&t[i][j]>t[i+1][j]&&t[i][j]>t[i][j+1]){flush();out.push([i++,j++])}
    else if(i<n&&(j>=m||t[i+1][j]>=t[i][j+1]))old.push(i++);else now.push(j++);
  }
  flush();return out;
};
/* Two texts side by side: a row for each line, {i, j, a, b, same}. a and b are
   its words as [text, mark]: "" the same, "gone", "new", or "moved" when they
   only went to a line close by. */
T.sideBySide=function(a,b){
  const cut=t=>(t.match(/\S+/g)||[]).map(w=>[w,""]),rows=T.align(a,b).map(([i,j])=>({i,j,a:i<0?null:cut(a[i]),b:j<0?null:cut(b[j]),same:i>=0&&j>=0&&a[i]===b[j]}));
  const left=[],right=[];
  rows.forEach((r,n)=>{
    if(r.same)return;
    const x=r.a||[],y=r.b||[];
    for(const [m,i,j] of T.diff(x.map(w=>w[0]),y.map(w=>w[0]))){
      if(m==="gone"){x[i][1]=m;left.push([x[i],n])}else if(m==="new"){y[j][1]=m;right.push([y[j],n])}}
  });
  for(const [m,i,j] of T.diff(left.map(x=>x[0][0]),right.map(x=>x[0][0])))
    if(m==="same"&&Math.abs(left[i][1]-right[j][1])<=2)left[i][0][1]=right[j][0][1]="moved";
  return rows;
};
/* Two recordings of a line are the same when they are as long and sound alike:
   saving again changes the samples a little, never by this much. */
T.sameSound=function(a,b,near=.1){
  if(Math.abs(a.pcm.length/a.rate-b.pcm.length/b.rate)>.03||a.rate!==b.rate)return false;
  const n=Math.min(a.pcm.length,b.pcm.length);let off=0,all=0;
  for(let i=0;i<n;i++){off+=Math.abs(a.pcm[i]-b.pcm[i]);all+=Math.abs(a.pcm[i])}
  return off<=all*near+n*1e-4;
};
/* The same recording, only louder or softer. */
T.sameButVolume=function(a,b){
  const n=Math.min(a.pcm.length,b.pcm.length);let ab=0,aa=0;
  for(let i=0;i<n;i++){ab+=a.pcm[i]*b.pcm[i];aa+=a.pcm[i]*a.pcm[i]}
  const by=aa?ab/aa:0;return by>0&&T.sameSound({pcm:a.pcm.map(x=>x*by),rate:a.rate},b,.25);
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
    v:f.id.split("&v=")[1],w:w.map(x=>(x[i]||"").trim()),time:times.length===clips.length?times[i]:null,source,
    bytes:()=>bytes||(bytes=get(base+f.id+q,"arrayBuffer").catch(e=>{bytes=null;throw e}))}});
}
/* {texts: [side by side, for English and Devanagari where they differ],
    sounds: [lines whose sound changed, came or went]}. */
T.compare=async function(name,classes,isNew,decode,tell){
  const a=isNew?null:classes.find(c=>c.lessons.includes(name)),b=classes.find(c=>c.next.lessons.includes(name));
  if(!b||!a&&!isNew)return null;
  const [old,now]=await Promise.all([a?version(false,a.code,name):[],version(true,b.code,name)]);
  const again=T.readModified((await T.cloud.lesson(name)).modified,now.length);
  const texts=isNew?[]:[0,1].map(k=>T.sideBySide(old.map(l=>l.w[k]),now.map(l=>l.w[k]))).filter(rows=>rows.some(r=>!r.same));
  const all=T.align(old.map(l=>l.w.join(" ")),now.map(l=>l.w.join(" "))).map(([i,j])=>({old:old[i],now:now[j],from:i+1,to:j+1,sound:i<0||j<0,again:again.has(j)}));
  const queue=all.filter(x=>x.old&&x.now),of=queue.length;let done=0;
  if(tell(0,of,texts)===false)return;
  await Promise.all([0,1,2,3].map(async()=>{
    while(queue.length){
      const x=queue.shift(),s=x.old.time,t=x.now.time;
      if(x.old.v&&x.old.v===x.now.v)x.sound=false;
      else if(s&&t&&!x.again&&x.old.source===x.now.source&&(Math.abs(s.start-t.start)>.02||Math.abs(s.end-t.end)>.02))x.sound=true;
      else{const [p,q]=await Promise.all([x.old,x.now].map(async v=>decode(await v.bytes())));x.sound=!T.sameSound(p,q);x.volume=x.sound&&T.sameButVolume(p,q)}
      if(tell(++done,of,texts)===false)return;
    }
  }));
  return{texts,sounds:all.filter(x=>x.sound)};
};
})(window.MeerlyTeach);
