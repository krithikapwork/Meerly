/* Full-song lessons: one full audio, kept untouched as the
   source of truth, plus tight line wavs cut from it (001.wav…)
   that students actually play. Drive keeps:
     000 - full.<ext>   the original audio, never trimmed
     lines.txt          times only, hundredths, gaps allowed
     captions.txt       words only, one caption per line
     captions-devanagari.txt  optional, same order
     001.wav, 002.wav…  tight line clips, no silence at the ends
   Legacy folders (000 - lines.txt with tenths + embedded
   captions, no line wavs) still read as segments of the full
   audio and migrate on Push. The same files may also be
   produced offline by an aligner tool and uploaded
   to Drive; they read here unchanged. No model is bundled in
   the app: on-phone splitting is pause detection + caption
   count. */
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
  /* lines.txt in the lesson folder — times only:
       Meerly full-song lesson
       000 - full.m4a
       0:03.24-0:07.81
       0:09.10-0:14.02
     Caption words live in captions.txt, never here. Plain
     text, so it can be read or fixed by hand in Drive. Line
     order in the file is lesson order (a reorder
     round-trips); rows are never re-sorted. */
  FS.serialize = function (lesson) {
    var out = ["Meerly full-song lesson",
      lesson.fullName || "000 - full.m4a"];
    (lesson.lines || []).forEach(function (l) {
      out.push(FS.fmtManifest(l.fsStart) + "-" +
        FS.fmtManifest(l.fsEnd));
    });
    return out.join("\n") + "\n";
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
  FS.isLegacyLinesFile = function (f) {
    return /^000\s*-\s*lines\.txt$/i.test((f && f.name) || "");
  };
  FS.isAnyLinesFile = function (f) {
    return FS.isLinesFile(f) || FS.isLegacyLinesFile(f);
  };
  /* Tight line clip name for line index i: 001.wav, 002.wav… */
  FS.lineWavName = function (i) {
    return String(i + 1).padStart(3, "0") + ".wav";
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
  /* Silence threshold from RMS levels: well under the loud
     parts, above room noise. Shared by every split below. */
  function threshold(levels) {
    var sorted = levels.slice().sort(function (a, b) { return a - b });
    var ref = sorted[Math.floor(sorted.length * 0.9)] ||
      sorted[sorted.length - 1] || 0;
    var thr = Math.max(0.008, ref * 0.18);
    if (ref > 0 && thr >= ref) thr = ref * 0.5;
    return thr;
  }
  /* Tight-trim one segment to the voice inside it: first/last
     window above threshold, plus a small cushion, never
     outside the segment bounds. No silence at start or end.
     A segment with no voice is returned unchanged. */
  FS.tightTrim = function (levels, windowSec, start, end, cushion) {
    cushion = cushion == null ? 0.08 : cushion;
    if (!levels || !levels.length || !(windowSec > 0) ||
        !(end > start))
      return { fsStart: start, fsEnd: end, dur: end - start };
    var thr = threshold(levels), first = -1, last = -1;
    var i0 = Math.max(0, Math.floor(start / windowSec)),
        i1 = Math.min(levels.length - 1,
                      Math.ceil(end / windowSec) - 1);
    for (var i = i0; i <= i1; i++)
      if (levels[i] >= thr) { if (first < 0) first = i; last = i; }
    if (first < 0)
      return { fsStart: start, fsEnd: end, dur: end - start };
    var a = Math.max(start, first * windowSec - cushion),
        b = Math.min(end, (last + 1) * windowSec + cushion);
    if (!(b > a)) { a = start; b = end; }
    return { fsStart: a, fsEnd: b, dur: b - a };
  };
  /* Split at obvious pauses: levels are RMS per windowSec.
     A pause is a run below the silence threshold lasting at
     least minPause seconds; short breaths are ignored. Lines
     are tight-trimmed to the voice, so the pause sits between
     lines as a gap, never inside a line's start or end. */
  FS.splitPauses = function (levels, windowSec, dur, minPause) {
    if (!levels || !levels.length || !(dur > 0))
      return mkLines([], dur || 0);
    var thr = threshold(levels), cuts = [], run = -1;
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
    return mkLines(cuts, dur).map(function (l) {
      var t = FS.tightTrim(levels, windowSec, l.fsStart, l.fsEnd);
      return { fsStart: t.fsStart, fsEnd: t.fsEnd, caption: "",
               dur: t.dur };
    });
  };
  /* Split into exactly the caption count: given a
     full audio with a clear pause after every line and
     pastes the captions; the strongest pauses (longest quiet
     runs inside the voice) become the line breaks, weaker
     internal pauses stay inside their line. Every line is
     tight-trimmed to the voice with a small cushion, so no
     line starts or ends with silence and pauses become gaps
     in lines.txt. When there are not enough clear pauses the
     lines found are returned with ok:false and the counts, so
     the editor can say so plainly and she can merge/split/
     delete — never a silent wrong split. There is no manual
     boundary nudging. */
  FS.splitByCaptions = function (levels, windowSec, dur, target,
                                 cushion) {
    target = Math.max(1, Math.floor(+target || 1));
    cushion = cushion == null ? 0.08 : cushion;
    if (!levels || !levels.length || !(windowSec > 0) ||
        !(dur > 0))
      return { lines: [], found: 0, target: target, ok: false };
    var thr = threshold(levels), first = -1, last = -1, i;
    for (i = 0; i < levels.length; i++)
      if (levels[i] >= thr) { if (first < 0) first = i; last = i; }
    if (first < 0)
      return { lines: [], found: 0, target: target, ok: false };
    /* quiet runs strictly inside the voice, at least 0.3s:
       candidate line pauses (short breaths never qualify) */
    var gaps = [], run = -1;
    for (i = first; i <= last + 1; i++) {
      var quiet = i <= last && levels[i] < thr;
      if (quiet && run < 0) run = i;
      if (!quiet && run >= 0) {
        var ga = run * windowSec, gb = i * windowSec;
        if (gb - ga >= 0.3) gaps.push({ start: ga, end: gb });
        run = -1;
      }
    }
    var chosen = gaps.slice().sort(function (x, y) {
      return (y.end - y.start) - (x.end - x.start) ||
        x.start - y.start;
    }).slice(0, target - 1).sort(function (x, y) {
      return x.start - y.start;
    });
    var voiceStart = first * windowSec,
        voiceEnd = Math.min(dur, (last + 1) * windowSec),
        lines = [], segStart = voiceStart;
    chosen.forEach(function (g) {
      lines.push({ fsStart: Math.max(0, segStart - cushion),
                   fsEnd: Math.min(dur, g.start + cushion),
                   caption: "" });
      segStart = g.end;
    });
    lines.push({ fsStart: Math.max(0, segStart - cushion),
                 fsEnd: Math.min(dur, voiceEnd + cushion),
                 caption: "" });
    lines.forEach(function (l) { l.dur = l.fsEnd - l.fsStart });
    return { lines: lines, found: lines.length, target: target,
             ok: lines.length === target };
  };
  function joinWords(a, b) {
    return [a, b].map(function (x) {
      return String(x || "").trim() }).filter(Boolean).join(" ");
  }
  /* Merge line i into the one above: times span both (the
     pause between them stays inside the merged line; its ends
     stay tight), captions join in both scripts. The merged
     line wav is regenerated from the original on Save. */
  FS.mergeWithPrevious = function (lines, i) {
    if (i <= 0 || i >= lines.length) return lines;
    var out = lines.slice(), a = out[i - 1], b = out[i];
    var start = Math.min(a.fsStart, b.fsStart),
        end = Math.max(a.fsEnd, b.fsEnd);
    out[i - 1] = Object.assign({}, a, {
      fsStart: start, fsEnd: end, dur: end - start,
      caption: joinWords(a.caption, b.caption),
      captionDevanagari: joinWords(a.captionDevanagari,
                                   b.captionDevanagari) });
    out.splice(i, 1);
    return out;
  };
  /* Split one line at the playhead (or midpoint). The caption
     pair stays with the first part; the second starts blank. */
  FS.splitLine = function (lines, i, at) {
    var l = lines[i];
    if (!l) return lines;
    var cut = (at != null && at > l.fsStart + 0.4 && at < l.fsEnd - 0.4)
      ? at : (l.fsStart + l.fsEnd) / 2;
    if (l.fsEnd - l.fsStart < 1) return lines;
    var out = lines.slice();
    out.splice(i, 1,
      Object.assign({}, l, { fsEnd: cut, dur: cut - l.fsStart }),
      { fsStart: cut, fsEnd: l.fsEnd, caption: "",
        captionDevanagari: "", dur: l.fsEnd - cut });
    return out;
  };
})(window.MeerlyFullSong);
