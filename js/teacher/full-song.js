/* Teacher: full-song editor. Upload (Voice Memos via Files) or
   record the whole song once — the original is never trimmed —
   paste the captions, Split into N lines (caption count is the
   target; strongest pauses; tight trim, no silence at line
   ends), merge / split / delete to fix, hear each line, Save
   lesson. Save cuts tight line wavs (001.wav…) from the
   original, local-first; Push writes original + lines.txt +
   captions.txt (+ Devanagari) + line wavs. No manual boundary
   nudging UI. On-phone splitting is pause detection + caption
   count; no aligner model is bundled in the app. */
(function (M) {
  var FS = window.MeerlyFullSong;
  var lesson = null, blob = null, levels = [], peaks = [], dur = 0;
  var lines = [], saving = false, previewInt = null, raf = null, rec = null,
      recChunks = [], recStream = null, decodedBuf = null;
  /* captions beyond the line count, both scripts, and Drive
     line wavs this edit replaces/deletes (trashed on Push,
     after the new files are written; Undo un-queues) */
  var extraCaps = [], extraDev = [], pendingTrash = [];
  (M.SCREENS=M.SCREENS||[]).push("tFullScreen");

  function msg(t) {
    var e = M.$("fsError");
    e.textContent = t || "";
    e.classList.toggle("hidden", !t);
  }
  function audio() { return M.$("fsAudio"); }
  function pasteCaps() {
    return window.MeerlyCaptions.parse(
      M.$("fsCaptionsPaste").value);
  }
  function syncPaste() {
    var all = lines.map(function (l) { return l.caption || "" })
      .concat(extraCaps);
    M.$("fsCaptionsPaste").value =
      window.MeerlyCaptions.serialize(all).replace(/\n$/, "");
  }
  function paint() {
    var has = !!blob && dur > 0;
    M.$("fsSplitRow").classList.toggle("hidden", !has);
    M.$("fsWaveWrap").classList.toggle("hidden", !has);
    M.$("fsPlayBtn").disabled = !has;
    M.$("fsSaveBtn").disabled = saving || !has || !lines.length;
    M.$("fsSaveBtn").textContent = saving ? "Saving…" : "Save lesson";
    M.$("fsRecordBtn").textContent = rec ? "■ Stop" : "● Record";
    var n = pasteCaps().length;
    M.$("fsSplitCaptionsBtn").disabled = saving || !has || !n;
    M.$("fsSplitCaptionsBtn").textContent =
      n ? "Split into " + n + " lines" : "Split into lines";
    paintWave();
  }
  function paintWave() {
    var w = M.$("fsWave");
    if (!w) return;
    var pos = dur && audio() ? audio().currentTime / dur * 100 : 0;
    /* line boundaries are shown, never dragged: no manual
       boundary nudging — merge/split/delete are the fixes */
    w.innerHTML = waveBars(peaks.length ? peaks : null) +
      '<span class="playhead" id="fsPlayhead" style="left:' + pos + '%"></span>' +
      lines.slice(1).map(function (l) {
        return '<span class="fs-cut-mark" style="left:' +
          (dur ? l.fsStart / dur * 100 : 0) + '%"></span>';
      }).join("");
  }
  function paintTimes() {
    document.querySelectorAll("#fsLines .yt-times").forEach(function (el, i) {
      if (lines[i]) el.textContent =
        FS.fmt(lines[i].fsStart) + "–" + FS.fmt(lines[i].fsEnd);
    });
  }
  function renderLines() {
    var box = M.$("fsLines"); box.innerHTML = "";
    lines.forEach(function (line, i) {
      var d = document.createElement("div"); d.className = "yt-line";
      d.innerHTML =
        '<div class="yt-line-head"><span>Line ' + (i + 1) + '</span>' +
        '<span class="yt-times">' + FS.fmt(line.fsStart) + "–" +
        FS.fmt(line.fsEnd) + "</span></div>" +
        '<input class="yt-caption" type="text" placeholder="Caption" ' +
        'aria-label="Caption for Line ' + (i + 1) + '" autocomplete="off" value="' +
        esc(line.caption || "") + '">' +
        '<div class="yt-line-btns">' +
        '<button type="button" data-act="hear">▶ Hear line</button>' +
        (i > 0 ? '<button type="button" data-act="merge">Merge ↑</button>' : "") +
        '<button type="button" data-act="split">Split</button>' +
        '<button type="button" data-act="delete">Delete</button></div>';
      d.querySelector(".yt-caption").addEventListener("input", function () {
        line.caption = this.value;
        syncPaste(); paint();
      });
      d.querySelectorAll("[data-act]").forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.act === "hear") hear(line);
          else if (b.dataset.act === "merge") {
            /* merged wav regenerates from the original on Save;
               the absorbed line's old wav trashes on Push */
            if (lines[i].driveId) pendingTrash.push(lines[i].driveId);
            lines = FS.mergeWithPrevious(lines, i);
            syncPaste(); renderLines(); paint();
          } else if (b.dataset.act === "split") {
            var at = audio().currentTime;
            lines = FS.splitLine(lines, i,
              at > line.fsStart && at < line.fsEnd ? at : null);
            syncPaste(); renderLines(); paint();
          } else if (b.dataset.act === "delete") {
            var gone = lines.splice(i, 1)[0];
            if (gone.driveId) pendingTrash.push(gone.driveId);
            syncPaste(); renderLines(); paint();
            M.showUndo("Deleted Line " + (i + 1), function () {
              lines.splice(Math.min(i, lines.length), 0, gone);
              pendingTrash = pendingTrash.filter(function (id) {
                return id !== gone.driveId });
              syncPaste(); renderLines(); paint();
            });
          }
        };
      });
      box.appendChild(d);
    });
    paint();
  }
  /* Visible moving cursor: rAF while playing (timeupdate alone is
     ~4x/sec and jumpy), current line highlighted, bars fill gold. */
  function paintPos() {
    var a = audio(); if (!a) return;
    var t = a.currentTime || 0, frac = dur ? t / dur : 0;
    var h = M.$("fsPlayhead");
    if (h) h.style.left = (frac * 100) + "%";
    var w = M.$("fsWave");
    if (w) w.querySelectorAll("i").forEach(function (bar, i, all) {
      bar.classList.toggle("played", (i + .5) / all.length <= frac);
    });
    M.$("fsTime").textContent = FS.fmt(t) + " / " + FS.fmt(dur);
    M.$("fsPlayBtn").textContent = a.paused ? "▶ Play" : "❚❚ Pause";
    document.querySelectorAll("#fsLines .yt-line").forEach(function (el, i) {
      el.classList.toggle("playing-now",
        !a.paused && !!lines[i] && t >= lines[i].fsStart && t < lines[i].fsEnd);
    });
  }
  function startRaf() {
    cancelAnimationFrame(raf);
    var loop = function () {
      paintPos();
      if (audio() && !audio().paused) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function hear(line) {
    var a = audio();
    clearInterval(previewInt);
    a.playbackRate = +M.$("fsSpeed").value;
    try { a.currentTime = line.fsStart } catch (e) {}
    a.play(); startRaf();
    previewInt = setInterval(function () {
      if (a.currentTime >= line.fsEnd - 0.03) {
        clearInterval(previewInt); a.pause();
      }
    }, 80);
  }
  async function setSource(b, name) {
    blob = b;
    lesson.fullBlob = b;
    lesson.fullName = name || lesson.fullName || "000 - full.m4a";
    var m = lesson.fullName.match(/(\.[^.]+)$/);
    lesson.fullExt = m ? m[1].toLowerCase() : ".m4a";
    lesson.fullMime = b.type || lesson.fullMime || "audio/mp4";
    lesson.fullSize = b.size;
    lesson.fullDirty = true;
    var a = audio();
    if (lesson.fullSrc) URL.revokeObjectURL(lesson.fullSrc);
    lesson.fullSrc = URL.createObjectURL(b);
    a.src = lesson.fullSrc;
    msg("Reading audio…");
    try {
      if (!M.actx) M.actx = new (window.AudioContext || window.webkitAudioContext)();
      var buf = await M.actx.decodeAudioData(await b.arrayBuffer());
      decodedBuf = buf;
      dur = buf.duration; lesson.fullDur = dur;
      var d = buf.getChannelData(0), win = Math.floor(buf.sampleRate / 10);
      levels = [];
      for (var s = 0; s < d.length; s += win) {
        var sum = 0, n = 0;
        for (var j = s; j < Math.min(d.length, s + win); j += 20) {
          sum += d[j] * d[j]; n++;
        }
        levels.push(Math.sqrt(sum / Math.max(1, n)));
      }
      peaks = [];
      for (var i = 0; i < BARS; i++) {
        var a0 = Math.floor(i * levels.length / BARS),
            b0 = Math.max(a0 + 1, Math.floor((i + 1) * levels.length / BARS)),
            v = 0;
        for (var k = a0; k < b0; k++) v = Math.max(v, levels[k] || 0);
        peaks.push(v);
      }
      var mx = Math.max.apply(null, peaks.concat([0.001]));
      peaks = peaks.map(function (v) {
        return Math.max(.14, Math.sqrt(v / mx));
      });
      msg("");
      if (!lines.length) applyPauses();
      renderLines();
    } catch (e) {
      msg("Couldn't read this audio. Try another file.");
    }
    paint();
  }
  function keepCaptions(newLines) {
    /* captions pasted before the audio arrived live only in
       the paste box until lines exist — never overwrite them */
    var pasted = pasteCaps();
    var keep = lines.length ?
      lines.map(function (l) { return l.caption || "" })
        .concat(extraCaps) :
      (pasted.length ? pasted : extraCaps),
        keepDev = lines.map(function (l) {
          return l.captionDevanagari || "" }).concat(extraDev);
    lines = newLines;
    lines.forEach(function (l, i) {
      l.caption = keep[i] || "";
      l.captionDevanagari = keepDev[i] || "";
    });
    extraCaps = keep.slice(lines.length);
    extraDev = keepDev.slice(lines.length);
    syncPaste();
  }
  function applyPauses() {
    var minPause = +M.$("fsPauseSel").value || 2;
    keepCaptions(FS.splitPauses(levels, 0.1, dur, minPause));
  }
  function applyEvery() {
    var every = +M.$("fsEverySel").value || 45;
    keepCaptions(FS.splitEvery(dur, every));
  }
  /* The minimal flow: paste captions, Split into N lines.
     Caption count is the target, strongest pauses win, lines
     are tight-trimmed; a mismatch is said plainly with the
     counts and the lines found stay for merge/split/delete. */
  function splitIntoCaptions() {
    var caps = pasteCaps();
    if (!caps.length || !dur) { paint(); return }
    var keepDev = lines.map(function (l) {
          return l.captionDevanagari || "" }).concat(extraDev);
    var oldIds = lines.map(function (l) { return l.driveId })
      .filter(Boolean);
    var r = FS.splitByCaptions(levels, 0.1, dur, caps.length);
    if (!r.lines.length) {
      msg("Couldn't find lines in this audio.");
      return;
    }
    /* re-split is fresh from the main audio: every old line
       wav is replaced, trashed on Push after the new write */
    oldIds.forEach(function (id) { pendingTrash.push(id) });
    lines = r.lines;
    lines.forEach(function (l, i) {
      l.caption = caps[i] || "";
      l.captionDevanagari = keepDev[i] || "";
    });
    extraCaps = caps.slice(lines.length);
    extraDev = keepDev.slice(lines.length);
    syncPaste();
    msg(r.ok ? "" :
      "Found " + r.found + " lines, " + r.target +
      " captions. Split or merge lines to fix.");
    renderLines(); paint();
  }
  M.openFullEditor = async function (l) {
    lesson = l; M.current = l;
    lines = (l.lines || []).map(function (x) {
      return { fsStart: x.fsStart, fsEnd: x.fsEnd,
               caption: x.caption || "",
               captionDevanagari: x.captionDevanagari || "",
               dur: (x.fsEnd || 0) - (x.fsStart || 0),
               /* a line wav of its own, vs a legacy segment */
               driveId: x.segment === false ? (x.id || null) : null,
               origName: x.name || "", origSize: x.size || 0,
               origSrc: x.src || null, origBlob: x.blob || null,
               origStart: x.fsStart, origEnd: x.fsEnd };
    });
    extraCaps = (l.extraCaptions || []).slice();
    extraDev = (l.extraCaptionsDevanagari || []).slice();
    pendingTrash = [];
    blob = l.fullBlob || null; dur = l.fullDur || 0;
    levels = []; peaks = []; decodedBuf = null;
    if (window.__studentStop) window.__studentStop();
    M.$("studentView").classList.add("hidden");
    M.$("teacherView").classList.remove("hidden");
    M.show("tFullScreen");
    M.$("fsLessonTitle").textContent = l.name;
    M.$("fsSpeed").value = 1; paintSpeed();
    msg("");
    syncPaste();
    renderLines(); paint();
    if (!blob && !l.fullId && lines.length)
      msg("Full recording isn't here. Captions can still be edited.");
    if (blob) { var keep = lines; await setSource(blob, l.fullName);
      if (keep.length) { lines = keep; renderLines(); } }
    else if (l.fullId && M.token) {
      msg("Loading full audio…");
      try {
        var r = await fetch("https://www.googleapis.com/drive/v3/files/" +
          l.fullId + "?alt=media",
          { headers: { Authorization: "Bearer " + M.token } });
        if (!r.ok) throw new Error("full");
        var keep2 = lines;
        await setSource(await r.blob(), l.fullName);
        lesson.fullDirty = false;
        if (keep2.length) { lines = keep2; renderLines(); }
      } catch (e) { msg("Couldn't load the full audio. Try again."); }
    }
  };
  M.stopFullEditor = function () {
    clearInterval(previewInt); cancelAnimationFrame(raf);
    var a = audio(); if (a) a.pause();
    if (rec) { try { rec.stop() } catch (e) {} rec = null; }
    if (recStream) { recStream.getTracks().forEach(function (t) { t.stop() });
      recStream = null; }
  };
  function paintSpeed() {
    M.$("fsSpeedValue").textContent =
      String(parseFloat((+M.$("fsSpeed").value).toFixed(2)));
  }
  M.$("fsSpeed").addEventListener("input", function () {
    paintSpeed(); audio().playbackRate = +M.$("fsSpeed").value;
  });
  M.$("fsUploadBtn").onclick = function () { M.$("fsFile").click() };
  M.$("fsFile").addEventListener("change", function () {
    var f = this.files && this.files[0];
    this.value = "";
    if (!f) return;
    lines.forEach(function (l) {
      if (l.driveId) pendingTrash.push(l.driveId) });
    lines = [];
    setSource(f, f.name);
  });
  M.$("fsRecordBtn").onclick = async function () {
    if (rec) { rec.stop(); return; }
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) { msg("Microphone not allowed."); return; }
    recChunks = [];
    rec = new MediaRecorder(recStream);
    rec.ondataavailable = function (e) { if (e.data.size) recChunks.push(e.data) };
    rec.onstop = function () {
      var type = rec.mimeType || "audio/mp4";
      var b = new Blob(recChunks, { type: type });
      rec = null;
      if (recStream) { recStream.getTracks().forEach(function (t) { t.stop() });
        recStream = null; }
      lines.forEach(function (l) {
        if (l.driveId) pendingTrash.push(l.driveId) });
      lines = [];
      setSource(b, "000 - full" + (/wav/.test(type) ? ".wav" : ".m4a"));
      paint();
    };
    rec.start(200);
    paint();
  };
  M.$("fsSplitCaptionsBtn").onclick = function () {
    splitIntoCaptions();
  };
  M.$("fsCaptionsPaste").addEventListener("input", paint);
  M.$("fsPauseSel").addEventListener("change", function () {
    if (dur) { applyPauses(); renderLines(); }
  });
  M.$("fsEverySel").addEventListener("change", function () {
    if (dur) { applyEvery(); renderLines(); }
  });
  M.$("fsPlayBtn").onclick = function () {
    var a = audio();
    clearInterval(previewInt);
    if (a.paused) { a.playbackRate = +M.$("fsSpeed").value; a.play(); startRaf(); }
    else { a.pause(); paintPos(); }
  };
  audio().addEventListener("timeupdate", paintPos);
  audio().addEventListener("play", startRaf);
  audio().addEventListener("pause", paintPos);
  audio().addEventListener("ended", paintPos);
  M.$("tFullBack").onclick = function () {
    M.stopFullEditor();
    M.renderTeacherLessons();
  };
  /* no confirmation: tap deletes (local-first; Drive on Push) */
  M.$("fsDeleteBtn").onclick = function () {
    M.stopFullEditor();
    if (lesson && !lesson.bundled) M.deleteLesson(lesson);
  };
  /* Drive: original (000 - full.<ext>, untouched) + lines.txt
     (times only) + captions.txt (words only) + Devanagari when
     present + tight line wavs (001.wav…). A legacy
     000 - lines.txt is trashed only after the new files are
     written. A legacy segment lesson pushed before the editor
     has cut wavs migrates its manifest/captions and keeps
     playing as segments until Save cuts the wavs. */
  M.saveFullToDrive = async function (l) {
    if (!M.token) return false;
    await M.ensureLessonFolder(l);
    if ((!l.fullId || l.fullDirty) && l.fullBlob) {
      var name = "000 - full" + (l.fullExt || ".m4a");
      var up = await M.uploadFile(l, l.fullBlob, name,
        l.fullMime || "audio/mp4");
      if (l.fullId && l.fullId !== up.id)
        M.queueTrashAfterPush(l, l.fullId);
      l.fullId = up.id; l.fullName = name;
      if (up.size) l.fullSize = +up.size;
      l.fullDirty = false;
    }
    for (var i = 0; i < l.lines.length; i++) {
      var x = l.lines[i];
      x.num = i + 1;
      if (x.segment !== false) continue;
      if (x.blob && (x.unsyncedAudio || !x.id)) {
        var wavName = FS.lineWavName(i);
        var wup = await M.uploadFile(l, x.blob, wavName,
          "audio/wav");
        if (x.id && x.id !== wup.id)
          M.queueTrashAfterPush(l, x.id);
        x.id = wup.id; x.name = wavName;
        if (wup.size) x.size = +wup.size;
        x.unsyncedAudio = false;
      }
      x.fsDrive = true;
    }
    l.linesFileId = await M.writeTextFile(l, l.linesFileId,
      "lines.txt", FS.serialize(l));
    await M.writeCaptionsFile(l);
    await M.writeCaptionsDevanagariFile(l);
    l.captionsDirty = false;
    /* reorder: line wavs take their new plain numbers */
    for (var j = 0; j < l.lines.length; j++) {
      var y = l.lines[j];
      if (y.segment !== false || !y.id) continue;
      var want = FS.lineWavName(j);
      if (y.name === want) continue;
      await M.api("files/" + y.id, { method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: want }) });
      y.name = want;
    }
    if (l.legacyLinesFileId) {
      M.queueTrashAfterPush(l, l.legacyLinesFileId);
      l.legacyLinesFileId = null;
    }
    l.lines.forEach(function (x) { x.fsDrive = true });
    return true;
  };
  M.$("fsSaveBtn").onclick = async function () {
    if (!lesson || saving || !blob || !lines.length) return;
    if (M.usedBytes && M.capBytes &&
        M.usedBytes() >= M.capBytes()) {
      msg("Storage full — recording paused");
      return;
    }
    saving = true; paint(); msg("");
    try {
      lesson.type = "full";
      /* tight-trim every line to its voice, then cut its wav
         from the decoded original; unchanged lines keep their
         Drive wav. The original itself is never altered. */
      lesson.lines = lines.map(function (l, i) {
        var t = levels.length ?
          FS.tightTrim(levels, 0.1, l.fsStart, l.fsEnd) :
          { fsStart: l.fsStart, fsEnd: l.fsEnd,
            dur: l.fsEnd - l.fsStart };
        var unchanged = l.driveId &&
          Math.abs(t.fsStart - (l.origStart || 0)) < 0.005 &&
          Math.abs(t.fsEnd - (l.origEnd || 0)) < 0.005;
        var base = { num: i + 1, caption: l.caption || "",
          captionDevanagari: l.captionDevanagari || "",
          fsStart: t.fsStart, fsEnd: t.fsEnd, dur: t.dur,
          segment: false, mimeType: "audio/wav" };
        if (unchanged) {
          return Object.assign(base, { id: l.driveId,
            name: l.origName || FS.lineWavName(i),
            size: l.origSize || 0, src: l.origSrc,
            blob: l.origBlob, fsDrive: true,
            unsyncedAudio: false, unsynced: true });
        }
        if (!decodedBuf) throw new Error("audio not decoded");
        var wav = M.encodeWavSegment(decodedBuf,
          t.fsStart, t.fsEnd);
        return Object.assign(base, { id: l.driveId || null,
          name: FS.lineWavName(i), size: wav.size,
          src: URL.createObjectURL(wav), blob: wav,
          fsDrive: false, unsyncedAudio: true,
          unsynced: true });
      });
      lesson.extraCaptions = extraCaps.slice();
      lesson.extraCaptionsDevanagari = extraDev.slice();
      pendingTrash.forEach(function (id) {
        M.queueTrashAfterPush(lesson, id) });
      pendingTrash = [];
      lesson.captionsDirty = true;
      /* local only, even signed in; Push to Drive syncs
         original + lines.txt + captions + line wavs */
      if (M.markUnsynced) M.markUnsynced(lesson);
      await M.saveLocal();
      saving = false; paint();
      M.stopFullEditor();
      M.openTeacherLesson(M.tLessons.indexOf(lesson));
    } catch (e) {
      saving = false; paint();
      msg("Couldn't save. Try again.");
    }
  };
})(window.MeerlyTeacher);
