import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.mjs";

const code="sampleClassCode123";
const root="classes/"+code+"/";
let permitted="A & B";
const bucket={
  async get(key){
    if(key===root+"lessons.txt")return {text:async()=>permitted};
    if(key===root+"assignment.txt")return {etag:"a",body:"A & B\n1-2"};
    if(key==="lessons/A & B/wavs/002.wav")return {etag:"v2",body:"clip"};
    return null;
  },
  async head(key){return {etag:key===root+"version.txt"?"revision":"a"};},
  async list({prefix,cursor}){
    assert.equal(prefix,"lessons/A & B/");
    const keys=cursor?["wavs/002.wav","lines.txt","captions.txt","captions-devanagari.txt",
      "private.txt","original.mp3"]:["001.wav"];
    return {objects:keys.map(name=>({key:prefix+name,etag:"v2"})),truncated:!cursor,cursor:"next"};
  }
};
const request=(query="",id=code,method="GET")=>{
  const url=new URL("https://example.org/"+query);
  url.searchParams.set("class",id);
  return worker.fetch(new Request(url,{method}),{LESSONS:bucket});
};
test("class list, version, assignment, paginated clips and revocation",async()=>{
  const top=await (await request()).json();
  assert.deepEqual(top.map(f=>f.name),["A & B","assignment.txt","version.txt"]);
  assert.equal(top[2].id,"revision");
  assert.equal(await (await request(top[1].id)).text(),"A & B\n1-2");
  const files=await (await request("?folder=A%20%26%20B")).json();
  assert.deepEqual(files.map(f=>f.name),["001.wav","002.wav","lines.txt","captions.txt","captions-devanagari.txt"]);
  const audio=await request(files[1].id);
  assert.equal(audio.headers.get("Content-Type"),"audio/wav");
  assert.equal(await audio.text(),"clip");
  assert.equal((await request(files[1].id.replace("v2","v1"))).status,409);
  for(const q of ["?file=A/private.txt","?folder=../","?file=Other/001.wav","?folder=Other","?file=lessons.txt"])
    assert.equal((await request(q)).status,404);
  for(const id of ["",code+"bad"])assert.equal((await request(files[1].id,id)).status,403);
  assert.equal((await request("",code,"POST")).status,405);
  permitted="New lesson";
  assert.equal((await request(files[1].id)).status,404);
});
