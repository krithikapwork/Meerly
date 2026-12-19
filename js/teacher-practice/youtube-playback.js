/* YouTube lesson playback on the practice page (student view and
   teacher view alike). Other lessons keep the existing per-line
   media playback exactly as before. */
(function (M) {
  window.MeerlyYouTube.attach(M, {
    refresh: function () { M.paintTransport() },
    updateCount: function () { M.updateCount() }
  });
  var origStop = M.stop, origPlay = M.$("playBtn").onclick,
      origStart = M.startFromLine, origSkip = M.skipLine;
  M.stop = function (keepResume) {
    if (M.ytIsActive()) { M.ytStop(); return }
    origStop(keepResume);
  };
  M.$("playBtn").onclick = function () {
    if (!M.ytIsActive()) { origPlay(); return }
    if (M.playing) M.ytStop(); else M.ytPlayFrom(-1);
  };
  M.$("stopBtn").onclick = function () { M.stop() };
  M.startFromLine = function (line) {
    if (M.ytIsActive()) {
      M.ytPlayFrom(M.current ? M.current.lines.indexOf(line) : -1);
      return;
    }
    origStart(line);
  };
  M.skipLine = function () {
    if (M.ytIsActive()) {
      /* deselecting the playing line skips to the next selected */
      var line = M.current && M.current.lines.filter(function (l) {
        return l.el && l.el.classList.contains("playing-now");
      })[0];
      if (line) M.ytSkipIfCurrent(line);
      return;
    }
    origSkip();
  };
  M.$("speed").addEventListener("input", function () {
    M.ytSetRate(+M.$("speed").value);
  });
})(window.MeerlyTeacherPractice);
