/* YouTube lesson playback on the practice page. Other lessons
   keep the existing per-line media playback exactly as before. */
(function (M) {
  window.MeerlyYouTube.attach(M, {
    refresh: function () { M.refreshButtons() },
    updateCount: function () { M.updateCount() }
  });
  var origStop = M.stop, origPlay = M.$("playBtn").onclick,
      origStart = M.startFromLine, origSetSel = M.setSel;
  M.stop = function () {
    if (M.ytIsActive()) { M.ytStop(); return }
    origStop();
  };
  M.$("playBtn").onclick = function () {
    if (!M.ytIsActive()) { origPlay(); return }
    if (M.playing) M.ytStop();
    else if (M.useR2) M.ytPlayFrom(M.playStartIndex());
    else M.ytPlayFrom(-1);
  };
  M.$("stopBtn").onclick = function () { M.stopHere ? M.stopHere() : M.stop() };
  M.startFromLine = function (idx, fromTimer) {
    if (M.ytIsActive()) { M.ytPlayFrom(idx); return }
    origStart(idx, fromTimer);
  };
  M.setSel = function (line, val) {
    origSetSel(line, val);
    if (!val) M.ytSkipIfCurrent(line);
  };
  M.$("speed").addEventListener("input", function () {
    M.ytSetRate(+M.$("speed").value);
  });
})(window.MeerlyStudent);
