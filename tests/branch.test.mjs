import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

test("student version shows a branch only for non-main Pages builds",async()=>{
  const source=readFileSync(new URL("../js/student/state.js",import.meta.url),"utf8");
  const original="Meerly v51 · Dec 21";
  for(const branch of ["main","refs/heads/main","student-r2-pilot","", "---\nlayout: null\n---"]){
    const stamp={textContent:original};
    const window={MEERLY_BUNDLED:{name:"Test",lines:[]},
      fetch:async()=>({ok:true,text:async()=>branch})};
    vm.runInNewContext(source,{window,document:{querySelector:()=>stamp}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(stamp.textContent,branch==="student-r2-pilot"?"Meerly v51 · student-r2-pilot":original);
  }
});
