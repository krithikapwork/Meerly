/* Teacher: full-song editor. Upload (Voice Memos via Files) or
   record the whole song once, split it into lines at pauses or
   every N seconds, drag cut handles, merge / split again, hear
   each line, caption it, Save lesson. Drive keeps markers, not
   clips: 000 - full.<ext> + 000 - lines.txt. */
(function (M) {
  var FS = window.MeerlyFullSong;
  var lesson = null, blob = null, levels = [], peaks = [], dur = 0;
  var lines = [], saving = false, previewInt = null, raf = null, rec = null,
      recChunks = [], recStream = null;
  (M.SCREENS=M.SCREENS||[]).push("tFullScreen");

  function msg(t) {
    var e = M.$("fsError");
    e.textContent = t || "";
    e.classList.toggle("hidden", !t);
  }
  function audio() { return M.$("fsAudio"); }
  function paint() {
    var has = !!blob && dur > 0;
    M.$("fsSplitRow").classList.toggle("hidden", !has);
    M.$("fsWaveWrap").classList.toggle("hidden", !has);
    M.$("fsPlayBtn").disabled = !has;
    M.$("fsSaveBtn").disabled = saving || !has || !lines.length;
    M.$("fsSaveBtn").textContent = saving ? "Saving…" : "Save lesson";
    M.$("fsRecordBtn").textContent = rec ? "■ Stop" : "● Record";
    paintWave();
  }
  function paintWave() {
    var w = M.$("fsWave");
    if (!w) return;
    var pos = dur && audio() ? audio().currentTime / dur * 100 : 0;
    w.innerHTML = waveBars(peaks.length ? peaks : null) +
      '<span class="playhead" id="fsPlayhead" style="left:' + pos + '%"></span>' +
      lines.slice(1).map(function (l, i) {
        return '<span class="fs-cut" data-cut="' + i + '" style="left:' +
          (dur ? l.fsStart / dur * 100 : 0) + '%" ' +
          'aria-label="Drag to move cut ' + (i + 1) + '"></span>';
      }).join("");
    w.querySelectorAll(".fs-cut").forEach(function (h) {
      h.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        try { h.setPointerCapture(e.pointerId) } catch (err) {}
        var move = function (ev) {
          var r = w.getBoundingClientRect();
          var t = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * dur;
          var i = +h.dataset.cut;
          var lo = lines[i].fsStart + 0.4, hi = lines[i + 1].fsEnd - 0.4;
          t = Math.min(hi, Math.max(lo, t));
          lines[i].fsEnd = t; lines[i].dur = t - lines[i].fsStart;
          lines[i + 1].fsStart = t;
          lines[i + 1].dur = lines[i + 1].fsEnd - t;
          h.style.left = (t / dur * 100) + "%";
          paintTimes();
        };
        var up = function () {
          h.removeEventListener("pointermove", move);
          h.removeEventListener("pointerup", up);
          renderLines();
        };
        h.addEventListener("pointermove", move);
        h.addEventListener("pointerup", up);
      });
    });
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
      });
      d.querySelectorAll("[data-act]").forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.act === "hear") hear(line);
          else if (b.dataset.act === "merge") {
            lines = FS.mergeWithPrevious(lines, i); renderLines(); paint();
          } else if (b.dataset.act === "split") {
            var at = audio().currentTime;
            lines = FS.splitLine(lines, i,
              at > line.fsStart && at < line.fsEnd ? at : null);
            renderLines(); paint();
          } else if (b.dataset.act === "delete") {
            lines.splice(i, 1); renderLines(); paint();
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
  function applyPauses() {
    var minPause = +M.$("fsPauseSel").value || 2;
    var keep = lines.map(function (l) { return l.caption });
    lines = FS.splitPauses(levels, 0.1, dur, minPause);
    lines.forEach(function (l, i) { l.caption = keep[i] || "" });
  }
  function applyEvery() {
    var every = +M.$("fsEverySel").value || 45;
    var keep = lines.map(function (l) { return l.caption });
    lines = FS.splitEvery(dur, every);
    lines.forEach(function (l, i) { l.caption = keep[i] || "" });
  }
  M.openFullEditor = async function (l) {
    lesson = l; M.current = l;
    lines = (l.lines || []).map(function (x) {
      return { fsStart: x.fsStart, fsEnd: x.fsEnd,
               caption: x.caption || "", dur: x.fsEnd - x.fsStart };
    });
    blob = l.fullBlob || null; dur = l.fullDur || 0;
    levels = []; peaks = [];
    if (window.__studentStop) window.__studentStop();
    M.$("studentView").classList.add("hidden");
    M.$("teacherView").classList.remove("hidden");
    M.show("tFullScreen");
    M.$("fsLessonTitle").textContent = l.name;
    M.$("fsDeleteConfirm").hidden = true;
    M.$("fsSpeed").value = 1; paintSpeed();
    msg("");
    renderLines(); paint();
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
      lines = [];
      setSource(b, "000 - full" + (/wav/.test(type) ? ".wav" : ".m4a"));
      paint();
    };
    rec.start(200);
    paint();
  };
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
  M.$("fsDeleteBtn").onclick = function () {
    M.$("fsDeleteConfirm").hidden = false;
  };
  M.$("fsDeleteNo").onclick = function () {
    M.$("fsDeleteConfirm").hidden = true;
  };
  M.$("fsDeleteYes").onclick = function () {
    M.$("fsDeleteConfirm").hidden = true;
    M.stopFullEditor();
    if (lesson) M.deleteLesson(lesson);
  };
  /* Drive: 000 - full.<ext> original + 000 - lines.txt markers.
     Original uploaded once (again only if replaced); markers
     created or updated in place. Students read the same files. */
  M.saveFullToDrive = async function (l) {
    if (!M.token) return false;
    if (!l.id) {
      if (!M.rootId) await M.loadDriveLessons();
      var existing = M.tLessons.filter(function (x) {
        return x !== l && x.id &&
          x.name.toLowerCase() === l.name.toLowerCase();
      })[0];
      if (existing) l.id = existing.id;
      else { var f = await M.createFolder(l.name, M.rootId); l.id = f.id }
    }
    if ((!l.fullId || l.fullDirty) && l.fullBlob) {
      var name = "000 - full" + (l.fullExt || ".m4a");
      var up = await M.uploadFile(l, l.fullBlob, name,
        l.fullMime || "audio/mp4");
      if (l.fullId && l.fullId !== up.id) {
        try { await M.api("files/" + l.fullId, { method: "DELETE" }) }
        catch (e) {}
      }
      l.fullId = up.id; l.fullName = name;
      if (up.size) l.fullSize = +up.size;
      l.fullDirty = false;
    }
    var text = FS.serialize(l);
    if (l.linesFileId) {
      var r = await fetch("https://www.googleapis.com/upload/drive/v3/files/" +
        l.linesFileId + "?uploadType=media",
        { method: "PATCH",
          headers: { Authorization: "Bearer " + M.token,
                     "Content-Type": "text/plain" },
          body: text });
      if (!r.ok) throw new Error("upload");
    } else {
      var form = new FormData();
      form.append("metadata", new Blob([JSON.stringify(
        { name: "000 - lines.txt", mimeType: "text/plain",
          parents: [l.id] })], { type: "application/json" }));
      form.append("file", new Blob([text], { type: "text/plain" }));
      var r2 = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
        { method: "POST", headers: { Authorization: "Bearer " + M.token },
          body: form });
      if (!r2.ok) throw new Error("upload");
      l.linesFileId = (await r2.json()).id;
    }
    l.lines.forEach(function (x) { x.id = l.fullId; x.fsDrive = true });
    return true;
  };
  M.$("fsSaveBtn").onclick = async function () {
    if (!lesson || saving || !blob || !lines.length) return;
    saving = true; paint(); msg("");
    try {
      lesson.type = "full";
      lesson.lines = lines.map(function (l, i) {
        return { num: i + 1, caption: l.caption || "",
          fsStart: l.fsStart, fsEnd: l.fsEnd, dur: l.fsEnd - l.fsStart,
          size: 0, mimeType: lesson.fullMime || "audio/mp4",
          id: lesson.fullId || null, src: lesson.fullSrc || null,
          fsDrive: false, unsynced: true };
      });
      /* local only, even signed in; Push to Drive syncs original+markers */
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
