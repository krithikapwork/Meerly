/* Teacher test mode: preview phone-only lessons as a student.
   ON, the student view inside this teacher link also shows the
   lessons recorded on this phone, exactly as a student would
   practice them. OFF (and after every reload — this is memory
   only, never saved), student view is Drive + built-in only,
   exactly what a real student sees. The student link has none
   of this file. */
(function(M){
M.testMode=false;
M.paintTestMode=function paintTestMode(){
  var b=M.$("testModeBtn");if(!b)return;
  b.textContent="Test mode: "+(M.testMode?"On":"Off");
  b.setAttribute("aria-pressed",String(M.testMode));
};
M.setTestMode=function setTestMode(on){
  M.testMode=!!on;M.paintTestMode();
};
if(M.$("testModeBtn"))M.$("testModeBtn").onclick=function(){
  M.setTestMode(!M.testMode)};
/* the practice pages ask these two hooks; absent = off, which is
   also the state after a reload, since nothing is persisted */
window.__meerlyTestMode=function(){return !!M.testMode};
window.__meerlyLocalLessons=function(){return M.tLessons||[]};
M.paintTestMode();
})(window.MeerlyTeacher);
