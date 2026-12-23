/* Student: opens the class. Loaded last, when everything else is ready. */
(function(M){
M.$("gearBtn").onclick=M.openDownloads;
M.start=async function(){
  var msg=M.$("homeMsg"), actions=M.$("homeActions");
  var join=M.$("joinClass");
  M.usingSaved=false;
  join.classList.add("hidden");
  M.$("homeRetry").onclick=M.start;
  actions.classList.add("hidden");
  msg.classList.remove("hidden");
  msg.textContent="Loading lessons…";
  M.lessons=[];
  M.assignments=[];
  M.renderLessons();
  try{
    if(!/^[A-Za-z0-9_-]{16,128}$/.test(M.classCode)){
      M.showClasses();
      msg.textContent=M.classCode?"Check your class code and try again.":"";
      return;
    }
    var top=await M.listFiles("");
    M.rememberClass();
    M.lessons=top.filter(function(f){return f.mimeType==="folder"}).map(M.lessonStub);
    M.renderLessons();
    msg.classList.toggle("hidden",!!M.lessons.length);
    msg.textContent=M.lessons.length?"":"No lessons yet";
    var file=window.MeerlyAssignment.findFile(top);
    if(file){
      M.assignments=window.MeerlyAssignment.parseAll(await M.readText(file.id));
      if(M.homeVisible())M.renderLessons();
    }
    if(M.usingSaved){
      msg.textContent="No internet. Lessons you've already practised still open.";
      msg.classList.remove("hidden");
      actions.classList.remove("hidden");
    }
  }catch(e){
    if(e.denied){
      M.lessons=[];M.renderLessons();
      M.forgetClass();M.showClasses();
      msg.textContent="Class unavailable. Check the code or ask your instructor for a new link.";
      return;
    }else msg.textContent=M.lessons.length?"Couldn’t load assignments.":"Couldn’t load lessons.";
    msg.classList.remove("hidden");
    actions.classList.remove("hidden");
  }
};
window.addEventListener("online",function(){if(M.usingSaved&&M.homeVisible())M.start()});
M.start();
})(window.MeerlyStudent);
