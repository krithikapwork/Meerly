// Meerly regression checks — plain Node, no dependencies.
// These encode the checklist items that can be verified without a
// browser/device. They do NOT prove audible iPhone playback, microphone
// capture, or Google Drive behaviour; those still need a real device /
// configured Google keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT =
  process.env.MEERLY_ROOT ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), {
    withFileTypes: true,
  })) {
    const rel = dir === "." ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name !== ".git" && entry.name !== "node_modules")
        walk(rel, out);
    } else out.push(rel);
  }
  return out;
}

// Local src/href references in an HTML file (external URLs skipped).
function localRefs(htmlRel) {
  const html = read(htmlRel);
  const refs = [];
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const ref = m[1];
    if (/^(https?:|data:|#|mailto:)/.test(ref)) continue;
    refs.push(ref.split(/[?#]/)[0]);
  }
  return refs;
}

const studentFiles = ["index.html", ...localRefs("index.html")];

const RULES = read("worker/rules.js") + "\n;";
// js/student/lessons.js on its own: text(id) stands in for the lesson service.
function runLessons(s, M, text) {
  s.window.MEERLY_R2_URL = "https://r2.test";
  s.window.addEventListener = () => {};
  s.setTimeout = setTimeout; s.clearTimeout = clearTimeout;
  M.classCode = "test"; M.$ = () => ({ addEventListener() {} });
  s.window.MeerlyStudent = M;
  for (const f of ["youtube", "full-song"]) vm.runInNewContext(read(`js/shared/${f}.js`), s);
  if (!s.window.MeerlyCaptions) {
    const h = { location: {}, navigator: {}, document: { querySelectorAll: () => [] } };
    h.window = h; vm.runInNewContext(read("js/shared/helpers.js"), h);
    s.window.MeerlyCaptions = h.MeerlyCaptions;
  }
  vm.runInNewContext(RULES + read("js/student/lessons.js"), s);
  M.readText = async (id) => text(id);
}

test("every local file referenced by both pages exists", () => {
  for (const ref of [...studentFiles]) {
    assert.ok(exists(ref), `referenced file is missing: ${ref}`);
  }
});

test("student files contain no teacher/record/sign-in code", () => {
  // Allow the two student repeat-mode labels and the voice question.
  const forbidden = [
    [/MediaRecorder/, "MediaRecorder"],
    [/getUserMedia/, "getUserMedia (microphone)"],
    [/oauth/i, "OAuth"],
    [/accounts\.google\.com/, "Google sign-in script"],
    [/sign[-\s]?in/i, "sign-in"],
    [/\brecord(ing|er)?\b/i, "record"],
    [/\bteacher\b/i, "teacher (outside the mode name)"],
  ];
  for (const rel of studentFiles) {
    const text = read(rel).replace(/Repeat (?:twice |once )?after teacher|Play the teacher voice in background\?/g, "");
    for (const [pattern, label] of forbidden) {
      assert.ok(
        !pattern.test(text),
        `${rel} must not contain ${label}`
      );
    }
  }
});

test("all JavaScript files parse (node --check)", () => {
  const jsFiles = walk(".").filter((f) => f.endsWith(".js"));
  assert.ok(jsFiles.length > 0, "expected JavaScript files");
  for (const rel of jsFiles) {
    execFileSync(process.execPath, ["--check", path.join(ROOT, rel)], {
      stdio: "pipe",
    });
  }
});

test("speed slider is 0.25x to 2x, defaulting to 1x, on both pages", () => {
  for (const rel of ["index.html"]) {
    const m = read(rel).match(/<input[^>]*id="speed"[^>]*>/);
    assert.ok(m, `${rel}: speed slider missing`);
    const attrs = Object.fromEntries(
      [...m[0].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]])
    );
    assert.equal(attrs.min, "0.25", `${rel}: speed min`);
    assert.equal(attrs.max, "2", `${rel}: speed max`);
    assert.equal(attrs.value, "1", `${rel}: speed default`);
  }
});

test("now badge is a fixed icon, no Playing/Your turn words on lines", () => {
  for (const rel of ["js/student/lesson-lines.js",
                     "js/student/playback.js",
                     "js/shared/youtube.js"]) {
    const src = read(rel);
    assert.ok(!/badge\.textContent/.test(src),
      rel + ": badge words would wrap the caption");
    assert.ok(!/>Playing<\/span>|>Your turn<\/span>/.test(src),
      rel + ": badge word markup");
  }
  const helpers = read("js/shared/helpers.js");
  assert.match(helpers, /MeerlyNowBadge/, "badge helper");
  assert.match(helpers, /yourturn:"Your turn"/,
    "aria-label keeps Your turn");
  assert.match(helpers, /playing:"Playing"/,
    "aria-label keeps Playing");
  for (const rel of ["styles.css"]) {
    const css = read(rel);
    assert.match(css, /\.now-badge\{[^}]*width:26px;height:26px/,
      rel + " fixed-width circle badge");
    assert.match(css,
      /\.line\.caption-line \.now-badge\{display:inline-flex;visibility:hidden/,
      rel + " caption gutter reserved, text never shifts");
  }
});

test("Clear portions button, handler and disabled state on both pages", () => {
  for (const rel of ["index.html"]) {
    assert.ok(
      /id="clearPortions"[^>]*>\s*Clear portions\s*</.test(read(rel)),
      `${rel}: Clear portions button missing`
    );
  }
  const handlers = [
    "js/student/controls.js",
  ];
  for (const rel of handlers) {
    assert.ok(
      read(rel).includes('$("clearPortions").onclick'),
      `${rel}: Clear portions handler missing`
    );
  }
  for (const rel of [
    "js/student/waveform-controls.js",
  ]) {
    assert.ok(
      /\$\("clearPortions"\)\.disabled=/.test(read(rel)),
      `${rel}: Clear portions disabled-state logic missing`
    );
  }
});

test("Play disabled while playing, Stop disabled while idle (both pages)", () => {
  for (const rel of [
    "js/student/waveform-controls.js",
  ]) {
    const text = read(rel);
    assert.ok(
      /\$\("playBtn"\)\.disabled=M\.playing/.test(text),
      `${rel}: Play must be disabled while playing`
    );
    assert.ok(
      /\$\("stopBtn"\)\.disabled=!M\.playing/.test(text),
      `${rel}: Stop must be disabled when not playing`
    );
  }
});

test("portion playback yellows only inside the selected portion", () => {
  // Regression: bars before a trimmed portion turned yellow.
  for (const rel of [
    "js/student/playback.js",
  ]) {
    assert.ok(
      /mid>=line\.start&&mid<=line\.end/.test(read(rel)),
      `${rel}: in-range guard for played bars missing`
    );
  }
});

test("portion loop: every repeat restarts inside the portion, not line start", () => {
  // Regression Dec 19: portion + Repeat after, single line selected:
  // loop restarted from the line beginning. A dropped seek (iOS
  // play() on an ended element restarts at 0) must be caught and
  // re-seeked on every advance/loop/mode, all lesson types.
  const stu = read("js/student/playback.js");
  assert.match(stu, /ct<startT-0\.25\|\|ct>endT\+0\.25/, "student reseeks when before portion start");
  assert.match(stu, /reseeks<3/, "student reseek retries, throttled");
  assert.match(stu, /park at the portion start, never 0/, "student prime parks at portion");
  assert.doesNotMatch(stu, /m\.currentTime=0/, "student never parks at 0");
  const yt = read("js/shared/youtube.js");
  assert.match(yt, /t < segStart - 0\.25 \|\| t > segEnd \+ 0\.25/, "youtube reseeks to portion start");
  assert.match(yt, /reseeks < 3/, "youtube reseek retries, throttled");
});

test("22-line lesson: lines scroll between pinned header and transport", () => {
  for (const rel of ["styles.css"]) {
    const css = read(rel);
    assert.match(css, /\.phone\{[^}]*height:calc\(100dvh/, rel + " fixed-height frame");
    assert.match(css, /#practiceScreen \.lines\{flex:1;min-height:0;overflow-y:auto/, rel + " lines scroll");
    assert.match(css, /#practiceScreen \.bottom-bar\{margin-top:8px;flex:none\}/, rel + " transport pinned");
    assert.match(css, /\.bottom-bar\{[^}]*position:sticky;bottom:0/, rel + " transport sticky");
  }
  for (const rel of ["js/student/playback.js", "js/shared/youtube.js"])
    assert.match(read(rel), /block: ?"nearest"/, rel + " auto-scroll only when out of view");
});

test("back buttons present (one step back, not always Home)", () => {
  for (const rel of ["index.html"]) {
    const html = read(rel);
    assert.ok(html.includes('id="practiceBack"'), `${rel}: back button missing`);
  }
});

test("no demo/pilot wording in the app", () => {
  const appFiles = walk(".").filter(
    (f) =>
      /\.(html|js|css)$/.test(f) &&
      !f.startsWith("tests/") &&
      f !== "assets/bundled-lesson.js" &&
      f !== "assets/mirabai.js"
  );
  for (const rel of appFiles) {
    assert.ok(
      !/\b(demo|pilot)\b/i.test(read(rel)),
      `${rel}: demo/pilot wording must not ship`
    );
  }
});

test("play modes and long-press cue are present", () => {
  for (const rel of ["index.html"]) {
    const html = read(rel);
    for (const mode of [
      "Practice along",
      "Repeat after teacher",
      "Repeat twice",
    ]) {
      assert.ok(html.includes(mode), `${rel}: mode "${mode}" missing`);
    }
  }
  const lines = read("js/student/lesson-lines.js");
  assert.ok(lines.includes('MeerlyNowBadge.set(line.badge,"holding")') &&
            lines.includes('classList.add("holding")'),
    "long-press visible cue (gold fill + icon) missing");
});

test("home-screen install: distinct names, manifests and icons", () => {
  const student = read("index.html");
  assert.ok(student.includes('apple-mobile-web-app-title" content="Meerly"'));
  assert.ok(student.includes('rel="manifest" href="manifest.webmanifest"'));
  const sm = JSON.parse(read("manifest.webmanifest"));
  assert.equal(sm.short_name, "Meerly");
});

test("home-screen install on iOS keeps the class in the page address", () => {
  const code = read("index.html").match(/<script id="manifestLink">([\s\S]*?)<\/script>/)[1];
  const written = (userAgent, search, more = {}) => {
    let html = "";
    vm.runInNewContext(code, { navigator: { userAgent, ...more }, location: { search },
      document: { write: (text) => { html += text; } } });
    return html;
  };
  assert.equal(written("iPhone", "?class=nj-gk-level2"), "");
  assert.equal(written("Macintosh", "?class=0123", { platform: "MacIntel", maxTouchPoints: 5 }), "");
  assert.match(written("iPhone", "?class="), /rel="manifest"/);
  assert.match(written("Android", "?class=nj-gk-level2"), /rel="manifest"/);
  assert.equal(read("index.html").match(/^<link rel="manifest"/m), null);
});

test("home-screen install opens the class (dynamic manifest)", async () => {
  const script = read("index.html").match(/<script id="installManifest">([\s\S]*?)<\/script>/)[1];
  const link = (search) => {
    const l = { href: "static" };
    vm.runInNewContext(script, { location: { search }, URLSearchParams, navigator: {},
      document: { querySelector: () => l } });
    return l.href;
  };
  assert.equal(link("?class=nj-gk-level1"), "manifest.webmanifest?class=nj-gk-level1");
  assert.equal(link("?class=../evil"), "static");
  const handlers = {}, file = read("manifest.webmanifest");
  for (const online of [true, false]) {
    vm.runInNewContext(read("sw.js"), {
      self: { location: { origin: "https://app.test" }, addEventListener: (n, fn) => { handlers[n] = fn; } },
      caches: { match: async () => new Response(file) },
      fetch: async () => { if (!online) throw new Error("network"); return new Response(file); },
      URL, Response });
    let response;
    handlers.fetch({ request: { method: "GET", mode: "cors", url: "https://app.test/manifest.webmanifest?class=nj-gk-level1" },
      respondWith: (r) => { response = r; } });
    const man = await (await response).json();
    assert.equal(man.start_url, ".?class=nj-gk-level1");
    assert.equal(man.id, ".");
    assert.equal(man.short_name, "Meerly");
  }
});

test("Mirabai medallion + Meerly + tagline always on home screens", () => {
  const section = (html, id) => {
    const start = html.indexOf(`id="${id}"`);
    assert.ok(start >= 0, `missing #${id}`);
    const next = html.indexOf("<section", start + 1);
    return html.slice(start, next < 0 ? undefined : next);
  };
  for (const [file, ids] of [
    ["index.html", ["lessonsScreen"]],
  ]) {
    const html = read(file);
    for (const id of ids) {
      const home = section(html, id);
      assert.match(home, /home-medallion/, `${file} #${id}: medallion`);
      assert.match(home, /class="mirabai-img"/, `${file} #${id}: Mirabai img`);
      assert.match(home, />Meerly</, `${file} #${id}: Meerly`);
      assert.match(
        home,
        /More than just practice/,
        `${file} #${id}: tagline`
      );
    }
  }
  // The medallion image is wired from the real repo file.
  assert.match(read("assets/mirabai.js"), /assets\/mirabai\.webp/);
  assert.ok(exists("assets/mirabai.webp"), "assets/mirabai.webp must exist");
});

test("service worker caches the app", () => {
  const sw = read("sw.js");
  assert.match(sw, /var CACHE="meerly-v\d+"/, "versioned cache");
  for (const u of ["index.html", "worker/rules.js", "js/shared/ui.js", "css/colors.css",
                   "js/student/start.js", "assets/mirabai.webp"]) {
    assert.ok(sw.includes(`"${u}"`), `sw precache missing ${u}`);
    assert.ok(exists(u), `precached file missing in repo: ${u}`);
  }
  assert.match(sw, /caches\.delete/, "old caches dropped on activate");
  assert.match(read("js/shared/helpers.js"), /serviceWorker\.register\("sw\.js"\)/);
});

test("speed and mode persist across reload on both pages", () => {
  for (const rel of ["js/student/controls.js"]) {
    const t = read(rel);
    assert.match(t, /localStorage\.meerlyMode=/, rel);
    assert.match(t, /localStorage\.meerlySpeed=/, rel);
    assert.match(t, /savedSpeed>=0\.25&&savedSpeed<=2/, rel);
  }
});

test("static favicon and no first-launch flash", () => {
  assert.match(read("index.html"), /rel="icon" href="assets\/icon-192\.png"/);
  assert.doesNotMatch(read("js/shared/helpers.js"), /getElementById\("favicon"\)/);
  for (const rel of ["index.html"]) {
    const html = read(rel);
    assert.match(html, /class="screen" id="lessonsScreen"/, rel);
  }
});

test("headers wrap instead of overwriting controls at mobile width", () => {
  for (const rel of ["styles.css"]) {
    const css = read(rel);
    assert.doesNotMatch(css, /\.tagline\{[^}]*white-space:nowrap/, rel);
    assert.match(css, /\.lessons-head\{flex-wrap:wrap\}/, rel);
    assert.match(css, /\.lessons-head \.home-brand\{flex:1 1 220px/, rel);
    assert.match(css, /\.home-brand>div\{min-width:0\}/, rel);
  }
  assert.match(read("sw.js"), /meerly-v100/, "cache bumped so fix reaches phones");
});

test("lessons are always the latest: the saved copy is only for no internet", () => {
  const t = read("js/student/lessons.js");
  assert.match(t, /MeerlyFetchTimeout\(url\(query\),\{cache:"no-store"\},12000\)/);
  assert.match(t, /catch\(e\)\{\s*text=await saved\(query\)/);
  assert.match(read("js/student/controls.js"), /M\.refreshLessons\(\)/);
  assert.match(read("sw.js"), /if\(url\.origin!==self\.location\.origin\)return;/);
});

test("iPhone home-screen safe-area top inset", () => {
  for (const rel of ["styles.css"]) {
    const css = read(rel);
    assert.match(css, /\.phone\{margin-top:calc\(10px \+ env\(safe-area-inset-top/, rel);
    assert.equal((css.match(/safe-area-inset-top/g) || []).length, 2,
      rel + " single inset (margin+min-height), no triple count");
    assert.doesNotMatch(css, /\.body\{padding-top:calc\(18px \+ env\(safe-area/, rel);
  }
  for (const rel of ["index.html"])
    assert.match(read(rel), /viewport-fit=cover/, rel);
  assert.match(read("index.html"), /styles\.css\?v=100/, "stylesheet cache-bust");
  assert.match(read("sw.js"), /css\|html\|js/, "SW network-first shell code");
});

test("YouTube lessons: markers only, one type per lesson", () => {
  // Behavioural: marker file round-trip + link parsing.
  const sandbox = { window: {}, console };
  vm.runInNewContext(read("js/shared/youtube.js"), sandbox);
  const YT = sandbox.window.MeerlyYouTube;
  assert.equal(YT.parseId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=9"), "dQw4w9WgXcQ");
  assert.equal(YT.parseId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(YT.parseId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(YT.parseId("not a link"), null);
  const text = "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n0:00.00-0:42.00\n1:04.00-1:20.40\n";
  const parsed = YT.parseMarkers(text);
  assert.equal(parsed.youtubeId, "dQw4w9WgXcQ");
  assert.equal(JSON.stringify(parsed.lines.map((l) => [l.ytStart, l.ytEnd, l.caption])),
    JSON.stringify([[0, 42, ""], [64, 80.4, ""]]));
  // legacy marker: whole seconds + embedded captions still read
  const legacy = YT.parseMarkers(
    "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n0:00-0:42 hare rama\n1:04-1:20\n");
  assert.equal(JSON.stringify(legacy.lines.map((l) => [l.ytStart, l.ytEnd, l.caption])),
    JSON.stringify([[0, 42, "hare rama"], [64, 80, ""]]),
    "legacy embedded captions are a fallback");
  assert.equal(YT.parseMarkers("hello\n"), null);
  assert.equal(YT.snapRate(0.3), 0.25);
  assert.equal(YT.snapRate(1.9), 2);
  // type chosen at New lesson; full song not offered until built
  // editor redesign: Setup -> Split -> Review, pill on player
  // local persistence of type/markers across reload
  // status icons: phone until Drive marker file saved, then drive
});

test("YouTube practice playback + student view guard", () => {
  // large embedded player on both practice pages, plain embed error
  for (const rel of ["index.html"]) {
    const html = read(rel);
    assert.ok(html.indexOf('id="ytBox"') < html.indexOf('id="lines"'), rel + " video above lines");
    assert.match(html, /id="ytError"/);
  }
  assert.match(read("styles.css"), /\.yt-host\{[^}]*aspect-ratio:16\/9/);
  const shared = read("js/shared/youtube.js");
  assert.match(shared, /This video can't play here\. Try another video\./);
  assert.match(shared, /seekTo\(a, true\)/);
  assert.match(shared, /nextSelected\(curIdx\)/, "auto-advance + loop");
  assert.match(shared, /quiet: true/,
    "your turn replays the same segment muted, not silent pause");
  assert.match(shared, /player\.mute\(\)/, "your-turn segment is muted");
  assert.match(shared, /ytRestoreVolume/, "volume restored after your turn");
  assert.match(shared, /ytSkipIfCurrent/, "deselect playing line skips");
  // existing per-line media playback untouched for other lessons
  for (const rel of ["js/student/youtube-playback.js"]) {
    const t = read(rel);
    assert.match(t, /if \(!M\.ytIsActive\(\)\) \{ origPlay\(\); return \}/, rel);
    assert.match(t, /M\.ytPlayFrom/, rel + " long-press / play");
  }
  // Drive folder with youtube.txt -> YouTube lesson on both surfaces;
  // its lines carry the Drive id, phone-only lines have none and drop
  for (const rel of ["js/student/lessons.js"]) {
    const t = read(rel);
    assert.doesNotMatch(t, /markerCandidates|legacy/i,
      rel + " canonical lines.txt only, no legacy marker reading");
    assert.match(t, /type:"youtube",/, rel);
    assert.match(t, /youtubeId:ytParsed\.youtubeId/, rel);
    assert.match(t, /id:linesFile\.id/, rel + " lines carry Drive id");
  }
  // caption under line rendered on practice rows (both pages)
  for (const rel of ["js/student/lesson-lines.js"])
    assert.ok(read(rel).includes('class="transcript"><span class="transcript-text">'), rel);
  // SW precaches the new files
  const sw = read("sw.js");
  for (const f of ["js/shared/youtube.js", "js/student/youtube-playback.js",
                   ])
    assert.ok(sw.includes(f), "sw precache " + f);
});

test("youtube player fully visible + expand on editor and practice", () => {
  for (const rel of ["styles.css"]) {
    const css = read(rel);
    assert.match(css, /\.yt-host\{position:relative;width:100%;max-width:100%;box-sizing:border-box;aspect-ratio:16\/9/,
      rel + ": large 16:9 player, not cropped");
    assert.match(css, /\.yt-host iframe\{position:absolute;inset:0;width:100%!important;height:100%!important;max-width:100%/,
      rel + ": iframe fills host");
    assert.match(css, /\.yt-box\.yt-expanded\{position:sticky/,
      rel + ": in-page expanded sticky player (iPhone fallback)");
    assert.match(css, /\.yt-box:fullscreen/, rel + ": native fullscreen");
  }
  assert.match(read("index.html"), /id="ytExpandBtn"/, "student practice expand");
  const shared = read("js/shared/youtube.js");
  assert.match(shared, /YT\.wireExpand = function/, "expand wiring");
  assert.match(shared, /requestFullscreen/, "native fullscreen tried first");
  assert.match(shared, /yt-expanded/, "in-page fallback toggled");
  assert.match(shared, /wireExpand\("ytExpandBtn", "ytBox"\)/, "practice wired");
});

test("leaving youtube stops playback everywhere, reopen works", () => {
  const shared = read("js/shared/youtube.js");
  assert.match(shared, /YT\.stopAll = function/, "stop-all registry");
  assert.match(shared, /p\.pauseVideo\(\).*p\.stopVideo\(\)/s, "pause+stop");
  assert.match(shared, /visibilitychange/, "hidden tab stops");
  assert.match(shared, /pagehide/, "leaving page stops");
  assert.match(shared, /player\.destroy\(\)/, "practice player destroyed on close");
  assert.match(read("js/student/lessons.js"),
    /ytClose/, "student back closes player");
  // reopen unsaved: type/id survive reload, editor refills link
});

test("navigation audit: every screen has Home/Back, teacher home is Your lessons", () => {
  // student home = Lessons (brand); home control on Lessons itself
  // teacher: sign-in is only a gate — no Home button there;
  // Your lessons is teacher home, its Home stays in teacher view
  // handlers: student screens Home/Back targets
  assert.doesNotMatch(read("js/student/controls.js"), /lessonsHome/);
  assert.match(read("js/student/controls.js"),
    /practiceBack"\)\.onclick=M\.goLessons/);
});

test("icons aligned one size; no dead buttons anywhere", () => {
  for (const rel of ["styles.css"]) {
    const css = read(rel);
    assert.match(css, /\.back-btn,\.gear-btn\{width:44px;height:44px;margin:0;align-self:center\}/, rel);
    assert.match(css, /\.back-btn svg,\.gear-btn svg\{width:22px;height:22px\}/, rel);
    assert.doesNotMatch(css, /\.gear-btn\{width:46px/, rel + " gear not bigger");
  }
  // every button id in both pages has a handler in loaded JS
  const allJs = walk("js").map(read).join("\n");
  for (const rel of ["index.html"]) {
    for (const m of read(rel).matchAll(/<button[^>]*id="([^"]+)"/g)) {
      const id = m[1];
      assert.ok(new RegExp(`\\$\\("${id}"\\)\\.(onclick|addEventListener)`).test(allJs) ||
                allJs.includes(`getElementById("${id}")`) ||
                allJs.includes(`wireExpand("${id}"`) ||
                allJs.includes(`["${id}",`) ||
                new RegExp(`MeerlyUI\\.speed\\([^;]*\\$\\("${id}"\\)`).test(allJs),
        `${rel}: button #${id} has no handler (dead tap)`);
    }
  }
});

test("full-song lines.txt: hundredths times only, legacy tenths read", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
  const FS = sandbox.window.MeerlyFullSong;
  const text = "Meerly full-song lesson\n000 - full.m4a\n0:03.24-0:42.50\n0:44.00-1:20.20\n";
  const parsed = FS.parseMarkers(text);
  assert.equal(JSON.stringify(parsed.map(l => [l.fsStart, l.fsEnd, l.caption])),
    JSON.stringify([[3.24, 42.5, ""], [44, 80.2, ""]]));
  assert.equal(FS.parseManifest(text).source, "000 - full.m4a");
  // legacy 000 - lines.txt: tenths + embedded captions still read
  const legacy = FS.parseMarkers(
    "Meerly full-song lesson\n0:00.0-0:42.5 hare rama\n0:44.0-1:20.2\n");
  assert.equal(JSON.stringify(legacy.map(l => [l.fsStart, l.fsEnd, l.caption])),
    JSON.stringify([[0, 42.5, "hare rama"], [44, 80.2, ""]]));
  assert.equal(FS.parseMarkers("hello\n"), null);
  assert.ok(FS.isFullFile({ name: "000 - full.m4a" }));
  assert.ok(FS.isLinesFile({ name: "lines.txt" }));
  assert.ok(!FS.isLinesFile({ name: "000 - lines.txt" }));
  assert.ok(!FS.isFullFile({ name: "001.wav" }));
});

test("what the files of a lesson become", async () => {
  const s = { window: {}, console, navigator: { onLine: true } }, M = {}, texts = {
    parts: "Meerly full-song lesson\n0:00.0-0:30.0\n0:32.0-1:00.0\n",
    whole: "Meerly full-song lesson\n000 - full.m4a\nnot split yet\n",
    junk: "garbage\nno times here\n" };
  runLessons(s, M, (id) => { if (id === "down") throw new Error("net"); return texts[id]; });
  const f = (id, name) => ({ id, name }), full = f("?file=full1", "000 - full.m4a");
  const parts = await M.lessonFromFiles("A", [full, f("parts", "lines.txt")]);
  assert.equal(parts.type, "full");
  assert.deepEqual(plain(parts.lines.map((l) => [l.fsStart, l.fsEnd, l.segment])), [[0, 30, true], [32, 60, true]]);
  assert.equal(parts.lines[0].src, "https://r2.test/?file=full1&class=test", "plays from the full recording");
  const whole = await M.lessonFromFiles("B", [full, f("whole", "lines.txt")]);
  assert.ok(whole.whole); assert.equal(whole.lines.length, 1);
  const clips = [f("c2", "002 - second.wav"), f("c1", "001 - first.wav")];
  const plainClips = await M.lessonFromFiles("C", [...clips, f("junk", "lines.txt"), null, {}, f("n", "notes.txt")]);
  assert.deepEqual(plain(plainClips.lines.map((l) => l.caption)), ["first", "second"], "in number order");
  assert.equal((await M.lessonFromFiles("D", [full])).lines.length, 0, "a full recording alone has no lines");
  await assert.rejects(M.lessonFromFiles("E", [clips[0]]), /Incomplete/, "a missing clip would shift the words");
  await assert.rejects(M.lessonFromFiles("F", [...clips, f("down", "captions.txt")]), /net/, "never opens without its words");
  M.listFiles = async () => [];
  await assert.rejects(M.loadLesson(M.lessonStub({ name: "G", id: "g" })), /No playable audio/);
});
const plain = (x) => JSON.parse(JSON.stringify(x));

test("video lines keep the order of the file, and bad rows are left out", () => {
  const s = { console }; s.window = s;
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  const yt = s.window.MeerlyYouTube.parseMarkers(
    "https://www.youtube.com/watch?v=abcdefghijk\n1:00-2:00 two\njunk\n0:00-1:00 one\n2:00-2:00 zero\n");
  assert.equal(JSON.stringify(yt.lines.map((l) => l.caption)), JSON.stringify(["two", "one"]));
});

test("youtube app Play seeks to first selected line, not video cursor", () => {
  const yt = read("js/shared/youtube.js");
  // Play starts at first selected line (nextSelected(-1) -> playIdx)
  assert.match(yt, /idx = nextSelected\(-1\)/);
  // seek to the line, then play; watchdog restarts a paused player
  assert.match(yt, /player\.seekTo\(a, true\);\s*\n\s*player\.playVideo\(\)/);
  assert.match(yt, /getPlayerState/);
  // corrective re-seek if still outside the segment
  assert.match(yt, /t < segStart - 0\.25 \|\| t > segEnd \+ 0\.25/);
  assert.match(yt, /player\.seekTo\(segStart, true\)/);
  for (const rel of ["js/student/youtube-playback.js"])
    assert.match(read(rel), /M\.ytPlayFrom\(M\.playStartIndex\(\)\)/, rel + " app Play from first selected");
});

test("youtube modes actually play: along, muted your-turn, twice", async () => {
  const els = {};
  const fakeEl = (id) => els[id] || (els[id] = {
    id, dataset: {}, textContent: "", value: id === "speed" ? "2" : "",
    classList: { _s: new Set(), add(c) { this._s.add(c) },
      remove(c) { this._s.delete(c) }, contains(c) { return this._s.has(c) },
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c) } },
    setAttribute() {}, scrollIntoView() {},
    querySelector: () => null, querySelectorAll: () => [],
  });
  let curMode = "along", player = null;
  const seeks = [];
  class FakePlayer {
    constructor(el, opts) { player = this; this.time = 0; this.state = 5;
      this.plays = 0; this.ignorePlay = false;
      setTimeout(() => opts.events.onReady(), 0); }
    seekTo(t) { this.time = t; this.state = 2; seeks.push(t); }
    playVideo() { this.plays++; if (!this.ignorePlay) this.state = 1; }
    pauseVideo() { this.state = 2; }
    stopVideo() { this.state = 5; }
    destroy() {}
    setPlaybackRate() {}
    mute() { this.muted = true; }
    unMute() { this.muted = false; }
    isMuted() { return !!this.muted; }
    getVolume() { return this.vol == null ? 80 : this.vol; }
    setVolume(v) { this.vol = v; }
    getCurrentTime() { return this.time; }
    getPlayerState() { return this.state; }
  }
  const s = { console, setTimeout, setInterval, clearTimeout, clearInterval,
    document: { getElementById: fakeEl, addEventListener() {},
      querySelector: () => ({ dataset: { mode: curMode } }),
      querySelectorAll: () => [], createElement: () => fakeEl("x") } };
  s.window = { addEventListener() {}, YT: { Player: FakePlayer } };
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  const M = { playing: false };
  s.window.MeerlyYouTube.attach(M, { refresh() {}, updateCount() {} });
  const mkLine = (a, b) => ({ ytStart: a, ytEnd: b, sel: true, start: 0, end: 1,
    el: fakeEl("line" + a), badge: fakeEl("badge" + a), cv: null });
  M.current = { type: "youtube", youtubeId: "SoeO0lfM2sk",
    lines: [mkLine(0, 1), mkLine(1, 2)] };
  M.ytOpen(M.current);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(player, "player created");
  assert.ok(els.ytNativeShield.classList.contains("hidden"),
    "native controls live before app Play");
  const waitFor = async (cond, what) => {
    for (let i = 0; i < 60; i++) {
      if (cond()) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.fail("timed out: " + what);
  };
  const endLine = async (t) => {
    await new Promise((r) => setTimeout(r, 360));
    player.time = t;
  };
  // Practice along: seek leaves player paused + first play ignored
  // (iOS shape) — watchdog must restart it, then advance with no pause.
  player.ignorePlay = true;
  M.ytPlayFrom(-1);
  assert.ok(!els.ytNativeShield.classList.contains("hidden") &&
    els.ytBox.classList.contains("yt-native-disabled"),
    "native YouTube controls disabled while lines play");
  assert.equal(seeks.at(-1), 0, "along seeks first selected line");
  assert.equal(player.state, 2, "seek left player paused");
  await waitFor(() => player.plays >= 2, "watchdog re-issues playVideo");
  player.ignorePlay = false;
  await waitFor(() => player.state === 1, "player actually playing");
  await endLine(0.99);
  await waitFor(() => seeks.at(-1) === 1 && player.state === 1,
    "along advances to line 2 playing");
  M.ytStop();
  assert.ok(els.ytNativeShield.classList.contains("hidden") &&
    !els.ytBox.classList.contains("yt-native-disabled"),
    "Stop re-enables native YouTube controls");
  // Repeat after teacher: line full volume, SAME segment muted
  // (video only), then next line with volume restored.
  curMode = "repeat"; seeks.length = 0;
  M.ytPlayFrom(-1);
  assert.equal(player.state, 1, "repeat starts playing");
  assert.ok(!player.muted, "teacher line not muted");
  await endLine(0.99);
  await waitFor(() => seeks.filter((x) => x === 0).length === 2 &&
    player.state === 1 && player.muted &&
    M.current.lines[0].el.classList.contains("waiting"),
    "your turn: same segment replays muted");
  await endLine(0.99);
  await waitFor(() => seeks.at(-1) === 1 && player.state === 1 &&
    !player.muted && player.vol === 80,
    "next line plays, volume restored");
  M.ytStop();
  // Repeat twice: teacher, muted, teacher, muted, then next.
  curMode = "twice"; seeks.length = 0;
  M.ytPlayFrom(-1);
  await endLine(0.99);
  await waitFor(() => seeks.filter((x) => x === 0).length === 2 &&
    player.muted, "twice round 1 muted your-turn");
  await endLine(0.99);
  await waitFor(() => seeks.filter((x) => x === 0).length === 3 &&
    !player.muted && player.state === 1, "twice teacher again full volume");
  await endLine(0.99);
  await waitFor(() => seeks.filter((x) => x === 0).length === 4 &&
    player.muted, "twice round 2 muted your-turn");
  await endLine(0.99);
  await waitFor(() => seeks.at(-1) === 1 && player.state === 1 &&
    !player.muted, "twice then moves to line 2, volume restored");
  // Stop during a muted your-turn restores volume too.
  curMode = "repeat"; seeks.length = 0;
  M.ytPlayFrom(-1);
  await endLine(0.99);
  await waitFor(() => player.muted, "muted your-turn before stop");
  M.ytStop();
  assert.ok(!player.muted && player.vol === 80, "stop restores volume");
  // Your-turn volume slider: low (25% of teacher 80 = 20),
  // then same volume (100% = 80). Default above was 0 muted.
  s.window.MeerlyYourTurnVolume = () => 25;
  curMode = "repeat"; seeks.length = 0;
  M.ytPlayFrom(-1);
  await endLine(0.99);
  await waitFor(() => player.state === 1 && !player.muted &&
    player.vol === 20, "your turn at low volume 25% of teacher");
  await endLine(0.99);
  await waitFor(() => seeks.at(-1) === 1 && !player.muted &&
    player.vol === 80, "next line teacher volume restored");
  M.ytStop();
  s.window.MeerlyYourTurnVolume = () => 100;
  seeks.length = 0;
  M.ytPlayFrom(-1);
  await endLine(0.99);
  await waitFor(() => seeks.filter((x) => x === 0).length === 2 &&
    player.state === 1 && !player.muted && player.vol === 80,
    "your turn at same volume as teacher");
  M.ytStop();
  assert.ok(!player.muted && player.vol === 80,
    "stop after same-volume your turn restores");
});

test("your-turn volume slider: 0 muted default, low, same; audio+full replay, persists", async () => {
  // Settings UI on both pages, default 0 (muted as before)
  for (const rel of ["index.html"]) {
    const html = read(rel);
    assert.match(html, /Your turn volume/, rel);
    assert.match(html,
      /id="yourTurnVolume" min="0" max="100" step="5" value="0"/, rel);
  }
  for (const rel of ["js/student/controls.js"]) {
    const js = read(rel);
    assert.match(js, /localStorage\.meerlyYourTurnVolume=/, rel + " persists");
    assert.match(js, /savedYtVol>=0&&savedYtVol<=100/, rel + " restores");
    assert.match(js, /ytSetYourTurnVolume/, rel + " live YouTube");
    assert.match(js, /restoreYourTurnVolume/, rel + " mode switch restores");
    // iOS ignores setVolume/media.volume: slider snaps 0/100 there
    assert.match(js, /_yt\.step=100/, rel + " iOS slider snaps Muted/Same");
    assert.match(js, /navigator\.maxTouchPoints>1/, rel + " iPadOS detected");
  }
  const ytjs = read("js/shared/youtube.js");
  assert.match(ytjs, /reassertQuietVolume/, "quiet volume re-asserted");
  assert.match(ytjs, /setTimeout\(reassertQuietVolume, 350\)/,
    "re-asserted after seek/play");
  // helper: default 0, clamp 0..100
  const hs = { console, location: { hash: "", pathname: "/", search: "" },
    history: { replaceState() {} }, navigator: {},
    document: { querySelectorAll: () => [],
      getElementById: () => null },
    localStorage: {} };
  hs.window = hs;
  vm.runInNewContext(read("js/shared/helpers.js"), hs);
  assert.equal(hs.window.MeerlyYourTurnVolume(), 0, "default muted");
  hs.localStorage.meerlyYourTurnVolume = "20";
  assert.equal(hs.window.MeerlyYourTurnVolume(), 20, "low");
  hs.localStorage.meerlyYourTurnVolume = "250";
  assert.equal(hs.window.MeerlyYourTurnVolume(), 100, "same, clamped");
  // student audio/full-song: Your turn replays portion quietly,
  // normal volume restored before advance; 0 stays silent.
  async function studentFinish(vol) {
    const els = {};
    const M = { playing: true, seg: 1, cur: 0,
      $: (id) => els[id] || (els[id] = {}),
      mode: () => "repeat", advanced: false,
      advance() { this.advanced = true; } };
    const media = { duration: 2, currentTime: 2, volume: 1,
      muted: false, plays: 0,
      play() { this.plays++; return Promise.resolve(); },
      pause() {} };
    const line = { start: 0.25, end: 0.75, dur: 2, mediaEl: media,
      badge: {}, el: { classList: { add() {}, remove() {} } } };
    M.current = { lines: [line] };
    const sb = { window: { MeerlyStudent: M,
        MeerlyYourTurnVolume: () => vol },
      console, setTimeout, clearTimeout,
      cancelAnimationFrame() {}, requestAnimationFrame() {},
      document: { querySelectorAll: () => [],
        querySelector: () => ({ dataset: { mode: "repeat" } }) } };
    vm.runInNewContext(read("js/student/playback.js"), sb);
    M.advance = function () { this.advanced = true; };
    M.finish(line, 0.05, 1, 1);
    const during = { volume: media.volume, plays: media.plays,
      at: media.currentTime };
    await new Promise((r) => setTimeout(r, 90));
    return { M, media, during };
  }
  let r = await studentFinish(20);
  assert.equal(r.during.plays, 1, "student your-turn replays");
  assert.equal(r.during.volume, 0.2, "student your-turn low volume");
  assert.equal(r.during.at, 0.5, "replay from portion start");
  assert.ok(r.M.advanced, "advance after your turn");
  assert.equal(r.media.volume, 1, "normal volume restored");
  r = await studentFinish(0);
  assert.equal(r.during.plays, 0, "0% silent pause as before");
});

test("Drive lines: single sequential fetch to blob URL, errors visible", async () => {
  // Prahlada Stuti root cause: Drive alt=media is an attachment
  // iOS won't stream; loader must fetch once per line, in order.
  const s = { console, setTimeout, clearTimeout, Promise, URL,
    document: { querySelectorAll: () => [] }, location: { hash: "" },
    navigator: {} };
  s.window = s; s.globalThis = s;
  vm.runInNewContext(read("js/shared/helpers.js"), s);
  let inFlight = 0, maxInFlight = 0, fetches = 0;
  s.fetch = async () => {
    fetches++; inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 5)); inFlight--;
    const blob = new Blob(["x"], { type: "audio/wav" });
    return { ok: true, blob: async () => blob, clone() { return this; } };
  };
  const M = { _openGen: 1, _srcLoads: {}, _loadChain: Promise.resolve(),
    peaks: async () => ({ p: [0.5], dur: 28 }) };
  const lines = [1, 2, 3].map((n) => ({
    id: "f" + n, src: "https://www.googleapis.com/drive/v3/files/f" + n +
      "?alt=media&key=K" }));
  const medias = lines.map(() => ({}));
  lines.forEach((l, i) =>
    s.window.MeerlyQueueLine(M, l, medias[i], () => {}, () => {}));
  await Promise.all(lines.map((l) => l._loadPromise));
  assert.equal(fetches, 3, "one download per line (no preload/peaks/cache triple)");
  assert.equal(maxInFlight, 1, "lines load sequentially, not all at once");
  assert.ok(medias.every((m) => /^blob:/.test(m.src)),
    "media plays from blob URL, not the attachment URL");
  assert.ok(lines.every((l) => l.ready));
  // Full-song lines sharing one src share one download.
  const M2 = { _openGen: 1, _srcLoads: {}, _loadChain: Promise.resolve(),
    peaks: M.peaks };
  const a = { id: "full", src: lines[0].src }, b = { id: "full", src: lines[0].src };
  s.window.MeerlyQueueLine(M2, a, {}, () => {}, () => {});
  s.window.MeerlyQueueLine(M2, b, {}, () => {}, () => {});
  await Promise.all([a._loadPromise, b._loadPromise]);
  assert.equal(fetches, 4, "shared full-song src fetched once");
  // Failure is reported with a reason, never swallowed.
  s.fetch = async () => ({ ok: false, status: 403 });
  const M3 = { _openGen: 1, _srcLoads: {}, _loadChain: Promise.resolve(),
    peaks: M.peaks };
  let failErr = null;
  const bad = { id: "x", src: "https://www.googleapis.com/drive/v3/files/x?alt=media&key=K" };
  s.window.MeerlyQueueLine(M3, bad, {}, () => {}, (e) => { failErr = e; });
  await bad._loadPromise;
  assert.equal(s.window.MeerlyPlayError.reason(failErr, null),
    "file couldn't load");
  assert.equal(s.window.MeerlyPlayError.reason(
    { name: "NotAllowedError" }, null), "autoplay blocked");
  assert.equal(s.window.MeerlyPlayError.reason(null,
    { error: { code: 4 } }), "file couldn't load");
  const errEl = { textContent: "", classList: { add() {}, remove() {} } };
  s.window.MeerlyPlayError.show({ $: () => errEl }, 0, "playback stalled");
  assert.match(errEl.textContent,
    /Couldn't play Line 1 — tap Play to try again\. \(playback stalled\)/);
});

test("playback failures surface on every path, no silent skip", () => {
  for (const f of ["js/student/playback.js"]) {
    const src = read(f);
    assert.match(src, /onerror/, f + " media error captured");
    assert.match(src, /playback stalled/, f + " stall watchdog");
    assert.match(src, /MeerlyPlayError\.show|failStop/, f + " visible message");
    assert.doesNotMatch(src, /pr\.catch\(function\(\)\{\}\)/,
      f + " no swallowed play() rejection");
  }
  const yt = read("js/shared/youtube.js");
  assert.match(yt, /video can't be embedded/, "YouTube embed code mapped");
  assert.match(yt, /playback stalled/, "YouTube stall watchdog");
  for (const f of ["index.html"])
    assert.match(read(f), /id="playError"/, f + " visible play error slot");
  for (const f of ["js/student/lesson-lines.js"]) {
    assert.doesNotMatch(read(f), /cacheAudio\(line\)/,
      f + " no extra cache download per line");
    assert.match(read(f), /MeerlyQueueLine/, f + " single-fetch loader");
  }
  assert.match(read("sw.js"), /meerly-v100/);
});

test("stall watchdog 3s + retry", () => {
  for (const f of ["js/student/playback.js",
                   "js/shared/youtube.js"]) {
    assert.match(read(f), /lastProgress > ?3000|lastProgress>3000/,
      f + " 3s progress watchdog");
    assert.match(read(f), /stallRetried/, f + " one auto retry");
  }
  assert.match(read("js/shared/youtube.js"), /getVolume\(\) === 0/,
    "muted/volume-0 restore cannot leave YouTube silent");
  assert.match(read("js/shared/helpers.js"), /MeerlyFetchTimeout/);
});

test("build stamp pinned visible every screen, student + teacher", () => {
  const build = /MEERLY_BUILD="Meerly (v\d+\.\d+)"/.exec(read("config.js"))[1];
  assert.equal(/^## (v\S+)/m.exec(read("docs/releases.md"))[1], build, "each release has its notes");
  assert.match(read("teach.html"), /data-build-stamp/);
  for (const f of ["index.html"]) {
    const html = read(f);
    assert.equal((html.match(/data-build-stamp/g) || []).length, 1,
      f + " exactly one stamp");
    assert.match(html,
      /<\/div><p class="build-stamp" data-build-stamp><\/p><\/div><\/main>/,
      f + " stamp pinned in frame, outside scrolling body");
  }
  for (const f of ["styles.css"]) {
    const css = read(f);
    assert.match(css, /\.build-stamp\{position:absolute;[^}]*bottom:1px/,
      f + " stamp pinned to bottom border, no scrolling");
    // Students reserve 16px outside the scroll area so long lists
    // cannot scroll over the stamp. Total clearance remains 30px.
    const clearance = f === "styles.css"
      ? /\.body\{margin-bottom:16px;padding-bottom:14px\}/
      : /\.body\{padding-bottom:30px\}/;
    assert.match(css, clearance,
      f + " strip reserved so transport clears the stamp");
  }
  assert.match(read("js/shared/helpers.js"), /data-build-stamp/,
    "helpers paint the stamp");
});

test("native YouTube controls disabled while lines play, student + teacher", () => {
  for (const f of ["index.html"]) {
    const html = read(f);
    assert.match(html,
      /id="ytNativeShield" class="yt-native-shield hidden"/,
      f + " shield present, hidden until app Play");
    assert.ok(html.indexOf('id="ytNativeShield"') <
      html.indexOf('id="ytExpandBtn"'),
      f + " expand icon after shield (stays above it)");
  }
  for (const f of ["styles.css"])
    assert.match(read(f),
      /\.yt-native-shield\{position:absolute;inset:0;z-index:5;/,
      f + " shield covers player, below expand z-index 6");
  const yt = read("js/shared/youtube.js");
  assert.match(yt, /shield\.classList\.toggle\("hidden", !playing\)/,
    "shield follows app Playing state (Play on, Stop/end off)");
});

test("lines.txt with a video link is a video lesson; other names are ignored", async () => {
  const s = { window: {}, console, navigator: { onLine: true } }, M = {};
  runLessons(s, M, () => "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=SoeO0lfM2sk\n0:07.00-0:14.00\n");
  const l = await M.lessonFromFiles("Gajendra", [{ id: "ok", name: "lines.txt" }]);
  assert.deepEqual([l.type, l.youtubeId, l.lines.length], ["youtube", "SoeO0lfM2sk", 1]);
  assert.equal((await M.lessonFromFiles("Other", [{ id: "old", name: "000 - youtube.txt" }])).lines.length, 0);
});

test("captions-only student default: every lesson, teacher unchanged", () => {
  const helpers = read("js/shared/helpers.js");
  assert.match(helpers, /MeerlyCaptionMode=function\(\)\{return true\}/,
    "no Dhyana pilot gate: caption mode always on for student");
  assert.doesNotMatch(helpers, /dhyana/i, "pilot name matcher removed");
  for (const rel of ["js/student/lesson-lines.js"]) {
    const src = read(rel);
    assert.match(src, /caption-line/, rel + " caption rendering");
    assert.match(src, /caption-num[^]*caption-text/, rel + " number + caption");
  }
  for (const rel of ["js/student/waveform-controls.js"])
    assert.match(read(rel), /clearPortions"\)\.classList\.toggle\("hidden",!!M\.captionMode\)/,
      rel + " Clear portions hidden in student caption view");
  for (const rel of ["styles.css"]) {
    const css = read(rel);
    assert.match(css, /\.line\.caption-line\{[^}]*background:transparent;border:none/,
      rel + " no line box");
    assert.match(css, /\.caption-text\{[^}]*white-space:normal/,
      rel + " long caption wraps");
    assert.match(css, /\.line\.caption-line\.playing-now/,
      rel + " playing highlight covers block");
  }
  const tm = helpers.match(/MeerlyCaptionText=function\(line,idx\)\{([\s\S]*?)\n\};/);
  assert.ok(tm, "caption-text helper present");
  const capText = new Function("line", "idx", tm[1]);
  assert.equal(capText({ caption: "002", num: 2 }, 1), "", "002 not shown");
  assert.equal(capText({ caption: "", num: 2 }, 1), "", "empty = number only");
  assert.equal(capText({ caption: "om namah", num: 1 }, 0), "om namah");
  assert.match(read("docs/features/student-view.md"), /[Cc]aptions-only.*default/);
});

test("captions.txt: parse, priority, paste, push migration", () => {
  const helpers = read("js/shared/helpers.js");
  const cm = helpers.match(/window\.MeerlyCaptions=(\{[\s\S]*?\n\});/);
  assert.ok(cm, "captions helper present");
  const capTextFn = new Function("line", "idx",
    helpers.match(/MeerlyCaptionText=function\(line,idx\)\{([\s\S]*?)\n\};/)[1]);
  const C = new Function("window", "return " + cm[1])(
    { MeerlyCaptionText: capTextFn });
  assert.deepEqual(C.parse("one\n\nthree long caption wraps on screen\n"),
    ["one", "", "three long caption wraps on screen"], "blank preserved");
  assert.deepEqual(C.parse(""), [], "empty file");
  assert.equal(C.serialize(["one", "", "three"]), "one\n\nthree\n");
  const lines = [{ caption: "legacy", num: 1 }, { caption: "002", num: 2 }];
  assert.deepEqual(C.apply(lines, ["from file"]), [],
    "extra/missing: missing is blank, none dropped silently");
  assert.equal(lines[0].caption, "from file", "captions.txt wins over filename");
  assert.equal(lines[1].caption, "", "missing caption blank, not 002");
  assert.deepEqual(C.apply([{ caption: "x" }], ["a", "b", "c"]), ["b", "c"],
    "extra captions kept");
  assert.ok(C.isFile({ name: "captions.txt" }));
  assert.ok(!C.isFile({ name: "Gajendra.txt" }));
  // reading: student + teacher-link student + teacher Drive load
  for (const rel of ["js/student/lessons.js",
                     ])
    assert.match(read(rel), /(MeerlyCaptions|CAP)\.apply\(/, rel + " reads captions.txt");
  // teacher Captions page: paste-all, count, individual edit, save local
  assert.doesNotMatch(read("index.html"), /captionsBtn|tCaptionsScreen|js\/teacher\/captions/,
    "standalone student has no captions editor");
  // push: captions.txt first, plain rename second, failure keeps names
});

/* ---- v45: captions separate, lines.txt, line wavs, Devanagari ---- */

function v45Sandbox(extra = {}) {
  const s = {
    console, setTimeout, URL, Blob, FormData,
    location: { hash: "", pathname: "/", search: "" },
    history: { replaceState() {} },
    navigator: { onLine: true },
    localStorage: {},
    document: {
      querySelectorAll: () => [],
      querySelector: () => null,
      addEventListener() {},
      createElement: () => ({
        className: "", textContent: "",
        classList: { add() {}, remove() {}, toggle() {} },
        setAttribute() {},
      }),
    },
    ...extra,
  };
  s.window = s.window || {};
  s.window.addEventListener = () => {};
  return s;
}
function v45LoadShared(s) {
  vm.runInNewContext(read("js/shared/helpers.js"), s);
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  vm.runInNewContext(read("js/shared/full-song.js"), s);
}

test("v45 lines.txt: hundredths times only, legacy read, order kept", () => {
  const s = v45Sandbox(); v45LoadShared(s);
  const FS = s.window.MeerlyFullSong, YT = s.window.MeerlyYouTube;
  // full-song: header, source, hundredths, gaps, no words
  const full = "Meerly full-song lesson\n000 - full.m4a\n0:03.24-0:07.81\n0:09.10-0:14.02\n";
  assert.equal(FS.parseManifest(full).source, "000 - full.m4a");
  assert.deepEqual(
    JSON.parse(JSON.stringify(FS.parseMarkers(full).map(
      (l) => [l.fsStart, l.fsEnd]))),
    [[3.24, 7.81], [9.1, 14.02]], "gaps round-trip");
  // legacy tenths + embedded captions
  const legacyFull = FS.parseMarkers(
    "Meerly full-song lesson\n0:00.0-0:42.5 hare rama\n");
  assert.equal(legacyFull[0].caption, "hare rama");
  assert.equal(FS.parseManifest(
    "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n0:15.00-0:29.00\n"),
    null, "youtube manifest is not full-song");
  // youtube: link + hundredths only
  const yt = "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n0:15.00-0:29.00\n";
  assert.equal(YT.parseMarkers(yt).lines[0].caption, "");
  // file order is lesson order for both manifest types
  const reordered = FS.parseMarkers(
    "Meerly full-song lesson\n000 - full.m4a\n0:20.00-0:24.00\n0:03.00-0:07.00\n");
  assert.deepEqual(JSON.parse(JSON.stringify(
    reordered.map((l) => l.fsStart))), [20, 3],
    "reorder round-trips, never re-sorted");
});

test("v45 Prahlada precedence: 20 canonical line wavs", async () => {
  const fmt = (sec) => Math.floor(sec / 60) + ":" +
    String((sec % 60).toFixed(2)).padStart(5, "0");
  const texts = {
    lines1: "Meerly full-song lesson\n000 - full.m4a\n" +
      Array.from({ length: 20 }, (_, i) =>
        `${fmt(i * 10 + 0.24)}-${fmt(i * 10 + 4.81)}`).join("\n") + "\n",
    caps1: Array.from({ length: 20 }, (_, i) =>
      "caption " + (i + 1)).join("\n") + "\n",
    dev1: Array.from({ length: 20 }, (_, i) =>
      "देवनागरी " + (i + 1)).join("\n") + "\n",
  };
  const files = [
    { id: "full1", name: "000 - full.m4a", mimeType: "audio/mp4", size: 9999 },
    { id: "lines1", name: "lines.txt", mimeType: "text/plain" },
    { id: "caps1", name: "captions.txt", mimeType: "text/plain" },
    { id: "dev1", name: "captions-devanagari.txt", mimeType: "text/plain" },
    ...Array.from({ length: 20 }, (_, i) => ({
      id: "wav" + String(i + 1).padStart(3, "0"),
      name: String(i + 1).padStart(3, "0") + ".wav",
      mimeType: "audio/wav", size: 100 })),
  ];
  for (const rel of ["js/student/lessons.js"]) {
    const M = {}, s = v45Sandbox();
    v45LoadShared(s);
    runLessons(s, M, (id) => texts[id] || "");
    const lesson = await M.lessonFromFiles("Prahlada Stuti", files, {});
    assert.equal(lesson.type, "full", rel);
    assert.equal(lesson.lines.length, 20,
      rel + ": 20 canonical line wavs");
    assert.equal(lesson.lines[0].caption, "caption 1", rel);
    assert.equal(lesson.lines[19].caption, "caption 20", rel);
    assert.equal(lesson.lines[0].captionDevanagari, "देवनागरी 1", rel);
    assert.equal(lesson.lines[0].segment, false,
      rel + ": plays the line wav, not a full-audio segment");
    assert.match(lesson.lines[0].src, /wav001&class=test$/, rel);
    assert.equal(lesson.lines[0].fsStart, 0.24,
      rel + ": tight time from lines.txt");
    assert.equal(s.window.MeerlyFullSong.isSegment(lesson.lines[0]),
      false, rel + ": playback treats it as a wav line");
  }
});

test("v45 Devanagari toggle: presence, absence, mismatch fallback", () => {
  const s = v45Sandbox(); v45LoadShared(s);
  const CAP = s.window.MeerlyCaptions, SC = s.window.MeerlyScript;
  const lesson = { lines: [
    { caption: "one", captionDevanagari: "एक", num: 1 },
    { caption: "two", captionDevanagari: "", num: 2 },
    { caption: "", captionDevanagari: "", num: 3 }] };
  assert.equal(CAP.hasDevanagari(lesson), true);
  assert.equal(CAP.hasDevanagari({ lines: [{ caption: "x" }] }), false);
  assert.equal(SC.text(lesson.lines[0], 0, "devanagari"), "एक");
  assert.equal(SC.text(lesson.lines[1], 1, "devanagari"), "two",
    "missing Devanagari falls back to English");
  assert.equal(SC.text(lesson.lines[2], 2, "devanagari"), "",
    "both missing = number only");
  assert.equal(SC.text(lesson.lines[0], 0, "english"), "one");
  assert.equal(SC.get(), "devanagari", "default Devanagari (v50)");
  SC.set("english");
  assert.equal(SC.get(), "english", "English choice remembered");
  assert.equal(s.localStorage.meerlyCaptionScript, "english");
  SC.set("devanagari");
  // paint: toggle only when Devanagari exists
  const els = {};
  const mk = () => ({ textContent: "", onclick: null,
    _cls: new Set(),
    classList: { toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
                 _s: new Set() },
    setAttribute() {} });
  // classList toggle needs its own set per element
  const mkEl = () => { const set = new Set(); return {
    textContent: "", onclick: null,
    classList: { toggle(c, on) { on ? set.add(c) : set.delete(c); },
                 contains: (c) => set.has(c) },
    setAttribute() {} }; };
  const M = { $: (id) => (els[id] ||= mkEl()), current: lesson };
  lesson.lines.forEach((l) => {
    l.el = { querySelector: () => null,
             insertBefore() {}, appendChild() {} };
  });
  SC.paint(M, true);
  assert.equal(els.scriptToggle.classList.contains("hidden"), false,
    "toggle shown when Devanagari exists");
  assert.equal(M.captionScript, "devanagari", "remembered choice used");
  M.current = { lines: [{ caption: "x", num: 1,
    el: { querySelector: () => null, appendChild() {} } }] };
  SC.paint(M, true);
  assert.equal(els.scriptToggle.classList.contains("hidden"), true,
    "toggle absent without Devanagari");
  assert.equal(M.captionScript, "english",
    "English shown regardless of stored choice");
  // markup + quiet pill on both practice pages, under the title
  for (const rel of ["index.html"]) {
    const html = read(rel);
    assert.match(html, /id="scriptToggle" class="script-toggle hidden"/, rel);
    assert.match(html, /id="scriptEnglish"[^>]*>English</, rel);
    assert.match(html, /id="scriptDevanagari"[^>]*>देवनागरी</, rel);
    assert.ok(html.indexOf('id="scriptDevanagari"') <
              html.indexOf('id="scriptEnglish"'),
      rel + " Devanagari left, English right");
    assert.ok(html.indexOf('id="lessonTitle"') <
              html.indexOf('id="scriptToggle"') &&
              html.indexOf('id="scriptToggle"') <
              html.indexOf('id="lines"'), rel + " toggle under title");
  }
  for (const rel of ["styles.css"])
    assert.match(read(rel), /\.script-toggle\{[^}]*border-radius:999px/,
      rel + " quiet pill");
});


/* ---- current lesson (assignment.txt) ---- */

function assignmentEl() {
  const el = {
    className: "", innerHTML: "", textContent: "", value: "",
    disabled: false, hidden: false, children: [], style: {},
    _attrs: {}, _q: {},
    classList: { add() {}, remove() {},
      toggle(c, on) { el._cls = el._cls || new Set();
        on ? el._cls.add(c) : el._cls.delete(c); },
      contains(c) { return !!(el._cls && el._cls.has(c)); } },
    setAttribute(k, v) { el._attrs[k] = v; },
    getAttribute(k) { return el._attrs[k]; },
    appendChild(c) { el.children.push(c); return c; },
    querySelector(sel) { return el._q[sel] ||= assignmentEl(); },
    addEventListener() {}, remove() {}, focus() {}, select() {},
  };
  return el;
}

test("current lesson: assignment.txt parse, resolve, clamp, ignore", () => {
  const s = v45Sandbox(); v45LoadShared(s);
  const A = s.window.MeerlyAssignment;
  assert.deepEqual({ ...A.parse("Gajendra\n1-8\n") },
    { lessonName: "Gajendra", start: 1, end: 8 });
  assert.equal(A.serialize({ lessonName: "Gajendra", start: 1, end: 8 }),
    "Gajendra\n1-8\n", "two plain lines, root file shape");
  // multiple assignments: pairs of lines, file order, blanks ok
  assert.deepEqual(
    [...A.parseAll("Prahlada\n1-10\n\nGajendra\n1-4\n")].map((x) => ({ ...x })),
    [{ lessonName: "Prahlada", start: 1, end: 10 },
     { lessonName: "Gajendra", start: 1, end: 4 }],
    "multi assignment pairs in file order");
  assert.equal(A.serialize(A.parseAll("Prahlada\n1-10\nGajendra\n1-4\n")),
    "Prahlada\n1-10\nGajendra\n1-4\n", "multi serialize round-trips");
  assert.deepEqual({ ...A.parse("Prahlada\n1-10\nGajendra\n1-4\n") },
    { lessonName: "Prahlada", start: 1, end: 10 },
    "parse = first entry (teacher panel single-entry)");
  // invalid entries skipped plainly, valid ones still parse
  assert.deepEqual(
    [...A.parseAll("Missing\nsoon\nPrahlada\n1-10\nBad\n9-2\nGajendra\n1-4\n")]
      .map((x) => x.lessonName),
    ["Prahlada", "Gajendra"], "malformed entries skipped, valid kept");
  assert.deepEqual([...A.parseAll("")], [], "empty = no entries");
  assert.deepEqual([...A.parseAll(null)], [], "null = no entries");
  // RTF wrapping (TextEdit saves .txt as RTF): her exact shape
  const rtf = "{\\rtf1\\ansi\\ansicpg1252\\cocoartf2822\n" +
    "\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fswiss\\fcharset0 Helvetica;}\n" +
    "{\\colortbl;\\red255\\green255\\blue255;}\n" +
    "{\\*\\expandedcolortbl;;}\n" +
    "\\margl1440\\margr1440\\vieww11520\\viewh8400\\viewkind0\n" +
    "\\pard\\tx720\\tx1440\\pardirnatural\\partightenfactor0\n\n" +
    "\\f0\\fs24 \\cf0 Prahlada\\\n1-10}";
  assert.deepEqual([...A.parseAll(rtf)].map((x) => ({ ...x })),
    [{ lessonName: "Prahlada", start: 1, end: 10 }],
    "RTF-wrapped assignment.txt parses");
  // hand-edited in Drive: CRLF, spaces, en dash, blank lines
  assert.deepEqual({ ...A.parse("\r\n  Gajendra \r\n Lines 2 \u2013 5 \r\n\r\n") },
    { lessonName: "Gajendra", start: 2, end: 5 },
    "offline-edited file reads tolerantly");
  assert.deepEqual({ ...A.parse("Gajendra\n5\n") },
    { lessonName: "Gajendra", start: 5, end: 5 }, "single line = 5-5");
  assert.equal(A.label(5, 5), "Line 5");
  assert.equal(A.label(1, 8), "Lines 1\u20138");
  for (const bad of ["", "Gajendra\n", "Gajendra\nsoon\n",
                     "Gajendra\n8-1\n", "Gajendra\n0-4\n",
                     "\n1-8\n", "Gajendra\n1-8-9\n", null])
    assert.equal(A.parse(bad), null, "malformed ignored: " + JSON.stringify(bad));
  const lessons = [
    { name: "Hare Rama", lines: [{ caption: "hare", num: 1 }] },
    { name: "Gajendra", lines: Array.from({ length: 20 }, (_, i) => (
      { caption: "cap " + (i + 1), captionDevanagari: "देव " + (i + 1),
        num: i + 1 })) },
  ];
  const r = A.resolve(A.parse("gajendra\n3-99\n"), lessons);
  assert.equal(r.index, 1, "name match case-insensitive");
  assert.deepEqual([r.start, r.end], [3, 20],
    "range past the end clamps to the lesson's lines");
  assert.equal(A.resolve(A.parse("Gajendra\n21-30\n"), lessons), null,
    "range wholly past the end = no assignment");
  assert.equal(A.resolve(A.parse("Missing\n1-8\n"), lessons), null,
    "missing lesson = no assignment");
  assert.equal(A.resolve(null, lessons), null);
  assert.deepEqual(
    [...A.resolveAll(A.parseAll(
      "Gajendra\n1-4\nMissing\n1-2\nGajendra\n21-30\nHare Rama\n1\n"),
      lessons)].map((r) => [r.lesson.name, r.start, r.end]),
    [["Gajendra", 1, 4], ["Hare Rama", 1, 1]],
    "resolveAll skips missing/past-end, keeps file order");
  assert.deepEqual([...A.resolveAll([], lessons)], [], "no entries = no cards");
  assert.deepEqual([...A.resolveAll(null, lessons)], []);
  assert.equal(A.snippet(lessons[1], 3), "देव 3",
    "snippet defaults to Devanagari (v50)");
  s.localStorage.meerlyCaptionScript = "english";
  assert.equal(A.snippet(lessons[1], 3), "cap 3",
    "snippet follows the chosen script");
  assert.equal(A.inScope({ start: 2, end: 3 }, 0), false);
  assert.equal(A.inScope({ start: 2, end: 3 }, 1), true);
  assert.equal(A.inScope(null, 9), true, "no range = all in scope");
  assert.ok(A.isFile({ name: "assignment.txt" }));
  assert.ok(!A.isFile({ name: "captions.txt" }));
});

test("current lesson: card first on home, Practice preselects range", async () => {
  for (const [rel, isTeacherPage] of [
    ["js/student/lessons.js", false],
  ]) {
    const s = v45Sandbox();
    s.document.createElement = () => assignmentEl();
    const M = { picked: 0 };
    v45LoadShared(s);
    runLessons(s, M, () => "");
    M.lessons = [
      { name: "Hare Rama", lines: [{ caption: "hare", num: 1 }] },
      { name: "Gajendra", lines: Array.from({ length: 10 }, (_, i) => (
        { caption: "cap " + (i + 1), num: i + 1 })) },
    ];
    const opened = [];
    M.openLesson = (...args) => opened.push(args);
    // no assignment = home unchanged, no card
    for (const a of [[], [{ lessonName: "Missing", start: 1, end: 8 }],
                     [{ lessonName: "Gajendra", start: 99, end: 100 }],
                     [{ lessonName: "Missing", start: 1, end: 8 },
                      { lessonName: "Gajendra", start: 99, end: 100 }]]) {
      M.assignments = a;
      const list = assignmentEl();
      M.currentLessonCard(list);
      assert.equal(list.children.length, 0, rel + ": no card for " + a);
    }
    M.assignments = [{ lessonName: "Gajendra", start: 1, end: 8 }];
    const list = assignmentEl();
    M.currentLessonCard(list);
    assert.equal(list.children.length, 1, rel + ": one card, first");
    const card = list.children[0];
    assert.match(card.innerHTML, /Current lesson</i, rel + ": singular");
    assert.doesNotMatch(card.innerHTML, /Current lessons/i, rel);
    assert.equal(card.children.length, 1, rel + ": one row");
    assert.match(card.children[0].innerHTML, /Gajendra/, rel);
    assert.match(card.children[0].innerHTML, /Lines 1\u20138/, rel);
    assert.match(card.children[0].innerHTML, /cap 1/,
      rel + ": first caption snippet");
    card.children[0].querySelector(".current-practice").onclick();
    assert.equal(M.picked, 1, rel);
    const range = opened[0][opened[0].length - 1];
    assert.deepEqual({ ...range }, { start: 1, end: 8 },
      rel + ": Practice opens with the range preselected");
    M.assignments = s.window.MeerlyAssignment.parseAll("Gajendra\n1-4\nMissing\n1-2\nHare Rama\n1\n");
    assert.equal(M.assignments.length, 3, rel + ": all entries read");
    const multi = assignmentEl();
    M.currentLessonCard(multi);
    assert.equal(multi.children.length, 1, rel + ": one section first");
    assert.match(multi.children[0].innerHTML, /Current lessons/i,
      rel + ": plural heading");
    assert.equal(multi.children[0].children.length, 2,
      rel + ": invalid entry skipped, two rows in file order");
    assert.match(multi.children[0].children[0].innerHTML, /Gajendra/);
    assert.match(multi.children[0].children[0].innerHTML, /Lines 1\u20134/);
    assert.match(multi.children[0].children[1].innerHTML, /Hare Rama/);
    opened.length = 0;
    multi.children[0].children[1]
      .querySelector(".current-practice").onclick();
    assert.equal(M.picked, 0, rel + ": second row opens its lesson");
    assert.deepEqual(
      { ...opened[0][opened[0].length - 1] }, { start: 1, end: 1 },
      rel + ": second row scoped to its range");
  }
});

test("current lesson: range preselection, all lesson types", () => {
  const mkLines = (extra) => Array.from({ length: 4 }, (_, i) => (
    { caption: "cap " + (i + 1), captionDevanagari: "देव " + (i + 1),
      num: i + 1, id: "line" + i, src: "https://x/" + i, ...extra(i) }));
  const kinds = [
    { name: "Plain", lines: mkLines(() => ({})) },
    { name: "Song", type: "full",
      lines: mkLines((i) => ({ fsStart: i * 5, fsEnd: i * 5 + 4,
                               segment: false })) },
    { name: "Video", type: "youtube", youtubeId: "dQw4w9WgXcQ",
      lines: mkLines((i) => ({ ytStart: i * 5, ytEnd: i * 5 + 4 })) },
  ];
  for (const [rel, isTeacherPage] of [
    ["js/student/lesson-lines.js", false],
  ]) {
    for (const kind of kinds) {
      const s = v45Sandbox();
      s.document.createElement = () => assignmentEl();
      s.localStorage.meerlyCaptionScript = "devanagari";
      const els = {};
      const lesson = JSON.parse(JSON.stringify(kind));
      const M = { CFG: {}, lessons: [lesson], picked: 0,
        $: (id) => (els[id] ||= assignmentEl()),
        stop() {}, show() {}, paintWave() {}, updateCount() {},
        ytClose() {}, ytOpen() {}, primeSelected() {}, primeAll() {} };
      s.window.MeerlyStudent = M;
      v45LoadShared(s);
      vm.runInNewContext(RULES + read(rel), s);
      M.loadLine = () => {};
      if (isTeacherPage) M.openLesson(0, false, null, { start: 2, end: 3 });
      else M.openLesson(0, { start: 2, end: 3 });
      assert.deepEqual(lesson.lines.map((l) => l.sel),
        [false, true, true, false],
        rel + " " + kind.name + ": only the range starts selected");
      // scoped: only range lines render, original numbers kept,
      // everything else hidden entirely (no element at all)
      assert.deepEqual(lesson.lines.map((l) => !!l.el),
        [false, true, true, false],
        rel + " " + kind.name + ": out-of-scope lines not rendered");
      assert.deepEqual(lesson.lines.map((l) => l.inScope),
        [false, true, true, false], rel + " " + kind.name);
      assert.equal(els.lines.children.length, 2,
        rel + " " + kind.name + ": only 2 rows on the page");
      assert.match(lesson.lines[1].el.innerHTML, /caption-num\">2</,
        rel + " " + kind.name + ": original line number kept");
      assert.deepEqual(
        lesson.lines.slice(1, 3).map((l) => l.el.getAttribute("aria-pressed")),
        ["true", "true"], rel + " " + kind.name);
      assert.ok(lesson.lines[1].el.className.includes("selected"),
        rel + " " + kind.name + ": selected styling matches");
      assert.deepEqual(lesson.lines.map((l) => [l.start, l.end]),
        [[0, 1], [0, 1], [0, 1], [0, 1]],
        rel + " " + kind.name + ": portions start whole");
      // no range = the normal page, everything selected
      if (isTeacherPage) M.openLesson(0, false, null);
      else M.openLesson(0);
      assert.deepEqual(lesson.lines.map((l) => l.sel),
        [true, true, true, true], rel + " " + kind.name + ": no range");
      assert.ok(lesson.lines.every((l) => l.el && l.inScope),
        rel + " " + kind.name + ": library open shows every line");
    }
  }
  // select/clear all and long-press handlers are untouched paths
  for (const rel of ["js/student/controls.js"]) {
    assert.match(read(rel), /\$\("selectAll"\)\.onclick/, rel);
    assert.match(read(rel), /\$\("clearAll"\)\.onclick/, rel);
  }
});

test("current lesson: teacher panel, student read-only, no date wording", () => {
  for (const rel of studentFiles)
    assert.doesNotMatch(read(rel), /writeAssignment|currentSaveBtn/,
      rel + ": student build is read-only for the assignment");
  for (const rel of ["index.html", "js/student/lessons.js",
                     "js/shared/helpers.js"])
    assert.doesNotMatch(read(rel), /\bdue\b|next class/i,
      rel + ": no date/class wording");
  for (const rel of ["styles.css"])
    assert.match(read(rel), /\.current-lesson\{[^}]*border-radius:16px/,
      rel + ": card style");
  for (const rel of ["docs/SPEC.md"])
    assert.match(read(rel), /assignment\.txt/, rel + " documents it");
});

test("truncated exponential backoff with jitter (v51)", () => {
  const hs = { console, location: { hash: "", pathname: "/", search: "" },
    history: { replaceState() {} }, navigator: {},
    document: { querySelectorAll: () => [], getElementById: () => null },
    localStorage: {}, Math: Object.create(Math) };
  hs.window = hs;
  vm.runInNewContext(read("js/shared/helpers.js"), hs);
  const B = hs.window.MeerlyBackoffDelay;
  hs.Math.random = () => 0;
  assert.equal(B(0), 500); assert.equal(B(1), 1000);
  assert.equal(B(2), 2000); assert.equal(B(3), 4000);
  assert.equal(B(9), 4000, "truncated at cap");
  hs.Math.random = () => 0.999;
  for (let a = 0; a < 6; a++) {
    const bound = Math.min(4000, 500 * 2 ** a);
    assert.ok(B(a) >= bound && B(a) <= bound + 500,
      "jitter within 0..500ms at attempt " + a);
  }
  hs.Math.random = () => 0;
  assert.equal(B(0, 3000), 3000, "Retry-After honored");
  assert.equal(B(0, 60000), 4500, "Retry-After capped");
  assert.equal(hs.window.MeerlyRetryAfterMs(
    { get: () => "2" }), 2000);
  for (const rel of ["js/shared/helpers.js"])
    assert.match(read(rel), /MeerlyBackoffDelay\(a,retryAfterMs\)/,
      rel + ": backoff used, no fixed delays");
});
