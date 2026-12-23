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
const TEACHER_HTML = "teacher-596998.html";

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
const teacherFiles = [TEACHER_HTML, ...localRefs(TEACHER_HTML)];

const RULES = read("worker/rules.js") + "\n;";
test("teacher page keeps its exact unguessable filename", () => {
  assert.ok(exists(TEACHER_HTML), `${TEACHER_HTML} must exist`);
  assert.ok(
    !read("index.html").includes(TEACHER_HTML),
    "student page must not link to the teacher page"
  );
});

test("every local file referenced by both pages exists", () => {
  for (const ref of [...studentFiles, ...teacherFiles]) {
    assert.ok(exists(ref), `referenced file is missing: ${ref}`);
  }
});

test("student page loads no teacher files", () => {
  for (const ref of studentFiles) {
    assert.ok(
      !/(^|\/)teacher(-practice)?\//.test(ref) && ref !== TEACHER_HTML,
      `student page must not load teacher file: ${ref}`
    );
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
  for (const rel of ["index.html", TEACHER_HTML]) {
    const m = read(rel).match(/<input[^>]*id="speed"[^>]*>/);
    assert.ok(m, `${rel}: speed slider missing`);
    const attrs = Object.fromEntries(
      [...m[0].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]])
    );
    assert.equal(attrs.min, "0.25", `${rel}: speed min`);
    assert.equal(attrs.max, "2", `${rel}: speed max`);
    assert.equal(attrs.value, "1", `${rel}: speed default`);
    const marks = read(rel).match(
      /<div class="speed-marks"[^>]*>([\s\S]*?)<\/div>/);
    assert.ok(marks, `${rel}: speed marks missing`);
    for (const label of ["0.5×", "1×", "1.5×", "2×"])
      assert.ok(marks[1].includes(">" + label + "<"),
        `${rel}: speed mark ${label}`);
  }
  for (const rel of ["styles.css", "css/teacher.css"])
    assert.match(read(rel), /\.speed-marks span::before/,
      rel + " speed tick marks");
});

test("now badge is a fixed icon, no Playing/Your turn words on lines", () => {
  for (const rel of ["js/student/lesson-lines.js",
                     "js/teacher-practice/lesson-lines.js",
                     "js/student/playback.js",
                     "js/teacher-practice/playback.js",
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
  for (const rel of ["styles.css", "css/teacher.css"]) {
    const css = read(rel);
    assert.match(css, /\.now-badge\{[^}]*width:26px;height:26px/,
      rel + " fixed-width circle badge");
    assert.match(css,
      /\.line\.caption-line \.now-badge\{display:inline-flex;visibility:hidden/,
      rel + " caption gutter reserved, text never shifts");
  }
});

test("Clear portions button, handler and disabled state on both pages", () => {
  for (const rel of ["index.html", TEACHER_HTML]) {
    assert.ok(
      /id="clearPortions"[^>]*>\s*Clear portions\s*</.test(read(rel)),
      `${rel}: Clear portions button missing`
    );
  }
  const handlers = [
    "js/student/controls-settings.js",
    "js/teacher-practice/navigation-settings.js",
  ];
  for (const rel of handlers) {
    assert.ok(
      read(rel).includes('$("clearPortions").onclick'),
      `${rel}: Clear portions handler missing`
    );
  }
  for (const rel of [
    "js/student/waveform-controls.js",
    "js/teacher-practice/waveform-controls.js",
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
    "js/teacher-practice/waveform-controls.js",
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
    "js/teacher-practice/playback.js",
  ]) {
    assert.ok(
      /mid>=line\.start&&mid<=line\.end/.test(read(rel)),
      `${rel}: in-range guard for played bars missing`
    );
  }
  assert.ok(
    /mid>=M\.trimStart&&mid<=M\.trimEnd/.test(
      read("js/teacher/record-trim-playback.js")
    ),
    "record review: in-range guard for played bars missing"
  );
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
  const tea = read("js/teacher-practice/playback.js");
  assert.match(tea, /portionVerified/, "teacher verifies clock inside portion");
  assert.match(tea, /t<start-0\.25/, "teacher reseeks when before portion start");
  assert.match(tea, /segStarted&&portionVerified/, "teacher end check waits for portion");
  const yt = read("js/shared/youtube.js");
  assert.match(yt, /t < segStart - 0\.25 \|\| t > segEnd \+ 0\.25/, "youtube reseeks to portion start");
  assert.match(yt, /reseeks < 3/, "youtube reseek retries, throttled");
});

test("22-line lesson: lines scroll between pinned header and transport", () => {
  for (const rel of ["styles.css", "css/teacher.css"]) {
    const css = read(rel);
    assert.match(css, /\.phone\{[^}]*height:calc\(100dvh/, rel + " fixed-height frame");
    assert.match(css, /#practiceScreen \.lines\{flex:1;min-height:0;overflow-y:auto/, rel + " lines scroll");
    assert.match(css, /#practiceScreen \.bottom-bar\{margin-top:8px;flex:none\}/, rel + " transport pinned");
    assert.match(css, /\.bottom-bar\{[^}]*position:sticky;bottom:0/, rel + " transport sticky");
  }
  for (const rel of ["js/student/playback.js", "js/teacher-practice/playback.js", "js/shared/youtube.js"])
    assert.match(read(rel), /block: ?"nearest"/, rel + " auto-scroll only when out of view");
});

test("back buttons present (one step back, not always Home)", () => {
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    for (const id of ["practiceBack", "settingsBack"]) {
      assert.ok(
        html.includes(`id="${id}"`),
        `${rel}: back button #${id} missing`
      );
    }
    assert.ok(
      (html.match(/class="back-btn"/g) || []).length >= 3,
      `${rel}: expected back buttons on multiple screens`
    );
  }
});

test("bundled Hare Rama lesson has exactly 2 playable lines", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read("assets/bundled-lesson.js"), sandbox);
  const lesson = sandbox.window.MEERLY_BUNDLED;
  assert.ok(lesson, "MEERLY_BUNDLED missing");
  assert.equal(lesson.name, "Hare Rama");
  assert.equal(lesson.lines.length, 2, "Hare Rama must have 2 lines");
  for (const line of lesson.lines) {
    assert.ok(
      typeof line.src === "string" && line.src.endsWith(".mp3") && exists(line.src),
      "each bundled line needs a real mp3 file in the repo"
    );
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
  for (const rel of ["index.html", TEACHER_HTML]) {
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
  const teacher = read(TEACHER_HTML);
  assert.ok(student.includes('apple-mobile-web-app-title" content="Meerly"'));
  assert.ok(teacher.includes('apple-mobile-web-app-title" content="Meerly Teacher"'));
  assert.ok(student.includes('rel="manifest" href="manifest.webmanifest"'));
  assert.ok(teacher.includes('rel="manifest" href="manifest-teacher.webmanifest"'));
  for (const page of [student, teacher]) {
    assert.ok(page.includes('apple-mobile-web-app-capable" content="yes"'));
    assert.ok(page.includes('rel="apple-touch-icon"'));
  }
  const sm = JSON.parse(read("manifest.webmanifest"));
  const tm = JSON.parse(read("manifest-teacher.webmanifest"));
  assert.equal(sm.short_name, "Meerly");
  assert.equal(tm.short_name, "Meerly Teacher");
  assert.equal(tm.start_url, TEACHER_HTML);
  for (const m of [sm, tm]) {
    assert.equal(m.display, "standalone");
    for (const icon of m.icons) assert.ok(exists(icon.src), `missing ${icon.src}`);
  }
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

test("home-screen install keeps ?folder= (dynamic manifest)", async () => {
  const FOLDER = "17VawiFXBpugvl28tRAvJD_F0DojFTaVG";
  const runInline = (file, { search, ua, saved }) => {
    const m = read(file).match(/<script id="installManifest">([\s\S]*?)<\/script>/);
    assert.ok(m, `${file}: installManifest script missing`);
    const link = { href: "static" };
    let blobText = null;
    const sandbox = {
      location: { search, href: `https://krithikapwork.github.io/Meerly/${file === "index.html" ? "" : file}${search}` },
      navigator: { userAgent: ua, platform: "iPhone", maxTouchPoints: 5 },
      localStorage: saved ? { meerlyFolder: saved } : {},
      document: { querySelector: () => link },
      URLSearchParams,
      Blob: class { constructor(parts) { blobText = parts.join(""); } },
      URL: { createObjectURL: () => "blob:manifest" },
    };
    vm.runInNewContext(m[1], sandbox);
    return { link, blobText };
  };
  const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
  // iOS: blob manifest whose start_url carries the folder, name/icons kept.
  for (const [file, short, icon] of [
    ["index.html", "Meerly", "icon-192.png"],
    [TEACHER_HTML, "Meerly Teacher", "icon-teacher-192.png"],
  ]) {
    const { link, blobText } = runInline(file, { search: `?folder=${FOLDER}`, ua: IOS });
    assert.equal(link.href, "blob:manifest", `${file}: iOS blob manifest`);
    const man = JSON.parse(blobText);
    assert.equal(man.short_name, short);
    assert.ok(man.start_url.endsWith(`?folder=${FOLDER}`), `${file}: start_url keeps folder`);
    assert.ok(man.icons[0].src.endsWith(`assets/${icon}`), `${file}: icon kept`);
    assert.equal(man.display, "standalone");
  }
  // No query but a connected folder saved: re-adding still preserves it.
  const saved = runInline("index.html", {
    search: "", ua: IOS,
    saved: `https://drive.google.com/drive/folders/${FOLDER}`,
  });
  assert.ok(JSON.parse(saved.blobText).start_url.endsWith(`?folder=${FOLDER}`));
  // Invalid folder: static manifest untouched.
  const bad = runInline("index.html", { search: "?folder=../evil", ua: IOS });
  assert.equal(bad.link.href, "static");
  // Non-iOS: manifest URL carries the folder for the service worker.
  const droid = runInline("index.html", { search: `?folder=${FOLDER}`, ua: "Mozilla/5.0 (Linux; Android 15)" });
  assert.equal(droid.link.href, `manifest.webmanifest?folder=${FOLDER}`);
  // Service worker generates that manifest with start_url keeping folder.
  const handlers = {};
  const swSandbox = {
    self: {
      location: { origin: "https://krithikapwork.github.io" },
      addEventListener: (name, fn) => { handlers[name] = fn; },
      skipWaiting() {}, clients: { claim() {} },
    },
    caches: { open: async () => ({ add: async () => {}, put() {} }), keys: async () => [], delete: async () => {}, match: async () => undefined },
    fetch: async () => { throw new Error("network"); },
    URL, Response,
  };
  vm.runInNewContext(read("sw.js"), swSandbox);
  for (const [manifest, short, start] of [
    ["manifest.webmanifest", "Meerly", `.?folder=${FOLDER}`],
    ["manifest-teacher.webmanifest", "Meerly Teacher", `${TEACHER_HTML}?folder=${FOLDER}`],
  ]) {
    let response;
    handlers.fetch({
      request: { method: "GET", mode: "cors", url: `https://krithikapwork.github.io/Meerly/${manifest}?folder=${FOLDER}` },
      respondWith: (r) => { response = r; },
    });
    const man = await response.json();
    assert.equal(man.short_name, short);
    assert.equal(man.start_url, start);
    assert.equal(man.scope, ".");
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
    [TEACHER_HTML, ["lessonsScreen", "tLessonsScreen"]],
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

test("teacher header cannot cover tagline; sign-in has Meerly + tagline", () => {
  const css = read("css/teacher.css");
  assert.match(css, /\.lessons-head \.home-brand\{flex:1;min-width:0\}/);
  assert.match(css, /\.lessons-head \.tagline\{white-space:normal\}/);
  assert.match(css, /\.lessons-head-right\{flex:none\}/);
  const signin = read(TEACHER_HTML).split('id="tSigninScreen"')[1].split("</section>")[0];
  assert.match(signin, />Meerly</);
  assert.match(signin, /More than just practice/);
});

test("teacher lessons persist locally (IndexedDB) across reload", () => {
  const store = read("js/teacher/local-store.js");
  assert.match(store, /indexedDB\.open\("meerly-teacher"/);
  assert.match(store, /M\.saveLocal=/);
  assert.match(store, /M\.loadLocal=/);
  assert.match(store, /blob:/, "audio blobs stored, not blob URLs");
  assert.match(store, /Couldn't save on this phone/, "warns if save fails");
  assert.match(read(TEACHER_HTML), /src="js\/teacher\/local-store\.js\?v=\d+"/, "versioned script, no mixed cache");
  for (const rel of ["js/teacher/lessons.js","js/teacher/save-upload.js","js/teacher/lesson-edit.js"]) {
    assert.match(read(rel), /saveLocal\(\)/, `${rel} must persist changes`);
  }
  assert.match(read("js/teacher/sign-in-drive.js"), /localKeep/, "Drive load keeps local-only lessons");
});

test("service worker caches shell + bundled lesson, both pages register", () => {
  const sw = read("sw.js");
  assert.match(sw, /var CACHE="meerly-v\d+"/, "versioned cache");
  for (const u of ["index.html", TEACHER_HTML, "assets/lessons/hare-rama/line-1.mp3",
                   "assets/lessons/hare-rama/line-2.mp3", "assets/mirabai.webp",
                   "js/teacher/local-store.js"]) {
    assert.ok(sw.includes(`"${u}"`), `sw precache missing ${u}`);
    assert.ok(exists(u), `precached file missing in repo: ${u}`);
  }
  assert.match(sw, /caches\.delete/, "old caches dropped on activate");
  assert.match(read("js/shared/helpers.js"), /serviceWorker\.register\("sw\.js"\)/);
});

test("storage meter counts bundled + local recordings, shows MB when small", () => {
  const state = read("js/teacher/state.js");
  assert.doesNotMatch(state, /x\.bundled\?0:/, "bundled lines must count");
  assert.match(state, /" MB"/);
  const lesson = JSON.parse(JSON.stringify(
    (() => { const s={window:{}}; vm.runInNewContext(read("assets/bundled-lesson.js"),s);
             return s.window.MEERLY_BUNDLED; })()));
  assert.ok(lesson.lines.every(l => l.size > 0), "bundled lines carry sizes");
});

test("speed and mode persist across reload on both pages", () => {
  for (const rel of ["js/student/controls-settings.js",
                     "js/teacher-practice/navigation-settings.js"]) {
    const t = read(rel);
    assert.match(t, /localStorage\.meerlyMode=/, rel);
    assert.match(t, /localStorage\.meerlySpeed=/, rel);
    assert.match(t, /savedSpeed>=0\.25&&savedSpeed<=2/, rel);
  }
});

test("static favicon and no first-launch flash", () => {
  assert.match(read("index.html"), /rel="icon" href="assets\/icon-192\.png"/);
  assert.match(read(TEACHER_HTML), /rel="icon" href="assets\/icon-teacher-192\.png"/);
  assert.doesNotMatch(read("js/shared/helpers.js"), /getElementById\("favicon"\)/);
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    assert.match(html, /class="screen hidden" id="firstScreen"/, rel);
    assert.match(html, /class="screen" id="lessonsScreen"/, rel);
  }
});

test("Drive dead end is honest when no API key is configured", () => {
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    assert.match(read(rel), /Drive isn't/, rel);
  }
  assert.match(read("js/teacher/sign-in-drive.js"),
    /Google sign-in isn't connected yet/);
});

test("headers wrap instead of overwriting controls at mobile width", () => {
  for (const rel of ["css/teacher.css", "styles.css"]) {
    const css = read(rel);
    assert.doesNotMatch(css, /\.tagline\{[^}]*white-space:nowrap/, rel);
    assert.match(css, /\.lessons-head\{flex-wrap:wrap\}/, rel);
    assert.match(css, /\.lessons-head \.home-brand\{flex:1 1 220px/, rel);
    assert.match(css, /\.err-top-row\{flex-wrap:wrap\}/, rel);
    assert.match(css, /\.home-brand>div\{min-width:0\}/, rel);
  }
  const tcss = read("css/teacher.css");
  assert.doesNotMatch(tcss, /\.teacher-top\{[^}]*width:100%/, "teacher-top must not overflow");
  assert.match(read("sw.js"), /meerly-v98/, "cache bumped so fix reaches phones");
});

test("storage value formats MB for starter, GB only when large", () => {
  const s = { window: {}, Audio: class {}, document: { getElementById: () => null, querySelector: () => ({}) } };
  s.window.MEERLY_BUNDLED = { name: "Hare Rama", lines: [{ src: "a", size: 207122 }, { src: "b", size: 210578 }] };
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  assert.equal(M.fmtGB(M.usedBytes()), "0.4 MB");
  assert.equal(M.fmtGB(1500000000), "1.5 GB");
  assert.match(read(TEACHER_HTML), /id="tStorageValue">0 MB /, "placeholder unit MB");
});

test("explicit Teacher view top bar on teacher screens, student switch kept", () => {
  const html = read(TEACHER_HTML);
  assert.equal((html.match(/class="teacher-view-bar[^"]*"[^>]*>Teacher view</g) || []).length, 7,
    "sign-in, Your lessons, record, teacher lesson practice, YouTube editor");
  assert.doesNotMatch(html, /teacher-pill/, "old pill replaced by top bar");
  assert.match(html, /id="studentViewBtn"[^>]*>Switch to student view</, "switch is an action");
  assert.match(read("css/teacher.css"), /\.view-row\{display:flex;align-items:center;justify-content:space-between/, "one straight top row, label left / switch right");
  assert.match(read("css/teacher.css"), /\.view-row \.teacher-view-bar\{position:static;[^}]*text-align:left/, "label in-flow at the left, never absolute");
  assert.doesNotMatch(read("css/teacher.css"), /\.teacher-view-bar\{position:absolute/, "no absolute corner stack to overlap");
  assert.doesNotMatch(read("css/teacher.css"), /\.teacher-view-bar\{[^}]*background:var\(--btn\)/);
  assert.match(read("css/teacher.css"), /\.view-switch\{[^}]*background:none[^}]*color:var\(--ink-dim\)/, "teacher switch = student switch style");
  assert.match(read("js/teacher-practice/lesson-lines.js"), /teacherViewBar.*toggle\("hidden",!M\.teacherMode\)/);
  assert.doesNotMatch(read("index.html"), /Teacher view/, "student page has no teacher bar");
});

test("teacher <-> student view switching repeatedly, no state loss", () => {
  const els = {};
  const el = (id) => els[id] ??= {
    id, onclick: null,
    _cls: new Set(id === "studentView" ? ["hidden"] : []),
    classList: {
      add(c) { els[id]._cls.add(c); },
      remove(c) { els[id]._cls.delete(c); },
      toggle(c, force) { force ? els[id]._cls.add(c) : els[id]._cls.delete(c); },
      contains(c) { return els[id]._cls.has(c); },
    },
  };
  let renders = 0, homes = 0, stops = 0;
  const lessons = [{ name: "Hare Rama", lines: [{}, {}] }];
  const M = {
    $: el, entered: true, current: lessons[0], tLessons: lessons,
    stopPlayback() { stops++; }, discardRecording() {},
    renderTeacherLessons() { renders++; }, show() {},
  };
  const s = { window: { MeerlyTeacher: M, __studentHome() { homes++; }, __studentRefresh() { homes++; }, __studentStop() {} } };
  vm.runInNewContext(read("js/teacher/view-switch.js"), s);
  for (let i = 0; i < 5; i++) {
    M.toStudent();
    assert.ok(!el("studentView").classList.contains("hidden"), `student visible ${i}`);
    assert.ok(el("teacherView").classList.contains("hidden"), `teacher hidden ${i}`);
    M.toTeacher();
    assert.ok(!el("teacherView").classList.contains("hidden"), `teacher visible ${i}`);
    assert.ok(el("studentView").classList.contains("hidden"), `student hidden ${i}`);
    assert.equal(M.current, lessons[0], "current lesson preserved");
    assert.equal(M.tLessons, lessons, "lessons preserved");
    assert.equal(M.entered, true, "entered preserved, no sign-in bounce");
  }
  assert.equal(renders, 5); assert.equal(homes, 5); assert.ok(stops >= 5);
  // bar toggles are paired with teacher extras everywhere they change
  for (const rel of ["js/teacher-practice/lesson-lines.js",
                     "js/teacher-practice/lessons-drive.js",
                     "js/teacher-practice/navigation-settings.js"]) {
    const t = read(rel);
    assert.equal((t.match(/teacherExtras/g) || []).length,
                 (t.match(/teacherViewBar/g) || []).length, rel);
  }
});

test("teacher: tiny saved/pushed icons per lesson/line, no legend", () => {
  const s = { Audio: class {}, window: { MEERLY_BUNDLED: { name: "Hare Rama", lines: [] },
    MEERLY_CONFIG: {} } };
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  assert.equal(M.lineState({ bundled: true }), "built-in");
  assert.equal(M.lineState({ id: "x" }), "drive");
  assert.equal(M.lineState({}), "phone");
  assert.equal(M.lineState({ unsaved: true }), "not-saved");
  assert.equal(M.lessonState({ lines: [{ bundled: true }] }), "built-in");
  assert.equal(M.lessonState({ lines: [{ bundled: true }, {}] }), "phone", "mixed lesson orange");
  assert.equal(M.lessonState({ lines: [{ id: "a" }, { unsaved: true }] }), "not-saved");
  assert.equal(M.lessonState({ lines: [{ id: "a" }] }), "drive");
  assert.match(M.stateIcon("built-in"), /🔒/);
  assert.match(M.stateIcon("drive"), /✓/);
  assert.match(M.driveStatus(), /Drive isn't connected yet/);
  const html = read(TEACHER_HTML);
  assert.equal((html.match(/state-legend/g) || []).length, 0, "legend removed Dec 19 layout");
  assert.doesNotMatch(html, /🔒 built-in/, "legend removed");
  assert.match(read("js/teacher/lessons.js"), /M\.stateIcon\(M\.lessonState\(l\)\)/);
  const lines = read("js/teacher-practice/lesson-lines.js");
  assert.match(lines, /stateIcon\(window\.MeerlyTeacher\.lineState\(line\)\)/);
  assert.match(lines, /M\.teacherMode&&!line\.bundled/, "built-in lines: no drag/edit/delete");
  assert.doesNotMatch(read("index.html"), /state-legend|tDriveStatus/, "student page clean");
});

test("student lessons always latest, no cached list fallback", () => {
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const t = read(rel);
    assert.match(t, /MeerlyFetchTimeout\(url,\s*\{cache:"no-store"\},5000\)/, rel + " Drive fetch no-store");
    assert.match(t, /M\.refreshLessons=function/, rel);
    assert.match(t, /M\.renderLessons\(\);\s*if\(link&&M\.CFG\.DRIVE_API_KEY&&M\.folderId\(link\)\)M\.connect\(link,"lessonsScreen"\)/, rel + " instant paint, then background fetch");
    assert.match(t, /M\.offline=!navigator\.onLine/, rel + " offline: built-in only, no cached list");
  }
  assert.match(read("js/student/controls-settings.js"), /M\.refreshLessons\(\)/, "student home refetches");
  assert.match(read("js/teacher/view-switch.js"), /__studentRefresh/, "teacher->student refetches latest");
  assert.match(read("js/teacher-practice/navigation-settings.js"), /__studentRefresh=function/);
  const sw = read("sw.js");
  assert.match(sw, /meerly-v98/);
  assert.match(sw, /assets\\\/lessons\\\//, "lesson audio network-first in SW");
  assert.ok(sw.indexOf("assets\\/lessons") < sw.indexOf('req.mode==="navigate"'));
});

test("iPhone home-screen safe-area top inset", () => {
  for (const rel of ["styles.css", "css/teacher.css"]) {
    const css = read(rel);
    assert.match(css, /\.phone\{margin-top:calc\(10px \+ env\(safe-area-inset-top/, rel);
    assert.equal((css.match(/safe-area-inset-top/g) || []).length, 2,
      rel + " single inset (margin+min-height), no triple count");
    assert.doesNotMatch(css, /\.body\{padding-top:calc\(18px \+ env\(safe-area/, rel);
  }
  for (const rel of ["index.html", TEACHER_HTML])
    assert.match(read(rel), /viewport-fit=cover/, rel);
  assert.match(read("index.html"), /styles\.css\?v=98/, "stylesheet cache-bust");
  assert.match(read(TEACHER_HTML), /css\/teacher\.css\?v=51/, "teacher stylesheet cache-bust");
  assert.match(read("sw.js"), /css\|html\|js/, "SW network-first shell code");
});

test("built-in lines render whole, controls only on own lines", () => {
  const lines = read("js/teacher-practice/lesson-lines.js");
  // wiring must be guarded like the markup: unguarded querySelector
  // on a built-in line threw, killing line 2, playback and labels
  assert.match(lines, /if\(M\.teacherMode&&!line\.bundled\)\{[\s\S]{0,400}d\.querySelector\("\.trash-btn"\)\.onclick/);
  assert.match(lines, /if\(M\.teacherMode&&!line\.bundled\)\{\s*line\.el\.querySelector\("\.trash-btn"\)\.onclick/);
  // icon inline with the Line label, not a separate row
  assert.match(lines, />Line '\+\(idx\+1\)\+\s*\(M\.teacherMode&&window\.MeerlyTeacher\?window\.MeerlyTeacher\.stateIcon/);
  // stored snapshot never drops the 2 built-in lines
  const local = read("js/teacher/local-store.js");
  assert.match(local, /M\.tLessons\[bi\]\.lines=b\.lines\.concat\(extra\)/);
  assert.match(local, /if\(M\.localReady&&!M\.localLoaded\)/, "save waits for load");
  // record label set before practice render, same count as record screen
  const edit = read("js/teacher/lesson-edit.js");
  assert.ok(edit.indexOf("recordNextLabel") < edit.indexOf("__studentPractice(M.current)"),
    "Record Line N label before render");
  const html = read(TEACHER_HTML);
  assert.doesNotMatch(html, /state-legend/, "legend removed");
});

test("view row: label left, switch right, one straight line; drive/storage below lessons", () => {
  const html = read(TEACHER_HTML);
  // student home: no Teacher button in header, switch below lessons
  assert.doesNotMatch(html, /data-to-teacher>Teacher</, "no bare Teacher label");
  assert.equal((html.match(/data-to-teacher>Switch to teacher view</g) || []).length, 2,
    "first launch + lessons home");
  assert.ok(html.indexOf("Switch to teacher view", html.indexOf('id="lessonsScreen"')) < html.indexOf('id="lessonList"'),
    "switch in the top view row, above the lesson list");
  assert.ok(html.indexOf('id="gearBtn"') < html.indexOf('id="lessonList"'), "gear stays in header");
  // teacher: quiet info top, action bottom on lessons/sign-in/practice
  assert.equal((html.match(/>Switch to student view</g) || []).length, 7, "switch on every teacher screen incl editors");
  for (const id of ["studentViewBtn", "tSigninStudentBtn", "practiceStudentBtn"])
    assert.match(read("js/teacher/view-switch.js"), new RegExp(id + '"\\)\\.onclick=M\\.toStudent'));
  // below lessons to bottom: list < drive status < legend < storage < switch
  const i = (s) => html.indexOf(s, html.indexOf('id="tLessonsScreen"'));
  assert.ok(i('id="teacherLessonList"') < i('id="tDriveStatus"'), "drive below lessons");
  assert.ok(i('id="tDriveStatus"') < i('id="tStorageValue"'), "storage below drive");
  assert.ok(i('id="studentViewBtn"') < i('id="teacherLessonList"'), "switch in the top view row");
  assert.match(read("css/teacher.css"), /\.view-row\{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:34px/, "row reserves its strip in flow; headers sit below it");
  assert.match(read("css/teacher.css"), /\.view-switch-bottom,\.student-view-btn\{position:static;[^}]*white-space:nowrap/, "switch in-flow at the right, never absolute, never wraps onto the label");
  assert.doesNotMatch(read("css/teacher.css"), /\.view-switch-bottom,\.student-view-btn\{position:absolute/, "no absolute stacking that can overlap");
  assert.doesNotMatch(read("index.html"), /Switch to teacher view|Switch to student view/,
    "student link has no teacher switch");
  assert.doesNotMatch(html, /state-legend/, "legend removed Dec 19 layout");
});

test("student view shows only Drive + built-in, never phone-saved", () => {
  // Behavioural: run the guard from both student surfaces.
  for (const [rel, ns] of [
    ["js/student/lessons-drive.js", "MeerlyStudent"],
    ["js/teacher-practice/lessons-drive.js", "MeerlyTeacherPractice"],
  ]) {
    const sandbox = { window: { [ns]: { CFG: {} } }, console };
    vm.runInNewContext(RULES + read(rel), sandbox);
    const guard = sandbox.window[ns].studentLessons;
    assert.equal(typeof guard, "function", `${rel}: studentLessons guard missing`);
    const out = guard([
      { name: "Hare Rama", lines: [
        { bundled: true, src: "line-1.mp3" },
        { bundled: true, src: "line-2.mp3" },
        { src: "blob:phone-line-3" }, // recorded on phone, not in Drive
      ]},
      { name: "Drive Lesson", lines: [{ id: "drive1", src: "https://drive/1" }] },
      { name: "Phone Only", lines: [{ src: "blob:phone" }] },
      { name: "Empty", lines: [] },
    ]);
    assert.deepEqual(out.map((l) => l.name), ["Hare Rama", "Drive Lesson"],
      `${rel}: phone-only lesson must not reach student view`);
    assert.equal(out[0].lines.length, 2,
      `${rel}: phone line added to built-in lesson must be dropped`);
    assert.ok(out.every((l) => l.lines.every((x) => x.bundled || x.id)),
      `${rel}: every student line is built-in or Drive`);
    // guard applied on connect and on every render (switch/offline paths)
    const text = read(rel);
    assert.match(text, /M\.lessons=M\.studentLessons\(\[M\.DEFAULT_LESSON\]/);
    if (rel.startsWith("js/student/"))
      assert.match(text, /renderLessons=function renderLessons\(\)\{\s*M\.lessons=M\.studentLessons\(M\.lessons\)/);
    else
      // teacher link: render merges phone lessons ONLY in test mode;
      // withLocalLessons itself starts from the studentLessons guard
      assert.match(text, /renderLessons=function renderLessons\(\)\{\s*M\.lessons=M\.withLocalLessons\(M\.lessons\)/);
    // switch/refresh with no latest Drive fetch: built-in only, no cached list
    assert.match(text, /M\.refreshLessons=function[\s\S]*M\.renderLessons\(\);/);
    assert.match(text, /M\.offline=!navigator\.onLine/);
  }
  // Teacher lesson copy never enters the student lessons list.
  const nav = read("js/teacher-practice/navigation-settings.js");
  assert.doesNotMatch(nav, /M\.lessons\.push|M\.lessons\[i\]\.lines=copy/,
    "teacher copy must not be written into student lessons");
  assert.match(nav, /M\.openLesson\(-1,true,\{name:teacherLesson\.name,type:teacherLesson\.type\|\|null,/);
  assert.match(read("js/teacher-practice/lesson-lines.js"),
    /M\.current=lesson\|\|M\.lessons\[i\]/);
  // Only Drive audio is cached for offline; phone audio never is.
  for (const rel of ["js/student/lesson-lines.js", "js/teacher-practice/lesson-lines.js"])
    assert.match(read("js/shared/helpers.js"), /caches\.open\("meerly-audio"\)/,
      "Drive audio cached from the single fetch");
  // Teacher view still sees phone-saved lessons/lines.
  assert.match(read("js/teacher/lessons.js"), /M\.tLessons\.forEach/);
  assert.match(read("js/teacher/state.js"), /return"phone"/);
  assert.match(read("js/teacher/local-store.js"), /indexedDB\.open\("meerly-teacher"/);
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
  const lesson = { youtubeId: "dQw4w9WgXcQ", lines: [
    { ytStart: 0, ytEnd: 42, caption: "hare rama" },
    { ytStart: 64, ytEnd: 80.4, caption: "" },
  ]};
  const text = YT.serialize(lesson);
  assert.match(text, /^Meerly YouTube lesson\nhttps:\/\/www\.youtube\.com\/watch\?v=dQw4w9WgXcQ\n0:00\.00-0:42\.00\n1:04\.00-1:20\.40\n$/,
    "lines.txt is link + hundredths times only, no caption words");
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
  const html = read(TEACHER_HTML);
  assert.match(html, /id="typeLinesBtn"[^>]*>Line by line</);
  assert.match(html, /id="typeYoutubeBtn"[^>]*>YouTube video</);
  assert.match(html, /id="typeFullBtn"[^>]*>Full song</);
  assert.match(read("js/teacher/lessons.js"), /type:"youtube",youtubeId:"",lines:\[\]/);
  // editor redesign: Setup -> Split -> Review, pill on player
  for (const id of ["tYouTubeScreen", "ytSetup", "ytSplitPhase", "ytReview",
                    "ytLink", "ytLoadBtn", "ytEditHost", "ytSpeed", "ytSkipIntro",
                    "ytCaptionsToggle", "ytStartBtn", "ytSplitPillBtn", "ytTimeline",
                    "ytSplitLines", "ytUndoSplitBtn", "ytFinishBtn", "ytLines",
                    "ytSplitAgainBtn", "ytSaveBtn"])
    assert.ok(html.includes(`id="${id}"`), `editor missing ${id}`);
  assert.doesNotMatch(html, /ytMarkStartBtn|ytMarkEndBtn|ytSplitHereBtn/,
    "Mark start/end and the big Split here button are gone");
  assert.match(html, /id="ytSpeed" min="0\.25" max="2" step="0\.05" value="1"/);
  const editor = read("js/teacher/youtube-lesson.js");
  assert.match(editor, /YT\.insertCut\(lesson\.lines, nowT\(\), duration\(\), skipIntro\(\)\)/);
  assert.match(editor, /setPhase\(l\.lines && l\.lines\.length \? "review" : "setup"\)/,
    "existing lesson opens in Review, lines preserved");
  assert.match(editor, /"lines\.txt", YT\.serialize\(l\)/,
    "Push writes lines.txt");
  assert.match(editor, /queueTrashAfterPush\(l, l\.ytFileId\)/,
    "legacy marker trashed after the new write");
  assert.match(editor, /local only, even signed in/);
  // local persistence of type/markers across reload
  const local = read("js/teacher/local-store.js");
  assert.match(local, /type:l\.type\|\|null/);
  assert.match(local, /youtubeId:l\.youtubeId\|\|null,ytFileId:l\.ytFileId\|\|null/);
  assert.match(local, /ytStart:x\.ytStart\|\|0,ytEnd:x\.ytEnd\|\|0/);
  // status icons: phone until Drive marker file saved, then drive
  assert.match(read("js/teacher/state.js"), /if\(x\.id\|\|x\.ytDrive\|\|x\.fsDrive\)return"drive"/);
});

test("YouTube practice playback + student view guard", () => {
  // large embedded player on both practice pages, plain embed error
  for (const rel of ["index.html", TEACHER_HTML]) {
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
  for (const rel of ["js/student/youtube-playback.js",
                     "js/teacher-practice/youtube-playback.js"]) {
    const t = read(rel);
    assert.match(t, /if \(!M\.ytIsActive\(\)\) \{ origPlay\(\); return \}/, rel);
    assert.match(t, /M\.ytPlayFrom/, rel + " long-press / play");
  }
  // Drive folder with youtube.txt -> YouTube lesson on both surfaces;
  // its lines carry the Drive id, phone-only lines have none and drop
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const t = read(rel);
    assert.doesNotMatch(t, /markerCandidates|legacy/i,
      rel + " canonical lines.txt only, no legacy marker reading");
    assert.match(t, /type:"youtube",/, rel);
    assert.match(t, /youtubeId:ytParsed\.youtubeId/, rel);
    assert.match(t, /id:linesFile\.id/, rel + " lines carry Drive id");
  }
  const sandbox = { window: { MeerlyStudent: { CFG: {} } }, console };
  vm.runInNewContext(RULES + read("js/student/lessons-drive.js"), sandbox);
  const guard = sandbox.window.MeerlyStudent.studentLessons;
  const out = guard([
    { name: "Phone YouTube", type: "youtube", youtubeId: "dQw4w9WgXcQ",
      lines: [{ ytStart: 0, ytEnd: 42, caption: "x" }] },
    { name: "Drive YouTube", type: "youtube", youtubeId: "dQw4w9WgXcQ",
      lines: [{ ytStart: 0, ytEnd: 42, caption: "x", id: "markerfile" }] },
  ]);
  assert.equal(JSON.stringify(out.map((l) => l.name)), JSON.stringify(["Drive YouTube"]),
    "phone-saved YouTube lesson must not leak into student view");
  // teacher lesson page = student page + Add line / edit / delete
  assert.match(read("js/teacher/lesson-edit.js"), /"Add line"/);
  assert.match(read("js/teacher/lesson-edit.js"),
    /M\.current\.type==="youtube"\)\{M\.openYouTubeEditor\(M\.current\);return\}/);
  // caption under line rendered on practice rows (both pages)
  for (const rel of ["js/student/lesson-lines.js",
                     "js/teacher-practice/lesson-lines.js"])
    assert.ok(read(rel).includes('class="transcript"><span class="transcript-text">'), rel);
  // SW precaches the new files
  const sw = read("sw.js");
  for (const f of ["js/shared/youtube.js", "js/student/youtube-playback.js",
                   "js/teacher-practice/youtube-playback.js", "js/teacher/youtube-lesson.js"])
    assert.ok(sw.includes(f), "sw precache " + f);
});


test("new lesson form: name full row, type row, Create full width", () => {
  const css = read("css/teacher.css");
  // regression (iPhone Dec 19): one flex row squeezed the name
  // input to a tiny pill and Create never enabled
  assert.match(css, /\.new-lesson-row\{display:flex;flex-direction:column/,
    "form stacks: name, then type choice, then Create");
  assert.match(css, /\.new-lesson-row input\{width:100%;box-sizing:border-box/,
    "name input full width");
  assert.match(css, /#newLessonRow \.create-lesson-btn\{width:100%\}/,
    "Create full width");
  const html = read(TEACHER_HTML);
  const form = html.slice(html.indexOf('id="newLessonRow"'));
  assert.ok(form.indexOf('id="newLessonName"') <
            form.indexOf('id="typeLinesBtn"') &&
            form.indexOf('id="typeYoutubeBtn"') <
            form.indexOf('id="createLessonBtn"'),
    "order: name, type choice, Create");
  assert.match(read("js/teacher/lessons.js"),
    /btn\.disabled=!name\.value\.trim\(\)/,
    "typing a name enables Create");
});

test("youtube player fully visible + expand on editor and practice", () => {
  for (const rel of ["styles.css", "css/teacher.css"]) {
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
  const t = read(TEACHER_HTML);
  assert.match(t, /id="ytExpandBtn"/, "teacher practice expand");
  assert.match(t, /id="ytEditExpandBtn"/, "teacher editor expand");
  const shared = read("js/shared/youtube.js");
  assert.match(shared, /YT\.wireExpand = function/, "expand wiring");
  assert.match(shared, /requestFullscreen/, "native fullscreen tried first");
  assert.match(shared, /yt-expanded/, "in-page fallback toggled");
  assert.match(shared, /wireExpand\("ytExpandBtn", "ytBox"\)/, "practice wired");
  assert.match(read("js/teacher/youtube-lesson.js"),
    /wireExpand\("ytEditExpandBtn", "ytEditBox"\)/, "editor wired");
});


test("leaving youtube stops playback everywhere, reopen works", () => {
  const shared = read("js/shared/youtube.js");
  assert.match(shared, /YT\.stopAll = function/, "stop-all registry");
  assert.match(shared, /p\.pauseVideo\(\).*p\.stopVideo\(\)/s, "pause+stop");
  assert.match(shared, /visibilitychange/, "hidden tab stops");
  assert.match(shared, /pagehide/, "leaving page stops");
  assert.match(shared, /player\.destroy\(\)/, "practice player destroyed on close");
  const ed = read("js/teacher/youtube-lesson.js");
  assert.match(ed, /M\.stopYouTubeEditor = function/, "editor stop");
  assert.match(ed, /tYouTubeBack"\)\.onclick = function \(\) \{\s*M\.stopYouTubeEditor\(\)/,
    "back stops editor");
  assert.match(ed, /M\.stopYouTubeEditor\(\);\s*M\.openTeacherLesson/,
    "save stops editor before practice");
  assert.match(ed, /ytSpeed"\)\.value = 1;/, "editor speed defaults 1x");
  assert.ok(!ed.includes("localStorage.meerlySpeed"),
    "editor does not inherit saved 2x");
  for (const rel of ["js/teacher/view-switch.js", "js/teacher/lesson-edit.js"])
    assert.match(read(rel), /MeerlyYouTube\.stopAll\(\)/, rel + " exit stops");
  assert.match(read("js/teacher-practice/navigation-settings.js"),
    /ytClose/, "practice back/home closes player");
  assert.match(read("js/student/lessons-drive.js"),
    /ytClose/, "student back closes player");
  // reopen unsaved: type/id survive reload, editor refills link
  assert.match(read("js/teacher/local-store.js"),
    /type:l\.type\|\|null,\s*youtubeId:l\.youtubeId\|\|null/,
    "youtube type/id restored from phone storage");
  assert.match(ed, /ytLink"\)\.value = l\.youtubeId/,
    "reopen editor shows saved link, lines intact on lesson");
});

test("delete is immediate with 8s Undo, no Delete/Keep confirm", () => {
  const lessons = read("js/teacher/lessons.js");
  assert.match(lessons, /M\.deleteLesson=async function/, "delete lesson");
  assert.match(lessons, /if\(!l\|\|l\.bundled\)return;/, "built-in protected");
  assert.match(lessons, /lesson-delete-btn/, "trash in list");
  assert.doesNotMatch(lessons, /Delete '\+esc/, "no confirm in list");
  assert.match(lessons, /del\.onclick=function\(\)\{M\.deleteLesson\(l\)\}/,
    "tap trash deletes immediately");
  assert.match(lessons, /M\.showUndo\("Deleted "\+l\.name/,
    "undo offered for lesson");
  assert.match(lessons, /8000/, "undo bar lasts 8 seconds");
  assert.match(lessons, /setPendingLessonDeletes\(pendingBefore\)/,
    "undo clears the pending-delete tombstone");
  assert.doesNotMatch(lessons, /deleted on this phone/,
    "no deleted-count row in lessons list");
  const saveUp = read("js/teacher/save-upload.js");
  assert.match(saveUp, /flushPendingLessonDeletes\(l\.id\)/,
    "pending lesson deletes apply silently on any Push");
  assert.doesNotMatch(saveUp, /deleted on this phone/,
    "no deleted-count text on push");
  assert.match(lessons, /M\.tLessons\.splice\(i,1\)/, "removed from list");
  assert.match(lessons, /await M\.saveLocal\(\)/, "deletion persists");
  assert.match(read(TEACHER_HTML), /id="ytDeleteBtn"/, "delete in editor");
  assert.doesNotMatch(read(TEACHER_HTML), /DeleteConfirm/,
    "no delete confirm anywhere");
  assert.match(read(TEACHER_HTML), /id="undoToast"[\s\S]*?>Undo</,
    "undo bar present");
  assert.match(read("js/teacher/youtube-lesson.js"),
    /ytDeleteBtn"\)\.onclick[\s\S]*?!lesson\.bundled\) M\.deleteLesson/,
    "editor delete immediate, built-in protected");
  assert.match(read("js/teacher/full-song.js"),
    /fsDeleteBtn"\)\.onclick[\s\S]*?!lesson\.bundled\) M\.deleteLesson/,
    "full-song delete immediate, built-in protected");
  for (const rel of ["js/teacher/lesson-edit.js",
                     "js/teacher/youtube-lesson.js",
                     "js/teacher/full-song.js"])
    assert.match(read(rel), /showUndo\("Deleted Line "/,
      rel + ": line delete offers undo");
  for (const rel of ["styles.css", "css/teacher.css"])
    assert.match(read(rel), /body\{overflow-x:hidden\}/,
      rel + ": no horizontal scroll from player");
});

test("teacher test mode: preview phone lessons, off/reload = real student view", () => {
  // Behavioural: teacher toggle state + practice-page merge.
  const btn = { textContent: "", attrs: {}, onclick: null,
    setAttribute(k, v) { this.attrs[k] = v; } };
  const teacher = { $: (id) => (id === "testModeBtn" ? btn : null),
    tLessons: [
      { name: "Hare Rama", lines: [
        { bundled: true, src: "line-1.mp3" },
        { bundled: true, src: "line-2.mp3" },
        { caption: "mine", src: "blob:phone-line-3" } ] },
      { name: "Phone Only", lines: [{ caption: "a", src: "blob:phone" }] },
      { name: "Phone Video", type: "youtube", youtubeId: "dQw4w9WgXcQ",
        lines: [{ caption: "v", ytStart: 0, ytEnd: 10 }] },
      { name: "Empty", lines: [] },
    ] };
  const s1 = { window: { MeerlyTeacher: teacher } };
  vm.runInNewContext(read("js/teacher/test-mode.js"), s1);
  // default off, and the toggle paints its state
  assert.equal(teacher.testMode, false, "test mode defaults off");
  assert.equal(btn.textContent, "Test mode: Off");
  assert.equal(btn.attrs["aria-pressed"], "false");
  assert.equal(s1.window.__meerlyTestMode(), false);

  const practice = { CFG: {}, teacherMode: false };
  const s2 = { window: { MeerlyTeacherPractice: practice,
    __meerlyTestMode: s1.window.__meerlyTestMode,
    __meerlyLocalLessons: s1.window.__meerlyLocalLessons }, console };
  vm.runInNewContext(read("js/teacher-practice/lessons-drive.js"), s2);
  const base = [
    { name: "Hare Rama", lines: [
      { bundled: true, src: "line-1.mp3" },
      { bundled: true, src: "line-2.mp3" } ] },
    { name: "Drive Lesson", lines: [{ id: "drive1", src: "https://drive/1" }] },
  ];
  // OFF: exactly what a real student sees — no phone lessons/lines
  let out = practice.withLocalLessons(base);
  assert.deepEqual(out.map((l) => l.name), ["Hare Rama", "Drive Lesson"]);
  assert.equal(out[0].lines.length, 2, "phone line hidden when off");

  // ON via the toggle: phone lessons (all types) join the preview,
  // local Hare Rama (with her line 3) replaces the built-in copy
  btn.onclick();
  assert.equal(teacher.testMode, true);
  assert.equal(btn.textContent, "Test mode: On");
  assert.equal(btn.attrs["aria-pressed"], "true");
  out = practice.withLocalLessons(base);
  assert.deepEqual(out.map((l) => l.name),
    ["Hare Rama", "Drive Lesson", "Phone Only", "Phone Video"],
    "on: local lessons previewed, empty lesson skipped");
  assert.equal(out[0].lines.length, 3, "on: recorded line 3 in preview");
  assert.equal(out[2].lines[0].src, "blob:phone");
  assert.equal(out[3].type, "youtube");
  assert.equal(out[3].lines[0].ytEnd, 10);
  // preview copies never mutate the teacher's own lessons
  assert.equal(teacher.tLessons[1].lines[0].num, undefined);

  // OFF again: phone lessons drop straight back out of the list
  btn.onclick();
  out = practice.withLocalLessons(out);
  assert.deepEqual(out.map((l) => l.name), ["Hare Rama", "Drive Lesson"]);
  assert.equal(out[0].lines.length, 2);

  // Reload = fresh state: a new run of the file starts off, and
  // nothing about test mode is ever persisted
  const s3 = { window: { MeerlyTeacher: { $: () => btn, tLessons: [] } } };
  vm.runInNewContext(read("js/teacher/test-mode.js"), s3);
  assert.equal(s3.window.MeerlyTeacher.testMode, false, "reload turns it off");
  assert.doesNotMatch(read("js/teacher/test-mode.js"),
    /localStorage|indexedDB|sessionStorage/, "test mode is memory only");

  // UI: toggle at the bottom of Your lessons, clear bar in student view
  const html = read(TEACHER_HTML);
  assert.match(html, /id="testModeBtn"[^>]*aria-pressed="false">Test mode: Off</);
  assert.ok(html.indexOf('id="studentViewBtn"') <
            html.indexOf('id="testModeBtn"'),
    "switch in the top view row; test-mode toggle stays at the bottom");
  assert.match(html, /id="testModeBar"[^>]*>Test mode</);
  assert.match(html, /id="testModePracticeBar"[^>]*>Test mode</);
  assert.match(read("js/teacher-practice/lessons-drive.js"),
    /paintTestModeBar\(\);\s*M\.show\("lessonsScreen"\)/);
  assert.match(read("js/teacher-practice/lesson-lines.js"),
    /paintTestModeBar\(\)/, "bar also painted on the practice page");
  // student link: no test-mode code anywhere
  for (const rel of studentFiles)
    assert.doesNotMatch(read(rel), /testMode|Test mode/,
      `${rel} must not contain test mode`);
});

test("Connect Drive home + visible Drive failure + save anytime", () => {
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    assert.match(html, /id="connectDriveBtn"[^>]*>Connect Drive</, rel);
    assert.match(html, /id="driveMsg"/, rel);
    assert.ok(html.indexOf('id="lessonList"') < html.indexOf('id="connectDriveBtn"'),
      "Connect Drive under Lessons on home");
  }
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const js = read(rel);
    assert.doesNotMatch(js, /driveMsg="[^"]*Anyone with/, "no sharing paragraph on home");
    assert.match(js, /driveConnected=true/, "connected only after fetch");
    assert.match(js, /supportsAllDrives=true/, "all-drives read");
    assert.doesNotMatch(js, /M\.show\("folderErrorScreen"\)\s*;\s*\}\s*\}/,
      "failure is not silent built-in only");
  }
  assert.match(read("js/student/connect-settings.js"),
    /q\.get\("folder"\)[\s\S]*M\.connect/, "?folder= auto-connects");
  assert.match(read("js/student/connect-settings.js"),
    /connectedPill.*driveConnected/, "pill only when really connected");
  const save = read("js/teacher/save-upload.js");
  assert.match(save, /lessonNeedsDrive/);
  assert.match(save, /saveLessonToDrive/);
  assert.match(save, /await M\.saveLocal\(\); \/\* local first, then push \*\//);
  assert.match(read("js/teacher/lessons.js"), /Push to Drive/);
  assert.match(read("js/teacher/lesson-edit.js"),
    /lessonNeedsDrive\(M\.current\)/, "lesson page save anytime");
  // student bundle still has no teacher/save code
  for (const rel of studentFiles)
    assert.doesNotMatch(read(rel), /saveLessonToDrive|lessonNeedsDrive/,
      `${rel} must not contain teacher save code`);
});

test("honest Drive status: read-fail and empty folder are plain", () => {
  for (const rel of ["index.html", TEACHER_HTML]) {
    assert.match(read(rel), /id="driveRetryBtn"[^>]*>Retry</, rel);
    assert.doesNotMatch(read(rel), /id="driveChangeBtn"/, rel + " no extra home button");
  }
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const js = read(rel);
    assert.match(js, /driveErrorMessage\(e\)/, rel + " named read-fail");
    assert.match(js, /This folder is empty/, rel + " empty");
    assert.match(js, /driveConnected=false/, rel + " fail clears connected");
    assert.match(js, /driveActions/, rel + " retry/change shown");
  }
});

test("disconnect Drive + paste field editable first time", () => {
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    assert.match(html, /id="disconnectDriveBtn"[^>]*>Disconnect</, rel);
    assert.doesNotMatch(html, /id="folder2"[^>]*readonly/,
      rel + " folder field not read-only in markup");
  }
  for (const rel of ["js/student/connect-settings.js",
                     "js/teacher-practice/navigation-settings.js"]) {
    const js = read(rel);
    // not connected: empty, directly pasteable; no Change-folder tap first
    assert.match(js, /folder2"\)\.value=saved\?M\.folderLink\(saved\):""/,
      rel + " empty field when not connected");
    assert.match(js, /folder2"\)\.readOnly=false/, rel + " field editable");
    assert.doesNotMatch(js, /readOnly=true/, rel + " never read-only");
    assert.match(js, /"Save folder":"Connect"/, rel + " button label");
    // disconnect clears saved link + status, back to built-in lessons
    assert.match(js, /removeItem\("meerlyFolder"\)/, rel + " clears saved link");
    assert.match(js, /M\.lastLink="";M\.driveConnected=false;M\.driveMsg=""/,
      rel + " honest status resets");
    assert.match(js, /M\.lessons=\[M\.DEFAULT_LESSON\]/,
      rel + " built-in only after disconnect");
    assert.match(js, /"Disconnect\?"/, rel + " inline confirm");
    assert.match(js, /disconnectDriveBtn"\)\.classList\.toggle\("hidden",!saved\)/,
      rel + " disconnect only when a folder is saved");
  }
  // Connect Drive button returns on home after disconnect:
  // paintDriveHome shows it whenever not connected with no message
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"])
    assert.match(read(rel),
      /connectDriveBtn[\s\S]*saved\|\|M\.driveConnected\|\|M\.connecting/,
      rel + " Connect Drive returns when disconnected");
});

test("navigation audit: every screen has Home/Back, teacher home is Your lessons", () => {
  const student = read("index.html"), teacher = read(TEACHER_HTML);
  for (const id of ["prevCard", "nextCard"])
    assert.match(student, new RegExp(`id="${id}"[^>]*aria-label="(Previous|Next) lesson"`));
  // student home = Lessons (brand); home control on Lessons itself
  for (const html of [student, teacher]) {
    assert.doesNotMatch(html, /id="lessonsHome"/, "no Home button on home itself");
    assert.match(html, html === student ?
      /id="practiceBack"[^>]*aria-label="Home"/ :
      /id="practiceBack"[^>]*aria-label="Back — Lessons"/);
    assert.match(html, /id="settingsBack"/);
    assert.match(html, /id="appBack"/);
    assert.match(html, /id="emptyHome"[^>]*aria-label="Home — Lessons"/);
  }
  assert.match(student, /id="firstBack"/);
  assert.match(student, /id="errBack"/);
  assert.match(teacher, /id="firstHome"[^>]*aria-label="Home — Lessons"/);
  assert.match(teacher, /id="errHome"[^>]*aria-label="Home — Lessons"/);
  // teacher: sign-in is only a gate — no Home button there;
  // Your lessons is teacher home, its Home stays in teacher view
  assert.doesNotMatch(teacher, /tSigninHome/, "no Home on teacher sign-in");
  assert.doesNotMatch(teacher, /id="tLessonsHome"/, "no Home button on teacher home itself");
  assert.match(teacher, /id="tRecordBack"/);
  assert.match(teacher, /id="tYouTubeBack"[^>]*aria-label="Back — Your lessons"/);
  const vs = read("js/teacher/view-switch.js");
  assert.doesNotMatch(vs, /tSigninHome/);
  assert.doesNotMatch(vs, /tLessonsHome/, "no dead teacher-home button");
  // handlers: student screens Home/Back targets
  assert.doesNotMatch(read("js/student/controls-settings.js"), /lessonsHome/);
  assert.match(read("js/student/controls-settings.js"),
    /practiceBack"\)\.onclick=M\.goLessons/);
  assert.doesNotMatch(read("js/teacher-practice/navigation-settings.js"), /lessonsHome/);
  assert.match(read("js/teacher-practice/navigation-settings.js"),
    /practiceBack"\)\.onclick=M\.backFromPractice/,
    "teacher-mode practice Back returns to Your lessons");
});

test("teacher Your lessons: compact list first, quiet things at bottom", () => {
  const html = read(TEACHER_HTML);
  const at = (id) => html.indexOf(`id="${id}"`);
  assert.ok(at("teacherLessonList") > -1);
  for (const id of ["newLessonBtn","tDriveStatus","tStorageBanner",
                    "tStorageValue","testModeBtn"])
    assert.ok(at("teacherLessonList") < at(id),
      `lessons list before ${id} in DOM`);
  assert.doesNotMatch(html, /state-legend/, "legend removed");
  const css = read("css/teacher.css");
  assert.match(css, /\.teacher-lesson-list \.lesson\{padding:12px 16px;min-height:52px\}/,
    "compact teacher rows");
  assert.match(css, /\.teacher-lesson-list \.lesson \.name\{font-size:20px\}/);
  assert.match(css, /\.new-lesson-btn\{[^}]*min-height:44px/,
    "New lesson modest, not a big banner button");
  assert.doesNotMatch(css, /\.new-lesson-btn\{[^}]*width:100%/);
});

test("home sequence: Hare Rama instantly, Connecting…, then Drive lessons", async () => {
  // Behavioural: drive the student connect with a deferred fetch.
  const els = {};
  const mkEl = () => ({ textContent: "", disabled: false, style: {},
    classList: { _s: new Set(["hidden"]),
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); } } });
  for (const id of ["connectDriveBtn","driveMsg","driveActions","lessonsScreen",
                    "connectBtn","changeFolderBtn","folderRetryBtn","driveRetryBtn",
                    "folderNameText","folderDetail","connectedPill"])
    els[id] = mkEl();
  els.lessonsScreen.classList._s.delete("hidden");
  let resolveList;
  const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [],
    DEFAULT_LESSON: { name: "Hare Rama", lines: [{ bundled: true }] },
    $: (id) => els[id] || null, refreshButtons() {}, setBackLabel() {},
    show() {}, renders: [],
    renderLessons() { this.renders.push(this.lessons.map(l => l.name));
      this.paintDriveHome(); },
    driveList: () => new Promise(r => { resolveList = r; }) };
  const sandbox = { window: { MeerlyStudent: M }, console, setTimeout,
    localStorage: {}, navigator: { onLine: true },
    document: { querySelector: () => null } };
  vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
  vm.runInNewContext(RULES + read("js/student/lessons-drive.js"), sandbox);
  M.renderLessons = function () { this.renders.push(this.lessons.map(l => l.name));
    this.paintDriveHome(); };
  M.driveList = () => new Promise(r => { resolveList = r; });
  M.driveMeta = async () => ({ name: "Meerly Lessons" });
  const done = M.connect("https://drive.google.com/drive/folders/Abcdefghijklmnopqrstuv", "lessonsScreen");
  // instant: built-in painted before fetch resolves, progress shown
  assert.equal(M.renders[0].join(","), "Hare Rama", "built-in first, no waiting");
  assert.equal(els.driveMsg.textContent, "Connecting to Drive…");
  assert.equal(els.driveMsg.classList.contains("hidden"), false);
  await new Promise(r => setImmediate(r)); // metadata fetch, then list
  resolveList([{ id: "f1", name: "Prahlad Stuti",
    mimeType: "application/vnd.google-apps.folder" }]);
  M.driveList = async () => [{ id: "a1", name: "001.wav",
    mimeType: "application/octet-stream" }];
  await done;
  assert.equal(M.lessons.map(l => l.name).join(","), "Hare Rama,Prahlad Stuti",
    "Drive lesson appears (media by extension too)");
  assert.equal(els.driveMsg.textContent, "", "progress disappears");
  assert.equal(M.driveMsg, "");
});

test("home failure vs empty: short distinct lines, Hare Rama kept", async () => {
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const js = read(rel);
    assert.match(js, /driveMsg=M\.driveErrorMessage\(e\)/, rel);
    assert.match(js, /"This folder is empty"/, rel);
    assert.doesNotMatch(js, /driveMsg="[^"]*(In Drive, share|Anyone with)/, rel + " no paragraph on home");
    assert.match(js, /lessonStub/, rel + " home stubs from root list");
    assert.match(js, /loadLesson/, rel + " lazy load on open");
    assert.doesNotMatch(js, /collectLessons/, rel + " no home folder traversal");
    assert.match(js, /wav\|mp3\|m4a/, rel + " media by extension fallback");
  }
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    assert.match(html, />Drive folder</, rel + " gear screen titled for what it is");
    assert.doesNotMatch(html, /Share folder|Anyone with link, Viewer/,
      rel + " no sharing helper text in settings");
    assert.doesNotMatch(html.split('id="lessonsScreen"')[1].split("</section>")[0],
      /Anyone with/, rel + " guidance not on home");
  }
});

test("icons aligned one size; no dead buttons anywhere", () => {
  for (const rel of ["styles.css", "css/teacher.css"]) {
    const css = read(rel);
    assert.match(css, /\.home-btn,\.back-btn,\.gear-btn\{width:44px;height:44px;margin:0;align-self:center\}/, rel);
    assert.match(css, /\.home-btn svg,\.back-btn svg,\.gear-btn svg\{width:22px;height:22px\}/, rel);
    assert.doesNotMatch(css, /\.gear-btn\{width:46px/, rel + " gear not bigger");
  }
  // every button id in both pages has a handler in loaded JS
  const allJs = walk("js").map(read).join("\n");
  for (const rel of ["index.html", TEACHER_HTML]) {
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

test("teacher sign-in persists: cache, silent refresh, 401, sign out", () => {
  const js = read("js/teacher/sign-in-drive.js");
  assert.match(js, /meerlyTeacherToken/, "token cached locally, teacher only");
  assert.match(js, /exp:Date\.now\(\)\+\(\+r\.expires_in\|\|3600\)\*1000/, "expiry cached");
  assert.match(js, /c\.exp>Date\.now\(\)\+30000/, "valid cache skips sign-in");
  assert.match(js, /M\.token=c\.token;M\.entered=true;M\.show\("tLessonsScreen"\)/,
    "valid cache goes straight to Your lessons");
  assert.match(js, /c\.expired[\s\S]*M\.requestToken\(true\)/,
    "expired cache tries silent refresh first");
  assert.match(js, /requestAccessToken\(silent\?\{prompt:""\}/, "silent prompt");
  assert.match(js, /r\.status===401\)\{M\.clearCachedToken\(\)/, "401 clears cache");
  assert.match(js, /signOutBtn"\)\.onclick=function\(\)\{\s*M\.clearCachedToken\(\)/,
    "sign out clears cache");
  assert.match(read(TEACHER_HTML), /id="signOutBtn"[^>]*>Sign out</);
  for (const rel of studentFiles)
    assert.doesNotMatch(read(rel), /meerlyTeacherToken/, "student never sees token cache");
});

test("teacher compact layout sizes win the cascade", () => {
  const css = read("css/teacher.css");
  const tail = css.slice(css.indexOf("Compact teacher layout"));
  assert.match(tail, /\.teacher-lesson-list \.lesson\{padding:10px 14px;min-height:48px/);
  assert.match(tail, /\.teacher-lesson-list \.lesson \.name\{font-size:19px\}/);
  assert.match(tail, /\.record-btn,\.save-order-btn\{min-height:46px/);
  assert.match(tail, /\.ctl-btn,[^}]*min-height:46px/);
  assert.match(tail, /\.google-btn\{min-height:52px/);
  assert.match(read(TEACHER_HTML), /css\/teacher\.css\?v=51/, "cache-bust");
  assert.match(read("sw.js"), /meerly-v98/, "SW bump");
});

test("folder states distinct: empty / no-lessons / unreadable / network, real name + count", async () => {
  const FOLDER = "https://drive.google.com/drive/folders/Abcdefghijklmnopqrstuv";
  async function run(rel, setup) {
    const els = {};
    const mkEl = () => ({ textContent: "", disabled: false, style: {},
      classList: { _s: new Set(["hidden"]),
        toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
        contains(c) { return this._s.has(c); } } });
    for (const id of ["connectDriveBtn","driveMsg","driveActions","lessonsScreen",
                      "connectBtn","changeFolderBtn","folderRetryBtn","driveRetryBtn",
                      "folderNameText","folderDetail","connectedPill"])
      els[id] = mkEl();
    els.lessonsScreen.classList._s.delete("hidden");
    const store = {};
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [],
      DEFAULT_LESSON: { name: "Hare Rama", lines: [{ bundled: true }] },
      $: (id) => els[id] || null, refreshButtons() {}, setBackLabel() {},
      show() {}, stop() {}, teacherMode: false,
      renderLessons() { this.paintDriveHome(); } };
    const sandbox = { window: { MeerlyStudent: M, MeerlyTeacherPractice: M },
      console, setTimeout, navigator: { onLine: true },
      localStorage: { get meerlyFolder() { return store.f; },
        set meerlyFolder(v) { store.f = v; },
        get meerlyFolderInfo() { return store.i; },
        set meerlyFolderInfo(v) { store.i = v; },
        removeItem() {} },
      document: { querySelector: () => null, addEventListener() {} } };
    vm.runInNewContext(read("js/shared/youtube.js"), sandbox);
    vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
    vm.runInNewContext(RULES + read(rel), sandbox);
    M.driveRetryDelays = [0, 0, 0];
    M.renderLessons = function () { this.paintDriveHome(); };
    setup(M); M.minConnectMs = 0;
    await M.connect(FOLDER, "lessonsScreen");
    return { M, els, store };
  }
  const F = (id, name) => ({ id, name, mimeType: "application/vnd.google-apps.folder" });
  const A = (id, name) => ({ id, name, mimeType: "audio/wav" });
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    // empty folder: says so, real name shown
    let r = await run(rel, (M) => {
      M.driveMeta = async () => ({ name: "Lesson 2" });
      M.driveList = async () => []; });
    assert.equal(r.M.driveMsg, "This folder is empty", rel);
    assert.equal(r.M.driveState, "empty", rel);
    assert.equal(r.els.folderNameText.textContent, "Drive folder",
      rel + " no meta read at home (v49 root-only)");
    assert.equal(r.els.folderDetail.textContent, "This folder is empty", rel);
    assert.equal(r.M.driveConnected, true, rel + " read succeeded");
    // items but no lessons
    r = await run(rel, (M) => {
      M.driveMeta = async () => ({ name: "Photos" });
      M.driveList = async () => [{ id: "x", name: "cat.jpg", mimeType: "image/jpeg" }]; });
    assert.equal(r.M.driveMsg, "No lessons in this folder", rel);
    assert.equal(r.M.driveState, "no-lessons", rel);
    // unreadable / not shared
    r = await run(rel, (M) => {
      M.driveList = async () => { const e = new Error("folder"); e.status = 403; throw e; }; });
    assert.match(r.M.driveMsg, /Google refused Drive access \(403\)/, rel);
    assert.equal(r.M.driveState, "unreadable", rel);
    assert.equal(r.els.folderDetail.textContent, "Can't read this folder.", rel);
    assert.equal(r.M.driveConnected, false, rel);
    // network failure distinct
    r = await run(rel, (M) => {
      M.driveMeta = async () => { throw new TypeError("fetch failed"); };
      M.driveList = async () => { throw new TypeError("fetch failed"); }; });
    assert.equal(r.M.driveMsg,
      "Couldn't reach Drive (network). Check your connection, then Retry.", rel);
    assert.equal(r.M.driveState, "network", rel);
    // folder shapes: parent -> Meerly Lessons -> lesson; Meerly Lessons;
    // lesson folder itself; unreadable subfolder is failure, not empty
    const tree = { root: [F("ml", "Meerly Lessons")], ml: [F("l1", "Lesson 1")],
                   l1: [A("a1", "001.wav")] };
    r = await run(rel, (M) => {
      M.driveMeta = async () => ({ name: "My Drive folder" });
      M.driveList = async (id) => tree[id] ||
        (id === "Abcdefghijklmnopqrstuv" ? tree.root : []); });
    assert.equal(r.M.lessons.map(l => l.name).join(","), "Hare Rama,Lesson 1",
      rel + " parent shape");
    assert.equal(r.els.folderDetail.textContent, "1 lesson found", rel);
    r = await run(rel, (M) => {
      M.driveMeta = async () => ({ name: "Meerly Lessons" });
      M.driveList = async (id) => id === "l1" ? tree.l1 : tree.ml; });
    assert.equal(r.M.lessons.map(l => l.name).join(","), "Hare Rama,Lesson 1",
      rel + " Meerly Lessons shape");
    r = await run(rel, (M) => {
      M.driveMeta = async () => ({ name: "Lesson 1" });
      M.driveList = async () => tree.l1; });
    assert.equal(r.M.lessons.length, 2, rel + " lesson-folder shape");
    r = await run(rel, (M) => {
      M.driveMeta = async () => ({ name: "Meerly Lessons" });
      M.driveList = async (id) => {
        if (id === "l1") { const e = new Error("folder"); e.status = 403; throw e; }
        return tree.ml; }; });
    assert.equal(r.M.driveState, "connected",
      rel + " unreadable lesson folder is a home stub, fails on open");
    assert.equal(r.M.lessons.map(l => l.name).join(","),
      "Hare Rama,Lesson 1", rel + " stub listed without reading it");
    await assert.rejects(r.M.loadLesson(r.M.lessons[1]),
      rel + " open surfaces the unreadable folder");
  }
  // no hardcoded folder name anywhere
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    assert.doesNotMatch(html, /folder-name">[\s\S]{0,400}Your lessons/,
      rel + " no hardcoded Your lessons in folder card");
    assert.match(html, /id="folderNameText"/, rel);
    assert.match(html, /id="folderDetail"/, rel);
    // Disconnect inline in the connected row, not a separate button below
    const card = html.split('class="folder-card"')[1].split('id="appField"')[0];
    assert.match(card, /id="disconnectDriveBtn"/, rel + " disconnect in card");
    assert.match(card, /class="disconnect-inline/, rel + " inline style");
    assert.equal((html.match(/id="disconnectDriveBtn"/g) || []).length, 1, rel);
  }
});


test("marker download failure is never 'no lessons' (Dec 20 intermittent)", async () => {
  // Krithika: sometimes "No lessons in the folder" although
  // Gajendra + Sudhamayee are in Drive. Cause: both are YouTube
  // lessons, so a transient marker-download failure (timeout /
  // 403) was swallowed and the folder read as lesson-free.
  const FOLDER = "https://drive.google.com/drive/folders/Abcdefghijklmnopqrstuv";
  async function run(rel, marker, presetInfo) {
    const els = {};
    const mkEl = () => ({ textContent: "", disabled: false, style: {},
      classList: { _s: new Set(["hidden"]),
        toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
        contains(c) { return this._s.has(c); } } });
    for (const id of ["connectDriveBtn","driveMsg","driveActions","lessonsScreen",
                      "connectBtn","changeFolderBtn","folderRetryBtn","driveRetryBtn",
                      "folderNameText","folderDetail","connectedPill"])
      els[id] = mkEl();
    els.lessonsScreen.classList._s.delete("hidden");
    const store = { i: presetInfo };
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [],
      DEFAULT_LESSON: { name: "Hare Rama", lines: [{ bundled: true }] },
      $: (id) => els[id] || null, refreshButtons() {}, setBackLabel() {},
      show() {}, stop() {}, teacherMode: false,
      renderLessons() { this.paintDriveHome(); } };
    const attempts = {};
    const sandbox = { window: { MeerlyStudent: M, MeerlyTeacherPractice: M,
        MeerlyFetchTimeout: async (url) => {
          const id = url.match(/files\/([^?]+)/)[1];
          attempts[id] = (attempts[id] || 0) + 1;
          return marker(id, attempts[id]); } },
      console, setTimeout, navigator: { onLine: true },
      localStorage: { get meerlyFolder() { return store.f; },
        set meerlyFolder(v) { store.f = v; },
        get meerlyFolderInfo() { return store.i; },
        set meerlyFolderInfo(v) { store.i = v; },
        removeItem() {} },
      document: { querySelector: () => null, addEventListener() {} } };
    vm.runInNewContext(read("js/shared/youtube.js"), sandbox);
    vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
    vm.runInNewContext(RULES + read(rel), sandbox);
    M.driveRetryDelays = [0, 0, 0];
    M.renderLessons = function () { this.paintDriveHome(); };
    const F = (id, name) =>
      ({ id, name, mimeType: "application/vnd.google-apps.folder" });
    const tree = { root: [F("g", "Gajendra"), F("s", "Sudhamayee")],
      g: [{ id: "g1", name: "lines.txt", mimeType: "text/plain" }],
      s: [{ id: "s1", name: "lines.txt", mimeType: "text/plain" }] };
    M.driveMeta = async () => ({ name: "Meerly Lessons" });
    M.driveList = async (id) => tree[id] || tree.root;
    M.minConnectMs = 0;
    const before = { state: M.driveState, name: M.driveFolderName };
    await M.connect(FOLDER, "lessonsScreen");
    return { M, els, before };
  }
  const ok = async () => ({ ok: true, text: async () => "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=abcdefghijk\n0:00.00-0:07.00\n" });
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    // flaky: first attempt per marker fails, retry recovers both
    let r = await run(rel, async (id, n) => {
      if (n === 1) throw new TypeError("timeout"); return ok(); });
    assert.equal(r.M.lessons.map(l => l.name).join(","),
      "Hare Rama,Gajendra,Sudhamayee", rel + " flaky retry recovers");
    assert.equal(r.M.driveMsg, "", rel + " flaky no message");
    // v49: home never downloads markers, so marker failure
    // cannot break home at all; it surfaces on lesson open.
    r = await run(rel, async () => { throw new TypeError("timeout"); });
    assert.equal(r.M.driveState, "connected", rel + " home unaffected");
    assert.equal(r.M.lessons.map(l => l.name).join(","),
      "Hare Rama,Gajendra,Sudhamayee", rel + " stubs listed");
    await assert.rejects(
      r.M.loadLesson(r.M.lessons.find(l => l.name === "Gajendra")),
      rel + " marker timeout rejects on open, named Retry there");
    // persistent 403 on open: rejects, home intact
    r = await run(rel, async () =>
      ({ ok: false, status: 403, text: async () => "" }));
    assert.equal(r.M.driveState, "connected", rel + " home intact on 403");
    await assert.rejects(
      r.M.loadLesson(r.M.lessons.find(l => l.name === "Sudhamayee")),
      rel + " marker 403 rejects on open");
    // one lesson loads, one marker fails: isolation on open
    r = await run(rel, async (id) => {
      if (id === "g1") throw new TypeError("timeout"); return ok(); });
    const sud = await r.M.loadLesson(
      r.M.lessons.find(l => l.name === "Sudhamayee"));
    assert.equal(sud.type, "youtube", rel + " good lesson opens");
    await assert.rejects(
      r.M.loadLesson(r.M.lessons.find(l => l.name === "Gajendra")),
      rel + " failed lesson isolated");
    // marker downloads but is malformed, no media: empty lesson
    r = await run(rel, async () => ({ ok: true, text: async () => "bad" }));
    const empty = await r.M.loadLesson(
      r.M.lessons.find(l => l.name === "Gajendra"));
    assert.equal(empty.lines.length, 0,
      rel + " malformed marker = plain empty lesson on open");
    // cached no-lessons state never paints as current truth
    r = await run(rel, ok, JSON.stringify(
      { name: "Meerly Lessons", count: 0, state: "no-lessons" }));
    assert.equal(r.before.state, "", rel + " stale state not restored");
    assert.equal(r.before.name, "Meerly Lessons", rel + " name restored");
    assert.equal(r.M.lessons.length, 3, rel + " fresh read wins");
  }
  // disconnect during connect cannot be undone by the stale read
  for (const rel of ["js/student/connect-settings.js",
                     "js/teacher-practice/navigation-settings.js"])
    assert.match(read(rel), /M\._connectGen=\(M\._connectGen\|\|0\)\+1/,
      rel + " disconnect cancels in-flight connect");
});

test("Retry visibly re-reads: Connecting held, disabled while connecting", async () => {
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const js = read(rel);
    assert.match(js, /retry\.disabled=!!M\.connecting/, rel);
    assert.match(js, /minConnectMs==null\?650:M\.minConnectMs/, rel + " indicator held");
    assert.match(js, /if\(M\.connecting&&M\._connectPromise\)return M\._connectPromise;/, rel + " no double connect, joins running one");
  }
});

test("new lesson auto-name: next unused Lesson N, editable, no duplicates", () => {
  const els = {};
  const mkEl = () => ({ value: "", hidden: true, disabled: false,
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {}, addEventListener() {}, focus() {}, select() {} });
  const M = { tLessons: [{ name: "Hare Rama" }, { name: "Lesson 1" },
                         { name: "lesson 3" }],
    $: (id) => els[id] || (els[id] = mkEl()) };
  const sandbox = { window: { MeerlyTeacher: M }, console,
    document: { createElement: () => mkEl() } };
  vm.runInNewContext(read("js/teacher/lessons.js"), sandbox);
  assert.equal(M.nextLessonName(), "Lesson 2", "fills the gap");
  M.tLessons.push({ name: "Lesson 2" });
  assert.equal(M.nextLessonName(), "Lesson 4", "skips used numbers");
  M.tLessons = [{ name: "Hare Rama" }];
  assert.equal(M.nextLessonName(), "Lesson 1");
  // opening New lesson pre-fills it (both types share the name field)
  M.$("newLessonRow").hidden = true; M.$("newLessonName").value = "";
  els.newLessonBtn.onclick();
  assert.equal(els.newLessonName.value, "Lesson 1", "pre-filled on open");
  assert.equal(els.createLessonBtn.disabled, false, "Create ready");
});

test("Create works: stale page missing Full button, Drive hang, all types", async () => {
  // Stale cached HTML without typeFullBtn must not kill Create wiring
  // (Krithika Dec 19: edited name, Create still dead), and Create must
  // open instantly even if Drive never answers.
  for (const type of ["lines", "youtube", "full"]) {
    const els = {};
    const mkEl = () => ({ value: "", hidden: true, disabled: true,
      classList: { toggle() {}, add() {}, remove() {} },
      setAttribute() {}, addEventListener() {}, focus() {}, select() {} });
    let opened = null;
    const M = { tLessons: [{ name: "Hare Rama" }], token: "tok", rootId: null,
      $: (id) => id === "typeFullBtn" ? null
        : (els[id] || (els[id] = mkEl())),
      saveLocal() {}, renderTeacherLessons() {},
      loadDriveLessons: () => new Promise(() => {}), // Drive hangs
      openTeacherLesson: (i) => { opened = "lines:" + i; },
      openYouTubeEditor: () => { opened = "youtube"; },
      openFullEditor: () => { opened = "full"; } };
    const sandbox = { window: { MeerlyTeacher: M }, console,
      document: { createElement: () => mkEl() } };
    vm.runInNewContext(read("js/teacher/lessons.js"), sandbox);
    els.newLessonBtn.onclick();
    assert.equal(els.newLessonName.value, "Lesson 1", type + " auto-name");
    assert.equal(els.createLessonBtn.disabled, false, type + " Create enabled");
    assert.equal(typeof els.createLessonBtn.onclick, "function",
      type + " Create wired despite missing Full button");
    M.newLessonType = type; M.paintLessonType();
    assert.equal(els.createLessonBtn.disabled, false, type + " still enabled");
    await Promise.race([els.createLessonBtn.onclick(),
      new Promise((_, rej) => setTimeout(() => rej(new Error("hung")), 500))]);
    assert.equal(M.tLessons[0].name, "Lesson 1", type + " lesson added");
    assert.ok(opened && opened.startsWith(type), type + " opened: " + opened);
  }
  // teacher scripts are versioned so phones never mix old/new files
  const html = read(TEACHER_HTML);
  for (const m of html.matchAll(/<script src="((?:js|assets)\/[^"?]+)"><\/script>/g))
    assert.fail("unversioned teacher script: " + m[1]);
});

test("teacher sign-in cache behaviour: valid / expired / 401 / sign-out", async () => {
  const els = {};
  const mkEl = () => ({ textContent: "", disabled: false,
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); } } });
  const store = {};
  const M = { CFG: { GOOGLE_CLIENT_ID: "cid" }, token: null, entered: false,
    $: (id) => els[id] || (els[id] = mkEl()),
    show(id) { M.shown = id; }, signinMsg(t) { M.msg = t; },
    loadLocal: async () => {}, renderTeacherLessons() {},
    loadDriveLessons: async () => {} };
  els.teacherView = mkEl();
  const sandbox = { window: { MeerlyTeacher: M }, console,
    localStorage: { getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = v; },
      removeItem: (k) => { delete store[k]; } },
    setTimeout: () => {}, fetch: async () => ({ status: 401, ok: false }) };
  vm.runInNewContext(read("js/teacher/sign-in-drive.js"), sandbox);
  // cache: expires_in is seconds -> ms expiry
  M.cacheToken({ access_token: "tok", expires_in: 3600 });
  const saved = JSON.parse(store.meerlyTeacherToken);
  assert.ok(saved.exp > Date.now() + 3500_000, "expiry ~1h in ms");
  assert.equal(M.cachedToken().token, "tok");
  assert.ok(!M.cachedToken().expired, "valid cache");
  // expired cache is recognised as expired, not valid
  store.meerlyTeacherToken = JSON.stringify({ token: "old", exp: Date.now() - 1000 });
  assert.equal(M.cachedToken().expired, true);
  // silent refresh failure says expired, not silence
  sandbox.google = sandbox.window.google =
    { accounts: { oauth2: { initTokenClient: (cfg) => ({
      requestAccessToken: () => cfg.error_callback() }) } } };
  M.requestToken(true);
  assert.equal(M.msg, "Sign-in expired. Sign in again.");
  // 401 clears cache and shows sign-in (teacher view visible)
  M.cacheToken({ access_token: "tok2", expires_in: 3600 });
  await assert.rejects(M.api("files"), /drive/);
  assert.equal(store.meerlyTeacherToken, undefined, "401 clears cache");
  assert.equal(M.token, null);
  assert.equal(M.shown, "tSigninScreen");
  // sign out clears cache
  M.cacheToken({ access_token: "tok3", expires_in: 3600 });
  els.signOutBtn.onclick();
  assert.equal(store.meerlyTeacherToken, undefined, "sign out clears cache");
  // background 401 while in student view does not yank the screen
  els.teacherView.classList.add("hidden"); M.shown = null;
  M.cacheToken({ access_token: "tok4", expires_in: 3600 });
  await assert.rejects(M.api("files"), /drive/);
  assert.equal(M.shown, null, "student view not yanked");
});

test("full-song lines.txt: hundredths times only, legacy tenths read", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
  const FS = sandbox.window.MeerlyFullSong;
  const text = FS.serialize({ fullName: "000 - full.m4a", lines: [
    { fsStart: 3.24, fsEnd: 42.5, caption: "hare rama" },
    { fsStart: 44, fsEnd: 80.2, caption: "" }] });
  assert.match(text, /^Meerly full-song lesson\n000 - full\.m4a\n0:03\.24-0:42\.50\n0:44\.00-1:20\.20\n$/,
    "header, source name, hundredths times only — no caption words");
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
  assert.ok(FS.isLegacyLinesFile({ name: "000 - lines.txt" }));
  assert.ok(!FS.isLinesFile({ name: "000 - lines.txt" }));
  assert.ok(!FS.isFullFile({ name: "001.wav" }));
});

test("full-song split: pauses, every N, merge, split again, tight ends", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
  const FS = sandbox.window.MeerlyFullSong;
  // every 45s of 130s
  let lines = FS.splitEvery(130, 45);
  assert.equal(lines.map(l => l.fsStart).join(","), "0,45,90");
  assert.equal(lines[2].fsEnd, 130);
  // pauses: loud, 3s quiet, loud, 0.5s breath (ignored), loud
  const levels = [];
  const push = (v, secs) => { for (let i = 0; i < secs * 10; i++) levels.push(v); };
  push(0.5, 10); push(0.001, 3); push(0.5, 10); push(0.001, 0.5); push(0.5, 10);
  lines = FS.splitPauses(levels, 0.1, 33.5, 2);
  assert.equal(lines.length, 2, "only the >=2s pause cuts");
  assert.ok(lines[0].fsEnd < 10.3 && lines[1].fsStart > 12.7,
    "tight trim: pause is a gap between lines, no silence at ends");
  assert.equal(FS.splitPauses(levels, 0.1, 33.5, 4).length, 1,
    "adjustable: 4s minimum finds no cut");
  // merge + split again
  lines = FS.mergeWithPrevious(lines, 1);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].fsEnd, 33.5);
  lines = FS.splitLine(lines, 0, 10);
  assert.equal(lines.map(l => l.fsEnd).join(","), "10,33.5");
  lines = FS.splitLine(lines, 0, null);
  assert.equal(lines.length, 3, "split at midpoint when no playhead");
  // segment helpers: trim fractions inside the segment
  const line = { fsStart: 40, fsEnd: 80, start: 0.25, end: 0.75 };
  assert.equal(FS.segStart(line), 50);
  assert.equal(FS.segEnd(line), 70);
  assert.equal(FS.segFrac(line, 60), 0.5);
});

test("full-song student read: markers + full file, no clips, guard holds", async () => {
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [] };
    const sandbox = { window: { MeerlyStudent: M, MeerlyTeacherPractice: M },
      console, localStorage: {}, navigator: { onLine: true },
      document: { querySelector: () => null },
      fetch: async () => ({ ok: true,
        text: async () => "Meerly full-song lesson\n0:00.0-0:30.0 first\n0:32.0-1:00.0 second\n" }) };
    vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
    vm.runInNewContext(RULES + read(rel), sandbox);
    const lesson = await M.lessonFromFiles("Lesson 1", [
      { id: "full1", name: "000 - full.m4a", mimeType: "audio/mp4", size: 999 },
      { id: "lines1", name: "lines.txt", mimeType: "text/plain" }]);
    assert.equal(lesson.type, "full", rel);
    assert.equal(lesson.lines.length, 2, rel);
    assert.equal(lesson.lines[0].fsEnd, 30, rel);
    assert.match(lesson.lines[0].src, /full1\?alt=media/, rel + " plays from full");
    assert.equal(lesson.lines[0].id, "full1", rel + " Drive id keeps it in student view");
    assert.equal(M.studentLessons([lesson]).length, 1, rel);
    // a lone full file without markers is not a line
    const bare = await M.lessonFromFiles("Lesson 2", [
      { id: "full2", name: "000 - full.m4a", mimeType: "audio/mp4" }]);
    assert.equal(bare.lines.length, 0, rel + " no clip lines");
  }
  // student bundle: shared markers ok, teacher editor code absent
  for (const rel of studentFiles)
    assert.doesNotMatch(read(rel), /fsUploadBtn|openFullEditor|saveFullToDrive/,
      `${rel} must not contain teacher full-song editor code`);
});

test("full-song teacher: type, editor controls, save anytime, local persist", () => {
  const html = read(TEACHER_HTML);
  for (const id of ["typeFullBtn","tFullScreen","tFullBack","fsUploadBtn",
                    "fsRecordBtn","fsFile","fsWave","fsPlayBtn","fsSpeed",
                    "fsPauseSel","fsEverySel","fsLines","fsSaveBtn",
                    "fsDeleteBtn","fsAudio"])
    assert.ok(html.includes(`id="${id}"`), `editor missing ${id}`);
  assert.match(html, /Pauses ≥2s/);
  assert.match(html, /Every 45s/);
  assert.match(html, /Voice Memos: Save to Files first, then Upload\./);
  assert.match(html, /accept="audio\/\*,\.m4a/);
  // split controls one row
  const row = html.split('id="fsSplitRow"')[1].split("</div>")[0];
  assert.match(row, /fsPauseSel[\s\S]*fsEverySel/, "one-row split choice");
  const editor = read("js/teacher/full-song.js");
  assert.match(editor, /splitPauses\(levels, 0\.1, dur, minPause\)/);
  assert.match(editor, /splitEvery\(dur, every\)/);
  assert.match(editor, /splitByCaptions\(levels, 0\.1, dur, caps\.length\)/,
    "caption count is the split target");
  assert.match(editor, /fs-cut-mark/, "boundaries shown");
  assert.doesNotMatch(editor, /fs-cut"|setPointerCapture/,
    "no drag cut handles / manual nudging");
  assert.match(editor, /mergeWithPrevious/);
  assert.match(editor, /▶ Hear line/);
  assert.match(editor, /"000 - full" \+ \(l\.fullExt/);
  assert.match(editor, /"lines\.txt", FS\.serialize\(l\)/,
    "Push writes lines.txt");
  assert.match(editor, /queueTrashAfterPush\(l, l\.legacyLinesFileId\)/,
    "legacy manifest trashed after the new write");
  // visible moving playhead + current-line highlight in editor
  assert.match(read("css/teacher.css"), /\.fs-wave \.playhead\{opacity:1/,
    "editor playhead must not inherit opacity:0");
  assert.match(editor, /requestAnimationFrame\(loop\)/, "rAF sweep, not timeupdate only");
  assert.match(editor, /playing-now/, "current line highlighted");
  assert.match(editor, /addEventListener\("play", startRaf\)/);
  assert.match(editor, /local only, even signed in/);
  // visible moving playhead + current-line highlight in editor
  assert.match(read("css/teacher.css"), /\.fs-wave \.playhead\{opacity:1/,
    "editor playhead must not inherit opacity:0");
  assert.match(editor, /requestAnimationFrame\(loop\)/, "rAF sweep, not timeupdate only");
  assert.match(editor, /playing-now/, "current line highlighted");
  assert.match(editor, /addEventListener\("play", startRaf\)/);
  const lessons = read("js/teacher/lessons.js");
  assert.match(lessons, /type:"full",lines:\[\]/);
  assert.match(lessons, /openFullEditor\(lesson\)/);
  assert.match(lessons, /nextLessonName/, "auto Lesson N");
  const save = read("js/teacher/save-upload.js");
  assert.match(save, /l\.type==="full"[\s\S]*fullDirty/);
  assert.match(save, /saveFullToDrive\(l\)/);
  const local = read("js/teacher/local-store.js");
  assert.match(local, /fullBlob:.*l\.fullBlob/);
  assert.match(local, /fsStart:x\.fsStart,fsEnd:x\.fsEnd/);
  assert.match(read("js/teacher/sign-in-drive.js"), /isFullFile/);
  assert.match(read("js/teacher/lesson-edit.js"), /type==="full"[\s\S]*openFullEditor/);
  // practice playback is segment-aware on both pages
  for (const rel of ["js/student/playback.js",
                     "js/teacher-practice/playback.js"]) {
    assert.match(read(rel), /isSegment\(line\)/, rel);
    assert.match(read(rel), /segEnd\(line\)/, rel);
  }
});

test("local-first: Save never writes Drive; Push syncs pending changes", async () => {
  // Save handlers (all types + create/delete/reorder) contain no Drive write
  const save = read("js/teacher/save-upload.js");
  const saveBtn = save.split('M.$("saveBtn").onclick')[1];
  assert.doesNotMatch(saveBtn, /uploadLine|uploadFile|M\.api\(|fetch\(/,
    "record Save is local only, even signed in");
  assert.match(saveBtn, /pendingDeletes/, "replaced line delete waits for Push");
  for (const [rel, marker] of [
    ["js/teacher/youtube-lesson.js", 'M.$("ytSaveBtn").onclick'],
    ["js/teacher/full-song.js", 'M.$("fsSaveBtn").onclick']]) {
    const handler = read(rel).split(marker)[1];
    assert.doesNotMatch(handler, /saveYouTubeToDrive|saveFullToDrive|fetch\(/,
      rel + " Save lesson is local only");
    assert.match(handler, /markUnsynced/, rel + " save marks orange");
  }
  const lessons = read("js/teacher/lessons.js");
  assert.doesNotMatch(lessons.split("M.createLesson")[1].split("M.paintCreate")[0],
    /createFolder|loadDriveLessons/, "create lesson makes no Drive folder");
  assert.doesNotMatch(lessons.split("M.deleteLesson=async")[1].split("M.nextLessonName")[0],
    /M\.api\(/, "delete lesson is local until Push");
  assert.match(lessons, /pendingLessonDeletes/, "lesson delete tombstone");
  assert.match(lessons, /Push to Drive/);
  const edit = read("js/teacher/lesson-edit.js");
  assert.doesNotMatch(edit.split("__teacherDeleteLine")[1].split("recordNextBtn")[0],
    /M\.api\(|saveYouTubeToDrive|saveFullToDrive/,
    "delete line is local until Push");
  assert.match(edit, /__teacherReorder[\s\S]*markUnsynced/,
    "reorder marks unsynced");
  assert.match(read("js/teacher/sign-in-drive.js"),
    /unsynced local lessons win/, "Drive reload keeps local edits");
  assert.match(read(TEACHER_HTML), /id="saveOrderBtn"[^>]*>Push to Drive</);

  // Behavioural: state + push with stubbed Drive
  const els = {};
  const s = {
    Audio: class {}, console,
    document: { getElementById: (id) => (els[id] ||= {}) },
    window: { MEERLY_BUNDLED: { name: "Hare Rama", lines: [] },
              MEERLY_CONFIG: {},
              MeerlyCaptionText: (l) => l.caption || "",
              MeerlyCaptions: {
                serialize: (c) => c.join("\n") + "\n",
                hasDevanagari: () => false,
                ofLessonDevanagari: () => [],
                ofLesson: (l) => l.lines.map((x) => x.caption || "")
                  .concat(l.extraCaptions || []) } },
    URL, Blob, FormData,
    fetch: async () => ({ ok: true,
      json: async () => ({ id: "drive-line-1", size: 10 }) }),
  };
  s.window.window = s.window;
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  M.$ = (id) => (els[id] ||= {});
  M.token = "signed-in";
  M.tLessons = []; M.rootId = "root";
  M.saveLocal = async () => true;
  M.createFolder = async () => ({ id: "folder-1" });
  const apiCalls = [];
  M.api = async (path, opts) => { apiCalls.push([path, opts && opts.method, opts && opts.body]); return {}; };
  vm.runInNewContext(save, s);

  const lesson = { name: "Lesson 1", unsynced: true,
    pendingDeletes: ["old-line"],
    lines: [{ caption: "a", blob: new Blob(["x"]), size: 1, unsynced: true }] };
  assert.equal(M.lessonState(lesson), "phone", "orange until pushed");
  assert.equal(M.lineState(lesson.lines[0]), "phone");
  assert.equal(M.lessonNeedsDrive(lesson), true);
  await M.pushLessonToDrive(lesson);
  assert.deepEqual(apiCalls,
    [["files/old-line", "PATCH", JSON.stringify({ trashed: true })]],
    "pending delete trashes (never permanent) on Push");
  assert.doesNotMatch(save + read("js/teacher/full-song.js"),
    /method:\s*"DELETE"/, "no permanent Drive DELETE anywhere");
  assert.equal(lesson.lines[0].id, "drive-line-1", "push uploads line");
  assert.equal(lesson.unsynced, false);
  assert.equal(M.lessonState(lesson), "drive", "check after push");
  assert.equal(M.lessonNeedsDrive(lesson), false);
  // edit after push goes orange again
  M.markUnsynced(lesson);
  assert.equal(M.lessonState(lesson), "phone", "edit after push unsynced");
  assert.equal(M.lessonNeedsDrive(lesson), true);
  // persisted flags
  const local = read("js/teacher/local-store.js");
  assert.match(local, /unsynced:!!l\.unsynced,nameConflict:!!l\.nameConflict/);
  assert.match(local, /meerlyPendingLessonDeletes/);
});

test("rename lesson: local-first, orange until Push renames Drive folder", async () => {
  const lessons = read("js/teacher/lessons.js");
  assert.match(lessons, /lesson-rename-btn/, "quiet pencil in the row");
  assert.match(lessons, /aria-label","Rename "/);
  const renameFn = lessons.split("M.renameLesson=async")[1].split("M.deleteLesson")[0];
  assert.doesNotMatch(renameFn, /M\.api\(|fetch\(|createFolder/,
    "rename makes no Drive write, even signed in");
  assert.match(renameFn, /Name can't be empty/);
  assert.match(renameFn, /already exists/, "duplicate handled plainly");
  assert.match(lessons, /canRename[\s\S]*MEERLY_BUNDLED/,
    "built-in Hare Rama stays locked");
  assert.match(read("js/teacher/local-store.js"), /driveName:l\.driveName/,
    "driveName persists across reload");
  assert.match(read("js/teacher/sign-in-drive.js"),
    /driveName:folders\[i\]\.name/, "Drive load knows folder name");

  const els = {};
  const s = {
    Audio: class {}, console,
    document: { getElementById: (id) => (els[id] ||= {}) },
    window: { MEERLY_BUNDLED: { name: "Hare Rama", lines: [] },
              MEERLY_CONFIG: {},
              MeerlyCaptionText: (l) => l.caption || "",
              MeerlyCaptions: {
                serialize: (c) => c.join("\n") + "\n",
                hasDevanagari: () => false,
                ofLessonDevanagari: () => [],
                ofLesson: (l) => l.lines.map((x) => x.caption || "")
                  .concat(l.extraCaptions || []) } },
    URL, Blob, FormData,
    fetch: async () => ({ ok: true, json: async () => ({}) }),
  };
  s.window.window = s.window;
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  M.$ = (id) => (els[id] ||= {});
  M.token = "signed-in"; M.rootId = "root";
  M.saveLocal = async () => true;
  const apiCalls = [];
  M.api = async (path, opts) => {
    apiCalls.push([path, opts && opts.method,
      opts && opts.body ? JSON.parse(opts.body).name : null]);
    return {};
  };
  const chunk = lessons.split("M.lessonNameTaken=")[1]
    .split("/* Delete a whole lesson")[0];
  vm.runInNewContext("(function(M){M.lessonNameTaken=" + chunk +
    "})(window.MeerlyTeacher)", s);
  vm.runInNewContext(read("js/teacher/save-upload.js"), s);

  const bundled = { name: "Hare Rama", bundled: true, lines: [] };
  const lesson = { name: "Lesson 1", driveName: "Lesson 1", id: "folder-1",
    type: "youtube", youtubeId: "abc", linesFileId: "lines-1",
    captionsFileId: "caps-1",
    lines: [{ caption: "a", ytDrive: true }] };
  const other = { name: "Lesson 2", lines: [] };
  M.tLessons = [bundled, lesson, other];
  assert.equal(M.canRename(bundled), false, "built-in locked");
  assert.equal(M.canRename(lesson), true, "youtube lesson renamable");
  assert.equal((await M.renameLesson(lesson, "  ")).ok, false, "empty rejected");
  assert.equal((await M.renameLesson(lesson, "lesson 2")).ok, false,
    "duplicate rejected");
  assert.equal(lesson.name, "Lesson 1", "rejected rename changes nothing");
  assert.equal(M.lessonState(lesson), "drive");
  const r = await M.renameLesson(lesson, "  Vishnu Sahasranamam  ");
  assert.equal(r.ok, true);
  assert.equal(lesson.name, "Vishnu Sahasranamam", "trimmed, shows at once");
  assert.equal(M.lessonState(lesson), "phone", "orange until pushed");
  assert.equal(M.lessonNeedsDrive(lesson), true, "Push offered");
  assert.deepEqual(apiCalls, [], "no Drive write on rename");
  M.saveYouTubeToDrive = async () => {};
  await M.pushLessonToDrive(lesson);
  assert.deepEqual(apiCalls,
    [["files/folder-1", "PATCH", "Vishnu Sahasranamam"]],
    "Push renames the Drive folder");
  assert.equal(lesson.driveName, "Vishnu Sahasranamam");
  assert.equal(M.lessonState(lesson), "drive", "check after push");
  assert.equal(M.lessonNeedsDrive(lesson), false);
});

test("youtube setup auto-split: lines, last partial, captions kept, confirm, lands in Review", () => {
  const s = { console };
  s.window = s;
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  const YT = s.window.MeerlyYouTube;
  const lines = YT.splitEvery(150, 60, ["one", "two"]);
  assert.equal(JSON.stringify(lines.map((l) => [l.ytStart, l.ytEnd, l.caption])),
    JSON.stringify([[0, 60, "one"], [60, 120, "two"], [120, 150, ""]]),
    "0:00-1:00, 1:00-2:00, last partial; captions by line number");
  assert.equal(JSON.stringify(YT.splitEvery(45, 60).map((l) => [l.ytStart, l.ytEnd])),
    "[[0,45]]", "short video is one line");
  assert.equal(YT.splitEvery(0, 60).length, 0, "no duration, no lines");
  assert.equal(YT.splitEvery(200, 30).length, 7, "adjustable interval");

  const html = read(TEACHER_HTML);
  assert.match(html, /id="ytEverySel"[\s\S]*?<option value="60" selected>Every 1 min<\/option>/,
    "default Every 1 min");
  assert.match(html, /id="ytStartBtn"[^>]*disabled>Start splitting</);
  assert.ok(html.indexOf('id="ytEverySel"') > html.indexOf('id="ytSetup"') &&
            html.indexOf('id="ytEverySel"') < html.indexOf('id="ytSplitPhase"'),
    "split-every lives in Setup only");
  assert.match(html, /id="ytSplitConfirm" hidden>[\s\S]*?Replace the lines\?[\s\S]*?>Replace<[\s\S]*?>Keep</,
    "inline Keep/Replace confirm");
  const editor = read("js/teacher/youtube-lesson.js");
  assert.match(editor, /player\.getDuration\(\)/, "duration from player");
  assert.match(editor, /method === "every" && !dur/,
    "auto-split disabled until duration known");
  assert.match(editor, /Waiting for the video length[\s\S]*Load a video first/,
    "plain reason while disabled");
  assert.match(editor, /if \(lesson\.lines\.length\) M\.\$\("ytSplitConfirm"\)\.hidden = false/,
    "existing lines ask before replacing");
  assert.match(editor, /YT\.splitEvery\(dur, \+M\.\$\("ytEverySel"\)\.value \|\| 60, keep, skipIntro\(\)\)/);
  assert.match(editor, /setPhase\("review"\); \/\* auto-split lands in Review/,
    "auto-split lands in Review (the preview)");
  assert.equal(JSON.stringify(YT.splitEvery(150, 60, [], 30).map((l) => [l.ytStart, l.ytEnd])),
    JSON.stringify([[30, 90], [90, 150]]), "skip intro offsets auto-split");
  const save = editor.split('M.$("ytSaveBtn").onclick')[1];
  assert.doesNotMatch(save, /saveYouTubeToDrive|fetch\(/,
    "split lines save local-first like marked lines");
});

test("youtube split redesign: pill on player, replay refines, review fix tools", () => {
  const s = { console };
  s.window = s;
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  const YT = s.window.MeerlyYouTube;
  // first pass: back-to-back lines from skip intro
  let lines = [];
  let r = YT.insertCut(lines, 42, 300, 0); lines = r.lines;
  r = YT.insertCut(lines, 80, 300, 0); lines = r.lines;
  r = YT.insertCut(lines, 125, 300, 0); lines = r.lines;
  assert.equal(JSON.stringify(lines.map((l) => [l.ytStart, l.ytEnd])),
    JSON.stringify([[0, 42], [42, 80], [80, 125]]), "listening taps make lines");
  // replay refines: cut inside Line 2 inserts + renumbers, caption first part
  lines[1].caption = "second line";
  r = YT.insertCut(lines, 60, 300, 0);
  assert.equal(r.ok, true);
  assert.equal(JSON.stringify(r.lines.map((l) => [l.ytStart, l.ytEnd, l.caption])),
    JSON.stringify([[0, 42, ""], [42, 60, "second line"], [60, 80, ""], [80, 125, ""]]),
    "replay cut merges in, caption stays with first part");
  lines = r.lines;
  // near an existing cut: ignored, no duplicate
  assert.equal(YT.insertCut(lines, 60.6, 300, 0).ok, false, "within 1s ignored");
  assert.match(YT.insertCut(lines, 60.6, 300, 0).message, /Already a split/);
  assert.equal(YT.insertCut([], 0.2, 300, 0).ok, false, "first tap too early");
  r = YT.insertCut([], 90, 300, 30);
  assert.deepEqual([r.lines[0].ytStart, r.lines[0].ytEnd], [30, 90], "skip intro honoured");
  // delete middle line: gap preserved + marker round-trip with gap
  const gapped = lines.filter((_, i) => i !== 1);
  const parsed = YT.parseMarkers(YT.serialize(
    { youtubeId: "dQw4w9WgXcQ", lines: gapped }));
  assert.equal(JSON.stringify(parsed.lines.map((l) => [l.ytStart, l.ytEnd])),
    JSON.stringify([[0, 42], [60, 80], [80, 125]]), "gap round-trips markers");
  // extend +-2/+-10: boundary moves, contiguous neighbour follows, clamps
  let ex = YT.extendLine(lines, 0, 10, 300);
  assert.deepEqual([ex[0].ytEnd, ex[1].ytStart], [52, 52], "extend +10 grows/shrinks neighbour");
  ex = YT.extendLine(lines, 0, -2, 300);
  assert.deepEqual([ex[0].ytEnd, ex[1].ytStart], [40, 40], "extend -2");
  ex = YT.extendLine(lines, 1, 999, 300);
  assert.equal(ex[1].ytEnd, 79.5, "clamped before neighbour end");
  ex = YT.extendLine(lines, 3, 10, 130);
  assert.equal(ex[3].ytEnd, 130, "clamped to video end");
  ex = YT.extendLine(gapped, 0, 10, 300);
  assert.deepEqual([ex[0].ytEnd, ex[1].ytStart], [52, 60], "extend into a gap leaves neighbour");
  // merge up/down joins captions with a space
  let mg = YT.mergeLines(lines, 1, 1);
  assert.deepEqual([mg[1].ytStart, mg[1].ytEnd, mg[1].caption], [42, 80, "second line"]);
  lines[2].caption = "third";
  mg = YT.mergeLines(lines, 2, -1);
  assert.deepEqual([mg[1].ytStart, mg[1].ytEnd, mg[1].caption],
    [42, 80, "second line third"], "merge up joins captions");
  assert.equal(YT.mergeLines(lines, 0, -1).length, lines.length, "merge up at top is a no-op");

  const html = read(TEACHER_HTML);
  assert.match(html, /class="yt-split-pill hidden" id="ytSplitPillBtn"[^>]*disabled>✂ Split</,
    "small Split pill, disabled until ready");
  assert.ok(html.indexOf("ytSplitPillBtn") > html.indexOf('id="ytEditBox"') &&
            html.indexOf("ytSplitPillBtn") < html.indexOf('id="ytSetup"'),
    "pill sits on the player itself");
  assert.doesNotMatch(html, /Split here|Mark start|Mark end/, "old controls gone");
  const css = read("css/teacher.css");
  assert.match(css, /\.yt-split-pill\{position:absolute;top:8px;right:8px/,
    "pill top-right on player, clear of native bottom controls");
  assert.match(css, /\.yt-line-delete\{[^}]*font-size:12px[^}]*padding:12px 10px/,
    "small delete icon, finger-sized tap padding");
  const editor = read("js/teacher/youtube-lesson.js");
  assert.doesNotMatch(editor.split("ytSplitPillBtn")[1].split("ytUndoSplitBtn")[0],
    /pauseVideo|seekTo|stopVideo/, "split tap never pauses or seeks");
  assert.match(editor, /splitStack\.push\(before\)/, "undo split snapshot");
  assert.match(editor, /data-ext="-10"[\s\S]*data-ext="-2"[\s\S]*data-ext="2"[\s\S]*data-ext="10"/,
    "extend both 2s and 10s steps");
  assert.match(editor, /Merge ↑[\s\S]*Merge ↓/, "merge up and down");
  assert.match(editor, /class="yt-line-delete" data-act="delete"/,
    "small delete next to each review line");
  assert.match(editor, /showUndo\("Deleted Line "/, "immediate delete with Undo");
  assert.match(editor, /ytSplitAgainBtn[\s\S]*setPhase\("split"\)/, "Split again replays/refines");
  assert.doesNotMatch(read("index.html"), /ytSplitPillBtn|ytSetup|ytReview/,
    "standalone student has no editor code");
});

test("drive reading tolerant: messy folders, bad markers, one broken lesson", async () => {
  const F = (id, name) => ({ id, name, mimeType: "application/vnd.google-apps.folder" });
  const A = (id, name, mimeType = "audio/wav") => ({ id, name, mimeType });
  const tree = {
    root: [F("good", "Good"), F("bad", "Bad markers"), F("full", "Full only"),
           F("broken", "Broken"), F("empty", "Empty"),
           { id: "x", name: "cat.jpg", mimeType: "image/jpeg" }, null, {}],
    good: [A("a2", "002 - second.wav"), A("a1", "001 - first.wav"),
           A("a3", "unnumbered take.m4a", ""), { id: "n", name: "notes.txt", mimeType: "text/plain" }],
    bad: [{ id: "yt", name: "lines.txt", mimeType: "text/plain" },
          A("b1", "001 - still here.wav")],
    full: [A("f1", "000 - full.m4a", "audio/mp4"),
           { id: "fl", name: "lines.txt", mimeType: "text/plain" },
           A("f2", "001 - extra.wav")],
    empty: [],
  };
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [], $: () => null };
    const sandbox = { console, setTimeout, navigator: { onLine: true },
      localStorage: {}, document: { querySelector: () => null,
        addEventListener() {} },
      fetch: async (u) => ({ ok: true, text: async () =>
        String(u).includes("/yt?") ? "not a youtube lesson\n1:00-0:30 backwards\n"
                                   : "garbage\nno markers here\n" }) };
    sandbox.window = { MeerlyStudent: M, MeerlyTeacherPractice: M,
      addEventListener() {} };
    vm.runInNewContext(read("js/shared/youtube.js"), sandbox);
    vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
    vm.runInNewContext(RULES + read(rel), sandbox);
    M.driveList = async (id) => {
      if (id === "broken") { const e = new Error("folder"); e.status = 403; throw e; }
      return tree[id] || [];
    };
    const stubs = tree.root.filter(f => f && f.id &&
      /folder/.test(f.mimeType || "")).map(f => M.lessonStub(f));
    const settled = await Promise.all(stubs.map(async (l) => {
      try { return await M.loadLesson(l); } catch (e) { return null; } }));
    const found = settled.filter(l => l && l.lines.length);
    const state = { failed: settled.some(l => !l) };
    const byName = Object.fromEntries(found.map((l) => [l.name, l]));
    assert.equal(JSON.stringify(Object.keys(byName).sort()),
      JSON.stringify(["Bad markers", "Full only", "Good"]), rel + ": valid lessons shown");
    assert.equal(JSON.stringify(byName.Good.lines.map((l) => l.caption)),
      JSON.stringify(["first", "second", "unnumbered take"]), rel + ": numbered then unnumbered");
    assert.equal(JSON.stringify(byName["Bad markers"].lines.map((l) => l.caption)),
      JSON.stringify(["still here"]), rel + ": bad youtube markers fall back to media");
    assert.equal(JSON.stringify(byName["Full only"].lines.map((l) => l.caption)),
      JSON.stringify([""]), rel + ": bad lines.txt falls back to media, caption blank canonical");
    assert.equal(state.failed, true, rel + ": broken folder noted, others kept");
  }
  // marker parsers skip malformed lines, sort the rest
  const s2 = { console }; s2.window = s2;
  vm.runInNewContext(read("js/shared/youtube.js"), s2);
  const yt = s2.window.MeerlyYouTube.parseMarkers(
    "https://www.youtube.com/watch?v=abcdefghijk\n1:00-2:00 two\njunk\n0:00-1:00 one\n2:00-2:00 zero\n");
  assert.equal(JSON.stringify(yt.lines.map((l) => l.caption)), JSON.stringify(["two", "one"]),
    "file order is lesson order (reorder round-trips), never re-sorted");
  // teacher load: missing mimeType + one unreadable folder break nothing
  const lessons = read("js/teacher/sign-in-drive.js");
  assert.match(lessons, /one unreadable lesson must not break the others/);
  assert.match(lessons, /\/folder\/\.test\(f\.mimeType\|\|""\)/);
});

test("connect never hangs: real root shape + hanging marker -> Retry", async () => {
  // Exact Dec 21 Drive shape: assignment.txt at root, Prahlada
  // with full + old/new manifests + both captions + line wavs.
  const F = (id, name) => ({ id, name,
    mimeType: "application/vnd.google-apps.folder" });
  const A = (id, name, mimeType = "audio/wav") => ({ id, name, mimeType });
  const T = (id, name) => ({ id, name, mimeType: "text/plain" });
  const prahlada = [A("full", "000 - full.m4a", "audio/mp4"),
    T("lines", "lines.txt"),
    T("caps", "captions.txt"), T("capsd", "captions-devanagari.txt")];
  for (let i = 1; i <= 20; i++)
    prahlada.push(A("w" + i, String(i).padStart(3, "0") + ".wav"));
  const tree = {
    root: [T("asg", "assignment.txt"), F("dhy", "Dhyana Slokam"),
      F("gaj", "Gajendra"), F("kun", "Kunti Stuti"),
      F("pra", "Prahlada"), F("sud", "Sudhamayee")],
    dhy: [A("d1", "001.wav"), A("d2", "002.wav")],
    gaj: [T("g1", "lines.txt"), T("g2", "captions.txt")],
    kun: [A("k1", "000 - full.m4a", "audio/mp4"),
          T("k2", "lines.txt"), T("k3", "captions.txt")],
    pra: prahlada,
    sud: [T("s1", "lines.txt"), T("s2", "captions.txt")],
  };
  const bodies = {
    asg: "Prahlada\n1-10\n",
    lines: "Meerly full-song lesson\n000 - full.m4a\n" +
      Array.from({ length: 20 }, (_, i) =>
        "0:" + String(i * 6).padStart(2, "0") + ".00-0:" +
        String(i * 6 + 5).padStart(2, "0") + ".00").join("\n") + "\n",
    caps: Array.from({ length: 20 }, (_, i) => "Caption " + (i + 1)).join("\n"),
    capsd: Array.from({ length: 20 }, (_, i) => "पंक्ति " + (i + 1)).join("\n"),
    g1: "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=Z4UYMQNWFZc\n0:15.00-0:29.00\n", g2: "\n",
    k2: "Meerly full-song lesson\n000 - full.m4a\n0:00.00-0:10.00\n0:10.00-0:20.00\n", k3: "\n\n",
    s1: "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=SoeO0lfM2sk\n0:07.00-0:14.00\n", s2: "\n",
  };
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [], $: () => null };
    const sandbox = { console, setTimeout, clearTimeout,
      location: { hash: "", pathname: "/", search: "" },
      history: { replaceState() {} },
      navigator: { onLine: true }, localStorage: {},
      document: { querySelector: () => null,
        querySelectorAll: () => [], addEventListener() {} },
      fetch: async (u) => {
        const id = String(u).match(/files\/([^?]+)/)[1];
        return { ok: true, text: async () => bodies[id] || "" };
      } };
    sandbox.window = sandbox;
    sandbox.MeerlyStudent = M; sandbox.MeerlyTeacherPractice = M;
    sandbox.addEventListener = () => {};
    vm.runInNewContext(read("js/shared/helpers.js"), sandbox);
    vm.runInNewContext(read("js/shared/youtube.js"), sandbox);
    vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
    vm.runInNewContext(RULES + read(rel), sandbox);
    M.driveList = async (id) => tree[id] || [];
    const stubs = tree.root.filter(f => /folder/.test(f.mimeType))
      .map(f => M.lessonStub(f));
    assert.equal(stubs.length, 5,
      rel + ": five stubs from root list, assignment.txt not a lesson");
    assert.ok(stubs.every(l => !l.loaded && !l.lines.length),
      rel + ": nothing downloaded at home");
    const found = [];
    for (const stub of stubs) found.push(await M.loadLesson(stub));
    const state = { failed: false };
    assert.equal(JSON.stringify(found.map((l) => [l.name, l.lines.length])),
      JSON.stringify([["Dhyana Slokam", 2], ["Gajendra", 1],
        ["Kunti Stuti", 2], ["Prahlada", 20], ["Sudhamayee", 1]]),
      rel + ": real root shape collects, assignment.txt not a lesson");
    assert.equal(state.failed, false, rel + ": no failure on real shape");
    const pra = found.find(l => l.name === "Prahlada");
    assert.equal(pra.lines[0].caption, "Caption 1",
      rel + ": Prahlada English captions attached");
    assert.equal(pra.lines[0].captionDevanagari, "पंक्ति 1",
      rel + ": Prahlada Devanagari captions attached");
    assert.equal(pra.lines[0].segment, false,
      rel + ": line wav plays itself, not a full-song segment");
    assert.match(pra.lines[0].src, /files\/w1\?alt=media/,
      rel + ": line 1 src is 001.wav, not the full m4a");
    assert.equal(found.find(l => l.name === "Kunti Stuti").lines[0].segment,
      true, rel + ": canonical Kunti segments of full audio");
    assert.equal(found.find(l => l.name === "Gajendra").type, "youtube",
      rel + ": canonical Gajendra lines.txt");
    assert.equal(found.find(l => l.name === "Sudhamayee").type, "youtube",
      rel + ": canonical Sudhamayee lines.txt");
  }
  // Hanging marker body: FetchTimeout deadline covers r.text(),
  // and connect's overall deadline ends Connecting with Retry.
  const helpers = read("js/shared/helpers.js");
  assert.ok(!/clearTimeout\(t\)/.test(helpers),
    "fetch deadline stays armed through the body read");
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const src = read(rel);
    assert.match(src, /connectDeadlineMs==null\?25000/,
      rel + ": overall connect deadline");
    assert.doesNotMatch(src, /collectLessons|driveMeta/,
      rel + ": home reads root only, no traversal/meta");
  }
  // Behavioural: a driveList that never resolves still ends
  // Connecting within the deadline, with Retry state.
  const els = {};
  const mkEl = () => ({ textContent: "", disabled: false, style: {},
    classList: { _s: new Set(["hidden"]),
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); } } });
  for (const id of ["connectDriveBtn","driveMsg","driveActions",
                    "lessonsScreen","connectBtn","changeFolderBtn",
                    "folderRetryBtn","driveRetryBtn","folderNameText",
                    "folderDetail","connectedPill"]) els[id] = mkEl();
  els.lessonsScreen.classList._s.delete("hidden");
  const M2 = { CFG: { DRIVE_API_KEY: "k" }, lessons: [],
    DEFAULT_LESSON: { name: "Hare Rama", lines: [{ bundled: true }] },
    $: (id) => els[id] || null, refreshButtons() {}, show() {},
    connectDeadlineMs: 60, minConnectMs: 0,
    renderLessons() { this.paintDriveHome(); } };
  const sb = { window: { MeerlyStudent: M2 }, console, setTimeout,
    clearTimeout, localStorage: {}, navigator: { onLine: true },
    document: { querySelector: () => null } };
  vm.runInNewContext(read("js/shared/full-song.js"), sb);
  vm.runInNewContext(RULES + read("js/student/lessons-drive.js"), sb);
  M2.renderLessons = function () { this.paintDriveHome(); };
  M2.driveList = () => new Promise(() => {}); // hangs forever
  await M2.connect(
    "https://drive.google.com/drive/folders/Abcdefghijklmnopqrstuv",
    "lessonsScreen");
  assert.equal(M2.connecting, false, "Connecting ends, never infinite");
  assert.equal(M2.driveMsg,
    "Drive didn't answer in time (timeout). Wait a moment, then Retry.",
    "plain failure line for Retry");
  assert.equal(els.driveRetryBtn.disabled, false, "Retry usable");
});

test("youtube end-to-end: save local orange, push marker, student reads it", async () => {
  // teacher side: unsynced until pushed, Push visible in the list
  const lessons = read("js/teacher/lessons.js");
  assert.match(lessons, /lessonNeedsDrive\(l\)[\s\S]*?Push to Drive/);
  assert.match(lessons, /Not pushed yet/, "plain not-pushed state in list");
  const save = read("js/teacher/save-upload.js");
  assert.match(save, /l\.type==="youtube"\)\{await M\.saveYouTubeToDrive\(l\)\}/,
    "Push writes the youtube marker");
  // marker written by Push parses back on the student side
  const s = { console, setTimeout, navigator: { onLine: true },
    localStorage: {}, document: { querySelector: () => null, addEventListener() {} } };
  const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [], $: () => null };
  s.window = { MeerlyStudent: M, addEventListener() {} };
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  vm.runInNewContext(read("js/shared/full-song.js"), s);
  const marker = s.window.MeerlyYouTube.serialize(
    { youtubeId: "SoeO0lfM2sk",
      lines: [{ ytStart: 7, ytEnd: 14, caption: "" },
              { ytStart: 15, ytEnd: 20, caption: "" }] });
  s.fetch = async () => ({ ok: true, text: async () => marker });
  vm.runInNewContext(RULES + read("js/student/lessons-drive.js"), s);
  const tree = {
    root: [{ id: "sud", name: "Sudhamayee", mimeType: "application/vnd.google-apps.folder" }],
    sud: [{ id: "yt1", name: "lines.txt", mimeType: "text/plain" }],
  };
  M.driveList = async (id) => tree[id] || [];
  const found = [await M.loadLesson(M.lessonStub(tree.root[0]))];
  assert.equal(found.length, 1, "student sees the pushed youtube lesson");
  assert.equal(found[0].name, "Sudhamayee");
  assert.equal(found[0].type, "youtube");
  assert.equal(JSON.stringify(found[0].lines.map((l) => [l.ytStart, l.ytEnd])),
    "[[7,14],[15,20]]", "lines play from markers");
  assert.equal(M.studentLessons(found).length, 1,
    "Drive youtube lesson survives the student guard");
});

test("student settings show full Drive link; both real lessons collect", async () => {
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    assert.doesNotMatch(html, /Share folder|Anyone with link, Viewer/,
      rel + " no sharing helper text");
  }
  const idx = read("index.html");
  for (const m of idx.matchAll(/<script src="([^"]+)"/g))
    assert.match(m[1], /\?v=98$/, "student script versioned: " + m[1]);
  assert.match(idx, /styles\.css\?v=98/, "student css versioned");
  // exact Sudhamayee manifest shape beside an audio lesson
  const s = { console, setTimeout, navigator: { onLine: true },
    localStorage: {}, document: { querySelector: () => null, addEventListener() {} } };
  const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [], $: () => null };
  s.window = { MeerlyStudent: M, addEventListener() {} };
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  vm.runInNewContext(read("js/shared/full-song.js"), s);
  const marker = "Meerly YouTube lesson\n" +
    "https://www.youtube.com/watch?v=SoeO0lfM2sk\n0:07-0:14\n0:15-0:20\n";
  s.fetch = async () => ({ ok: true, text: async () => marker });
  vm.runInNewContext(RULES + read("js/student/lessons-drive.js"), s);
  assert.equal(M.folderLink("17VawiFXBpugvl28tRAvJD_F0DojFTaVG"),
    "https://drive.google.com/drive/folders/17VawiFXBpugvl28tRAvJD_F0DojFTaVG",
    "bare folder id shows as full Drive link");
  assert.equal(M.folderLink("https://drive.google.com/drive/folders/abc12345678901234567890?usp=sharing"),
    "https://drive.google.com/drive/folders/abc12345678901234567890");
  const F = "application/vnd.google-apps.folder";
  const tree = {
    root: [{ id: "pra", name: "Prahlada Stuti - Pg 20", mimeType: F },
           { id: "sud", name: "Sudhamayee", mimeType: F }],
    pra: [{ id: "a1", name: "001.wav", mimeType: "audio/wav" },
          { id: "a2", name: "002.wav", mimeType: "audio/wav" },
          { id: "a3", name: "003.wav", mimeType: "audio/wav" }],
    sud: [{ id: "yt1", name: "lines.txt", mimeType: "text/plain" }],
  };
  M.driveList = async (id) => tree[id] || [];
  const found = [];
  for (const f of tree.root) found.push(await M.loadLesson(M.lessonStub(f)));
  assert.equal(JSON.stringify(found.map((l) => l.name)),
    JSON.stringify(["Prahlada Stuti - Pg 20", "Sudhamayee"]),
    "both lessons show");
  assert.equal(found[1].type, "youtube");
  assert.equal(found[1].lines.length, 2);
  assert.equal(M.studentLessons(found).length, 2);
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
  for (const rel of ["js/student/youtube-playback.js",
                     "js/teacher-practice/youtube-playback.js"])
    assert.match(read(rel), /M\.ytPlayFrom\(-1\)/, rel + " app Play from first selected");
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
  for (const rel of ["index.html", TEACHER_HTML]) {
    const html = read(rel);
    assert.match(html, /Your turn volume/, rel);
    assert.match(html,
      /id="yourTurnVolume" min="0" max="100" step="5" value="0"/, rel);
    assert.match(html, /<span>Muted<\/span><span>Same<\/span>/, rel);
  }
  for (const rel of ["js/student/controls-settings.js",
                     "js/teacher-practice/navigation-settings.js"]) {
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
  // teacher audio/full-song: same, restore before next line
  async function teacherFinish(vol) {
    const els = { speed: { value: "1" }, playLabel: {} };
    const M = { playing: true, playGen: 1,
      $: (id) => els[id] || (els[id] = {}),
      mode: () => "repeat", next: null,
      prepareLine() {}, nextSelected: () => null,
      playLine() {}, stop() { this.stopped = true; } };
    const media = { duration: 2, currentTime: 2, volume: 1,
      muted: false, plays: 0,
      play() { this.plays++; return Promise.resolve(); },
      pause() {} };
    const head = { style: {} };
    const line = { start: 0, end: 1, dur: 2, media, badge: {},
      el: { classList: { add() {}, remove() {} } },
      cv: { querySelectorAll: () => [], querySelector: () => head } };
    M.current = { lines: [line] }; M.nowLine = line;
    const sb = { window: { MeerlyTeacherPractice: M,
        MeerlyYourTurnVolume: () => vol },
      console, setTimeout, clearTimeout, setInterval, clearInterval,
      cancelAnimationFrame() {},
      requestAnimationFrame: () => 0,
      document: { querySelectorAll: () => [],
        querySelector: () => ({ dataset: { mode: "repeat" } }) } };
    vm.runInNewContext(read("js/teacher-practice/playback.js"), sb);
    M.prepareLine = () => {}; M.nextSelected = () => null;
    M.playLine = () => {}; M.stop = function () { this.stopped = true; };
    M.finish(line, 0.05, false);
    const during = { volume: media.volume, plays: media.plays };
    await new Promise((res) => setTimeout(res, 260));
    return { M, media, during };
  }
  r = await teacherFinish(20);
  assert.equal(r.during.plays, 1, "teacher your-turn replays");
  assert.equal(r.during.volume, 0.2, "teacher your-turn low volume");
  assert.equal(r.media.volume, 1, "teacher volume restored");
  r = await teacherFinish(0);
  assert.equal(r.during.plays, 0, "teacher 0% silent as before");
});

test("duplicate names: Create blocked; offline conflict never overwrites Drive", async () => {
  const lessons = read("js/teacher/lessons.js");
  assert.match(lessons, /paintCreate[\s\S]*lessonNameTaken\(name\.value\)/,
    "Create checks duplicate name");
  assert.match(lessons, /A lesson with that name already exists\./);
  assert.match(read(TEACHER_HTML), /id="newLessonMsg"/, "plain message slot");
  assert.match(lessons, /already exists in Drive\. "\+\s*"Rename this lesson to push it\./,
    "conflict message in the row");
  for (const f of ["js/teacher/save-upload.js",
                   "js/teacher/youtube-lesson.js",
                   "js/teacher/full-song.js"])
    assert.doesNotMatch(read(f), /existing\)\s*l\.id\s*=\s*existing\.id|ex\)l\.id=ex\.id/,
      f + " never adopts a same-name folder");

  const els = {};
  const el = () => ({ classList: { add() {}, remove() {}, toggle() {},
                                   contains: () => false },
                      addEventListener() {}, style: {} });
  const s = {
    Audio: class {}, console, setTimeout, URL, Blob, FormData,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { getElementById: (id) => (els[id] ||= el()),
                querySelector: () => el() },
    window: { MEERLY_BUNDLED: { name: "Hare Rama", lines: [] },
              MEERLY_CONFIG: { GOOGLE_CLIENT_ID: "x" },
              MeerlyYouTube: { parseMarkers: () => null,
                markerCandidates: () => [] },
              MeerlyCaptionText: (l) => l.caption || "",
              MeerlyCaptions: { isFile: () => false,
                isDevanagariFile: () => false,
                parse: () => [], apply: () => [],
                applyDevanagari: () => [],
                hasDevanagari: () => false,
                serialize: (c) => c.join("\n") + "\n",
                ofLessonDevanagari: () => [],
                ofLesson: (l) => l.lines.map((x) => x.caption || "") },
              MeerlyFullSong: { isFullFile: () => false,
                                isLinesFile: () => false,
                                isLegacyLinesFile: () => false,
                                parseManifest: () => null,
                                parseMarkers: () => null } },
    fetch: async () => ({ ok: true,
      json: async () => ({ id: "up-1", size: 1 }) }),
  };
  s.window.window = s.window;
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  M.$ = (id) => (els[id] ||= el());
  M.token = "signed-in";
  M.saveLocal = async () => true;
  M.pendingLessonDeletes = () => [];
  vm.runInNewContext(read("js/teacher/sign-in-drive.js"), s);
  const chunk = lessons.split("M.lessonNameTaken=")[1]
    .split("/* Delete a whole lesson")[0];
  vm.runInNewContext("(function(M){M.lessonNameTaken=" + chunk +
    "})(window.MeerlyTeacher)", s);
  vm.runInNewContext(read("js/teacher/save-upload.js"), s);

  // Offline: many local lessons created before connecting.
  const sudLocal = { name: "Sudhamayee", unsynced: true,
    lines: [{ caption: "a", blob: new Blob(["x"]), unsynced: true }] };
  const other = { name: "Morning Sloka", unsynced: true,
    lines: [{ caption: "b", blob: new Blob(["y"]), unsynced: true }] };
  M.tLessons = [M.bundledLesson(), sudLocal, other];
  assert.equal(M.lessonNameTaken("  sudhamayee "), true,
    "Create duplicate check is trimmed + case-insensitive");
  assert.equal(M.lessonNameTaken("New One"), false);

  // Connect: Drive already has a different Sudhamayee.
  const driveFolders = [
    { id: "drive-1", name: "Sudhamayee",
      mimeType: "application/vnd.google-apps.folder" },
    { id: "drive-2", name: "Prahlada Stuti",
      mimeType: "application/vnd.google-apps.folder" }];
  M.api = async (path) => path.includes("Meerly%20Lessons") ||
    decodeURIComponent(path).includes("Meerly Lessons")
    ? { files: [{ id: "root", name: "Meerly Lessons" }] } : {};
  M.driveList = async (parent) => parent === "root" ? driveFolders : [];
  const created = [];
  M.createFolder = async (name) => {
    const f = { id: "new-" + created.length, name,
      mimeType: "application/vnd.google-apps.folder" };
    created.push(f); driveFolders.push(f); return f;
  };
  await M.loadDriveLessons();
  const suds = M.tLessons.filter((l) => l.name === "Sudhamayee");
  assert.equal(suds.length, 2, "both kept, never merged");
  assert.equal(sudLocal.nameConflict, true, "conflict detected on load");
  assert.equal(M.lessonState(sudLocal), "phone", "conflicting stays orange");
  assert.equal(other.nameConflict, false);

  // Non-conflicting lesson pushes fine.
  await M.pushLessonToDrive(other);
  assert.equal(other.unsynced, false, "other lesson pushed");
  assert.ok(other.id, "other lesson got its own folder");

  // Conflicting push is refused plainly; Drive lesson untouched.
  await assert.rejects(() => M.pushLessonToDrive(sudLocal),
    /Sudhamayee already exists in Drive\. Rename this lesson to push it\./);
  assert.equal(sudLocal.id, undefined, "no folder adopted or created");
  assert.equal(sudLocal.unsynced, true, "still orange after refused push");
  assert.equal(created.filter((f) => f.name === "Sudhamayee").length, 0);

  // Rename via pencil path, then push works.
  const r = await M.renameLesson(sudLocal, "Sudhamayee (mine)");
  assert.equal(r.ok, true);
  assert.equal(sudLocal.nameConflict, false, "rename clears conflict");
  await M.pushLessonToDrive(sudLocal);
  assert.equal(sudLocal.unsynced, false, "renamed lesson pushes");
  assert.ok(sudLocal.id && sudLocal.id !== "drive-1",
    "its own folder, Drive Sudhamayee untouched");

  // Same tracked folder: normal update, no new folder.
  const tracked = M.tLessons.find((l) => l.id === "drive-2");
  tracked.unsynced = true;
  tracked.lines = [{ caption: "c", blob: new Blob(["z"]), unsynced: true }];
  const before = created.length;
  await M.pushLessonToDrive(tracked);
  assert.equal(created.length, before, "tracked lesson creates no folder");
  assert.equal(tracked.unsynced, false, "tracked lesson updates normally");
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
  for (const f of ["js/student/playback.js",
                   "js/teacher-practice/playback.js"]) {
    const src = read(f);
    assert.match(src, /onerror/, f + " media error captured");
    assert.match(src, /playback stalled/, f + " stall watchdog");
    assert.match(src, /MeerlyPlayError\.show|failStop/, f + " visible message");
    assert.doesNotMatch(src, /pr\.catch\(function\(\)\{\}\)/,
      f + " no swallowed play() rejection");
  }
  assert.doesNotMatch(read("js/teacher-practice/playback.js"),
    /failStreak\+\+[\s\S]{0,200}playLine\(nxt/,
    "teacher no longer skips silently past a failed line");
  const yt = read("js/shared/youtube.js");
  assert.match(yt, /video can't be embedded/, "YouTube embed code mapped");
  assert.match(yt, /playback stalled/, "YouTube stall watchdog");
  for (const f of ["index.html", TEACHER_HTML])
    assert.match(read(f), /id="playError"/, f + " visible play error slot");
  for (const f of ["js/student/lesson-lines.js",
                   "js/teacher-practice/lesson-lines.js"]) {
    assert.doesNotMatch(read(f), /cacheAudio\(line\)/,
      f + " no extra cache download per line");
    assert.match(read(f), /MeerlyQueueLine/, f + " single-fetch loader");
  }
  assert.match(read("sw.js"), /meerly-v98/);
});

test("stall watchdog 3s + retry, Drive connect cannot hang", () => {
  for (const f of ["js/student/playback.js",
                   "js/teacher-practice/playback.js",
                   "js/shared/youtube.js"]) {
    assert.match(read(f), /lastProgress > ?3000|lastProgress>3000/,
      f + " 3s progress watchdog");
    assert.match(read(f), /stallRetried/, f + " one auto retry");
  }
  assert.match(read("js/shared/youtube.js"), /getVolume\(\) === 0/,
    "muted/volume-0 restore cannot leave YouTube silent");
  assert.match(read("js/shared/helpers.js"), /MeerlyFetchTimeout/);
  for (const f of ["js/student/lessons-drive.js",
                   "js/teacher-practice/lessons-drive.js"])
    assert.match(read(f), /MeerlyFetchTimeout\([\s\S]{0,200}5000/,
      f + " Drive reads time out at 5s, retry budget fits deadline");
});

test("YouTube split duration never hangs waiting", () => {
  const src = read("js/teacher/youtube-lesson.js");
  assert.match(src, /cueVideoById/, "cues video to surface duration");
  assert.match(src, /p\.mute\(\); p\.playVideo\(\)/, "muted play nudge");
  assert.match(src, /Couldn't get the video length\. Tap Load to try again\./,
    "10s timeout is a plain error with retry, not a hang");
  assert.match(src, /durFailed/, "failed state painted, not Waiting forever");
});

test("undo toast exists before scripts wire it (delete/new-lesson crash)", () => {
  const html = read(TEACHER_HTML);
  const toast = html.indexOf('id="undoToastBtn"');
  const firstScript = html.indexOf('<script src="js/');
  assert.ok(toast > -1 && toast < firstScript,
    "undoToastBtn must be in the DOM before lessons.js runs; " +
    "after the scripts it crashed wiring and killed delete + New lesson");
  assert.match(read("js/teacher/lessons.js"),
    /if\(M\.\$\("undoToastBtn"\)\)M\.\$\("undoToastBtn"\)\.onclick/,
    "undo wiring null-guarded against stale cached HTML");
});

test("line delete is immediate with Undo, no inline confirm", () => {
  const src = read("js/teacher-practice/lesson-lines.js");
  assert.doesNotMatch(src, /di-delete|Delete Line '.*\?/,
    "no Delete/Cancel confirm on line trash");
  assert.match(src, /trash-btn"\)\.onclick=function\(e\)\{\s*e\.stopPropagation\(\);M\.stop\(\);\s*if\(window\.__teacherDeleteLine\)/,
    "trash deletes at once; Undo bar follows");
});

test("build stamp pinned visible every screen, student + teacher", () => {
  const build = /MEERLY_BUILD="Meerly (v\d+\.\d+)"/.exec(read("config.js"))[1];
  assert.equal(/^## (v\S+)/m.exec(read("docs/releases.md"))[1], build, "each release has its notes");
  assert.match(read("teach.html"), /data-build-stamp/);
  for (const f of ["index.html", TEACHER_HTML]) {
    const html = read(f);
    assert.equal((html.match(/data-build-stamp/g) || []).length, 1,
      f + " exactly one stamp");
    assert.match(html,
      /<\/div><p class="build-stamp" data-build-stamp><\/p><\/div><\/main>/,
      f + " stamp pinned in frame, outside scrolling body");
  }
  for (const f of ["styles.css", "css/teacher.css"]) {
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
  for (const f of ["index.html", TEACHER_HTML]) {
    const html = read(f);
    assert.match(html,
      /id="ytNativeShield" class="yt-native-shield hidden"/,
      f + " shield present, hidden until app Play");
    assert.ok(html.indexOf('id="ytNativeShield"') <
      html.indexOf('id="ytExpandBtn"'),
      f + " expand icon after shield (stays above it)");
  }
  for (const f of ["styles.css", "css/teacher.css"])
    assert.match(read(f),
      /\.yt-native-shield\{position:absolute;inset:0;z-index:5;/,
      f + " shield covers player, below expand z-index 6");
  const yt = read("js/shared/youtube.js");
  assert.match(yt, /shield\.classList\.toggle\("hidden", !playing\)/,
    "shield follows app Playing state (Play on, Stop/end off)");
});

test("youtube canonical lines.txt only; old marker names ignored", async () => {
  const s = { console, setTimeout, navigator: { onLine: true },
    localStorage: {}, document: { querySelector: () => null, addEventListener() {} } };
  const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [], $: () => null };
  s.window = { MeerlyStudent: M, addEventListener() {} };
  vm.runInNewContext(read("js/shared/youtube.js"), s);
  const YT = s.window.MeerlyYouTube;
  vm.runInNewContext(read("js/shared/full-song.js"), s);
  const marker = YT.serialize({ youtubeId: "SoeO0lfM2sk",
    lines: [{ ytStart: 7, ytEnd: 14, caption: "" }] });
  s.fetch = async () => ({ ok: true, text: async () => marker });
  vm.runInNewContext(RULES + read("js/student/lessons-drive.js"), s);
  const F = "application/vnd.google-apps.folder";
  const tree = {
    root: [{ id: "g", name: "Gajendra", mimeType: F },
           { id: "x", name: "Other", mimeType: F }],
    g: [{ id: "ok", name: "lines.txt", mimeType: "text/plain" },
        { id: "cap", name: "captions.txt", mimeType: "text/plain" }],
    x: [{ id: "old", name: "000 - youtube.txt", mimeType: "text/plain" }],
  };
  M.driveList = async (id) => tree[id] || [];
  const loaded = [];
  for (const f of tree.root) loaded.push(await M.loadLesson(M.lessonStub(f)));
  const found = loaded.filter((l) => l.lines.length);
  assert.equal(JSON.stringify(found.map((l) => [l.name, l.type])),
    JSON.stringify([["Gajendra", "youtube"]]),
    "canonical lines.txt reads; old marker name ignored");
  const editor = read("js/teacher/youtube-lesson.js");
  assert.match(editor, /writeTextFile\(l, l\.linesFileId,\s*"lines\.txt", YT\.serialize\(l\)\)/,
    "Push writes lines.txt");
  assert.doesNotMatch(read("js/teacher/sign-in-drive.js"),
    /markerCandidates|legacy/i, "teacher read canonical only");
  assert.match(read("sw.js"), /meerly-v98/);
});

test("view row on every teacher-link screen; standalone student clean", () => {
  const html = read(TEACHER_HTML), css = read("css/teacher.css");
  const rows = html.split('class="view-row"').slice(1);
  assert.equal(rows.length, 9,
    "first, lessons, practice, sign-in, Your lessons, record, YouTube, full-song");
  for (const row of rows) {
    const seg = row.slice(0, 420);
    assert.ok(seg.indexOf("view</div>") > -1 &&
      seg.indexOf("view</div>") < seg.indexOf("<button"),
      "current-view label left, switch right, same row");
    assert.match(seg, /Switch to (student|teacher) view<\/button><\/div>/,
      "row is label + switch only");
  }
  assert.equal((html.match(/>Student view<\/div>/g) || []).length, 2,
    "Student view label on first launch + lessons inside the teacher link");
  assert.equal((html.match(/class="teacher-view-bar[^"]*"[^>]*>Teacher view/g) || []).length, 7,
    "Teacher view label on practice, sign-in, Your lessons, record, YouTube, full-song");
  // 390px phone: label (~95px at 10px/.14em) + gap 12 + switch
  // (~166px at 12px nowrap) fits the ~350px content width, and
  // flex space-between in normal flow cannot overlap regardless.
  assert.match(css, /\.view-row\{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:34px/,
    "reserved strip is the row itself, in flow");
  assert.doesNotMatch(read("index.html"),
    /view-row|Student view|Switch to (student|teacher) view/,
    "standalone student page has no view label or switch");
});

test("captions-only student default: every lesson, teacher unchanged", () => {
  const helpers = read("js/shared/helpers.js");
  assert.match(helpers, /MeerlyCaptionMode=function\(\)\{return true\}/,
    "no Dhyana pilot gate: caption mode always on for student");
  assert.doesNotMatch(helpers, /dhyana/i, "pilot name matcher removed");
  for (const rel of ["js/student/lesson-lines.js", "js/teacher-practice/lesson-lines.js"]) {
    const src = read(rel);
    assert.match(src, /caption-line/, rel + " caption rendering");
    assert.match(src, /caption-num[^]*caption-text/, rel + " number + caption");
  }
  assert.match(read("js/teacher-practice/lesson-lines.js"),
    /captionMode=!M\.teacherMode&&window\.MeerlyCaptionMode/,
    "teacher own page keeps waveform; student view captions-only");
  assert.match(read("js/teacher-practice/lesson-lines.js"), /class="wave"/,
    "teacher waveform branch kept");
  for (const rel of ["js/student/waveform-controls.js", "js/teacher-practice/waveform-controls.js"])
    assert.match(read(rel), /clearPortions"\)\.classList\.toggle\("hidden",!!M\.captionMode\)/,
      rel + " Clear portions hidden in student caption view");
  for (const rel of ["styles.css", "css/teacher.css"]) {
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
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js",
                     "js/teacher/sign-in-drive.js"])
    assert.match(read(rel), /(MeerlyCaptions|CAP)\.apply\(/, rel + " reads captions.txt");
  assert.match(read("js/shared/youtube.js"),
    /captions\(-devanagari\)\?\\.txt/,
    "captions files never a YouTube marker/line");
  // teacher Captions page: paste-all, count, individual edit, save local
  const cap = read("js/teacher/captions.js");
  assert.match(cap, /captionsPaste/, "paste-all textarea");
  assert.match(cap, /captions, "\+n\+" lines/, "plain mismatch count");
  assert.match(cap, /"Caption","captionsPaste"/, "individual caption inputs");
  assert.match(cap, /"Devanagari caption"/, "individual Devanagari inputs");
  assert.match(cap, /captionsDirty=true/, "save marks unsynced");
  assert.match(cap, /markUnsynced/, "save local-first orange");
  assert.match(read("teacher-596998.html"), /id="captionsBtn"[^>]*>Captions</,
    "quiet Captions entry in teacher lesson");
  assert.doesNotMatch(read("index.html"), /captionsBtn|tCaptionsScreen|js\/teacher\/captions/,
    "standalone student has no captions editor");
  // push: captions.txt first, plain rename second, failure keeps names
  const save = read("js/teacher/save-upload.js");
  assert.match(save, /writeCaptionsFile/, "push writes captions.txt");
  assert.ok(save.indexOf("await M.writeCaptionsFile(l)") <
            save.indexOf("await M.renumberFiles(l)"),
    "captions written before plain renaming");
  assert.match(save, /writeTextFile\(l,l\.captionsFileId,\s*"captions\.txt"/, "creates/updates captions.txt");
  assert.match(save, /uploadType=media/, "updates captions.txt in place");
  assert.match(read("js/teacher/lesson-edit.js"),
    /return String\(i\+1\)\.padStart\(3,"0"\)\+ext;/,
    "plain numbered filenames, no caption in name");
  assert.doesNotMatch(save, /" - " \+ x\.caption|" - "\+caption/,
    "new lines saved plain-numbered");
  assert.match(read("js/teacher/local-store.js"), /extraCaptions/,
    "extra captions survive reload on phone");
  assert.match(read("docs/features/line-by-line-lessons.md"), /captions\.txt/);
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
  const full = FS.serialize({ fullName: "000 - full.m4a", lines: [
    { fsStart: 3.24, fsEnd: 7.81, caption: "words stay out" },
    { fsStart: 9.1, fsEnd: 14.02, caption: "these too" }] });
  assert.equal(full,
    "Meerly full-song lesson\n000 - full.m4a\n0:03.24-0:07.81\n0:09.10-0:14.02\n");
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
  const yt = YT.serialize({ youtubeId: "dQw4w9WgXcQ", lines: [
    { ytStart: 15, ytEnd: 29, caption: "words stay out" }] });
  assert.equal(yt,
    "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n0:15.00-0:29.00\n");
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
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [], $: () => null };
    const s = v45Sandbox({
      fetch: async (u) => {
        const id = String(u).match(/files\/(\w+)\?/)[1];
        return { ok: true, text: async () => texts[id] || "" };
      },
    });
    s.window.MeerlyStudent = M; s.window.MeerlyTeacherPractice = M;
    v45LoadShared(s);
    vm.runInNewContext(RULES + read(rel), s);
    const lesson = await M.lessonFromFiles("Prahlada Stuti", files, {});
    assert.equal(lesson.type, "full", rel);
    assert.equal(lesson.lines.length, 20,
      rel + ": 20 canonical line wavs");
    assert.equal(lesson.lines[0].caption, "caption 1", rel);
    assert.equal(lesson.lines[19].caption, "caption 20", rel);
    assert.equal(lesson.lines[0].captionDevanagari, "देवनागरी 1", rel);
    assert.equal(lesson.lines[0].segment, false,
      rel + ": plays the line wav, not a full-audio segment");
    assert.match(lesson.lines[0].src, /wav001\?alt=media/, rel);
    assert.equal(lesson.lines[0].fsStart, 0.24,
      rel + ": tight time from lines.txt");
    assert.equal(lesson.fullId, "full1", rel + ": original kept");
    assert.equal(M.studentLessons([lesson]).length, 1, rel);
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
  for (const rel of ["index.html", TEACHER_HTML]) {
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
  for (const rel of ["styles.css", "css/teacher.css"])
    assert.match(read(rel), /\.script-toggle\{[^}]*border-radius:999px/,
      rel + " quiet pill");
  assert.match(read("js/teacher-practice/lesson-lines.js"),
    /MeerlyScript\.paint\(M,!M\.teacherMode\)/,
    "student view in teacher link gets toggle; teacher page English");
});

test("v45 tight-trim caption-count split, merge and split lines", () => {
  const s = v45Sandbox(); v45LoadShared(s);
  const FS = s.window.MeerlyFullSong;
  // voice 2s, weak internal pause 0.4s, voice, strong pause 1.6s,
  // voice, strong pause 1.2s, voice — 3 captions
  const levels = [];
  const push = (v, secs) => { for (let i = 0; i < secs * 10; i++) levels.push(v); };
  push(0.001, 1);      // leading silence
  push(0.5, 2); push(0.001, 0.4); push(0.5, 2);   // line 1 + breath
  push(0.001, 1.6);                              // pause
  push(0.5, 3);                                  // line 2
  push(0.001, 1.2);                              // pause
  push(0.5, 2); push(0.001, 1);                  // line 3 + tail
  const dur = levels.length / 10;
  const r = FS.splitByCaptions(levels, 0.1, dur, 3);
  assert.equal(r.ok, true);
  assert.equal(r.found, 3, "strongest pauses win, breath ignored");
  assert.ok(Math.abs(r.lines[0].fsStart - 0.92) < 0.05,
    "tight start, small cushion, leading silence excluded");
  assert.ok(r.lines[0].fsEnd > 5.3 && r.lines[0].fsEnd < 5.6,
    "line 1 ends at voice, pause is a gap: " + r.lines[0].fsEnd);
  assert.ok(r.lines[1].fsStart > 6.8 && r.lines[1].fsStart < 7.1,
    "line 2 starts at voice after the pause");
  assert.ok(r.lines[2].fsEnd < dur - 0.8, "tail silence excluded");
  // mismatch: more captions than clear pauses
  const bad = FS.splitByCaptions(levels, 0.1, dur, 6);
  assert.equal(bad.ok, false);
  assert.equal(bad.found, 4, "every clear pause used, still short");
  assert.equal(bad.target, 6);
  // merge joins both scripts, spans both, ends stay tight
  const lines = [
    { fsStart: 1, fsEnd: 3, caption: "one", captionDevanagari: "एक" },
    { fsStart: 4, fsEnd: 6, caption: "two", captionDevanagari: "दो" },
    { fsStart: 7, fsEnd: 9, caption: "three", captionDevanagari: "तीन" }];
  const merged = FS.mergeWithPrevious(lines, 1);
  assert.equal(merged.length, 2);
  assert.deepEqual([merged[0].fsStart, merged[0].fsEnd], [1, 6]);
  assert.equal(merged[0].caption, "one two");
  assert.equal(merged[0].captionDevanagari, "एक दो");
  const split = FS.splitLine(merged, 0, 3.5);
  assert.equal(split[0].caption, "one two",
    "caption pair stays with first part");
  assert.equal(split[1].caption, "");
  assert.equal(split[1].captionDevanagari, "");
});

test("v45 line wav naming and 16-bit PCM encode header", async () => {
  const s = v45Sandbox(); v45LoadShared(s);
  const FS = s.window.MeerlyFullSong;
  assert.equal(FS.lineWavName(0), "001.wav");
  assert.equal(FS.lineWavName(19), "020.wav");
  const els = {};
  s.window.MEERLY_BUNDLED = { name: "Hare Rama", lines: [] };
  s.window.MEERLY_CONFIG = {};
  s.Audio = class {};
  s.document.getElementById = (id) => (els[id] ||= {});
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  M.$ = (id) => (els[id] ||= {});
  vm.runInNewContext(read("js/teacher/save-upload.js"), s);
  const bytes = M.wavBytes(new Float32Array([0, 0.5, -0.5, 1]), 16000);
  const head = String.fromCharCode(...bytes.slice(0, 4));
  assert.equal(head, "RIFF");
  assert.equal(String.fromCharCode(...bytes.slice(8, 12)), "WAVE");
  assert.equal(String.fromCharCode(...bytes.slice(36, 40)), "data");
  const v = new DataView(bytes.buffer);
  assert.equal(v.getUint16(20, true), 1, "PCM");
  assert.equal(v.getUint16(22, true), 1, "mono");
  assert.equal(v.getUint32(24, true), 16000, "sample rate");
  assert.equal(v.getUint16(34, true), 16, "16-bit");
  assert.equal(bytes.length, 44 + 8);
  // segment cut from a stereo buffer mixes to mono, exact bounds
  const buf = { sampleRate: 10, length: 100, numberOfChannels: 2,
    getChannelData: (c) => new Float32Array(100).fill(c ? 0.2 : 0.4) };
  const blob = M.encodeWavSegment(buf, 1, 3);
  assert.equal(blob.type, "audio/wav");
  assert.equal(blob.size, 44 + 20 * 2, "2s at 10Hz mono 16-bit");
  const out = new DataView(await blob.arrayBuffer());
  assert.ok(Math.abs(out.getInt16(44, true) / 32767 - 0.3) < 0.01,
    "stereo mixed to mono");
});

test("v45 migration Push: new files first, legacy trashed after", async () => {
  const els = {};
  const s = v45Sandbox();
  s.window.MEERLY_BUNDLED = { name: "Hare Rama", lines: [] };
  s.window.MEERLY_CONFIG = {};
  s.Audio = class {};
  s.document.getElementById = (id) => (els[id] ||= {});
  v45LoadShared(s);
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  M.$ = (id) => (els[id] ||= {});
  M.token = "signed-in"; M.rootId = "root";
  M.tLessons = []; M.saveLocal = async () => true;
  M.pendingLessonDeletes = () => [];
  const events = [];
  let failCaptions = false;
  M.uploadFile = async (l, file, name) => {
    events.push("upload:" + name);
    return { id: "new-" + name, size: file.size || 1 };
  };
  s.fetch = async (u, opts) => {
    events.push("patch:" + String(u).match(/files\/([\w-]+)\?/)[1]);
    return { ok: true, json: async () => ({}) };
  };
  M.api = async (path, opts) => {
    events.push("api:" + path + ":" +
      (opts && opts.body ? JSON.parse(opts.body).trashed : ""));
    return {};
  };
  vm.runInNewContext(read("js/teacher/save-upload.js"), s);
  // save-upload defines the real upload/api; stub them after load
  M.uploadFile = async (l, file, name) => {
    events.push("upload:" + name);
    return { id: "new-" + name, size: file.size || 1 };
  };
  M.api = async (path, opts) => {
    events.push("api:" + path + ":" +
      (opts && opts.body ? JSON.parse(opts.body).trashed : ""));
    return {};
  };
  // pull the real Push bodies out of their editor files
  const ytSrc = read("js/teacher/youtube-lesson.js");
  const ytBody = ytSrc.slice(ytSrc.indexOf("M.saveYouTubeToDrive"),
    ytSrc.indexOf('M.$("ytSaveBtn").onclick'));
  const fsSrc = read("js/teacher/full-song.js");
  const fsBody = fsSrc.slice(fsSrc.indexOf("M.saveFullToDrive"),
    fsSrc.indexOf('M.$("fsSaveBtn").onclick'));
  vm.runInNewContext(
    "(function(M){var YT=window.MeerlyYouTube;" + ytBody +
    "})(window.MeerlyTeacher)", s);
  vm.runInNewContext(
    "(function(M){var FS=window.MeerlyFullSong;" + fsBody +
    "})(window.MeerlyTeacher)", s);
  const realWriteCaptions = M.writeCaptionsFile;
  M.writeCaptionsFile = async (l) => {
    if (failCaptions) throw new Error("captions");
    return realWriteCaptions(l);
  };

  // YouTube legacy marker -> lines.txt + captions, then Trash
  const ytLesson = { name: "Sudhamayee", type: "youtube",
    id: "folder-yt", driveName: "Sudhamayee",
    youtubeId: "dQw4w9WgXcQ", ytFileId: "old-yt-marker",
    ytFileName: "Sudhamayee.txt", unsynced: true,
    lines: [{ ytStart: 15, ytEnd: 29, caption: "one",
              captionDevanagari: "एक", ytDrive: false }] };
  M.tLessons = [ytLesson];
  await M.pushLessonToDrive(ytLesson);
  assert.deepEqual(events, [
    "upload:lines.txt", "upload:captions.txt",
    "upload:captions-devanagari.txt",
    "api:files/old-yt-marker:true"],
    "new files written before legacy marker trashed");
  assert.equal(ytLesson.ytFileId, null);
  assert.ok(ytLesson.linesFileId && ytLesson.captionsFileId);
  assert.equal(M.lessonNeedsDrive(ytLesson), false);

  // failed captions write: legacy marker is NOT trashed
  events.length = 0; failCaptions = true;
  const yt2 = { name: "Other", type: "youtube", id: "folder-2",
    driveName: "Other", youtubeId: "dQw4w9WgXcQ",
    ytFileId: "old-marker-2", unsynced: true,
    lines: [{ ytStart: 0, ytEnd: 5, caption: "x", ytDrive: false }] };
  M.tLessons = [yt2];
  await assert.rejects(() => M.pushLessonToDrive(yt2));
  assert.ok(!events.some((e) => e.includes("old-marker-2")),
    "failed Push keeps the legacy marker students read");
  failCaptions = false;

  // Full-song: original + line wavs + lines.txt + captions,
  // replaced wav and legacy manifest trashed after
  events.length = 0;
  const full = { name: "Prahlada Stuti", type: "full",
    id: "folder-full", driveName: "Prahlada Stuti",
    fullId: "full1", fullName: "000 - full.m4a",
    legacyLinesFileId: "oldlines", unsynced: true,
    lines: [
      { num: 1, caption: "one", captionDevanagari: "एक",
        fsStart: 0.24, fsEnd: 4.81, segment: false,
        id: "wav-old-1", name: "001.wav", blob: new Blob(["x"]),
        unsyncedAudio: true, fsDrive: false },
      { num: 2, caption: "two", captionDevanagari: "",
        fsStart: 10.24, fsEnd: 14.81, segment: false,
        id: null, name: "002.wav", blob: new Blob(["y"]),
        unsyncedAudio: true, fsDrive: false }] };
  M.tLessons = [full];
  await M.pushLessonToDrive(full);
  assert.deepEqual(events, [
    "upload:001.wav", "upload:002.wav", "upload:lines.txt",
    "upload:captions.txt", "upload:captions-devanagari.txt",
    "api:files/wav-old-1:true", "api:files/oldlines:true"],
    "wavs + manifest + captions first, trash after");
  assert.equal(full.legacyLinesFileId, null);
  assert.equal(M.lessonNeedsDrive(full), false);
});

test("v45 captions page all types, editor flow, aligner note", () => {
  const cap = read("js/teacher/captions.js");
  assert.doesNotMatch(cap, /type==="youtube"\|type==="full"/,
    "captions page no longer line-by-line only");
  assert.match(cap, /captionsPasteDevanagari/, "Devanagari paste");
  assert.match(cap, /applyDevanagari/, "both scripts saved");
  assert.match(cap, /Devanagari captions, "\+n\+" lines/,
    "plain Devanagari mismatch");
  assert.match(cap, /show=!!\(M\.current&&!M\.current\.bundled\)/,
    "Captions entry for every type");
  const html = read(TEACHER_HTML);
  for (const id of ["fsCaptionsPaste", "fsSplitCaptionsBtn",
                    "captionsPasteDevanagari"])
    assert.ok(html.includes(`id="${id}"`), "missing " + id);
  const editor = read("js/teacher/full-song.js");
  assert.match(editor, /"Split into " \+ n \+ " lines"/);
  assert.match(editor, /Found " \+ r\.found \+ " lines, " \+ r\.target/,
    "plain mismatch message with counts");
  assert.match(editor, /encodeWavSegment\(decodedBuf/,
    "Save cuts line wavs from the original");
  assert.match(editor, /queueTrashAfterPush\(lesson, id\)/);
  assert.doesNotMatch(editor, /fs-cut"|drag.*cut|nudge/i,
    "no manual nudging UI");
  // aligner stays offline; no model bundled or downloaded
  for (const rel of ["docs/features/full-song-lessons.md", "docs/SPEC.md"])
    assert.match(read(rel), /No aligner model|no model is bundled/i, rel);
  for (const rel of studentFiles.concat(teacherFiles))
    assert.doesNotMatch(read(rel), /\.onnx|vedic-aligner|aligner.*download/i,
      rel + " must not bundle/download a model");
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
  // assignment.txt is never a YouTube marker or a lesson line
  const yt = s.window.MeerlyYouTube;
  assert.deepEqual(
    yt.markerCandidates([{ id: "a", name: "assignment.txt" }], "Gajendra"),
    [], "assignment.txt never guessed as a YouTube lesson");
});

test("current lesson: card first on home, Practice preselects range", async () => {
  for (const [rel, isTeacherPage] of [
    ["js/student/lessons-drive.js", false],
    ["js/teacher-practice/lessons-drive.js", true],
  ]) {
    const s = v45Sandbox();
    s.document.createElement = () => assignmentEl();
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [], $: () => null,
      picked: 0 };
    s.window.MeerlyStudent = M; s.window.MeerlyTeacherPractice = M;
    v45LoadShared(s);
    vm.runInNewContext(RULES + read(rel), s);
    M.lessons = [
      { name: "Hare Rama", lines: [{ caption: "hare", num: 1 }] },
      { name: "Gajendra", lines: Array.from({ length: 10 }, (_, i) => (
        { caption: "cap " + (i + 1), num: i + 1 })) },
    ];
    const opened = [];
    M.openLesson = (...args) => opened.push(args);
    // no assignment = home unchanged, no card
    for (const a of [null, [{ lessonName: "Missing", start: 1, end: 8 }],
                     [{ lessonName: "Gajendra", start: 99, end: 100 }],
                     [{ lessonName: "Missing", start: 1, end: 8 },
                      { lessonName: "Gajendra", start: 99, end: 100 }]]) {
      M.setAssignments(a);
      const list = assignmentEl();
      M.currentLessonCard(list);
      assert.equal(list.children.length, 0, rel + ": no card for " + a);
    }
    M.setAssignments([{ lessonName: "Gajendra", start: 1, end: 8 }]);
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
    if (rel.includes("teacher"))
      assert.match(card.children[0].innerHTML, />Practice</, rel);
    else assert.doesNotMatch(card.children[0].innerHTML, />Practice</,
      rel + ": the whole row opens the lesson");
    card.children[0].querySelector(".current-practice").onclick();
    assert.equal(M.picked, 1, rel);
    const range = opened[0][opened[0].length - 1];
    assert.deepEqual({ ...range }, { start: 1, end: 8 },
      rel + ": Practice opens with the range preselected");
    if (isTeacherPage)
      assert.deepEqual(opened[0].slice(0, 3), [1, false, null],
        "teacher-practice student view opens as a student");
    // reading: root file, Meerly Lessons one level down, absent, broken
    const texts = { a1: "Gajendra\r\n2 \u2013 4\r\n" };
    M.markerText = async (id) => texts[id];
    M.driveList = async () => [{ id: "a1", name: "assignment.txt" }];
    assert.deepEqual([...(await M.readAssignment(
      [{ id: "a1", name: "assignment.txt" }]))].map((x) => ({ ...x })),
      [{ lessonName: "Gajendra", start: 2, end: 4 }],
      rel + ": connected-folder root, hand-edited");
    assert.equal(await M.readAssignment(
      [{ id: "root", name: "Meerly Lessons",
         mimeType: "application/vnd.google-apps.folder" }]), null,
      rel + ": assignment read from lessons root listing only (v49)");
    // multi read: two entries, invalid one in between skipped later
    texts.a1 = "Gajendra\n1-4\nMissing\n1-2\nHare Rama\n1\n";
    M.setAssignments(await M.readAssignment(
      [{ id: "a1", name: "assignment.txt" }]));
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
    M.driveList = async () => [];
    assert.equal(await M.readAssignment([]), null,
      rel + ": no assignment.txt = no card");
    M.markerText = async () => { throw new Error("net"); };
    assert.equal(await M.readAssignment(
      [{ id: "a1", name: "assignment.txt" }]), null,
      rel + ": failed download never breaks home");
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
    ["js/teacher-practice/lesson-lines.js", true],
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
      s.window.MeerlyStudent = M; s.window.MeerlyTeacherPractice = M;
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
  for (const rel of ["js/student/controls-settings.js",
                     "js/teacher-practice/navigation-settings.js"]) {
    assert.match(read(rel), /\$\("selectAll"\)\.onclick/, rel);
    assert.match(read(rel), /\$\("clearAll"\)\.onclick/, rel);
  }
});

test("current lesson: teacher Save local-first, Push write/clear order", async () => {
  const els = {};
  const s = v45Sandbox();
  s.window.MEERLY_BUNDLED = { name: "Hare Rama", lines: [] };
  s.window.MEERLY_CONFIG = {};
  s.Audio = class {};
  const store = {};
  s.localStorage = { getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = v; },
    removeItem: (k) => { delete store[k]; } };
  s.document.createElement = () => assignmentEl();
  s.document.getElementById = (id) => (els[id] ||= assignmentEl());
  v45LoadShared(s);
  vm.runInNewContext(read("js/teacher/state.js"), s);
  const M = s.window.MeerlyTeacher;
  M.$ = (id) => (els[id] ||= assignmentEl());
  M.token = "signed-in"; M.rootId = "root-folder";
  M.saveLocal = async () => true;
  M.pendingLessonDeletes = () => [];
  const events = [];
  let failCaptions = false;
  s.fetch = async (u, opts) => {
    const url = String(u);
    if (url.includes("uploadType=multipart")) {
      const meta = JSON.parse(await opts.body.get("metadata").text());
      const body = await opts.body.get("file").text();
      events.push("create:" + meta.name + ":parents=" +
        meta.parents.join(",") + ":" + JSON.stringify(body));
      return { ok: true, json: async () => ({ id: "assignment-1" }) };
    }
    const id = url.match(/files\/([\w-]+)\?/)[1];
    events.push("patch:" + id);
    if (failCaptions && id === "cap1")
      return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({}) };
  };
  vm.runInNewContext(read("js/teacher/save-upload.js"), s);
  M.api = async (path, opts) => {
    events.push("api:" + path + ":" +
      (opts && opts.body ? JSON.parse(opts.body).trashed : ""));
    return {};
  };
  vm.runInNewContext(read("js/teacher/assignment.js"), s);
  const lesson = { name: "Gajendra", id: "folder-g",
    driveName: "Gajendra", captionsFileId: "cap1", unsynced: true,
    lines: [{ id: "l1", caption: "one", num: 1 }] };
  M.tLessons = [lesson];
  // Save: local only, no Drive write, Push offered
  M.paintAssignment();
  els.currentLessonSel.value = "0";
  els.currentFrom.value = "1"; els.currentTo.value = "8";
  els.currentSaveBtn.onclick();
  assert.deepEqual({ ...M.assignment },
    { lessonName: "Gajendra", start: 1, end: 1 },
    "range clamps to the lesson's lines on Save");
  assert.equal(M.assignmentDirty, true);
  assert.deepEqual(events, [], "Save writes nothing to Drive");
  assert.equal(JSON.parse(store.meerlyAssignment).dirty, true,
    "pending assignment survives reload on this phone");
  assert.equal(els.currentPushBtn.classList.contains("hidden"), false,
    "Push to Drive offered while pending");
  // lesson Push: lesson files first, assignment.txt last, in root
  M.assignment = { lessonName: "Gajendra", start: 1, end: 8 };
  M.assignmentDirty = true; M.assignmentFileIds = [];
  await M.pushLessonToDrive(lesson);
  assert.deepEqual(events, [
    "patch:cap1",
    'create:assignment.txt:parents=root-folder:"Gajendra\\n1-8\\n"'],
    "assignment written after the lesson, in the root folder");
  assert.equal(M.assignmentDirty, false);
  assert.deepEqual([...M.assignmentFileIds], ["assignment-1"]);
  // failed lesson Push never writes the assignment
  events.length = 0; failCaptions = true;
  lesson.unsynced = true;
  M.assignment = { lessonName: "Gajendra", start: 2, end: 8 };
  M.assignmentDirty = true;
  await assert.rejects(() => M.pushLessonToDrive(lesson));
  assert.deepEqual(events, ["patch:cap1"],
    "no assignment write when the lesson Push fails");
  assert.equal(M.assignmentDirty, true, "still queued for next Push");
  failCaptions = false;
  // update in place, duplicate hand-made copy trashed after
  events.length = 0;
  M.assignmentFileIds = ["assignment-1", "assignment-dupe"];
  await M.writeAssignmentToDrive();
  assert.deepEqual(events,
    ["patch:assignment-1", "api:files/assignment-dupe:true"],
    "kept file written first, duplicate trashed after");
  assert.deepEqual([...M.assignmentFileIds], ["assignment-1"]);
  // clear: local first, Push trashes (recoverable), never deletes
  events.length = 0;
  els.currentClearBtn.onclick();
  assert.equal(M.assignment, null);
  assert.equal(M.assignmentDirty, true);
  assert.deepEqual(events, [], "Clear writes nothing until Push");
  await M.writeAssignmentToDrive();
  assert.deepEqual(events, ["api:files/assignment-1:true"],
    "clear trashes assignment.txt on Push");
  assert.equal(M.assignmentDirty, false);
  assert.deepEqual([...M.assignmentFileIds], []);
  // existing file read back when Drive connects (hand-edited)
  s.fetch = async () => ({ ok: true,
    text: async () => "Gajendra\r\n3 \u2013 6\r\n" });
  await M.readDriveAssignment(
    [{ id: "assignment-9", name: "assignment.txt" },
     { id: "folder-g", name: "Gajendra",
       mimeType: "application/vnd.google-apps.folder" }]);
  assert.deepEqual({ ...M.assignment },
    { lessonName: "Gajendra", start: 3, end: 6 },
    "existing assignment read back into the teacher panel");
  assert.deepEqual([...M.assignmentFileIds], ["assignment-9"]);
  // a pending local change wins over the Drive copy until Push
  M.assignment = { lessonName: "Gajendra", start: 1, end: 2 };
  M.assignmentDirty = true;
  await M.readDriveAssignment(
    [{ id: "assignment-10", name: "assignment.txt" }]);
  assert.deepEqual({ ...M.assignment },
    { lessonName: "Gajendra", start: 1, end: 2 },
    "local-first: pending Save is not overwritten by Drive");
  assert.deepEqual([...M.assignmentFileIds], ["assignment-10"],
    "file id still refreshes so Push updates the right file");
});

test("current lesson: teacher panel, student read-only, no date wording", () => {
  const teacher = read(TEACHER_HTML), student = read("index.html");
  for (const id of ["currentLessonBtn", "currentLessonPanel",
                    "currentLessonSel", "currentFrom", "currentTo",
                    "currentSaveBtn", "currentPushBtn",
                    "currentClearBtn", "currentStatus"])
    assert.ok(teacher.includes(`id="${id}"`), "teacher panel: " + id);
  assert.match(teacher, /id="currentLessonBtn"[^>]*>Current lesson</);
  assert.ok(teacher.indexOf('id="teacherLessonList"') <
            teacher.indexOf('id="currentLessonBtn"'),
    "clean top: lessons first, current-lesson entry below");
  assert.ok(teacher.indexOf('id="currentStatus"') >
            teacher.indexOf('id="currentSaveBtn"'),
    "helper/status words at the bottom of the panel");
  assert.ok(teacher.includes("js/teacher/assignment.js"));
  assert.doesNotMatch(student,
    /currentLesson|assignment\.js|Current lesson/,
    "student page has no assignment controls");
  for (const rel of studentFiles)
    assert.doesNotMatch(read(rel), /writeAssignment|currentSaveBtn/,
      rel + ": student build is read-only for the assignment");
  for (const rel of ["index.html", TEACHER_HTML,
                     "js/teacher/assignment.js",
                     "js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js",
                     "js/shared/helpers.js"])
    assert.doesNotMatch(read(rel), /\bdue\b|next class/i,
      rel + ": no date/class wording");
  for (const rel of ["styles.css", "css/teacher.css"])
    assert.match(read(rel), /\.current-lesson\{[^}]*border-radius:16px/,
      rel + ": card style");
  for (const rel of ["docs/features/student-view.md",
                     "docs/features/teacher-view.md",
                     "docs/features/google-drive.md", "docs/SPEC.md"])
    assert.match(read(rel), /assignment\.txt/, rel + " documents it");
});

test("v49: home root-only (2 reads), lessons load lazily on open", async () => {
  // Dec 21 v48: stamp v48, connecting still takes forever on
  // Krithika's laptop — her browser/IP throttled, home waited
  // for every marker/caption download with retries. Home now
  // paints from the root list + assignment.txt only; captions/
  // lines load when a lesson is opened.
  const FOLDER = "https://drive.google.com/drive/folders/Abcdefghijklmnopqrstuv";
  const F = (id, name) => ({ id, name,
    mimeType: "application/vnd.google-apps.folder" });
  const T = (id, name) => ({ id, name, mimeType: "text/plain" });
  const A = (id, name) => ({ id, name, mimeType: "audio/wav" });
  function harness(rel, fetchImpl, opts) {
    const els = {};
    const mkEl = () => ({ textContent: "", disabled: false, style: {},
      classList: { _s: new Set(["hidden"]),
        toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
        contains(c) { return this._s.has(c); } } });
    for (const id of ["connectDriveBtn","driveMsg","driveActions",
                      "lessonsScreen","connectBtn","changeFolderBtn",
                      "folderRetryBtn","driveRetryBtn","folderNameText",
                      "folderDetail","connectedPill"]) els[id] = mkEl();
    els.lessonsScreen.classList._s.delete("hidden");
    const store = {};
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [],
      DEFAULT_LESSON: { name: "Hare Rama", lines: [{ bundled: true }] },
      $: (id) => els[id] || null, refreshButtons() {}, setBackLabel() {},
      show() {}, stop() {}, minConnectMs: 0,
      driveRetryDelays: [1, 1, 1],
      renderLessons() { this.paintDriveHome(); } };
    Object.assign(M, opts || {});
    const sandbox = { console, setTimeout, clearTimeout,
      location: { hash: "", pathname: "/", search: "" },
      history: { replaceState() {} },
      navigator: { onLine: true },
      localStorage: { get meerlyFolder() { return store.f; },
        set meerlyFolder(v) { store.f = v; },
        get meerlyFolderInfo() { return store.i; },
        set meerlyFolderInfo(v) { store.i = v; }, removeItem() {} },
      document: { querySelector: () => null,
        querySelectorAll: () => [], addEventListener() {} } };
    sandbox.window = sandbox;
    sandbox.MeerlyStudent = M; sandbox.MeerlyTeacherPractice = M;
    sandbox.addEventListener = () => {};
    vm.runInNewContext(read("js/shared/helpers.js"), sandbox);
    sandbox.MeerlyFetchTimeout = fetchImpl;
    vm.runInNewContext(read("js/shared/youtube.js"), sandbox);
    vm.runInNewContext(read("js/shared/full-song.js"), sandbox);
    vm.runInNewContext(RULES + read(rel), sandbox);
    M.renderLessons = function () { this.paintDriveHome(); };
    return { M, els, sandbox };
  }
  const tree = {
    root: [F("dhy", "Dhyana Slokam"), F("gaj", "Gajendra"),
           F("kun", "Kunti Stuti"), F("pra", "Prahlada"),
           F("sud", "Sudhamayee"), T("asg", "assignment.txt")],
    dhy: [A("d1", "001.wav"), A("d2", "002.wav"), T("d3", "captions.txt")],
    gaj: [T("g1", "lines.txt"), T("g2", "captions.txt")],
    kun: [{ id: "k0", name: "000 - full.m4a", mimeType: "audio/mp4" },
          T("k1", "lines.txt"), T("k2", "captions.txt")],
    pra: [{ id: "p0", name: "000 - full.m4a", mimeType: "audio/mp4" },
          A("p1", "001.wav"), A("p2", "002.wav"),
          T("p3", "lines.txt"), T("p4", "captions.txt"),
          T("p5", "captions-devanagari.txt")],
    sud: [T("s1", "lines.txt"), T("s2", "captions.txt")],
  };
  const bodies = {
    asg: "Prahlada\n1-2\n", d3: "one\ntwo\n", g2: "\n\n", k2: "\n\n",
    p4: "Yasmat\nSokagnina\n", p5: "यस्मात्\nशोकाग्निना\n", s2: "\n\n",
    g1: "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=abcdefghijk\n0:15.00-0:29.00\n0:29.00-0:43.00\n",
    s1: "Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=bcdefghijkl\n0:07.00-0:14.00\n0:15.00-0:20.00\n",
    k1: "Meerly full-song lesson\n000 - full.m4a\n0:00.00-0:04.50\n0:04.50-0:10.80\n",
    p3: "Meerly full-song lesson\n000 - full.m4a\n0:03.62-0:09.38\n0:09.91-0:15.86\n",
  };
  function driveFetchStub(behavior) {
    const attempts = {}, reads = [];
    const fn = async (url) => {
      const u = String(url);
      reads.push(u);
      const listM = u.match(/q='([^']+)'/);
      if (listM) {
        const parent = decodeURIComponent(listM[1]);
        if (behavior && behavior.list) {
          const r = behavior.list(parent);
          if (r) return r;
        }
        const files = parent === "Abcdefghijklmnopqrstuv" ? tree.root
          : tree[parent] || [];
        return { ok: true, status: 200,
          text: async () => JSON.stringify({ files }) };
      }
      const id = u.match(/files\/([^?]+)/)[1];
      attempts[id] = (attempts[id] || 0) + 1;
      if (behavior && behavior.text) {
        const r = behavior.text(id, attempts[id]);
        if (r) return r;
      }
      return { ok: true, status: 200,
        text: async () => bodies[id] || "" };
    };
    fn.reads = reads; fn.attempts = attempts;
    return fn;
  }
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    // Every caption/marker read hangs forever: home still
    // completes from root + assignment only (2 reads).
    let stub = driveFetchStub({ text: (id) =>
      id === "asg" ? null : new Promise(() => {}) });
    let h = harness(rel, stub);
    await h.M.connect(FOLDER, "lessonsScreen");
    await new Promise(r => setTimeout(r, 20)); // assignment lands
    assert.equal(h.M.lessons.map(l => l.name).join(","),
      "Hare Rama,Dhyana Slokam,Gajendra,Kunti Stuti,Prahlada,Sudhamayee",
      rel + ": five lesson names from root list alone");
    assert.equal(stub.reads.length, 2,
      rel + ": home = root list + assignment.txt, reads=" +
      stub.reads.length);
    assert.ok(h.M.lessons.slice(1).every(l =>
      l.driveFolderId && !l.loaded && !l.lines.length),
      rel + ": stubs, nothing downloaded at home");
    assert.equal(h.M.driveMsg, "", rel + ": no Connecting hang, no error");
    assert.equal(h.M.driveState, "connected", rel);
    assert.equal(h.M.assignments.length, 1,
      rel + ": Current lesson card data read");
    const resolved = h.sandbox.MeerlyAssignment.resolveAll(
      h.M.assignments, h.M.lessons);
    assert.equal(resolved.length, 1, rel + ": card resolves on stub");
    assert.deepEqual([resolved[0].start, resolved[0].end], [1, 2],
      rel + ": assigned range as written until opened");
    // Opening Prahlada loads captions both scripts, line wavs.
    stub = driveFetchStub(null);
    h = harness(rel, stub);
    await h.M.connect(FOLDER, "lessonsScreen");
    await new Promise(r => setTimeout(r, 20));
    const pra = h.M.lessons.find(l => l.name === "Prahlada");
    await h.M.loadLesson(pra);
    assert.equal(pra.lines.length, 2, rel + ": Prahlada lines on open");
    assert.equal(pra.lines[0].caption, "Yasmat",
      rel + ": English captions on open");
    assert.equal(pra.lines[0].captionDevanagari, "यस्मात्",
      rel + ": Devanagari captions on open");
    assert.equal(pra.lines[0].segment, false,
      rel + ": line wav plays itself");
    assert.match(pra.lines[0].src, /files\/p1\?alt=media/,
      rel + ": 001.wav src");
    // Throttled lesson open recovers via retry (v47 behaviour,
    // now on open instead of home).
    stub = driveFetchStub({ text: (id, n) =>
      id === "k1" && n < 3
        ? { ok: false, status: 403,
            text: async () => "rateLimitExceeded" } : null });
    h = harness(rel, stub);
    await h.M.connect(FOLDER, "lessonsScreen");
    const kun = h.M.lessons.find(l => l.name === "Kunti Stuti");
    await h.M.loadLesson(kun);
    assert.equal(kun.lines.length, 2, rel + ": throttled open recovers");
    assert.equal(stub.attempts.k1, 3, rel + ": backoff retries on open");
    assert.equal(kun.lines[0].segment, true,
      rel + ": Kunti segments of full audio");
    // Failing lesson open rejects (named Retry in lesson-lines),
    // home and other lessons intact.
    stub = driveFetchStub({ text: (id) =>
      id === "g1" ? { ok: false, status: 403,
        text: async () => "insufficientPermissions" } : null });
    h = harness(rel, stub);
    await h.M.connect(FOLDER, "lessonsScreen");
    await assert.rejects(
      h.M.loadLesson(h.M.lessons.find(l => l.name === "Gajendra")),
      rel + ": failing open rejects");
    assert.equal(h.M.lessons.length, 6, rel + ": home intact");
    assert.equal(h.M.driveMsg, "", rel + ": no home failure line");
    // Zero progress: root never reads -> plain couldn't-connect.
    h = harness(rel, () => new Promise(() => {}),
      { connectDeadlineMs: 60 });
    await h.M.connect(FOLDER, "lessonsScreen");
    assert.equal(h.M.driveMsg,
      "Drive didn't answer in time (timeout). Wait a moment, then Retry.",
      rel + ": zero progress is whole failure");
    assert.equal(h.M.connecting, false, rel + ": Connecting ends");
    // Second connect tap joins the running one, root read once.
    let lists = 0;
    const counting = driveFetchStub(null);
    h = harness(rel, async (url) => {
      if (String(url).includes("q='Abc")) lists++;
      await new Promise(r => setTimeout(r, 20));
      return counting(url);
    });
    const p1 = h.M.connect(FOLDER, "lessonsScreen");
    const p2 = h.M.connect(FOLDER, "appSettingsScreen");
    assert.equal(p1, p2, rel + ": Settings connect joins running connect");
    await p1;
    assert.equal(lists, 1, rel + ": root read once");
  }
  // Lesson-open loading state + named Retry, both pages.
  for (const rel of ["js/student/lesson-lines.js",
                     "js/teacher-practice/lesson-lines.js"]) {
    const src = read(rel);
    assert.match(src, /Loading '\+\s*esc\(target\.name\)/,
      rel + ": plain loading state on open");
    assert.match(src, /Couldn\\'t load '\+/, rel + ": named failure");
    assert.match(src, /lesson-retry/, rel + ": Retry on open failure");
    assert.match(src, /loadLesson\(target\)/, rel + ": lazy load");
  }
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const src = read(rel);
    assert.doesNotMatch(src, /collectLessons|driveMeta/,
      rel + ": no home traversal/meta read");
    assert.doesNotMatch(src, /meerlyLessonCache|cachedLessons/,
      rel + ": no lesson metadata cache, Drive reads stay fresh");
    assert.match(src, /MeerlyBackoffDelay\(a,retryAfterMs\)/, rel + " backoff kept");
  }
  assert.match(read("sw.js"), /meerly-v98/, "SW cache bumped with stamp");
  assert.match(read("sw.js"), /js\/teacher\/assignment\.js/,
    "SW shell complete, no mixed-version teacher page");
});

test("v50: Google throttle error shown with code, Loading deadline", async () => {
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js"]) {
    const M = { CFG: { DRIVE_API_KEY: "k" }, lessons: [],
      driveRetryDelays: [1, 1, 1], lessonDeadlineMs: 60 };
    const sb = { console, setTimeout, clearTimeout,
      location: { hash: "", pathname: "/", search: "" },
      history: { replaceState() {} },
      navigator: { onLine: true }, localStorage: {},
      document: { querySelector: () => null,
        querySelectorAll: () => [], addEventListener() {} } };
    sb.window = sb; sb.MeerlyStudent = M; sb.MeerlyTeacherPractice = M;
    sb.addEventListener = () => {};
    vm.runInNewContext(read("js/shared/helpers.js"), sb);
    vm.runInNewContext(RULES + read(rel), sb);
    const body = (reason) => JSON.stringify({ error: { code: 403,
      message: "Rate Limit Exceeded",
      errors: [{ domain: "usageLimits", reason }] } });
    // 403 rateLimitExceeded JSON -> throttling wording + code
    let e = M.parseDriveError(403, body("rateLimitExceeded"));
    assert.equal(e.kind, "throttle", rel);
    assert.equal(M.driveErrorMessage(e),
      "Google is throttling Drive requests (403 rateLimitExceeded). " +
      "Wait a minute, then Retry.", rel);
    // 429 -> throttling too
    e = M.parseDriveError(429, body("userRateLimitExceeded"));
    assert.match(M.driveErrorMessage(e),
      /throttling Drive requests \(429 userRateLimitExceeded\)/, rel);
    // permission distinct from throttling
    e = M.parseDriveError(403, body("forbidden"));
    assert.equal(e.kind, "permission", rel);
    assert.match(M.driveErrorMessage(e),
      /refused Drive access \(403 forbidden\)/, rel);
    // timeout distinct
    assert.match(M.driveErrorMessage(
      Object.assign(new Error("timeout"), { kind: "timeout" })),
      /didn't answer in time \(timeout\)/, rel);
    // driveFetch propagates reason through retries to rejection
    sb.MeerlyFetchTimeout = async () => ({ ok: false, status: 403,
      text: async () => body("quotaExceeded") });
    await assert.rejects(M.driveFetch("https://x", { attempts: 2 }),
      (err) => err.kind === "throttle" &&
        err.reason === "quotaExceeded", rel + ": reason propagated");
    // lesson open deadline: hanging read -> timeout rejection (Retry)
    sb.MeerlyFetchTimeout = () => new Promise(() => {});
    const stub = M.lessonStub({ id: "abc", name: "Prahlada" });
    await assert.rejects(M.loadLesson(stub),
      (err) => err.kind === "timeout" && err.lessonTimeout,
      rel + ": Loading never forever");
    assert.match(M.driveErrorMessage(
      Object.assign(new Error("timeout"), { kind: "timeout" })),
      /then Retry\./, rel);
  }
  for (const rel of ["js/student/lesson-lines.js",
                     "js/teacher-practice/lesson-lines.js"]) {
    assert.match(read(rel), /driveErrorMessage\(err\)/,
      rel + ": error wording on lesson-open failure");
    assert.match(read(rel), /lesson-retry/, rel + ": Retry kept");
  }
  // Devanagari default selected when present; English tap sticks.
  assert.match(read("js/shared/helpers.js"),
    /meerlyCaptionScript==="english"\?\s*"english":"devanagari"/,
    "Devanagari default, English only when chosen");
  assert.match(read("sw.js"), /meerly-v98/);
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
  for (const rel of ["js/student/lessons-drive.js",
                     "js/teacher-practice/lessons-drive.js",
                     "js/shared/helpers.js"])
    assert.match(read(rel), /MeerlyBackoffDelay\(a,retryAfterMs\)/,
      rel + ": backoff used, no fixed delays");
});
