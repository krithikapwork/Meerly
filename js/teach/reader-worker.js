/* Reads one page away from the screen. Gets the engine and the letters once,
   then {grey, w, h} for each page; answers {ready}, {done: 0..100} or {rows}. */
importScripts("page.js"+self.location.search,"vendor/tesseract-core-simd-lstm.js");
let api,mod;
self.onmessage=async e=>{
  const x=e.data;
  try{
    if(x.engine){
      mod=await TesseractCore({wasmBinary:x.engine,TesseractProgress:n=>postMessage({done:n}),print(){},printErr(){}});
      mod.FS.writeFile("Devanagari.traineddata",new Uint8Array(x.letters));
      api=new mod.TessBaseAPI();
      if(api.Init(null,"Devanagari",1)===-1)throw new Error("init");
      api.SetVariable("tessedit_pageseg_mode","4");
      return postMessage({ready:true});
    }
    mod.FS.writeFile("/input",MeerlyPage.pgm(MeerlyPage.clean(x.grey,x.w,x.h)));
    if(api.SetImageFile(1,0)===1)throw new Error("image");
    api.Recognize(null);
    postMessage({rows:MeerlyPage.choose(api.GetUTF8Text(),x.like)});
  }catch(err){postMessage({error:String(err&&err.message||err)})}
};
