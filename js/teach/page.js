/* Turns a photo of a printed page into something like a scan, and tidies what
   was read. No screen and no network, so the worker and the tests share it.
   A picture is {d: Float32Array, w, h}. */
(function(M){
/* Mean over a square around every point. */
function blur(p,r){
  const {d,w,h}=p,sum=new Float64Array((w+1)*(h+1)),out=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0,s=0;x<w;x++){s+=d[y*w+x];sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+s}
  for(let y=0;y<h;y++){
    const a=Math.max(0,y-r),b=Math.min(h,y+r+1);
    for(let x=0;x<w;x++){const l=Math.max(0,x-r),m=Math.min(w,x+r+1);
      out[y*w+x]=(sum[b*(w+1)+m]-sum[a*(w+1)+m]-sum[b*(w+1)+l]+sum[a*(w+1)+l])/((b-a)*(m-l))}
  }
  return out;
}
function resize(p,k){
  const w=Math.max(1,Math.round(p.w*k)),h=Math.max(1,Math.round(p.h*k)),out=new Float32Array(w*h);
  /* Average first when it gets smaller, so thin strokes don't break. */
  const r=Math.round(1/k/2-.25),d=r>0?blur(p,r):p.d;
  for(let y=0;y<h;y++){
    const v=Math.min(p.h-1,Math.max(0,(y+.5)/k-.5)),a=Math.floor(v),b=Math.min(p.h-1,a+1),f=v-a;
    for(let x=0;x<w;x++){const u=Math.min(p.w-1,Math.max(0,(x+.5)/k-.5)),l=Math.floor(u),m=Math.min(p.w-1,l+1),g=u-l;
      out[y*w+x]=(d[a*p.w+l]*(1-g)+d[a*p.w+m]*g)*(1-f)+(d[b*p.w+l]*(1-g)+d[b*p.w+m]*g)*f}
  }
  return{d:out,w,h};
}
/* Ink from 0 to 1, compared with what is around it: shadows and most shine go. */
function ink(p,r){
  const mean=blur(p,r),square=blur({d:p.d.map(x=>x*x),w:p.w,h:p.h},r);
  return{d:p.d.map((x,i)=>Math.min(1,Math.max(0,((mean[i]-x)/Math.max(18,Math.sqrt(Math.max(0,square[i]-mean[i]*mean[i])))-.3)/1.4))),w:p.w,h:p.h};
}
/* Rows of a page that bends are made level again. In four bands down the page,
   every strip is moved up or down to fit the strips before it. */
function straighten(p,k){
  const {d,w,h}=p,wide=Math.round(48*k),step=Math.round(16*k),bands=4,strips=[],shifts=[],centre=[];
  for(let x=0;x+wide<=w;x+=step)strips.push(x);
  if(strips.length<8||h<120*k)return p;
  for(let b=0;b<bands;b++){
    const c=(b+.5)*h/bands,a=Math.max(0,Math.floor(c-h/bands*.9)),n=Math.min(h,Math.floor(c+h/bands*.9))-a;centre.push(c);
    const rows=strips.map(x=>{const o=new Float32Array(n);for(let y=0;y<n;y++){let s=0;for(let i=x;i<x+wide;i++)s+=d[(y+a)*w+i];o[y]=s/wide}return o});
    const mid=strips.length>>1,total=o=>o.reduce((s,v)=>s+v,0),move=new Float32Array(strips.length),full=total(rows[mid]);
    for(const way of [1,-1]){
      let like=rows[mid].slice(),at=0;
      for(let i=mid+way;i>=0&&i<strips.length;i+=way){
        const own=like.reduce((s,v)=>s+v*v,0);let best=-1,t0=at;
        for(let t=at-4;t<=at+4;t++){let s=-Math.abs(t-at)*.002*own;for(let y=Math.max(0,-t);y<n&&y+t<n;y++)s+=rows[i][y+t]*like[y];if(s>best){best=s;t0=t}}
        if(total(rows[i])>.15*full){at=t0;like=like.map((v,y)=>v*.8+(rows[i][y+at]||0)*.2)}
        move[i]=at;
      }
    }
    shifts.push(move.map((_,i)=>{let s=0;for(let j=-2;j<=2;j++)s+=move[Math.min(move.length-1,Math.max(0,i+j))];return s/5}));
  }
  const out=new Float32Array(w*h);
  for(let x=0;x<w;x++){
    const u=Math.min(strips.length-1,Math.max(0,(x-wide/2)/step)),i=Math.floor(u),j=Math.min(strips.length-1,i+1),s=shifts.map(m=>m[i]*(1-u+i)+m[j]*(u-i));
    for(let y=0;y<h;y++){
      const v=Math.min(bands-1,Math.max(0,(y-centre[0])/(h/bands))),b=Math.min(bands-2,Math.floor(v)),t=y+s[b]*(1-v+b)+s[b+1]*(v-b),a=Math.floor(t);
      if(a>=0&&a+1<h)out[y*w+x]=d[a*w+x]*(1-t+a)+d[(a+1)*w+x]*(t-a);
    }
  }
  return{d:out,w,h};
}
/* Empty space all around, so a row at the very edge of the frame isn't lost. */
function margin(p,m){
  const w=p.w+2*m,h=p.h+2*m,d=new Float32Array(w*h);
  for(let y=0;y<p.h;y++)d.set(p.d.subarray(y*p.w,(y+1)*p.w),(y+m)*w+m);
  return{d,w,h};
}
/* How tall a row of letters is, in points. 0 when there are no rows. */
function tall(p){
  const row=new Float32Array(p.h),runs=[];for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++)row[y]+=p.d[y*p.w+x];
  const top=Float32Array.from(row).sort()[Math.floor(p.h*.95)]*.15;let n=0;
  for(let y=0;y<=p.h;y++)if(y<p.h&&row[y]>top)n++;else{if(n>6)runs.push(n);n=0}
  return runs.length?runs.sort((a,b)=>a-b)[runs.length>>1]:0;
}
const TALL=48;
/* grey: 0 black to 255 white, w points in a row. Gives bytes, black on white. */
M.clean=function(grey,w,h){
  let p={d:Float32Array.from(grey),w,h};
  const middle=Float32Array.from(p.d.filter((_,i)=>i%97===0)).sort();
  if(middle[middle.length>>1]<100)p.d=p.d.map(x=>255-x); // white letters on black
  const make=k=>{const f=Math.max(.5,k*w/750);return margin(straighten(ink(resize(p,k),Math.round(20*f)),f),Math.round(20*f))};
  let k=Math.min(3,1130/w),out=make(k);const t=tall(out);
  if(t){const want=Math.min(3.5,Math.max(.2,k*Math.min(2.5,Math.max(.5,TALL/t))),3600/w);if(Math.abs(want/k-1)>.2)out=make(k=want)}
  return{d:Uint8Array.from(out.d,x=>255*(1-x)),w:out.w,h:out.h,tall:t};
};
/* A grey picture file that the reader understands. */
M.pgm=function(p){const head=new TextEncoder().encode("P5\n"+p.w+" "+p.h+"\n255\n"),out=new Uint8Array(head.length+p.d.length);out.set(head);out.set(p.d,head.length);return out};
/* Only the words: no dandas, numbers, specks or empty rows. */
M.tidy=function(text){
  let t=String(text||"").normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g,"");
  if(!/\u0952/.test(t))t=t.replace(/\u0951/g,"\u0902"); // a dot read as an accent
  return t.split(/\r?\n/).map(r=>r.replace(/[^\u0900-\u097f\s-]|[\u0964-\u0970]/g," ").split(/\s+/).filter(w=>/[\u0904-\u0939\u0950]/.test(w)).join(" ").replace(/^[\s-]+|[\s-]+$/g,""))
    .filter(r=>(r.match(/[\u0904-\u0939\u0950]/g)||[]).length>2||/ॐ/.test(r));
};
/* The same for words in English letters. Marks over and under them are left out. */
M.tidyEnglish=function(text){
  return String(text||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[\u2018\u2019]/g,"'").split(/\r?\n/)
    .map(r=>r.replace(/[^A-Za-z'\s-]/g," ").split(/\s+/).filter(w=>/[A-Za-z]/.test(w)).join(" ").replace(/^[\s-]+|[\s-]+$/g,""))
    .filter(r=>(r.match(/[A-Za-z]/g)||[]).length>2);
};
/* A page can have both. like: 0 English, 1 Devanagari, for when neither is only a few letters. */
M.choose=function(text,like){
  const both=[M.tidyEnglish(text),M.tidy(text)],n=both.map(r=>r.join("").replace(/[\s-]/g,"").length),few=(n[0]+n[1])*.15;
  return both[Math.min(...n)>few?like:n[1]>n[0]?1:0];
};
/* 1 when words are mostly in Devanagari. */
M.script=t=>(String(t).match(/[\u0900-\u097f]/g)||[]).length>(String(t).match(/[A-Za-z]/g)||[]).length?1:0;
})(typeof self!=="undefined"?self.MeerlyPage={}:globalThis.MeerlyPage={});
