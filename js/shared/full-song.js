/* Full-song lessons: one full audio + line markers
   (start/end seconds and a caption under each line). No clips
   are stored: Drive keeps 000 - full.<ext> (the original, for
   re-splitting) and 000 - lines.txt (markers). The practice
   page plays each line's portion from the full audio. */
window.MeerlyFullSong = window.MeerlyFullSong || {};
(function (FS) {
  function secs(t) {
    t = String(t || "").trim();
    if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
    var p = t.split(":").map(Number);
    if (p.some(isNaN) || p.length > 3) return NaN;
    return p.reduce(function (a, x) { return a * 60 + x }, 0);
  }
  FS.fmt = function (s) {
    s = Math.max(0, s || 0);
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1);
  };
  /* Marker file (000 - lines.txt) in the lesson folder:
       Meerly full-song lesson
       0:00.0-0:42.5 caption words
       0:44.0-1:20.0 more words
     Plain text, so it can be read or fixed by hand in Drive. */
  FS.serialize = function (lesson) {
    var out = ["Meerly full-song lesson"];
    (lesson.lines || []).forEach(function (l) {
      out.push(FS.fmt(l.fsStart) + "-" + FS.fmt(l.fsEnd) +
        (l.caption ? " " + String(l.caption).replace(/\s+/g, " ").trim() : ""));
    });
    return out.join("\n") + "\n";
  };
  FS.parseMarkers = function (text) {
    var lines = [];
    String(text || "").split(/\r?\n/).forEach(function (row) {
      var m = row.trim().match(/^([\d:.]+)\s*[-–]\s*([\d:.]+)\s*(.*)$/);
      if (!m) return;
      var a = secs(m[1]), b = secs(m[2]);
      if (isFinite(a) && isFinite(b) && b > a)
        lines.push({ fsStart: a, fsEnd: b, caption: (m[3] || "").trim(),
                     dur: b - a });
    });
    lines.sort(function (a, b) { return a.fsStart - b.fsStart });
    return lines.length ? lines : null;
  };
  FS.isFullFile = function (f) {
    return /^000\s*-\s*full\./i.test(f.name || "");
  };
  FS.isLinesFile = function (f) {
    return /^000\s*-\s*lines\.txt$/i.test(f.name || "");
  };
  /* Segment helpers for practice playback: a full-song line is
     the portion fsStart..fsEnd of the full audio; line.start /
     line.end remain the student's trim fractions inside it. */
  FS.isSegment = function (line) {
    return !!(line && line.fsEnd != null && line.fsStart != null);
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
  function mkLines(cuts, dur) {
    var pts = [0].concat(cuts.filter(function (c) {
      return c > 0.5 && c < dur - 0.5;
    })).concat([dur]), out = [];
    for (var i = 0; i + 1 < pts.length; i++)
      if (pts[i + 1] - pts[i] >= 0.5)
        out.push({ fsStart: pts[i], fsEnd: pts[i + 1], caption: "",
                   dur: pts[i + 1] - pts[i] });
    return out.length ? out :
      [{ fsStart: 0, fsEnd: dur, caption: "", dur: dur }];
  }
  FS.splitEvery = function (dur, every) {
    var cuts = [];
    for (var t = every; t < dur - 0.5; t += every) cuts.push(t);
    return mkLines(cuts, dur);
  };
  /* Split at obvious pauses: levels are RMS per windowSec.
     A pause is a run below the silence threshold lasting at
     least minPause seconds; short breaths are ignored. The
     cut lands in the middle of the pause. */
  FS.splitPauses = function (levels, windowSec, dur, minPause) {
    if (!levels || !levels.length || !(dur > 0))
      return mkLines([], dur || 0);
    var sorted = levels.slice().sort(function (a, b) { return a - b });
    var ref = sorted[Math.floor(sorted.length * 0.9)] || sorted[sorted.length - 1] || 0;
    var thr = Math.max(0.012, ref * 0.18), cuts = [], run = -1;
    for (var i = 0; i <= levels.length; i++) {
      var quiet = i < levels.length && levels[i] < thr;
      if (quiet && run < 0) run = i;
      if (!quiet && run >= 0) {
        var a = run * windowSec, b = i * windowSec;
        if (b - a >= minPause && a > 0.5 && b < dur - 0.5)
          cuts.push((a + b) / 2);
        run = -1;
      }
    }
    return mkLines(cuts, dur);
  };
  FS.mergeWithPrevious = function (lines, i) {
    if (i <= 0 || i >= lines.length) return lines;
    var out = lines.slice();
    out[i - 1] = { fsStart: out[i - 1].fsStart, fsEnd: out[i].fsEnd,
      caption: out[i - 1].caption || out[i].caption || "",
      dur: out[i].fsEnd - out[i - 1].fsStart };
    out.splice(i, 1);
    return out;
  };
  FS.splitLine = function (lines, i, at) {
    var l = lines[i];
    if (!l) return lines;
    var cut = (at != null && at > l.fsStart + 0.4 && at < l.fsEnd - 0.4)
      ? at : (l.fsStart + l.fsEnd) / 2;
    if (l.fsEnd - l.fsStart < 1) return lines;
    var out = lines.slice();
    out.splice(i, 1,
      { fsStart: l.fsStart, fsEnd: cut, caption: l.caption || "",
        dur: cut - l.fsStart },
      { fsStart: cut, fsEnd: l.fsEnd, caption: "", dur: l.fsEnd - cut });
    return out;
  };
})(window.MeerlyFullSong);
