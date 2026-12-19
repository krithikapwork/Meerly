/* Teacher: switching between teacher and student views, record back. */
(function(M){
/* ---- view switching: teacher link sees both ---- */
M.toStudent=function toStudent(){
  if(M.stopYouTubeEditor)M.stopYouTubeEditor();
  if(window.MeerlyYouTube)window.MeerlyYouTube.stopAll();
  M.stopPlayback();M.discardRecording();
  M.$("teacherView").classList.add("hidden");
  M.$("studentView").classList.remove("hidden");
  if(window.__studentRefresh)window.__studentRefresh();else if(window.__studentHome)window.__studentHome();
}
M.toTeacher=function toTeacher(){
  if(window.MeerlyYouTube)window.MeerlyYouTube.stopAll();
  if(window.__studentStop)window.__studentStop();
  M.$("studentView").classList.add("hidden");
  M.$("teacherView").classList.remove("hidden");
  if(M.entered)M.renderTeacherLessons();else M.show("tSigninScreen");
}
window.__toTeacher=M.toTeacher;
/* Teacher home is Your lessons; sign-in is only the gate before it
   (no Home button there). Student view is the explicit switch. */
M.$("studentViewBtn").onclick=M.toStudent;
M.$("tSigninStudentBtn").onclick=M.toStudent;
M.$("practiceStudentBtn").onclick=M.toStudent;
typeof document!=="undefined"&&document.querySelectorAll(".to-student-top").forEach(function(b){b.onclick=M.toStudent});
/* back from record/edit returns to the lesson itself, not all
   lessons — disabled while recording, so a take is never thrown
   away by a stray tap (Pause/Stop first) */
M.$("tRecordBack").onclick=function(){
  if(M.phase==="recording"||M.phase==="paused"||M.saving)return;
  M.stopPlayback();M.discardRecording();
  if(M.current)M.openTeacherLesson(M.tLessons.indexOf(M.current));
  else M.renderTeacherLessons();
};

})(window.MeerlyTeacher);
