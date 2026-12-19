/* Teacher: YouTube lesson editor. Paste a link, the video plays
   large here, Mark start / Mark end makes Line 1, 2, 3… with a
   caption under each line. Only the link + markers are saved —
   on this phone (IndexedDB) and, when Drive is connected, as
   <Lesson name>.txt in the lesson folder. */
(function (M) {
  var YT = window.MeerlyYouTube;
  var lesson = null, player = null, ready = false, pendingStart = null;
  var previewEnd = null, previewInt = null, saving = false, durInt = null, durFailed = false;
  var splitStack = []; /* lines made by Split here, for Undo */
  function duration() {
    if (!ready || !player) return 0;
    try { return player.getDuration() || 0 } catch (e) { return 0 }
  }
  (M.SCREENS=M.SCREENS||[]).push("tYouTubeScreen");

  function msg(t) {
    var e = M.$("ytEditError");
    e.textContent = t || "";
    e.classList.toggle("hidden", !t);
  }
  function paint() {
    /* Load stays tappable with any text so a wrong link gets a
       plain explanation, not a dead-looking button */
    M.$("ytLoadBtn").disabled = !M.$("ytLink").value.trim();
    M.$("ytSplitHereBtn").disabled = !ready;
    M.$("ytUndoSplitBtn").classList.toggle("hidden", !splitStack.length);
    M.$("ytMarkStartBtn").disabled = !ready;
    M.$("ytMarkEndBtn").disabled = !ready || pendingStart == null;
    var p = M.$("ytPending");
    p.classList.toggle("hidden", pendingStart == null);
    if (pendingStart != null)
      p.textContent = "Line " + ((lesson ? lesson.lines.length : 0) + 1) +
        " starts at " + YT.fmt(pendingStart) + " — tap Mark end";
    else if (splitStack.length && lesson && lesson.lines.length) {
      p.classList.remove("hidden");
      p.textContent = "Line " + (lesson.lines.length + 1) + " from " +
        YT.fmt(lesson.lines[lesson.lines.length - 1].ytEnd) +
        " — tap Split here";
    }
    M.$("ytSaveBtn").disabled = saving || !lesson ||
      !lesson.youtubeId || !lesson.lines.length;
    M.$("ytSaveBtn").textContent = saving ? "Saving…" : "Save lesson";
    /* Split needs the video length; say why while it is unknown */
    var dur = duration();
    M.$("ytSplitBtn").disabled = !dur;
    M.$("ytEverySel").disabled = !dur;
    var note = M.$("ytSplitNote");
    note.textContent = dur ? "" : durFailed
      ? "Couldn't get the video length. Tap Load to try again."
      : (ready ? "Waiting for the video length…" : "Load a video first");
    note.classList.toggle("hidden", !!dur);
  }
  function renderLines() {
    var box = M.$("ytLines"); box.innerHTML = "";
    (lesson ? lesson.lines : []).forEach(function (line, i) {
      var d = document.createElement("div"); d.className = "yt-line";
      d.innerHTML =
        '<div class="yt-line-head"><span>Line ' + (i + 1) + '</span>' +
        '<span class="yt-times">' + YT.fmt(line.ytStart) + "–" + YT.fmt(line.ytEnd) + "</span></div>" +
        '<input class="yt-caption" type="text" placeholder="Caption" aria-label="Caption for Line ' +
        (i + 1) + '" autocomplete="off" value="' + esc(line.caption || "") + '">' +
        '<div class="yt-line-btns">' +
        '<button type="button" data-act="preview">▶ Preview</button>' +
        '<button type="button" data-act="start-now">Start = now</button>' +
        '<button type="button" data-act="end-now">End = now</button>' +
        '<button type="button" data-act="delete">Delete</button></div>';
      d.querySelector(".yt-caption").addEventListener("input", function () {
        line.caption = this.value;
      });
      d.querySelectorAll("[data-act]").forEach(function (b) {
        b.disabled = b.dataset.act !== "delete" && !ready;
        b.onclick = function () {
          var now = ready && player ? player.getCurrentTime() : 0;
          if (b.dataset.act === "preview") preview(line);
          else if (b.dataset.act === "start-now") {
            if (now < line.ytEnd - 0.2) { line.ytStart = now; line.dur = line.ytEnd - now; renderLines(); paint() }
          } else if (b.dataset.act === "end-now") {
            if (now > line.ytStart + 0.2) { line.ytEnd = now; line.dur = now - line.ytStart; renderLines(); paint() }
          } else if (b.dataset.act === "delete") {
            var gone = lesson.lines.splice(i, 1)[0];
            splitStack = []; renderLines(); paint();
            M.showUndo("Deleted Line " + (i + 1), function () {
              lesson.lines.splice(Math.min(i, lesson.lines.length), 0, gone);
              renderLines(); paint();
            });
          }
        };
      });
      box.appendChild(d);
    });
    paint();
  }
  function preview(line) {
    if (!ready || !player) return;
    clearInterval(previewInt);
    previewEnd = line.ytEnd;
    try {
      player.setPlaybackRate(YT.snapRate(+M.$("ytSpeed").value));
      player.seekTo(line.ytStart, true);
      player.playVideo();
    } catch (e) {}
    previewInt = setInterval(function () {
      if (!player) { clearInterval(previewInt); return }
      var t = 0; try { t = player.getCurrentTime() || 0 } catch (e) {}
      if (t >= previewEnd - 0.05) {
        clearInterval(previewInt);
        try { player.pauseVideo() } catch (e) {}
      }
    }, 100);
  }
  /* Leaving the editor must silence it and leave no dead end:
     the lesson (link + lines) stays in the list, reopening it
     recreates a controllable player here. */
  M.stopYouTubeEditor = function () {
    clearInterval(previewInt); previewInt = null;
    clearInterval(durInt); durInt = null;
    YT.unexpand("ytEditBox");
    if (player) {
      try { player.pauseVideo() } catch (e) {}
      try { player.stopVideo() } catch (e) {}
      try { player.destroy() } catch (e) {}
      YT.forget(player); player = null; ready = false;
    }
    YT.stopAll();
  };
  function loadVideo(id) {
    if (player) { try { player.destroy() } catch (e) {} YT.forget(player); player = null }
    lesson.youtubeId = id;
    ready = false; pendingStart = null; player = null; splitStack = []; durFailed = false;
    M.$("ytEditBox").classList.remove("hidden");
    M.$("ytEditHost").innerHTML = '<div id="ytEditPlayer"></div>';
    msg(""); paint(); renderLines();
    YT.createPlayer(M.$("ytEditPlayer"), id, function (m) { msg(m); paint() })
      .then(function (p) {
        player = p; ready = true;
        try { p.setPlaybackRate(YT.snapRate(+M.$("ytSpeed").value)) } catch (e) {}
        renderLines(); paint();
        /* getDuration() is often 0 until the video is cued/played
           (stuck "Waiting for the video length…" for minutes).
           Poll, nudge cue -> muted play, and after ~10s say so
           plainly with Load as the retry — never hang. */
        clearInterval(durInt);
        if (!duration()) {
          var tries = 0;
          durInt = setInterval(function () {
            tries++;
            if (duration()) {
              clearInterval(durInt); durInt = null;
              try { p.pauseVideo(); p.unMute() } catch (e) {}
              paint(); return;
            }
            if (tries === 8) {
              try { p.cueVideoById(id) } catch (e) {}
            } else if (tries === 16) {
              try { p.mute(); p.playVideo() } catch (e) {}
            } else if (tries > 40) {
              clearInterval(durInt); durInt = null; durFailed = true;
              try { p.pauseVideo(); p.unMute() } catch (e) {}
              msg("Couldn't get the video length. Tap Load to try again.");
            }
            paint();
          }, 250);
        }
      })
      .catch(function () { msg("This video couldn't load. Try again."); paint() });
  }
  /* Open the editor for a YouTube lesson (new or existing).
     Editing works on the lesson itself; Save lesson persists. */
  M.openYouTubeEditor = function (l) {
    M.stopYouTubeEditor(); YT.stopAll();
    lesson = l; M.current = l; pendingStart = null; ready = false; player = null; splitStack = [];
    if (window.__studentStop) window.__studentStop();
    M.$("studentView").classList.add("hidden");
    M.$("teacherView").classList.remove("hidden");
    M.show("tYouTubeScreen");
    M.$("ytLessonTitle").textContent = l.name;
    M.$("ytSplitConfirm").hidden = true;
    M.$("ytLink").value = l.youtubeId
      ? "https://www.youtube.com/watch?v=" + l.youtubeId : "";
    M.$("ytSpeed").value = 1; /* editor always starts at 1x */
    paintSpeed();
    msg(l.youtubeId ? "" : "");
    if (l.youtubeId) loadVideo(l.youtubeId);
    else { M.$("ytEditBox").classList.add("hidden"); renderLines(); paint() }
  };
  function paintSpeed() {
    var v = +M.$("ytSpeed").value;
    M.$("ytSpeedValue").textContent = String(parseFloat(v.toFixed(2)));
  }
  M.$("ytSpeed").addEventListener("input", function () {
    paintSpeed();
    if (ready && player)
      try { player.setPlaybackRate(YT.snapRate(+M.$("ytSpeed").value)) } catch (e) {}
  });
  YT.wireExpand("ytEditExpandBtn", "ytEditBox");
  /* no confirmation: tap deletes (local-first; Drive on Push) */
  M.$("ytDeleteBtn").onclick = function () {
    if (lesson && !lesson.bundled) M.deleteLesson(lesson);
  };
  M.$("ytLink").addEventListener("input", paint);
  M.$("ytLoadBtn").onclick = function () {
    var id = YT.parseId(M.$("ytLink").value);
    if (!id) { msg("That doesn't look like a YouTube link."); return }
    if (lesson && lesson.youtubeId && lesson.youtubeId !== id && lesson.lines.length) {
      /* a different video means the old markers no longer fit */
      lesson.lines = [];
    }
    loadVideo(id);
  };
  M.$("ytMarkStartBtn").onclick = function () {
    if (!ready || !player) return;
    pendingStart = player.getCurrentTime() || 0;
    paint();
  };
  M.$("ytMarkEndBtn").onclick = function () {
    if (!ready || !player || pendingStart == null) return;
    var end = player.getCurrentTime() || 0;
    if (end <= pendingStart + 0.2) {
      msg("Mark end after the start."); return;
    }
    msg("");
    lesson.lines.push({ caption: "", ytStart: pendingStart, ytEnd: end,
      dur: end - pendingStart, size: 0 });
    pendingStart = null; splitStack = [];
    renderLines(); paint();
  };
  /* Split here: tap while it plays, each tap ends the next line
     at the current time and the video keeps playing. Lines
     appear below as they are made; captions are typed after. */
  M.$("ytSplitHereBtn").onclick = function () {
    if (!ready || !player || !lesson) return;
    var now = 0;
    try { now = player.getCurrentTime() || 0 } catch (e) {}
    var r = YT.splitHere(lesson.lines, now, duration(), pendingStart);
    if (!r.ok) { msg(r.message); return }
    msg("");
    lesson.lines.push(r.line);
    splitStack.push(r.line);
    pendingStart = null;
    renderLines(); paint();
  };
  M.$("ytUndoSplitBtn").onclick = function () {
    var line = splitStack.pop();
    if (!line || !lesson) { paint(); return }
    var i = lesson.lines.indexOf(line);
    if (i >= 0) lesson.lines.splice(i, 1);
    msg("");
    renderLines(); paint();
  };
  /* Split the whole video every 30s/45s/1 min/90s, like full song.
     Existing lines are replaced only after an inline confirm;
     captions stay with their line number. */
  function applySplit() {
    var dur = duration();
    if (!lesson || !dur) { paint(); return }
    var keep = lesson.lines.map(function (l) { return l.caption });
    lesson.lines = YT.splitEvery(dur, +M.$("ytEverySel").value || 60, keep);
    pendingStart = null; splitStack = [];
    M.$("ytSplitConfirm").hidden = true;
    msg("");
    renderLines(); paint();
  }
  M.$("ytSplitBtn").onclick = function () {
    if (!duration()) { paint(); return }
    if (lesson && lesson.lines.length)
      M.$("ytSplitConfirm").hidden = false;
    else applySplit();
  };
  M.$("ytSplitYes").onclick = applySplit;
  M.$("ytSplitNo").onclick = function () {
    M.$("ytSplitConfirm").hidden = true;
  };
  M.$("tYouTubeBack").onclick = function () {
    M.stopYouTubeEditor();
    M.renderTeacherLessons();
  };
  /* Drive: <Lesson name>.txt in the lesson folder. An existing
     marker (old 000 - youtube.txt, or the old lesson name after
     a rename) is renamed in place — same file, no copy — then
     updated; students read the same file. */
  M.saveYouTubeToDrive = async function (l) {
    if (!M.token) return false;
    await M.ensureLessonFolder(l);
    var text = YT.serialize(l), marker = YT.markerName(l.name);
    if (l.ytFileId) {
      if (l.ytFileName !== marker)
        await M.api("files/" + l.ytFileId, { method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: marker }) });
      l.ytFileName = marker;
      var r = await fetch("https://www.googleapis.com/upload/drive/v3/files/" +
        l.ytFileId + "?uploadType=media",
        { method: "PATCH",
          headers: { Authorization: "Bearer " + M.token,
                     "Content-Type": "text/plain" },
          body: text });
      if (!r.ok) throw new Error("upload");
    } else {
      var form = new FormData();
      form.append("metadata", new Blob([JSON.stringify(
        { name: marker, mimeType: "text/plain", parents: [l.id] })],
        { type: "application/json" }));
      form.append("file", new Blob([text], { type: "text/plain" }));
      var r2 = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
        { method: "POST", headers: { Authorization: "Bearer " + M.token }, body: form });
      if (!r2.ok) throw new Error("upload");
      l.ytFileId = (await r2.json()).id; l.ytFileName = marker;
    }
    l.lines.forEach(function (x) { x.ytDrive = true });
    return true;
  };
  M.$("ytSaveBtn").onclick = async function () {
    if (!lesson || saving || !lesson.lines.length) return;
    /* tap-to-split leaves the last partial line open; close it
       to the end of the video so nothing is lost on Save */
    if (splitStack.length) {
      /* close the open line where she stopped listening, not
         to the end of a possibly hour-long video */
      var nowT = 0;
      try { nowT = player ? player.getCurrentTime() || 0 : 0 } catch (e) {}
      var tail = YT.finishLine(lesson.lines,
        nowT > 0 ? Math.min(nowT, duration() || nowT) : duration());
      if (tail) lesson.lines.push(tail);
      splitStack = [];
    }
    saving = true; paint(); msg("");
    try {
      lesson.type = "youtube";
      lesson.lines.forEach(function (x, i) { x.num = i + 1 });
      /* local only, even signed in; Push to Drive syncs markers */
      lesson.lines.forEach(function (x) { x.ytDrive = false; x.unsynced = true });
      if (M.markUnsynced) M.markUnsynced(lesson);
      await M.saveLocal();
      saving = false; paint();
      M.stopYouTubeEditor();
      M.openTeacherLesson(M.tLessons.indexOf(lesson));
    } catch (e) {
      saving = false; paint();
      msg("Couldn't save. Try again.");
    }
  };
})(window.MeerlyTeacher);
