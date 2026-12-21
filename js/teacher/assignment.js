/* Teacher: current lesson (assignment.txt). This panel
   edits one assignment and Push writes a single-entry file;
   multiple current lessons are a Drive-file edit (repeated
   name/range pairs, read by the student page in file
   order), and a multi-entry file read back here shows its
   first entry. Same for all students, no accounts/dates. Save is
   local-first on this phone; Push to Drive writes
   assignment.txt in the Meerly Lessons root folder (never
   inside a lesson folder), or trashes it when cleared —
   recoverable in Drive Trash, never a permanent delete.
   The file is plain text (lesson name, then a line range),
   so it can also be edited by hand in Drive; the existing
   file is read back here whenever Drive connects. A pending
   local change wins over the Drive copy until Push, exactly
   like lessons. The student page only reads the file. */
(function(M){
var A=function(){return window.MeerlyAssignment};
M.assignment=null;
M.assignmentDirty=false;
M.assignmentFileIds=[];
M.assignmentUnreadable=false;
M.persistAssignment=function persistAssignment(){
  try{localStorage.setItem("meerlyAssignment",JSON.stringify({
    assignment:M.assignment,dirty:!!M.assignmentDirty,
    fileIds:M.assignmentFileIds||[],
    unreadable:!!M.assignmentUnreadable}))}catch(e){}};
(function restoreAssignment(){
  try{
    var s=JSON.parse(localStorage.getItem("meerlyAssignment")||"null");
    if(!s)return;
    M.assignment=s.assignment||null;
    M.assignmentDirty=!!s.dirty;
    M.assignmentFileIds=Array.isArray(s.fileIds)?s.fileIds:[];
    M.assignmentUnreadable=!!s.unreadable;
  }catch(e){}
})();
M.assignmentLesson=function assignmentLesson(){
  if(!M.assignment)return null;
  var want=String(M.assignment.lessonName||"").trim().toLowerCase();
  return (M.tLessons||[]).filter(function(l){
    return String(l.name||"").trim().toLowerCase()===want})[0]||null};
/* Read the existing assignment.txt back when Drive connects.
   A pending local Save/Clear is kept (local-first); only the
   Drive file ids refresh, so Push updates/trashes the right
   file even if it was edited by hand meanwhile. */
M.readDriveAssignment=async function readDriveAssignment(top){
  var files=(Array.isArray(top)?top:[]).filter(function(f){
    return f&&f.id&&A()&&A().isFile(f)});
  if(!M.assignmentDirty){
    if(files.length){
      try{
        var r=await fetch(
          "https://www.googleapis.com/drive/v3/files/"+files[0].id+
          "?alt=media",
          {headers:{Authorization:"Bearer "+M.token}});
        if(r.ok){
          M.assignment=A().parse(await r.text());
          M.assignmentUnreadable=!M.assignment;
        }
      }catch(e){/* keep what we had; never break loading */}
    }else{
      M.assignment=null;M.assignmentUnreadable=false;
    }
  }
  M.assignmentFileIds=files.map(function(f){return f.id});
  /* a pending Clear whose file is already gone is done */
  if(M.assignmentDirty&&!M.assignment&&!files.length)
    M.assignmentDirty=false;
  M.persistAssignment();
  if(M.paintAssignment)M.paintAssignment();
};
/* Push: write (create in the root, or update in place) or
   trash. Duplicate assignment.txt files from hand edits are
   trashed only after the kept file is written. A failed
   write leaves the pending change queued for the next Push. */
M.writeAssignmentToDrive=async function writeAssignmentToDrive(){
  if(!M.assignmentDirty)return true;
  if(!M.token)throw new Error("assignment");
  if(!M.rootId)await M.loadDriveLessons();
  if(M.assignment){
    var text=A().serialize(M.assignment);
    if(M.assignmentFileIds.length){
      var id=M.assignmentFileIds[0];
      var r=await fetch(
        "https://www.googleapis.com/upload/drive/v3/files/"+id+
        "?uploadType=media&fields=id,size",
        {method:"PATCH",headers:{Authorization:"Bearer "+M.token,
          "Content-Type":"text/plain"},
         body:new Blob([text],{type:"text/plain"})});
      if(!r.ok)throw new Error("assignment");
      var keep=[id];
      for(var i=1;i<M.assignmentFileIds.length;i++){
        try{await M.trashDriveFile(M.assignmentFileIds[i])}
        catch(e){keep.push(M.assignmentFileIds[i])}
      }
      M.assignmentFileIds=keep;
      if(keep.length>1){M.persistAssignment();
        throw new Error("assignment")}
    }else{
      var form=new FormData();
      form.append("metadata",new Blob([JSON.stringify(
        {name:"assignment.txt",mimeType:"text/plain",
         parents:[M.rootId]})],{type:"application/json"}));
      form.append("file",new Blob([text],{type:"text/plain"}));
      var up=await fetch(
        "https://www.googleapis.com/upload/drive/v3/files"+
        "?uploadType=multipart&fields=id,size",
        {method:"POST",headers:{Authorization:"Bearer "+M.token},
         body:form});
      if(!up.ok)throw new Error("assignment");
      var made=await up.json();
      M.assignmentFileIds=made&&made.id?[made.id]:[];
    }
  }else{
    var left=[];
    for(var j=0;j<M.assignmentFileIds.length;j++){
      try{await M.trashDriveFile(M.assignmentFileIds[j])}
      catch(e){left.push(M.assignmentFileIds[j])}
    }
    M.assignmentFileIds=left;
    if(left.length){M.persistAssignment();
      throw new Error("assignment")}
  }
  M.assignmentDirty=false;M.assignmentUnreadable=false;
  M.persistAssignment();
  if(M.paintAssignment)M.paintAssignment();
  return true;
};
/* ---- panel on Your lessons: quiet entry, helper words last ---- */
function assignable(){
  return (M.tLessons||[]).map(function(l,i){return{l:l,i:i}})
    .filter(function(x){return x.l.lines&&x.l.lines.length})}
function chosen(){
  var sel=M.$("currentLessonSel");
  if(!sel||sel.value==="")return null;
  return (M.tLessons||[])[+sel.value]||null}
function fillRange(lesson){
  if(!lesson)return;
  var same=M.assignment&&
    String(M.assignment.lessonName||"").trim().toLowerCase()===
    String(lesson.name||"").trim().toLowerCase();
  M.$("currentFrom").value=same?M.assignment.start:1;
  M.$("currentTo").value=same?M.assignment.end:lesson.lines.length;
}
M.paintAssignment=function paintAssignment(){
  var btn=M.$("currentLessonBtn");if(!btn)return;
  btn.textContent=M.assignment?
    "Current lesson \u00b7 "+M.assignment.lessonName+" \u00b7 "+
      A().label(M.assignment.start,M.assignment.end):
    "Current lesson";
  var sel=M.$("currentLessonSel"),keep=sel.value;
  sel.innerHTML="";
  assignable().forEach(function(x){
    var o=document.createElement("option");
    o.value=String(x.i);
    o.textContent=x.l.name+" \u00b7 "+x.l.lines.length+
      (x.l.lines.length===1?" line":" lines");
    sel.appendChild(o);
  });
  if(keep!==""&&sel.querySelector(
      'option[value="'+keep+'"]'))sel.value=keep;
  else{
    var cur=M.assignmentLesson();
    if(cur)sel.value=String(M.tLessons.indexOf(cur));
  }
  var push=M.$("currentPushBtn");
  push.classList.toggle("hidden",!M.assignmentDirty);
  push.disabled=!M.token||!!M.pushingAssignment;
  push.title=M.token?"Push the current lesson to Drive":
    "Sign in to push to Drive";
  M.$("currentClearBtn").disabled=
    !M.assignment&&!M.assignmentFileIds.length&&
    !M.assignmentUnreadable;
  M.paintAssignmentSave();
  var st=M.$("currentStatus");
  if(M._assignmentMsg)st.textContent=M._assignmentMsg;
  else if(M.assignmentDirty)
    st.textContent=M.assignment?"Not pushed yet":
      "Cleared \u2014 not pushed yet";
  else if(M.assignmentUnreadable)
    st.textContent=
      "assignment.txt in Drive couldn't be read. "+
      "Save to replace it, or Clear.";
  else if(!assignable().length)
    st.textContent="No lessons with lines yet.";
  else st.textContent="";
};
M.paintAssignmentSave=function paintAssignmentSave(){
  var save=M.$("currentSaveBtn");if(!save)return;
  var lesson=chosen(),
      from=parseInt(M.$("currentFrom").value,10),
      to=parseInt(M.$("currentTo").value,10);
  var ok=!!lesson&&from>=1&&to>=from&&from<=lesson.lines.length;
  save.disabled=!ok;
  if(lesson&&!ok&&M.$("currentFrom").value!==""&&
     M.$("currentTo").value!=="")
    M._assignmentMsg="This lesson has "+lesson.lines.length+
      (lesson.lines.length===1?" line.":" lines.");
  else if(M._assignmentMsg&&
      M._assignmentMsg.indexOf("This lesson has")===0)
    M._assignmentMsg="";
  var st=M.$("currentStatus");
  if(st&&M._assignmentMsg)st.textContent=M._assignmentMsg;
};
if(M.$("currentLessonBtn")){
  M.$("currentLessonBtn").onclick=function(){
    var panel=M.$("currentLessonPanel"),open=panel.hidden;
    panel.hidden=!open;
    M.$("currentLessonBtn").setAttribute(
      "aria-expanded",String(open));
    M._assignmentMsg="";
    if(open){
      M.paintAssignment();
      var lesson=chosen()||(assignable()[0]||{}).l;
      if(lesson){
        M.$("currentLessonSel").value=
          String(M.tLessons.indexOf(lesson));
        fillRange(lesson);
      }
      M.paintAssignment();
    }
  };
  M.$("currentLessonSel").addEventListener("change",function(){
    M._assignmentMsg="";fillRange(chosen());M.paintAssignment()});
  ["currentFrom","currentTo"].forEach(function(id){
    M.$(id).addEventListener("input",function(){
      M.paintAssignmentSave();
      if(!M._assignmentMsg)M.paintAssignment()});
  });
  /* Save stays on this phone; Push is the only Drive write. */
  M.$("currentSaveBtn").onclick=function(){
    var lesson=chosen();if(!lesson)return;
    var from=parseInt(M.$("currentFrom").value,10),
        to=parseInt(M.$("currentTo").value,10);
    if(!(from>=1&&to>=from&&from<=lesson.lines.length))return;
    M.assignment={lessonName:lesson.name,start:from,
      end:Math.min(to,lesson.lines.length)};
    M.assignmentDirty=true;M.assignmentUnreadable=false;
    M._assignmentMsg="";
    M.persistAssignment();M.paintAssignment();
  };
  /* Clear is local first too; Push trashes assignment.txt. */
  M.$("currentClearBtn").onclick=function(){
    M.assignment=null;
    M.assignmentDirty=M.assignmentFileIds.length>0;
    M.assignmentUnreadable=false;M._assignmentMsg="";
    M.persistAssignment();M.paintAssignment();
  };
  M.$("currentPushBtn").onclick=async function(){
    if(M.pushingAssignment||!M.token)return;
    M.pushingAssignment=true;M._assignmentMsg="";
    var push=M.$("currentPushBtn");
    push.disabled=true;push.textContent="Pushing\u2026";
    try{await M.writeAssignmentToDrive()}
    catch(e){M._assignmentMsg=
      "Couldn't push to Drive. Try again."}
    M.pushingAssignment=false;push.textContent="Push to Drive";
    M.paintAssignment();
  };
  M.paintAssignment();
}
})(window.MeerlyTeacher);
