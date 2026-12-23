/* Full-song lessons: one full audio, kept untouched as the
   source of truth, plus tight line wavs cut from it (001.wav…)
   that students actually play. The files of a lesson:
     000 - full.<ext>   the whole song, for one not split yet
     lines.txt          times only, hundredths, gaps allowed
     captions.txt       words only, one caption per line
     captions-devanagari.txt  optional, same order
     001.wav, 002.wav…  one clip for each line
   A lesson with a full song and times but no clips plays parts of it. */
window.MeerlyFullSong = window.MeerlyFullSong || {};
(function (FS) {
  function secs(t) {
    if (window.MeerlyTime) return window.MeerlyTime.parse(t);
    t = String(t || "").trim();
    if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
    var p = t.split(":").map(Number);
    if (p.some(isNaN) || p.length > 3) return NaN;
    return p.reduce(function (a, x) { return a * 60 + x }, 0);
  }
  /* Display format (editor times): tenths. */
  FS.fmt = function (s) {
    s = Math.max(0, s || 0);
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1);
  };
  /* Manifest format: hundredths, tight ("0:03.24"). */
  FS.fmtManifest = function (s) {
    if (window.MeerlyTime) return window.MeerlyTime.fmt(s);
    s = Math.max(0, Math.round((+s || 0) * 100) / 100);
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ":" + (r < 10 ? "0" : "") + r.toFixed(2);
  };
  /* Parse a full-song manifest, new or legacy. Legacy rows may
     carry embedded caption words after the times; they are
     returned per line as a fallback only — captions.txt wins
     when present. Returns {source, lines} or null. A YouTube
     manifest is not a full-song manifest. */
  FS.parseManifest = function (text) {
    var raw = String(text || "");
    if (/Meerly YouTube lesson/.test(raw) ||
        /youtube\.com\/|youtu\.be\//.test(raw)) return null;
    var lines = [], source = "";
    raw.split(/\r?\n/).forEach(function (row) {
      var t = row.trim();
      if (!t || /^Meerly full-song lesson$/i.test(t)) return;
      var m = t.match(/^([\d:.]+)\s*[-–]\s*([\d:.]+)\s*(.*)$/);
      if (!m) {
        if (!source && !lines.length) source = t;
        return;
      }
      var a = secs(m[1]), b = secs(m[2]);
      if (isFinite(a) && isFinite(b) && b > a)
        lines.push({ fsStart: a, fsEnd: b,
                     caption: (m[3] || "").trim(), dur: b - a });
    });
    return lines.length ? { source: source, lines: lines } : null;
  };
  FS.parseMarkers = function (text) {
    var p = FS.parseManifest(text);
    return p ? p.lines : null;
  };
  FS.isFullFile = function (f) {
    return /^000\s*-\s*full\./i.test((f && f.name) || "");
  };
  FS.isLinesFile = function (f) {
    return /^lines\.txt$/i.test((f && f.name) || "");
  };
  /* A line plays as a segment of the full audio only when it
     has no line wav of its own (legacy folders, or before the
     editor has cut wavs). Line-wav lines keep fsStart/fsEnd as
     their place in the original for re-splitting, but playback
     uses the wav itself — segment:false says so. Old saved
     lessons without the flag are segments, as before. */
  FS.isSegment = function (line) {
    if (!line || line.fsEnd == null || line.fsStart == null)
      return false;
    return line.segment != null ? !!line.segment : true;
  };
  FS.segStart = function (line) {
    return line.fsStart + (line.start || 0) * (line.fsEnd - line.fsStart);
  };
  FS.segEnd = function (line) {
    return line.fsStart +
      (line.end == null ? 1 : line.end) * (line.fsEnd - line.fsStart);
  };
  FS.segFrac = function (line, t) {
    var len = line.fsEnd - line.fsStart;
    return len > 0 ? Math.min(1, Math.max(0, (t - line.fsStart) / len)) : 0;
  };
})(window.MeerlyFullSong);
