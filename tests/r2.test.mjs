import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.mjs";

const request = (query, bucket, method="GET") =>
  worker.fetch(new Request("https://example.org/"+query,{method}),{LESSONS:bucket});

test("pilot listing follows cursors, scopes keys and handles aligner layouts", async () => {
  const bucket = {
    async list({prefix,cursor,delimiter}) {
      if(prefix==="pilot/"){
        assert.equal(delimiter,"/");
        return cursor ? {objects:[],delimitedPrefixes:["pilot/A & B/"]} :
          {objects:[{key:"pilot/assignment.txt",etag:"v1"}],truncated:true,cursor:"next"};
      }
      assert.equal(prefix,"pilot/A & B/");
      return {objects:["001.wav","wavs/002.wav","lines.txt","captions.txt",
        "captions-devanagari.txt","private.txt","original.mp3"].map(name=>({key:prefix+name,etag:"v2"}))};
    },
    async get(key){
      assert.equal(key,"pilot/A & B/wavs/002.wav");
      return {etag:"v2",body:"clip"};
    }
  };
  const top=await (await request("",bucket)).json();
  assert.deepEqual(top.map(f=>f.name),["assignment.txt","A & B"]);
  const files=await (await request("?folder=A%20%26%20B",bucket)).json();
  assert.deepEqual(files.map(f=>f.name),["001.wav","002.wav","lines.txt","captions.txt","captions-devanagari.txt"]);
  const audio=await request(files[1].id,bucket);
  assert.equal(audio.headers.get("Content-Type"),"audio/wav");
  assert.equal(await audio.text(),"clip");
  assert.equal((await request(files[1].id.replace("v2","v1"),bucket)).status,409);
  assert.equal((await request("?file=A/private.txt",bucket)).status,404);
  assert.equal((await request("?folder=../",bucket)).status,400);
  assert.equal((await request("",bucket,"POST")).status,405);
});
