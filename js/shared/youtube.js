/* YouTube lessons: one video + lines.txt (link + line times
   only, hundredths) + captions.txt (words only, one per line;
   optional captions-devanagari.txt, same order). No clips are
   stored. Legacy markers (<Lesson>.txt, 000 - youtube.txt,
   whole seconds, captions embedded) still read and migrate to
   lines.txt + captions.txt on Push. The same practice page
   plays the selected portions from the embedded player, in
   order, looping, with the usual modes and speed; the player
   jumps the pauses between lines. */
window.MeerlyYouTube = window.MeerlyYouTube || {};
(function (YT) {
  YT.parseId = function (s) {
    s = String(s || "").trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    var m = s.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  };
  function secs(t) {
    t = String(t || "").trim();
    if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
    var p = t.split(":").map(Number);
    if (p.some(isNaN) || p.length > 3) return NaN;
    return p.reduce(function (a, x) { return a * 60 + x }, 0);
  }
  YT.fmt = function (s) {
    s = Math.max(0, Math.round(s || 0));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };
  /* Manifest format: hundredths ("0:15.00"), like full-song. */
  YT.fmtManifest = function (s) {
    if (window.MeerlyTime) return window.MeerlyTime.fmt(s);
    s = Math.max(0, Math.round((+s || 0) * 100) / 100);
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ":" + (r < 10 ? "0" : "") + r.toFixed(2);
  };
  /* Marker file named after the lesson (Sudhamayee.txt) in the
     lesson folder; older 000 - youtube.txt still reads:
       Meerly YouTube lesson
       https://www.youtube.com/watch?v=VIDEOID
       0:00-0:42 caption words
       0:44-1:20 more words
     Plain text, so it can be read or fixed by hand in Drive. */
  YT.markerName = function (name) {
    var clean = String(name || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ").trim().replace(/^[. ]+|[. ]+$/g, "")
      .slice(0, 100).trim().replace(/[. ]+$/g, "");
    return (clean || "Lesson") + ".txt";
  };
  /* Candidate manifests, best first: lines.txt, the legacy
     lesson-named file, the old 000 - youtube.txt, then any
     other .txt (its content must still parse as a YouTube
     lesson). captions.txt, captions-devanagari.txt and the
     legacy full-song 000 - lines.txt are never YouTube
     manifests; a full-song lines.txt is told apart by content
     (no YouTube link), never by guessing. */
  YT.markerCandidates = function (files, lessonName) {
    var want = YT.markerName(lessonName).toLowerCase();
    var txt = (files || []).filter(function (f) {
      return f && f.id && /\.txt$/i.test(f.name || "") &&
        !/^000\s*-\s*lines\.txt$/i.test(f.name || "") &&
        !/^captions(-devanagari)?\.txt$/i.test(f.name || "") &&
        !/^assignment\.txt$/i.test(f.name || "");
    });
    function rank(f) {
      var n = String(f.name || "").toLowerCase();
      return n === "lines.txt" ? 0 : n === want ? 1 :
        /^000\s*-\s*youtube\.txt$/.test(n) ? 2 : 3;
    }
    return txt.sort(function (a, b) {
      return rank(a) - rank(b) ||
        String(a.name).localeCompare(String(b.name));
    });
  };
  /* lines.txt — link + times only, hundredths, gaps allowed:
       Meerly YouTube lesson
       https://www.youtube.com/watch?v=VIDEOID
       0:15.00-0:29.00
     Caption words live in captions.txt, never here. Line
     order in the file is lesson order. */
  YT.serialize = function (lesson) {
    var out = ["Meerly YouTube lesson",
      "https://www.youtube.com/watch?v=" + lesson.youtubeId];
    (lesson.lines || []).forEach(function (l) {
      out.push(YT.fmtManifest(l.ytStart) + "-" +
        YT.fmtManifest(l.ytEnd));
    });
    return out.join("\n") + "\n";
  };
  /* Parse lines.txt or a legacy marker. Legacy rows may carry
     embedded caption words after the times (whole seconds or
     tenths); they are a fallback only — captions.txt wins.
     File order is lesson order, never re-sorted, so a
     reorder round-trips. */
  YT.parseMarkers = function (text) {
    var id = YT.parseId(text), lines = [];
    String(text || "").split(/\r?\n/).forEach(function (row) {
      var m = row.trim().match(/^([\d:.]+)\s*[-–]\s*([\d:.]+)\s*(.*)$/);
      if (!m) return;
      var a = secs(m[1]), b = secs(m[2]);
      if (isFinite(a) && isFinite(b) && b > a)
        lines.push({ ytStart: a, ytEnd: b, caption: (m[3] || "").trim(), dur: b - a });
    });
    return id && lines.length ? { youtubeId: id, lines: lines } : null;
  };
  /* The embedded player only offers these rates; snap the
     0.25x-2x slider to the nearest one it can actually do. */
  /* Split the whole video into equal lines: 0:00-1:00, 1:00-2:00,
     … with the last line running to the end of the video.
     Captions are kept by line number when re-splitting. */
  YT.parseTime = function (t) { var v = secs(t); return isFinite(v) && v > 0 ? v : 0 };
  YT.splitEvery = function (dur, every, keep, startAt) {
    dur = +dur || 0; every = +every || 60;
    var from = Math.max(0, +startAt || 0);
    if (!(dur > from) || !(every > 0)) return [];
    var out = [];
    for (var t = from; t < dur - 0.2; t += every) {
      var end = Math.min(t + every, dur);
      out.push({ caption: (keep && keep[out.length]) || "",
        ytStart: t, ytEnd: end, dur: end - t, size: 0 });
    }
    return out.length ? out :
      [{ caption: (keep && keep[0]) || "", ytStart: from, ytEnd: dur,
         dur: dur - from, size: 0 }];
  };
  /* Tap-to-split while the video plays: each tap ends the next
     line at the current time. Line 1 runs from 0 (or a marked
     start), each next line from the previous line's end, so the
     lines stay back to back with no gaps. Taps that would make a
     line under half a second, or land before the last cut, are
     refused with a plain reason instead of making a bad line. */
  YT.splitHere = function (lines, now, dur, startAt) {
    lines = lines || [];
    var start = startAt != null ? startAt :
      (lines.length ? lines[lines.length - 1].ytEnd : 0);
    now = +now || 0;
    if (dur > 0 && now > dur) now = dur;
    if (now < start) return { ok: false, reason: "before",
      message: "That is before the last split." };
    if (now - start < 0.5) return { ok: false, reason: "close",
      message: "Too close to the last split." };
    return { ok: true, line: { caption: "", ytStart: start,
      ytEnd: now, dur: now - start, size: 0 } };
  };
  /* The last partial line, from the last cut to the end of the
     video, added on Save after tap-to-split. Null when there is
     nothing worth adding (no lines, unknown length, or the last
     line already runs to the end). */
  YT.finishLine = function (lines, dur) {
    lines = lines || [];
    if (!lines.length || !(dur > 0)) return null;
    var start = lines[lines.length - 1].ytEnd;
    if (dur - start < 0.5) return null;
    return { caption: "", ytStart: start, ytEnd: dur,
      dur: dur - start, size: 0 };
  };

  /* Redesign (Dec 19): splits are cut points on the timeline,
     lines are what is between cuts. insertCut merges a new cut
     in time order — replaying and splitting again refines the
     lesson instead of duplicating it. A cut within 1s of an
     existing boundary is ignored. Splitting a captioned line
     keeps the caption with the FIRST part; the second is blank.
     Returns {ok, lines, index} or {ok:false, reason, message}. */
  YT.insertCut = function (lines, now, dur, startAt) {
    lines = (lines || []).slice().sort(function (a, b) { return a.ytStart - b.ytStart });
    now = +now || 0;
    var start0 = Math.max(0, +startAt || 0);
    if (dur > 0 && now > dur) now = dur;
    for (var k = 0; k < lines.length; k++)
      if (Math.abs(now - lines[k].ytStart) <= 1 || Math.abs(now - lines[k].ytEnd) <= 1)
        return { ok: false, reason: "duplicate", message: "Already a split there.", lines: lines };
    function mk(a, b, caption) {
      return { caption: caption || "", captionDevanagari: "",
               ytStart: a, ytEnd: b, dur: b - a, size: 0 };
    }
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (now > l.ytStart && now < l.ytEnd) {
        var first = Object.assign({}, l, { ytEnd: now, dur: now - l.ytStart });
        var second = mk(now, l.ytEnd, "");
        lines.splice(i, 1, first, second);
        return { ok: true, lines: lines, index: i + 1 };
      }
      if (now < l.ytStart) {
        var gapStart = i === 0 ? start0 : lines[i - 1].ytEnd;
        if (now - gapStart < 0.5)
          return { ok: false, reason: "close", message: "Too close to the last split.", lines: lines };
        lines.splice(i, 0, mk(gapStart, now, ""));
        return { ok: true, lines: lines, index: i };
      }
    }
    var from = lines.length ? lines[lines.length - 1].ytEnd : start0;
    if (now - from < 0.5)
      return { ok: false, reason: "close", message: "Too close to the last split.", lines: lines };
    lines.push(mk(from, now, ""));
    return { ok: true, lines: lines, index: lines.length - 1 };
  };
  /* Extend a line's end boundary by delta seconds (Review:
     -10/-2/+2/+10). A contiguous neighbour's start follows, so
     no gap opens; clamped so no line goes to 0.5s or less or
     crosses the neighbour's end / the next line / the video end. */
  YT.extendLine = function (lines, i, delta, dur) {
    lines = (lines || []).map(function (l) { return Object.assign({}, l) });
    var line = lines[i];
    if (!line) return lines;
    var next = lines[i + 1] || null;
    var contiguous = next && Math.abs(next.ytStart - line.ytEnd) < 0.01;
    var maxEnd = next ? (contiguous ? next.ytEnd - 0.5 : next.ytStart)
      : (dur > 0 ? dur : line.ytEnd + delta);
    var newEnd = Math.max(line.ytStart + 0.5,
      Math.min(maxEnd, line.ytEnd + (+delta || 0)));
    line.ytEnd = newEnd; line.dur = newEnd - line.ytStart;
    if (contiguous) { next.ytStart = newEnd; next.dur = next.ytEnd - newEnd }
    return lines;
  };
  /* Merge line i with the one above (dir -1) or below (+1);
     captions join with a space. Merging across a deleted-line
     gap fills the gap — that is what merge means. */
  YT.mergeLines = function (lines, i, dir) {
    lines = (lines || []).map(function (l) { return Object.assign({}, l) });
    var j = i + (dir < 0 ? -1 : 1);
    if (!lines[i] || !lines[j]) return lines;
    var a = lines[Math.min(i, j)], b = lines[Math.max(i, j)];
    var merged = Object.assign({}, a, {
      ytStart: Math.min(a.ytStart, b.ytStart),
      ytEnd: Math.max(a.ytEnd, b.ytEnd),
      caption: [a.caption, b.caption].filter(Boolean).join(" "),
      captionDevanagari: [a.captionDevanagari, b.captionDevanagari]
        .filter(Boolean).join(" ") });
    merged.dur = merged.ytEnd - merged.ytStart;
    lines.splice(Math.min(i, j), 2, merged);
    return lines;
  };
  YT.snapRate = function (v) {
    var rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2], best = 1;
    rates.forEach(function (r) { if (Math.abs(r - v) < Math.abs(best - v)) best = r });
    return best;
  };
  var apiPromise = null, livePlayers = [];
  /* Every created player registers here so leaving any YouTube
     screen can stop ALL of them — editor and practice players
     are separate and both must go quiet on exit. */
  YT.stopAll = function () {
    livePlayers.slice().forEach(function (p) {
      try { p.pauseVideo() } catch (e) {}
      try { p.stopVideo() } catch (e) {}
    });
  };
  YT.forget = function (p) {
    var i = livePlayers.indexOf(p);
    if (i >= 0) livePlayers.splice(i, 1);
  };
  if (typeof document !== "undefined")
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) YT.stopAll();
    });
  if (typeof window !== "undefined" && window.addEventListener)
    window.addEventListener("pagehide", function () { YT.stopAll() });
  YT.loadApi = function () {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (apiPromise) return apiPromise;
    apiPromise = new Promise(function (res, rej) {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (prev) try { prev() } catch (e) {}
        res(window.YT);
      };
      var s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = function () { apiPromise = null; rej(new Error("youtube api")) };
      document.head.appendChild(s);
      setTimeout(function () {
        if (!(window.YT && window.YT.Player)) { apiPromise = null; rej(new Error("youtube api")) }
      }, 15000);
    });
    return apiPromise;
  };
  /* Create a player in `el` (replaced by the iframe). Resolves
     once ready; onError gets a plain-words message, e.g. when a
     video does not allow playing inside other pages. */
  YT.createPlayer = function (el, videoId, onError) {
    return YT.loadApi().then(function (api) {
      return new Promise(function (res) {
        var player = new api.Player(el, {
          videoId: videoId,
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, fs: 1 },
          events: {
            onReady: function () { livePlayers.push(player); res(player) },
            onError: function (e) {
              var code = e && e.data;
              if (onError) onError(code === 101 || code === 150
                ? "This video can't play here. Try another video."
                : "This video couldn't load. Try again.", code);
              res(player);
            }
          }
        });
      });
    });
  };

  /* Expand button for a player box: native fullscreen where the
     browser allows it (desktop/Android); on iPhone, where a div
     cannot go fullscreen, an in-page expanded sticky player that
     stays fully visible while she scrolls to the controls below.
     Tapping again (or leaving fullscreen) returns cleanly. */
  YT.wireExpand = function (btnId, boxId) {
    var btn = document.getElementById(btnId),
        box = document.getElementById(boxId);
    if (!btn || !box || btn.dataset.wired) return;
    btn.dataset.wired = "1";
    function paint() {
      var on = box.classList.contains("yt-expanded") ||
        document.fullscreenElement === box;
      btn.textContent = "⛶";
      btn.setAttribute("aria-label", on ? "Smaller video" : "Expand video");
      btn.title = on ? "Smaller" : "Expand";
      btn.setAttribute("aria-expanded", String(on));
    }
    document.addEventListener("fullscreenchange", paint);
    btn.onclick = function () {
      if (document.fullscreenElement === box) {
        if (document.exitFullscreen) document.exitFullscreen();
        return;
      }
      if (box.classList.contains("yt-expanded")) {
        box.classList.remove("yt-expanded"); paint(); return;
      }
      var req = document.fullscreenEnabled &&
        (box.requestFullscreen || box.webkitRequestFullscreen);
      if (req) {
        try {
          var p = req.call(box);
          if (p && p.catch) p.catch(function () {
            box.classList.add("yt-expanded"); paint();
          });
          paint(); return;
        } catch (e) { /* fall through to in-page expand */ }
      }
      box.classList.add("yt-expanded"); paint();
      try { box.scrollIntoView({ block: "start" }) } catch (e) {}
    };
    paint();
  };
  YT.unexpand = function (boxId) {
    var box = document.getElementById(boxId);
    if (!box) return;
    box.classList.remove("yt-expanded");
    if (document.fullscreenElement === box && document.exitFullscreen)
      document.exitFullscreen();
  };

  /* Attach practice playback to a page namespace M. Only lessons
     with type "youtube" use it; every other lesson keeps the
     existing per-line media playback untouched. hooks:
       refresh()  repaint Play/Stop/select button states
       updateCount() (optional) */
  YT.attach = function (M, hooks) {
    var player = null, playerFor = null, ready = false, pendingIdx = null, pendingPhase = null;
    var timer = null, tickInt = null, curIdx = -1, segEnd = 0, segLen = 0, segStart = 0, gen = 0;
    var savedVol = null, savedMuted = false; /* user's own volume, restored after a quiet Your-turn */
    var quietTarget = null; /* absolute player volume for Your turn */
    function applyYourTurnVolume(v) {
      if (!player) return;
      /* v is a percent OF the line volume: 0 muted, low
         quiet, 100 the same volume as the line. NOTE iOS:
         the YouTube player ignores setVolume there (only
         mute/unMute work, hardware buttons own volume), so
         on iPhone any v>0 is same volume — the settings
         slider therefore snaps to 0/100 on iOS. Elsewhere,
         order matters: unMute can restore the pre-mute
         volume over a setVolume, and seek/play can reset
         it, so set before AND after unMute, and the tick
         re-asserts while Your turn plays. */
      var target = savedVol != null ?
        Math.round(savedVol * v / 100) : v;
      quietTarget = (v <= 0 || target <= 0) ? 0 : target;
      try {
        if (quietTarget <= 0) { if (player.mute) player.mute(); }
        else { if (player.setVolume) player.setVolume(target);
          if (player.unMute) player.unMute();
          if (player.setVolume) player.setVolume(target); }
      } catch (e) {}
    }
    function reassertQuietVolume() {
      if (!player || quietTarget == null) return;
      try {
        if (quietTarget <= 0) {
          if (player.isMuted && !player.isMuted() && player.mute)
            player.mute();
        } else if ((player.isMuted && player.isMuted()) ||
            (player.getVolume &&
             Math.abs(player.getVolume() - quietTarget) > 2)) {
          if (player.setVolume) player.setVolume(quietTarget);
          if (player.unMute) player.unMute();
          if (player.setVolume) player.setVolume(quietTarget);
        }
      } catch (e) {}
    }
    function muteForYourTurn() {
      if (!player || savedVol != null) return;
      try { savedVol = player.getVolume ? player.getVolume() : 100;
        savedMuted = !!(player.isMuted && player.isMuted());
      } catch (e) { savedVol = 100; }
      /* Your-turn volume slider: 0% (default) is muted video
         only, exactly as before; above 0 the segment replays
         at that volume while she repeats. */
      applyYourTurnVolume(window.MeerlyYourTurnVolume ?
        window.MeerlyYourTurnVolume() : 0);
    }
    M.ytSetYourTurnVolume = function (v) {
      if (savedVol != null) applyYourTurnVolume(v);
    };
    function restoreVolume() {
      if (!player || savedVol == null) return;
      try { if (player.setVolume) player.setVolume(savedVol || 100);
        if (savedMuted && savedVol) { if (player.mute) player.mute(); }
        else { if (player.unMute) player.unMute();
          if (player.setVolume) player.setVolume(savedVol || 100); }
      } catch (e) {}
      savedVol = null; quietTarget = null;
    }
    M.ytRestoreVolume = restoreVolume;
    M.ytBlocked = false;
    function isYt() { return !!(M.current && M.current.type === "youtube") }
    function el(id) { return document.getElementById(id) }
    function speed() { var s = el("speed"), v = s ? +s.value : 1;
      return v > 0 ? v : 1 }
    function mode() {
      var m = document.querySelector('#modeList .mode[aria-checked="true"]');
      return m ? m.dataset.mode : "along";
    }
    function setUi(playing) {
      var b = el("playBtn"); if (!b) return;
      b.classList.toggle("is-playing", playing);
      b.setAttribute("aria-pressed", String(playing));
      el("playLabel").textContent = playing ? "Playing" : "Play";
      /* While the app is playing lines, the native YouTube
         controls are disabled: a dim shield over the player
         takes the taps, so native play/pause/seek cannot
         fight the line playback. Stop/end removes it and
         native play resumes from its cursor, as before.
         The expand icon stays above the shield. */
      var shield = el("ytNativeShield");
      if (shield) shield.classList.toggle("hidden", !playing);
      var box = el("ytBox");
      if (box) {
        box.classList.toggle("yt-native-disabled", playing);
        box.setAttribute("aria-disabled", String(playing));
      }
    }
    function clearMarks() {
      document.querySelectorAll(".playing-now,.waiting").forEach(function (e) {
        e.classList.remove("playing-now", "waiting");
      });
      var box = el("lines"); if (box) box.classList.remove("has-playing");
      if (M.current) M.current.lines.forEach(function (l) {
        if (l.badge && window.MeerlyNowBadge) window.MeerlyNowBadge.set(l.badge, "playing");
        if (l.cv) l.cv.querySelectorAll("i.played").forEach(function (x) { x.classList.remove("played") });
      });
    }
    YT.wireExpand("ytExpandBtn", "ytBox");
    M.ytOpen = function (lesson) {
      M.ytStop(true);
      setUi(false); /* native controls live until app Play */
      var box = el("ytBox");
      if (!box) return;
      if (!lesson || lesson.type !== "youtube") { box.classList.add("hidden"); return }
      box.classList.remove("hidden");
      M.ytBlocked = false;
      var err = el("ytError"); if (err) { err.textContent = ""; err.classList.add("hidden") }
      if (player && playerFor === lesson.youtubeId) return;
      playerFor = lesson.youtubeId; ready = false; player = null;
      var host = el("ytPlayerHost");
      host.innerHTML = '<div id="ytPlayer"></div>';
      YT.createPlayer(el("ytPlayer"), lesson.youtubeId, function (msg, code) {
        if (playerFor !== lesson.youtubeId) return;
        M.ytBlocked = true;
        if (err) { err.textContent = msg; err.classList.remove("hidden") }
        if (M.playing && curIdx >= 0 && window.MeerlyPlayError)
          window.MeerlyPlayError.show(M, curIdx,
            code === 101 || code === 150 ? "video can't be embedded"
              : "file couldn't load");
        M.ytStop(true); hooks.refresh();
      }).then(function (p) {
        if (playerFor !== lesson.youtubeId) { try { p.destroy() } catch (e) {} return }
        player = p; ready = true;
        try { p.setPlaybackRate(YT.snapRate(speed())) } catch (e) {}
        if (pendingIdx != null && M.playing) { var i = pendingIdx, ph = pendingPhase; pendingIdx = null; pendingPhase = null; playIdx(i, ph) }
      }).catch(function () {
        if (playerFor !== lesson.youtubeId) return;
        M.ytBlocked = true;
        if (err) { err.textContent = "This video couldn't load. Try again."; err.classList.remove("hidden") }
        if (M.playing && curIdx >= 0 && window.MeerlyPlayError)
          window.MeerlyPlayError.show(M, curIdx, "file couldn't load");
        M.ytStop(true); hooks.refresh();
      });
    };
    M.ytClose = function () {
      M.ytStop(true);
      YT.unexpand("ytBox");
      var box = el("ytBox"); if (box) box.classList.add("hidden");
      if (player) {
        try { player.pauseVideo() } catch (e) {}
        try { player.stopVideo() } catch (e) {}
        try { player.destroy() } catch (e) {}
        YT.forget(player); player = null; playerFor = null; ready = false;
      }
    };
    function nextSelected(from) {
      var lines = M.current.lines, n = lines.length;
      for (var k = 0; k < n; k++) {
        var i = from < 0 ? k : (from + 1 + k) % n;
        if (lines[i].sel && !lines[i].error &&
            lines[i].inScope !== false) return i;
      }
      return -1;
    }
    function finish(phase) {
      clearInterval(tickInt); tickInt = null;
      var myGen = gen, md = mode();
      /* Your turn (Krithika, Dec 19; volume Dec 20): the same
         segment replays at the Your-turn volume — 0% muted,
         video only, as before; above 0 quietly audible so she
         repeats against it. Repeat mode: full volume, quiet
         same segment, next selected. Repeat twice: two such
         rounds. Practice along: straight on. */
      if (M.nextStep) {
        var step = M.nextStep(phase ? phase.round + 1 : 0);
        if (step) playIdx(step.idx, step.turn ? { quiet: true, round: step.turn - 1 } : null);
        else M.ytStop();
        return;
      }
      if (md === "along" || !(segLen > 0)) { advance(); return }
      if (!phase || !phase.quiet) { playIdx(curIdx, { quiet: true, round: phase ? phase.round : 0 }); return }
      if (md === "twice" && phase.round < 1) { playIdx(curIdx, { quiet: false, round: 1 }); return }
      advance();
    }
    function advance() {
      if (!M.playing || !isYt()) return;
      var idx = nextSelected(curIdx);
      if (idx < 0) { M.ytStop(); return }
      playIdx(idx);
    }
    function playIdx(idx, phase) {
      if (!isYt() || idx < 0) return;
      var line = M.current.lines[idx];
      if (!line) return;
      curIdx = idx; gen++;
      var len = Math.max(0.1, line.ytEnd - line.ytStart);
      var a = line.ytStart + (line.start || 0) * len;
      segEnd = line.ytStart + (line.end == null ? 1 : line.end) * len;
      segLen = Math.max(0.1, segEnd - a); segStart = a;
      /* Resume part of the way through (student page). */
      var begun = M.resumeAt || 0; M.resumeAt = null;
      a += begun * segLen;
      clearMarks();
      var box = el("lines"); if (box) box.classList.add("has-playing");
      if (line.el) {
        line.el.classList.add(phase && phase.quiet ? "waiting" : "playing-now");
        if (phase && phase.quiet && line.badge && window.MeerlyNowBadge) window.MeerlyNowBadge.set(line.badge, "yourturn");
        var _r = line.el.getBoundingClientRect ? line.el.getBoundingClientRect() : null,
            _bd = line.el.parentElement;
        if (!_r || !_bd || _r.top < _bd.getBoundingClientRect().top || _r.bottom > _bd.getBoundingClientRect().bottom)
          M.centreLine ? M.centreLine(line.el) : line.el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      if (!ready || !player) {
        pendingIdx = idx; pendingPhase = phase;
        var pgen = gen;
        setTimeout(function () {
          if (M.playing && pgen === gen && pendingIdx === idx) {
            M.ytStop();
            if (window.MeerlyPlayError)
              window.MeerlyPlayError.show(M, idx, "playback stalled");
            hooks.refresh();
          }
        }, 15000);
        return;
      }
      if (phase && phase.quiet) muteForYourTurn();
      else { restoreVolume();
        try { if (player.unMute) player.unMute();
          if (player.getVolume && player.getVolume() === 0 &&
              player.setVolume) player.setVolume(100); } catch (e) {} }
      try {
        player.setPlaybackRate(YT.snapRate(speed()));
        /* Seek to the line, then play. A seek issued while the
           player is paused (after a repeat pause, or cued) leaves
           it paused on iOS — the tick watchdog below keeps
           re-issuing playVideo until it is actually playing, so
           no mode can sit stopped while the app says Playing. */
        player.seekTo(a, true);
        player.playVideo();
        if (phase && phase.quiet) {
          reassertQuietVolume();
          setTimeout(reassertQuietVolume, 350);
        }
      } catch (e) {
        var fi2 = idx; M.ytStop();
        if (window.MeerlyPlayError)
          window.MeerlyPlayError.show(M, fi2, "playback stalled");
        hooks.refresh(); return;
      }
      clearInterval(tickInt);
      var myGen = gen, startedAt = Date.now(), reseeks = 0, lastReseek = 0, lastPlayTry = Date.now();
      var lastT = -1, lastProgress = Date.now(), stallRetried = false;
      var lastVolCheck = 0;
      M.seekTo = function (share) {
        if (!M.playing || myGen !== gen || !player) return;
        begun = Math.min(share, .98); startedAt = lastProgress = Date.now();
        try { player.seekTo(segStart + begun * segLen, true) } catch (e) {}
      };
      tickInt = setInterval(function () {
        if (!M.playing || myGen !== gen || !player) return;
        var t = 0;
        try { t = player.getCurrentTime() || 0 } catch (e) {}
        if (M.liveTrim) {
          var from = line.ytStart + line.start * len, to = line.ytStart + line.end * len;
          if (from !== segStart || to !== segEnd) {
            segStart = from; segEnd = to; segLen = to - from;
            if (t < from || t >= to) try { player.seekTo(from, true) } catch (e) {}
          }
          if (M.paintProgress) M.paintProgress((t - segStart) / segLen);
        }
        if (Math.abs(t - lastT) > 0.01) { lastT = t; lastProgress = Date.now() }
        else if (Date.now() - lastProgress > 3000) {
          if (!stallRetried) {
            stallRetried = true; lastProgress = Date.now();
            try { player.seekTo(segStart, true); player.playVideo() }
            catch (e) {}
          } else {
            var fi = curIdx; M.ytStop();
            if (window.MeerlyPlayError)
              window.MeerlyPlayError.show(M, fi, "playback stalled");
            hooks.refresh(); return;
          }
        }
        /* Watchdog: while the app is Playing a segment, the
           player must be playing (state 1) or buffering (3).
           Paused/cued/ended here means a seek or mode change
           left it stopped — restart it. */
        if (phase && phase.quiet &&
            Date.now() - lastVolCheck > 400) {
          lastVolCheck = Date.now(); reassertQuietVolume();
        }
        var st = null;
        try { st = player.getPlayerState && player.getPlayerState() } catch (e) {}
        if (st != null && st !== 1 && st !== 3 &&
            Date.now() - lastPlayTry > 500) {
          lastPlayTry = Date.now();
          try { player.playVideo() } catch (e) {}
        }
        /* paint the portion filling, like the waveform does */
        if (line.cv) {
          var frac = (t - line.ytStart) / len;
          line.cv.querySelectorAll("i").forEach(function (bar, i) {
            var mid = (i + .5) / (window.BARS || 34);
            bar.classList.toggle("played",
              mid >= (line.start || 0) && mid <= (line.end == null ? 1 : line.end) && mid <= frac);
          });
          var head = line.cv.querySelector(".playhead");
          if (head) head.style.left = Math.min(100, Math.max(0, frac * 100)) + "%";
        }
        /* real players seek slowly: stale time from the last
           segment must not finish this one early (that looped
           Line 1 in browser testing) */
        /* if the first seek was ignored (still outside this
           segment), seek once more to the segment start */
        /* portion loop guard: dropped seek = playing before the
           portion start (or past its end); seek again, throttled,
           until inside — every loop/mode, not just first play */
        if (reseeks < 3 && Date.now() - startedAt > 700 &&
            Date.now() - lastReseek > 700 &&
            (t < segStart - 0.25 || t > segEnd + 0.25)) {
          reseeks++; lastReseek = Date.now();
          try { player.seekTo(segStart, true); player.playVideo() } catch (e) {}
          return;
        }
        if (t >= segEnd - 0.05 && t >= segStart &&
            Date.now() - startedAt > Math.max(300, segLen * (1 - begun) * 600 / speed()))
          finish(phase);
      }, 100);
    }
    M.ytPlayFrom = function (idx) {
      if (!isYt() || M.ytBlocked) return;
      if (idx == null || idx < 0) idx = nextSelected(-1);
      if (idx < 0) return;
      var line = M.current.lines[idx];
      if (!line || line.inScope === false) return;
      if (!line.sel && !M.beginStep) {
        line.sel = true;
        if (line.el) { line.el.classList.add("selected"); line.el.setAttribute("aria-pressed", "true") }
        if (hooks.updateCount) hooks.updateCount();
      }
      if (window.MeerlyPlayError) window.MeerlyPlayError.clear(M);
      if (M.beginStep) idx = M.beginStep(idx);
      M.playing = true; setUi(true); hooks.refresh();
      var turn = M.turnNow ? M.turnNow() : 0;
      playIdx(idx, turn ? { quiet: true, round: turn - 1 } : null);
    };
    M.ytStop = function (quiet) {
      gen++; pendingIdx = null; pendingPhase = null; curIdx = -1;
      restoreVolume();
      clearTimeout(timer); timer = null;
      clearInterval(tickInt); tickInt = null;
      if (player) try { player.pauseVideo() } catch (e) {}
      if (M.playing || !quiet) { M.playing = false; setUi(false) }
      clearMarks();
      if (!quiet) hooks.refresh();
    };
    M.ytSkipIfCurrent = function (line) {
      if (!M.playing || !isYt()) return;
      if (M.current.lines[curIdx] !== line) return;
      gen++; clearTimeout(timer); clearInterval(tickInt);
      restoreVolume();
      if (player) try { player.pauseVideo() } catch (e) {}
      advance();
    };
    M.ytSetRate = function (v) {
      if (player && ready) try { player.setPlaybackRate(YT.snapRate(v)) } catch (e) {}
    };
    M.ytIsActive = isYt;
  };
})(window.MeerlyYouTube);
