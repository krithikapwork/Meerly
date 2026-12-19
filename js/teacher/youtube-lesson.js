/* Teacher: YouTube lesson editor, redesigned Dec 19, 2026.
   Three phases, never mixed:
     1 Setup  — link + every split setting (method Listening /
                Every 30/45/60/90s, speed, skip intro, captions)
     2 Split  — clean: small ✂ Split pill ON the player, timeline
                cuts, lines forming, quiet Undo/Settings/Finish.
                Listening is the main flow; replaying and tapping
                again refines (cuts merge in, renumber automatic).
     3 Review — tap a line to preview + Extend −10/−2/+2/+10,
                Merge ↑/↓, small 🗑 next to each line, captions,
                Save (local) / Push to Drive stays separate.
   Only the link + markers are saved — on this phone (IndexedDB)
   and, when Drive is connected, as <Lesson name>.txt. */
(function (M) {
  var YT = window.MeerlyYouTube;
  var lesson = null, player = null, ready = false;
  var previewEnd = null, previewInt = null, saving = false;
  var durInt = null, durFailed = false, tickInt = null;
  var phase = "setup", method = "listening", captionsOn = true;
  var expanded = -1, splitStack = []; /* line snapshots, for Undo split */
  function duration() {
    if (!ready || !player) return 0;
    try { return player.getDuration() || 0 } catch (e) { return 0 }
  }
  function nowT() {
    if (!ready || !player) return 0;
    try { return player.getCurrentTime() || 0 } catch (e) { return 0 }
  }
  function skipIntro() { return YT.parseTime(M.$("ytSkipIntro").value) }
  function snapshot() {
    return (lesson ? lesson.lines : []).map(function (l) {
      return Object.assign({}, l);
    });
  }
  (M.SCREENS = M.SCREENS || []).push("tYouTubeScreen");

  function msg(t) {
    var e = M.$("ytEditError");
    e.textContent = t || "";
    e.classList.toggle("hidden", !t);
  }
  function setPhase(p) {
    phase = p;
    M.$("ytSetup").classList.toggle("hidden", p !== "setup");
    M.$("ytSplitPhase").classList.toggle("hidden", p !== "split");
    M.$("ytReview").classList.toggle("hidden", p !== "review");
    M.$("ytSplitPillBtn").classList.toggle("hidden", p !== "split");
    M.$("ytPhaseTitle").textContent =
      p === "setup" ? "Setup" : p === "split" ? "Split" : "Review";
    if (p === "split") startTick(); else stopTick();
    paint();
  }
  function paint() {
    M.$("ytLoadBtn").disabled = !M.$("ytLink").value.trim();
    var dur = duration();
    M.$("ytMethodListening").classList.toggle("is-picked", method === "listening");
    M.$("ytMethodListening").setAttribute("aria-checked", String(method === "listening"));
    M.$("ytMethodEvery").classList.toggle("is-picked", method === "every");
    M.$("ytMethodEvery").setAttribute("aria-checked", String(method === "every"));
    M.$("ytEverySel").disabled = method !== "every" || !dur;
    M.$("ytStartBtn").disabled = !ready || (method === "every" && !dur);
    M.$("ytStartBtn").textContent = method === "every" ? "Split" : "Start splitting";
    var note = M.$("ytSplitNote");
    note.textContent = method !== "every" || dur ? "" : durFailed
      ? "Couldn't get the video length. Tap Load to try again."
      : (ready ? "Waiting for the video length…" : "Load a video first");
    note.classList.toggle("hidden", !note.textContent);
    M.$("ytClearLinesBtn").classList.toggle("hidden",
      !(lesson && lesson.lines.length));
    M.$("ytSplitPillBtn").disabled = !ready;
    M.$("ytUndoSplitBtn").classList.toggle("hidden", !splitStack.length);
    M.$("ytSaveBtn").disabled = saving || !lesson ||
      !lesson.youtubeId || !lesson.lines.length;
    M.$("ytSaveBtn").textContent = saving ? "Saving…" : "Save lesson";
  }
  function currentIdx(t) {
    var lines = lesson ? lesson.lines : [];
    for (var i = 0; i < lines.length; i++) {
      if (t < lines[i].ytStart) return i;
      if (t < lines[i].ytEnd) return i;
    }
    return lines.length;
  }
  function renderTimeline() {
    var box = M.$("ytTimelineCuts"), dur = duration();
    box.innerHTML = "";
    if (!dur) return;
    (lesson ? lesson.lines : []).forEach(function (l) {
      [l.ytStart, l.ytEnd].forEach(function (t) {
        var m = document.createElement("i");
        m.style.left = Math.min(100, Math.max(0, t / dur * 100)) + "%";
        box.appendChild(m);
      });
    });
  }
  function renderSplitLines() {
    var box = M.$("ytSplitLines"); box.innerHTML = "";
    var cur = currentIdx(nowT());
    (lesson ? lesson.lines : []).forEach(function (line, i) {
      var d = document.createElement("div");
      d.className = "yt-line" + (i === cur ? " playing-now" : "");
      d.innerHTML = '<div class="yt-line-head"><span>Line ' + (i + 1) +
        '</span><span class="yt-times">' + YT.fmt(line.ytStart) + "–" +
        YT.fmt(line.ytEnd) + "</span></div>";
      box.appendChild(d);
    });
    renderTimeline();
  }
  function renderReviewLines() {
    var box = M.$("ytLines"); box.innerHTML = "";
    (lesson ? lesson.lines : []).forEach(function (line, i) {
      var d = document.createElement("div"); d.className = "yt-line";
      var last = lesson.lines.length - 1;
      d.innerHTML =
        '<div class="yt-line-head"><button type="button" class="yt-line-main" ' +
        'aria-label="Preview Line ' + (i + 1) + '">▶ Line ' + (i + 1) + "</button>" +
        '<span class="yt-times">' + YT.fmt(line.ytStart) + "–" + YT.fmt(line.ytEnd) + "</span>" +
        '<button type="button" class="yt-line-delete" data-act="delete" ' +
        'aria-label="Delete Line ' + (i + 1) + '">🗑</button></div>' +
        (captionsOn
          ? '<input class="yt-caption" type="text" placeholder="Caption" ' +
            'aria-label="Caption for Line ' + (i + 1) + '" autocomplete="off" value="' +
            esc(line.caption || "") + '">'
          : "") +
        (expanded === i
          ? '<div class="yt-line-btns">' +
            '<button type="button" data-ext="-10">−10s</button>' +
            '<button type="button" data-ext="-2">−2s</button>' +
            '<button type="button" data-ext="2">+2s</button>' +
            '<button type="button" data-ext="10">+10s</button>' +
            '<button type="button" data-merge="-1"' + (i === 0 ? " disabled" : "") + ">Merge ↑</button>" +
            '<button type="button" data-merge="1"' + (i === last ? " disabled" : "") + ">Merge ↓</button>" +
            "</div>"
          : "");
      d.querySelector(".yt-line-main").onclick = function () {
        expanded = expanded === i ? -1 : i;
        renderReviewLines(); paint();
        if (expanded === i) preview(line);
      };
      var cap = d.querySelector(".yt-caption");
      if (cap) cap.addEventListener("input", function () { line.caption = this.value });
      d.querySelector('[data-act="delete"]').onclick = function () {
        /* immediate delete + Undo; a middle line leaves a gap —
           neighbours never merge across it, lines renumber */
        var gone = lesson.lines.splice(i, 1)[0];
        expanded = -1; splitStack = [];
        renderLines(); paint();
        M.showUndo("Deleted Line " + (i + 1), function () {
          lesson.lines.splice(Math.min(i, lesson.lines.length), 0, gone);
          renderLines(); paint();
        });
      };
      d.querySelectorAll("[data-ext]").forEach(function (b) {
        b.onclick = function () {
          lesson.lines = YT.extendLine(lesson.lines, i, +b.dataset.ext, duration());
          renderLines(); paint();
        };
      });
      d.querySelectorAll("[data-merge]").forEach(function (b) {
        b.onclick = function () {
          var before = snapshot();
          lesson.lines = YT.mergeLines(lesson.lines, i, +b.dataset.merge);
          expanded = Math.min(i, lesson.lines.length - 1);
          renderLines(); paint();
          M.showUndo("Merged lines", function () {
            lesson.lines = before; renderLines(); paint();
          });
        };
      });
      box.appendChild(d);
    });
  }
  function renderLines() { renderSplitLines(); renderReviewLines() }
  function startTick() {
    stopTick();
    tickInt = setInterval(function () {
      if (phase !== "split") return;
      var t = nowT(), dur = duration(), lines = lesson ? lesson.lines : [];
      var head = M.$("ytPlayhead");
      if (dur) head.style.left = Math.min(100, t / dur * 100) + "%";
      var cur = currentIdx(t);
      M.$("ytSplitStatus").textContent =
        YT.fmt(t) + (dur ? " / " + YT.fmt(dur) : "") + " · " +
        (cur < lines.length
          ? "Line " + (cur + 1) + " of " + lines.length + " · listening…"
          : "Line " + (lines.length + 1) + " · listening…");
      renderTimeline();
    }, 250);
  }
  function stopTick() { clearInterval(tickInt); tickInt = null }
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
      if (nowT() >= previewEnd - 0.05) {
        clearInterval(previewInt);
        try { player.pauseVideo() } catch (e) {}
      }
    }, 100);
  }
  M.stopYouTubeEditor = function () {
    clearInterval(previewInt); previewInt = null;
    clearInterval(durInt); durInt = null;
    stopTick();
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
    ready = false; player = null; durFailed = false;
    M.$("ytEditBox").classList.remove("hidden");
    M.$("ytEditHost").innerHTML = '<div id="ytEditPlayer"></div>';
    msg(""); paint(); renderLines();
    YT.createPlayer(M.$("ytEditPlayer"), id, function (m) { msg(m); paint() })
      .then(function (p) {
        player = p; ready = true;
        try { p.setPlaybackRate(YT.snapRate(+M.$("ytSpeed").value)) } catch (e) {}
        renderLines(); paint();
        clearInterval(durInt);
        if (!duration()) {
          var tries = 0;
          durInt = setInterval(function () {
            tries++;
            if (duration()) {
              clearInterval(durInt); durInt = null;
              try { p.pauseVideo(); p.unMute() } catch (e) {}
              paint(); renderTimeline(); return;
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
  /* Existing lines/captions preserved: lines -> Review, fresh -> Setup. */
  M.openYouTubeEditor = function (l) {
    M.stopYouTubeEditor(); YT.stopAll();
    lesson = l; M.current = l; ready = false; player = null;
    splitStack = []; expanded = -1; method = "listening"; captionsOn = true;
    if (window.__studentStop) window.__studentStop();
    M.$("studentView").classList.add("hidden");
    M.$("teacherView").classList.remove("hidden");
    M.show("tYouTubeScreen");
    M.$("ytLessonTitle").textContent = l.name;
    M.$("ytSplitConfirm").hidden = true;
    M.$("ytCaptionsToggle").checked = true;
    M.$("ytLink").value = l.youtubeId
      ? "https://www.youtube.com/watch?v=" + l.youtubeId : "";
    M.$("ytSkipIntro").value = l.lines && l.lines.length && l.lines[0].ytStart > 0
      ? YT.fmt(l.lines[0].ytStart) : "0:00";
    M.$("ytSpeed").value = 1;
    paintSpeed();
    msg("");
    setPhase(l.lines && l.lines.length ? "review" : "setup");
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
  M.$("ytDeleteBtn").onclick = function () {
    if (lesson && !lesson.bundled) M.deleteLesson(lesson);
  };
  M.$("ytLink").addEventListener("input", paint);
  M.$("ytLoadBtn").onclick = function () {
    var id = YT.parseId(M.$("ytLink").value);
    if (!id) { msg("That doesn't look like a YouTube link."); return }
    if (lesson && lesson.youtubeId && lesson.youtubeId !== id && lesson.lines.length) {
      lesson.lines = []; splitStack = [];
    }
    loadVideo(id);
  };
  M.$("ytMethodListening").onclick = function () { method = "listening"; paint() };
  M.$("ytMethodEvery").onclick = function () { method = "every"; paint() };
  M.$("ytCaptionsToggle").addEventListener("change", function () {
    captionsOn = this.checked; renderReviewLines();
  });
  M.$("ytClearLinesBtn").onclick = function () {
    if (!lesson || !lesson.lines.length) return;
    var before = snapshot();
    lesson.lines = []; splitStack = []; expanded = -1;
    renderLines(); paint();
    M.showUndo("Cleared lines", function () {
      lesson.lines = before; renderLines(); paint();
    });
  };
  function applySplit() {
    var dur = duration();
    if (!lesson || !dur) { paint(); return }
    var keep = lesson.lines.map(function (l) { return l.caption });
    lesson.lines = YT.splitEvery(dur, +M.$("ytEverySel").value || 60, keep, skipIntro());
    splitStack = []; expanded = -1;
    M.$("ytSplitConfirm").hidden = true;
    msg("");
    renderLines();
    setPhase("review"); /* auto-split lands in Review — that is the preview */
  }
  M.$("ytStartBtn").onclick = function () {
    if (!ready || !player || !lesson) return;
    msg("");
    if (method === "every") {
      if (!duration()) { paint(); return }
      if (lesson.lines.length) M.$("ytSplitConfirm").hidden = false;
      else applySplit();
      return;
    }
    setPhase("split");
    renderLines();
    try {
      player.setPlaybackRate(YT.snapRate(+M.$("ytSpeed").value));
      player.seekTo(skipIntro(), true);
      player.playVideo();
    } catch (e) {}
  };
  M.$("ytSplitYes").onclick = applySplit;
  M.$("ytSplitNo").onclick = function () { M.$("ytSplitConfirm").hidden = true };
  /* Small pill on the player: tap while it plays, a cut lands at
     the current time and merges in. Never pauses/seeks/scrolls. */
  M.$("ytSplitPillBtn").onclick = function () {
    if (!ready || !player || !lesson) return;
    var before = snapshot();
    var r = YT.insertCut(lesson.lines, nowT(), duration(), skipIntro());
    if (!r.ok) { msg(r.message); return }
    msg("");
    splitStack.push(before);
    lesson.lines = r.lines;
    renderLines(); paint();
  };
  M.$("ytUndoSplitBtn").onclick = function () {
    var before = splitStack.pop();
    if (!before || !lesson) { paint(); return }
    lesson.lines = before;
    msg("");
    renderLines(); paint();
  };
  M.$("ytSettingsBtn").onclick = function () {
    if (player) try { player.pauseVideo() } catch (e) {}
    setPhase("setup");
  };
  M.$("ytReviewSettingsBtn").onclick = function () { setPhase("setup") };
  M.$("ytFinishBtn").onclick = function () {
    if (lesson) {
      var t = Math.min(nowT(), duration() || nowT());
      var lines = lesson.lines;
      var from = lines.length ? lines[lines.length - 1].ytEnd : skipIntro();
      if (t - from >= 0.5) {
        splitStack.push(snapshot());
        lines.push({ caption: "", ytStart: from, ytEnd: t, dur: t - from, size: 0 });
      }
    }
    if (player) try { player.pauseVideo() } catch (e) {}
    expanded = -1;
    renderLines();
    setPhase("review");
  };
  M.$("ytSplitAgainBtn").onclick = function () {
    setPhase("split");
    renderLines();
    if (ready && player) try {
      player.setPlaybackRate(YT.snapRate(+M.$("ytSpeed").value));
      player.seekTo(skipIntro(), true);
      player.playVideo();
    } catch (e) {}
  };
  M.$("tYouTubeBack").onclick = function () {
    M.stopYouTubeEditor();
    M.renderTeacherLessons();
  };
  /* Drive: <Lesson name>.txt; existing marker renamed in place. */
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
