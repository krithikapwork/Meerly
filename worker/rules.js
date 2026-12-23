/* The rules of a lesson, in one place for the practice app, the lesson editor and
   the lesson service. It lives in worker/ so that a change here also updates the
   service. A plain script: pages load it with <script>, the service imports it. */
globalThis.MeerlyRules=(function(){
  /* "11-20", "line 5" or "5" */
  var RANGE=/^(?:lines?\s*)?(\d+)\s*(?:[-–—]\s*(\d+))?$/i;
  var FROM=/^from line (\d+)\s*$/m,WHOLE=/^not split yet\s*$/m;
  return{
    MAX_LINES:200,        // in one lesson; practice of lines 1-200 means all of it
    MAX_RECORDING:95e6,   // bytes of one full song
    RANGE:RANGE,
    /* Why a lesson can't have this name, or "". */
    nameProblem:function(name){
      if(!name)return "Give the lesson a name";
      if(name.length>80)return "Use a shorter name";
      if(/^\.|[\/\\\u0000-\u001f]/.test(name))return "Don’t use / or \\ in the name, or start it with a dot";
      if(name[0]==="#")return "Don’t start the name with #";
      if(RANGE.test(name))return "A name can’t be only a number";
      return "";
    },
    /* lines.txt: a title, the full song's file name, then what applies: where
       students start, that it is not split yet, and the times of its lines. */
    linesFile:function(source,o){
      o=o||{};
      return ["Meerly full-song lesson",source||"-"]
        .concat(o.from>1?["from line "+o.from]:[],o.whole?["not split yet"]:[],o.times||[]).join("\n")+"\n";
    },
    /* The first line students get, 1 unless lines.txt says otherwise. */
    firstLine:function(text){var m=FROM.exec(text||"");return m&&+m[1]||1},
    notSplit:function(text){return WHOLE.test(text||"")}
  };
})();
