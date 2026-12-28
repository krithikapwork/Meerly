import "./rules.js";
import { allowed, entry, types, inFolders, folderEntry } from "./files.mjs";
// Everything the teacher page can do. All changes go to one shared preview/
// folder that students' links never read. Only OWNER_PASSCODE can publish:
// copy one change from preview/ to the live folders. TEACHER_PASSCODE is for
// teachers who may change the preview only, and can be left out. Signing in is
// rate limited and returns a pass that lasts 7 days; changing a secret ends
// its passes. A "view" pass only reads the preview, for the student app in it.
const enc = new TextEncoder();
const { MAX_LINES, MAX_RECORDING, RANGE, nameProblem, notSplit } = globalThis.MeerlyRules;
const HOURS = 24 * 7, MAX_CLIP = 25e6, MAX_TEXT = 3e5;
const goodName = s => typeof s === "string" && s === s.trim() && !nameProblem(s);
const goodCode = s => /^[A-Za-z0-9_-]{16,128}$/.test(s || "");
const goodId = s => /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(s || "");
const CLIP = /^(?:wavs\/)?\d{3,}\.wav$/i;
// A line recorded again, and the sound it had when no full recording was kept.
const TAKE = /^(?:take|original)-[0-9a-f]{8}\.wav$/;
const STAGED = /^(?:\d{3}\.wav|(?:lines|captions(?:-devanagari)?)\.txt|(?:notes|modified)\.json|(?:take|original)-[0-9a-f]{8}\.wav)$/;
// Never in the folder that students read: these go to originals/<lesson>/.
const OURS = f => f === "notes.json" || f === "modified.json" || TAKE.test(f);
const SOURCE = /^[0-9a-f]{8}-recording\.(?:wav|mp3|m4a|aac|ogg|flac|mp4|webm)$/;
// A lesson that is not split yet: this one file, copied from originals/.
const FULL = /^000 - full\.(?:wav|mp3|m4a)$/;
const fullOf = source => "000 - full." + source.split(".").pop().replace("mp4", "m4a");
const type = f => /\.wav$/.test(f) ? "audio/wav" : /\.txt$/.test(f) ? "text/plain; charset=utf-8" : "application/octet-stream";
const rows = t => t.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const isFolder = r => r[0] === "#", goodFolder = r => typeof r === "string" && /^# [^\s#][^\u0000-\u001f]{0,39}$/.test(r) && r === r.trim();
const only = list => list.filter(r => !isFolder(r));
/* Lessons that are in no folder come before the first one. */
const onTop = (list, names) => { const i = list.findIndex(isFolder), at = i < 0 ? list.length : i; return [...list.slice(0, at), ...names, ...list.slice(at)]; };
const text = async o => o ? await o.text() : "";
const namesIn = assignment => [...new Set(rows(assignment).filter(r => !RANGE.test(r)))];
// The last line of each lesson that an assignment asks for.
function reach(assignment) {
  const out = new Map(); let name = "";
  for (const r of rows(assignment)) if (RANGE.test(r)) out.set(name, Math.max(out.get(name) || 0, ...r.match(/\d+/g).map(Number))); else name = r;
  return out;
}
const sheet = list => list.join("\n") + (list.length ? "\n" : "");
class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, "0")).join("");
const key = (secret, role) => crypto.subtle.importKey("raw", enc.encode("meerly-" + role + ":" + secret),
  { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
async function pass(secret, role, now) {
  const until = String(now + HOURS * 3600e3);
  return role + "." + until + "." + hex(await crypto.subtle.sign("HMAC", await key(secret, role), enc.encode(until)));
}
const long = s => (s || "").length >= 16 ? s : "";
const secretOf = (env, role) => {
  const owner = long(env.OWNER_PASSCODE), teacher = long(env.TEACHER_PASSCODE);
  // The same passcode for both would let every teacher publish: then nobody can.
  const mine = owner === teacher ? "" : owner;
  return role === "owner" ? mine : role === "teacher" ? teacher : mine || teacher;
};
async function roleOf(token, env, now) {
  const m = /^(owner|teacher|view)\.(\d{13})\.([0-9a-f]{64})$/.exec(token);
  if (!m || +m[2] < now || !secretOf(env, m[1])) return "";
  return await crypto.subtle.verify("HMAC", await key(secretOf(env, m[1]), m[1]),
    Uint8Array.from(m[3].match(/../g), x => parseInt(x, 16)), enc.encode(m[2])) ? m[1] : "";
}
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest("SHA-256", enc.encode(s))));
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < p.length; i++) d |= p[i] ^ q[i];
  return d === 0;
}
async function each(items, work) {
  const queue = items.slice();
  await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await work(queue.shift()); }));
}
async function all(bucket, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor });
    out.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}
/* With a tag, only that exact file is copied, not one that took its place. */
async function copy(bucket, from, to, tag) {
  const o = await bucket.get(from);
  if (!o) throw new Refused(409, tag ? "stale" : "missing");
  if (tag && o.etag !== tag) throw new Refused(409, "stale");
  await bucket.put(to, o.body, { httpMetadata: { contentType: type(to) } });
}
const PRE = "preview/";
const about = async (bucket, file) => JSON.parse(await text(await bucket.get(PRE + file)) || "null");
const lessonAbout = (bucket, name) => about(bucket, "lessons/" + name + "/about.json");
const put = (bucket, k, v) => bucket.put(k, v, { httpMetadata: { contentType: type(k) } });
/* One class: what students have, and "next", what they get once every change is
   published. "practice" and "list" say when each of the two changes was saved. */
const FILES = ["lessons.txt", "assignment.txt", "note.txt"];
async function group(bucket, code) {
  const root = "classes/" + code + "/", get = at => Promise.all(FILES.map(f => bucket.get(at + f)));
  const [now, pre, practice, list] = await Promise.all([get(root), get(PRE + root),
    about(bucket, root + "practice.json"), about(bucket, root + "list.json")]);
  if (!now[0]) return null;
  const [l, a, n, pl, pa, pn] = await Promise.all([...now, ...pre].map(text)), tag = o => o?.etag || "";
  const next = { rows: rows(list ? pl : l), assignment: practice ? pa : a, note: practice ? pn : n };
  // A lesson in the week's practice is always in the class.
  if (practice) next.rows = onTop(next.rows, namesIn(pa).filter(x => !next.rows.includes(x)));
  next.lessons = only(next.rows);
  return { code, rows: rows(l), lessons: only(rows(l)), assignment: a, note: n, next, practice, list,
    base: { practice: [now[1], now[2], practice && pre[1], practice && pre[2]].map(tag).join("/"),
      list: [now[0], list && pre[0]].map(tag).join("/") } };
}
async function classes(bucket) {
  const codes = (await all(bucket, "classes/")).map(o => /^classes\/([^/]+)\/lessons\.txt$/.exec(o.key))
    .filter(m => m && goodCode(m[1])).map(m => m[1]);
  return (await Promise.all(codes.map(c => group(bucket, c)))).filter(Boolean);
}
async function lessons(bucket) {
  const found = new Map();
  for (const root of ["lessons/", PRE + "lessons/"]) for (const o of await all(bucket, root)) {
    const [name, ...rest] = o.key.slice(root.length).split("/"), file = rest.join("/");
    if (!file || !goodName(name)) continue;
    const l = found.get(name) || { name, count: 0, video: false, lines: false, live: false, change: null };
    if (root === "lessons/") {
      l.live = true;
      if (/^(?:wavs\/)?\d{3,}\.wav$/i.test(file)) l.count++;
      if (file === "lines.txt") l.lines = true;
    } else if (file === "about.json") l.change = await lessonAbout(bucket, name);
    found.set(name, l);
  }
  const part = await shown(bucket);
  await each([...found.values()].filter(l => !l.count && l.lines), async l => {
    const t = await text(await bucket.get("lessons/" + l.name + "/lines.txt"));
    l.video = /youtu\.?be/i.test(t);
    if (l.whole = notSplit(t)) return l.count = 1;
    l.count = rows(t).filter(r => /^[\d:.]+\s*[-–]\s*[\d:.]+/.test(r)).length;
  });
  return [...found.values()].filter(l => l.live || l.change)
    .map(({ name, count, video, live, change, whole = false }) => {
      const now = part[name] || {}, next = change || now, n = change ? change.count : count;
      return { name, count: n, from: next.from || 1, total: Math.max(n, next.total || 0), liveCount: live ? count : 0, liveFrom: now.from || 1, liveTotal: Math.max(count, now.total || 0),
        whole: change ? !!change.whole : whole, liveWhole: whole, video: change ? false : video, live, change };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
const bump = (bucket, code, stamp) => bucket.put("classes/" + code + "/version.txt", stamp);

async function openLesson(bucket, name) {
  if (!goodName(name)) throw new Refused(404, "name");
  const waiting = await lessonAbout(bucket, name);
  const prefix = (waiting ? PRE : "") + "lessons/" + name + "/", found = await all(bucket, prefix), keys = found.map(o => o.key.slice(prefix.length));
  const read = f => keys.includes(f) ? bucket.get(prefix + f).then(text) : "";
  const [captions, devanagari, lines] = await Promise.all(["captions.txt", "captions-devanagari.txt", "lines.txt"].map(read));
  const clips = keys.filter(k => CLIP.test(k)).sort(), tags = clips.map(k => found.find(o => o.key === prefix + k).etag);
  const source = rows(lines)[1] || "";
  const kept = SOURCE.test(source) && await bucket.head("originals/" + name + "/" + source);
  const [notes, modified] = await Promise.all(["notes.json", "modified.json"].map(async f => text(await bucket.get((waiting ? prefix : "originals/" + name + "/") + f))));
  return { captions, devanagari, lines, clips, tags, notes, modified, source: kept ? source : "" };
}
// Uploads wait in uploads/<id>/ and only a complete set becomes a preview.
// Publishing copies a preview to the live folder in the same way.
// Each call copies a few files and says whether there is more, which keeps it
// inside the free plan's limits. The list of copies is written down first, so
// repeating a call after a lost connection carries on from the same place.
const STEP = 25;
// Everything old goes under backup/, which the bucket empties after 30 days
// (worker/README.md). Full recordings stay in originals/.
const old30 = (at, id) => "backup/" + at.slice(0, 19).replace(/:/g, "-") + (id ? "-" + id.slice(0, 8) : "") + "/";
async function run(bucket, box, what, plan, last) {
  if (await bucket.head(box + "done")) return { more: false };
  let job = JSON.parse(await text(await bucket.get(box + "job")) || "null");
  if (!job) job = { what, stamp: new Date().toISOString(), next: 0, ...await plan() };
  else if (job.what !== what) throw new Refused(400, "request");
  // A step never mixes the two, so nothing is replaced before its backup (or,
  // for a preview, its copy of a kept clip) exists.
  if (job.clear && job.next === job.backups) await bucket.delete(job.clear);
  const end = Math.min(job.next + STEP, job.next < job.backups ? job.backups : job.copies.length);
  await bucket.put(box + "job", JSON.stringify(job));
  await each(job.copies.slice(job.next, end), c => copy(bucket, ...c));
  job.next = end;
  if (end < job.copies.length) {
    await bucket.put(box + "job", JSON.stringify(job));
    return { more: true };
  }
  if (job.extra.length) await bucket.delete(job.extra);
  await last(job);
  await bucket.put(box + "done", job.stamp);
  await bucket.delete(box + "job");
  return { more: false };
}
/* Copies that put a set of files in a folder, after a backup of what is there. */
async function replacing(bucket, id, name, from, files, to) {
  const old = (await all(bucket, to)).map(o => o.key), live = to === "lessons/" + name + "/";
  const extra = old.filter(k => !files.includes(k.slice(to.length)));
  // Only what students have is backed up. An older preview is simply replaced.
  if (!live) return { backups: 0, extra, copies: files.map(f => [from + f, to + f]) };
  const backup = old30(new Date().toISOString(), id) + "lessons/" + name + "/";
  // Takes that are no longer used go to the backup with the old notes and list.
  const own = "originals/" + name + "/", kept = (await all(bucket, own)).map(o => o.key.slice(own.length)).filter(OURS);
  const gone = kept.filter(f => !files.includes(f) && f !== "notes.json");
  const saved = [...old.map(k => [k, backup + k.slice(to.length)]), ...kept.filter(f => !TAKE.test(f) || gone.includes(f)).map(f => [own + f, backup + f])];
  return { backups: saved.length, extra: [...extra, ...gone.map(f => own + f)],
    copies: [...saved, ...files.map(f => [from + f, (OURS(f) ? own : to) + f])] };
}
/* keep: {"002.wav": ["003.wav", tag]}: line 2 is line 3 of the version that is
   there now, and was not uploaded again. Kept clips join the upload first, so
   lines can change places. Takes keep their name for good and need no tag. */
async function finish(bucket, { id, name, count, replace, keep = {}, from: first = 1, total = count, whole = "" }) {
  if (!goodId(id) || !goodName(name) || !Number.isInteger(count) || count < 1 || count > MAX_LINES ||
      whole && (!SOURCE.test(whole) || !FULL.test(fullOf(whole)) || count !== 1) ||
      !Number.isInteger(first) || first < 1 || first > count || !Number.isInteger(total) || total < count || total > 5000 ||
      Object.entries(keep).some(([f, k]) => !(/^\d{3}\.wav$/.test(f) || TAKE.test(f)) || !Array.isArray(k) ||
        !(TAKE.test(k[0]) || CLIP.test(k[0]) && k[1] && typeof k[1] === "string")))
    throw new Refused(400, "request");
  const from = "uploads/" + id + "/", to = PRE + "lessons/" + name + "/";
  return run(bucket, from, name, async () => {
    const sent = (await all(bucket, from)).map(o => o.key.slice(from.length)).filter(f => STAGED.test(f) || whole && FULL.test(f));
    const kept = Object.keys(keep).filter(f => !sent.includes(f)), staged = sent.concat(kept);
    const waiting = kept.length && await lessonAbout(bucket, name), now = (waiting ? PRE : "") + "lessons/" + name + "/";
    const clips = staged.filter(f => CLIP.test(f)).sort();
    if (!staged.includes("captions.txt") || clips.length !== (whole ? 0 : count) ||
        whole && !(staged.includes("lines.txt") && await bucket.head("originals/" + name + "/" + whole)) ||
        clips.some((f, i) => f !== String(i + 1).padStart(3, "0") + ".wav")) throw new Refused(409, "incomplete");
    if (!replace && ((await all(bucket, to)).length || (await all(bucket, "lessons/" + name + "/")).length)) throw new Refused(409, "exists");
    // The page may send its own copy, at the usual volume.
    const asIs = whole && !staged.some(f => FULL.test(f));
    // A kept clip that is in its place already stays there. Another comes from the
    // live lesson when it is the same there. Only the rest goes through the upload,
    // because its place in the preview may be written over before it is read.
    const has = new Map(waiting ? (await all(bucket, to)).map(o => [o.key.slice(to.length), o.etag]) : []);
    const same = new Map(waiting && kept.length ? (await all(bucket, "lessons/" + name + "/")).map(o => [o.etag, o.key]) : []);
    const direct = [], hop = [];
    for (const f of kept) {
      const [k, tag] = keep[f], take = TAKE.test(k);
      if (!waiting) direct.push([(take ? "originals/" + name + "/" : now) + k, to + f, take ? undefined : tag]);
      else if (!has.has(k)) throw new Refused(409, take ? "missing" : "stale");
      else if (!take && has.get(k) !== tag) throw new Refused(409, "stale");
      else if (k !== f) { const key = same.get(has.get(k)); key ? direct.push([key, to + f, has.get(k)]) : hop.push(f) }
    }
    const { copies: every, extra } = await replacing(bucket, id, name, from, asIs ? [...staged, fullOf(whole)] : staged, to);
    const copies = every.filter(([a]) => !kept.includes(a.slice(from.length)) || hop.includes(a.slice(from.length))).concat(direct);
    if (asIs) copies.find(c => c[1] === to + fullOf(whole))[0] = "originals/" + name + "/" + whole;
    // Until the new one is complete there is nothing here to publish: "clear".
    return { staged, extra, backups: hop.length, clear: to + "about.json",
      copies: [...hop.map(f => [now + keep[f][0], from + f, has.get(keep[f][0])]), ...copies] };
  }, async job => {
    // Written last: only now is this a change that can be seen or published.
    await put(bucket, to + "about.json", JSON.stringify({ at: job.stamp, id, count, from: first, total, ...(whole && { whole: true }) }));
    await bucket.delete(job.staged.map(f => from + f));
  });
}
/* ---- a class: this week's practice with its note, and the list of lessons ---- */
async function open(bucket, code) {
  const c = goodCode(code) && await group(bucket, code);
  if (!c) throw new Refused(404, "class");
  return c;
}
async function exist(bucket, names) {
  const found = await Promise.all(names.map(async n =>
    await lessonAbout(bucket, n) || await isLive(bucket, n)));
  return found.every(Boolean);
}
const isLive = async (bucket, name) => (await bucket.list({ prefix: "lessons/" + name + "/", limit: 1 })).objects.length > 0;
async function savePractice(bucket, { code, assignment, note, base }) {
  if (typeof assignment !== "string" || assignment.length > 1e4 || typeof note !== "string" || note.length > 500 ||
      !namesIn(assignment).every(goodName)) throw new Refused(400, "request");
  const c = await open(bucket, code), root = PRE + "classes/" + code + "/";
  if (c.base.practice !== base) throw new Refused(409, "changed");
  if (!await exist(bucket, namesIn(assignment))) throw new Refused(409, "lesson");
  if (assignment === c.assignment && note === c.note) await drop(bucket, code, "practice");
  else {
    await put(bucket, root + "assignment.txt", assignment);
    await put(bucket, root + "note.txt", note);
    await put(bucket, root + "practice.json", JSON.stringify({ at: new Date().toISOString() }));
  }
  return group(bucket, code);
}
async function saveList(bucket, { code, rows: list, base }) {
  if (!Array.isArray(list) || list.length > 1000 || !list.every(r => goodName(r) || goodFolder(r)) || new Set(list.map(r => r.toLowerCase())).size !== list.length)
    throw new Refused(400, "request");
  const names = only(list), c = await open(bucket, code);
  if (c.base.list !== base) throw new Refused(409, "changed");
  if (!namesIn(c.next.assignment).filter(n => c.next.lessons.includes(n)).every(n => names.includes(n))) throw new Refused(409, "used");
  if (!await exist(bucket, names.filter(n => !c.lessons.includes(n)))) throw new Refused(409, "lesson");
  await setList(bucket, c, list);
  return group(bucket, code);
}
async function setList(bucket, c, list) {
  if (sheet(list) === sheet(c.rows)) return drop(bucket, c.code, "list");
  const root = PRE + "classes/" + c.code + "/";
  await put(bucket, root + "lessons.txt", sheet(list));
  await put(bucket, root + "list.json", JSON.stringify({ at: new Date().toISOString() }));
}
// The .json goes first, so a half-removed change is no change.
async function drop(bucket, code, what) {
  const root = PRE + "classes/" + code + "/";
  await bucket.delete(root + what + ".json");
  await bucket.delete((what === "list" ? ["lessons.txt"] : ["assignment.txt", "note.txt"]).map(f => root + f));
}
async function clear(bucket, name) {
  const folder = PRE + "lessons/" + name + "/";
  await bucket.delete(folder + "about.json");
  const keys = (await all(bucket, folder)).map(o => o.key);
  if (keys.length) await bucket.delete(keys);
}
/* Back to what students have now. A lesson that was never live is gone. */
async function discard(bucket, { id, what, code, name, at }) {
  const now = new Date().toISOString();
  if (what === "lesson") {
    if (!goodId(id) || !goodName(name)) throw new Refused(400, "request");
    const from = PRE + "lessons/" + name + "/";
    return run(bucket, "uploads/" + id + "/", "discard " + name, async () => {
      if (!at || (await lessonAbout(bucket, name))?.at !== at) throw new Refused(409, "newer");
      if (!await isLive(bucket, name) && (await classes(bucket)).some(c => namesIn(c.next.assignment).includes(name))) throw new Refused(409, "used");
      const keys = (await all(bucket, from)).map(o => o.key);
      return { backups: keys.length, extra: [], copies: keys.map(k => [k, old30(now, id) + k]) };
    }, async () => {
      if (!await isLive(bucket, name)) for (const c of await classes(bucket))
        if (c.next.lessons.includes(name)) await setList(bucket, c, c.next.rows.filter(n => n !== name));
      // A change saved while this was copying stays.
      if ((await lessonAbout(bucket, name))?.at === at) await clear(bucket, name);
    });
  } else if (what === "practice" || what === "list") {
    const c = await open(bucket, code);
    if (c[what]?.at !== at) throw new Refused(409, "newer");
    const root = "classes/" + code + "/", was = what === "list" ? { "lessons.txt": sheet(c.next.rows) } : { "assignment.txt": c.next.assignment, "note.txt": c.next.note };
    for (const f of Object.keys(was)) await put(bucket, old30(now) + PRE + root + f, was[f]);
    await drop(bucket, code, what);
  } else throw new Refused(400, "request");
  return { more: false };
}
/* ---- only for the owner ---- */
// "at" is the change the owner looked at: a newer one is never published unseen.
async function publish(bucket, x) {
  if (x.what === "lesson") return publishLesson(bucket, x);
  const c = await open(bucket, x.code), stamp = new Date().toISOString();
  if (!["practice", "list"].includes(x.what)) throw new Refused(400, "request");
  if (!c[x.what] || c[x.what].at !== x.at) throw new Refused(409, "newer");
  const live = []; for (const n of c.next.lessons) if (await isLive(bucket, n)) live.push(n);
  if (x.what === "practice") {
    const names = namesIn(c.next.assignment);
    if (!names.every(n => live.includes(n))) throw new Refused(409, "first");
    // Lines that only a waiting change of the lesson has.
    const need = reach(c.next.assignment);
    if ((await lessons(bucket)).some(l => l.change && need.get(l.name) > l.liveCount && need.get(l.name) <= l.count)) throw new Refused(409, "first");
    await change(bucket, c, stamp, { "assignment.txt": c.next.assignment, "note.txt": c.next.note,
      "lessons.txt": sheet(names.reduce((l, n) => join(l, c.next.rows, n), c.rows)) });
    await drop(bucket, c.code, "practice");
  } else {
    // Students would lose a lesson they are asked to practise.
    if (namesIn(c.assignment).some(n => c.lessons.includes(n) && !live.includes(n))) throw new Refused(409, "practice");
    await change(bucket, c, stamp, { "lessons.txt": sheet(c.next.rows.filter(r => isFolder(r) || live.includes(r))) });
    // New lessons that are not live yet keep their place in the preview.
    if (live.length === c.next.lessons.length) await drop(bucket, c.code, "list");
  }
  return { more: false };
}
async function change(bucket, c, stamp, files) {
  const root = "classes/" + c.code + "/", old = { "lessons.txt": sheet(c.rows), "assignment.txt": c.assignment, "note.txt": c.note };
  for (const f of Object.keys(files)) if (files[f] !== old[f]) {
    await put(bucket, old30(stamp) + root + f, old[f]);
    await put(bucket, root + f, files[f]);
  }
  await bump(bucket, c.code, stamp);
}
/* Put a lesson in a class's live list: in its folder, after the lessons it
   follows there in the preview. A folder that isn't live yet comes with it. */
function join(list, order, name) {
  if (list.includes(name)) return list;
  const before = order.slice(0, order.indexOf(name)), head = before.findLastIndex(isFolder), folder = before[head];
  if (folder && !list.includes(folder)) return [...list, folder, name];
  const from = folder ? list.indexOf(folder) + 1 : 0, end = list.findIndex((r, k) => k >= from && isFolder(r)), mine = list.slice(from, end < 0 ? undefined : end);
  let i = from;
  for (const n of before.slice(head + 1)) if (mine.includes(n)) i = Math.max(i, list.indexOf(n) + 1);
  return [...list.slice(0, i), name, ...list.slice(i)];
}
async function publishLesson(bucket, { id, name, at }) {
  if (!goodId(id) || !goodName(name)) throw new Refused(400, "request");
  const from = PRE + "lessons/" + name + "/", to = "lessons/" + name + "/";
  return run(bucket, "uploads/" + id + "/", "live " + name, async () => {
    const about = await lessonAbout(bucket, name);
    if (about?.at !== at || !at) throw new Refused(409, "newer");
    // Students would be asked for lines that this change takes away.
    const asked = Math.max(0, ...(await classes(bucket)).map(c => reach(c.assignment).get(name) || 0));
    if (asked > about.count && asked <= (await lessons(bucket)).find(l => l.name === name).liveCount) throw new Refused(409, "practice");
    const files = (await all(bucket, from)).map(o => o.key.slice(from.length)).filter(f => STAGED.test(f) || FULL.test(f));
    return replacing(bucket, id, name, from, files, to);
  }, async job => {
    const stamp = job.stamp + " " + id;
    for (const c of await classes(bucket)) {
      if (c.lessons.includes(name)) { await bump(bucket, c.code, stamp); continue; }
      if (!c.next.lessons.includes(name)) continue;
      const list = join(c.rows, c.next.rows, name);
      await change(bucket, c, stamp, { "lessons.txt": sheet(list) });
      if (c.list && sheet(list) === sheet(c.next.rows)) await drop(bucket, c.code, "list");
    }
    // A change saved while this was copying stays in the preview.
    const about = await lessonAbout(bucket, name);
    if (about?.at === at) { await saveShown(bucket, name, about); await clear(bucket, name); }
  });
}
/* A new class is empty and open at once, under the name students type. */
const goodClass = s => typeof s === "string" && /^(?=.*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length >= 4 && s.length <= (s.includes("-") ? 30 : 15);
async function newClass(bucket, { name }) {
  if (!goodClass(name)) throw new Refused(400, "request");
  const code = "meerly-class-" + name, root = "classes/" + code + "/";
  if ((await bucket.list({ prefix: root, limit: 1 })).objects.length) throw new Refused(409, "taken");
  await bump(bucket, code, new Date().toISOString());
  await put(bucket, root + "lessons.txt", "");
  return group(bucket, code);
}
/* The class with its waiting changes goes to the backup. Lessons are shared and stay. */
async function dropClass(bucket, { code }) {
  await open(bucket, code);
  const root = "classes/" + code + "/", to = old30(new Date().toISOString()), keys = (await Promise.all([root, PRE + root].map(p => all(bucket, p)))).flat().map(o => o.key);
  await each(keys, k => copy(bucket, k, to + k));
  // First what makes it a class, so a half-deleted one is already closed.
  await bucket.delete(root + "lessons.txt");
  await bucket.delete(keys);
  return { more: false };
}
/* Live lessons that students get a part of: {lesson: {from, total}}. For the teacher
   page only: students have the files, and "from line" in lines.txt. */
async function shown(bucket) { return JSON.parse(await text(await bucket.get("shown.json")) || "{}"); }
async function saveShown(bucket, name, { count, from = 1, total = count }) {
  const now = await shown(bucket), was = JSON.stringify(now);
  if (from > 1 || total > count) now[name] = { from, total }; else delete now[name];
  if (JSON.stringify(now) !== was) await put(bucket, "shown.json", JSON.stringify(now, null, 1));
}
/* ---- tags, only seen by teachers: {lesson: [tags]}. In use at once. ---- */
async function tags(bucket) { return JSON.parse(await text(await bucket.get("tags.json")) || "{}"); }
async function saveTags(bucket, { name, tags: list }) {
  if (!goodName(name) || !Array.isArray(list) || list.length > 20 || !list.every(t => typeof t === "string" && t && t === t.trim() && t.length <= 40)) throw new Refused(400, "request");
  if (!await exist(bucket, [name])) throw new Refused(409, "lesson");
  const now = await tags(bucket);
  if (list.length) now[name] = [...new Set(list)]; else delete now[name];
  await bucket.put("tags.json", JSON.stringify(now, null, 1));
  return now;
}
/* ---- what students would see ---- */
// Answers like the student service, with every change in place.
async function view(bucket, q, headers) {
  const reply = (body, status = 200) => new Response(body, { status, headers });
  const json = x => { headers["Content-Type"] = "application/json"; return reply(JSON.stringify(x)); };
  const code = q.get("class") || "", c = goodCode(code) && await group(bucket, code);
  if (!c) return reply(null, 403);
  const names = new Set(c.next.lessons), root = async n => (await lessonAbout(bucket, n) ? PRE : "") + "lessons/";
  const practice = (c.practice ? PRE : "") + "classes/" + code + "/assignment.txt";
  if (q.has("file")) {
    const k = q.get("file"), full = k === "assignment.txt" ? practice : allowed(k, names) ? await root(k.split("/")[0]) + k : null;
    const o = full && await bucket.get(full);
    if (!o) return reply(null, 404);
    headers["Content-Type"] = types[k.split(".").pop().toLowerCase()];
    return reply(o.body);
  }
  const folder = q.get("folder") || "";
  if (folder) {
    if (!names.has(folder)) return reply(null, 404);
    const r = await root(folder);
    return json((await all(bucket, r + folder + "/")).map(o => [o.key.slice(r.length), o]).filter(([k]) => allowed(k, names)).map(([k, o]) => entry(k, o)));
  }
  const files = [...inFolders(sheet(c.next.rows))].map(folderEntry), o = await bucket.head(practice);
  if (o) files.push(entry("assignment.txt", o));
  return json([...files, { name: "version.txt", mimeType: "version", id: new Date().toISOString() }]);
}
async function upload(request, limit) {
  const size = +request.headers.get("Content-Length");
  if (!(size > 0) || size > limit) throw new Refused(413, "size");
  return request.body;
}

export async function teacher(request, env) {
  const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const json = (body, status = 200) => new Response(JSON.stringify(body),
    { status, headers: { ...headers, "Content-Type": "application/json" } });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...headers,
    "Access-Control-Allow-Methods": "GET, POST, PUT", "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400" } });
  const url = new URL(request.url), q = url.searchParams, bucket = env.LESSONS;
  const route = request.method + " " + url.pathname.slice("/teach/".length);
  try {
    // Without a long secret and the limiter, nothing can be published.
    if (!secretOf(env, "view") || !env.TEACHER_TRIES) throw new Refused(503, "setup");
    if (route === "POST login") {
      const { success } = await env.TEACHER_TRIES.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
      if (!success) throw new Refused(429, "wait");
      const given = (await request.text()).slice(0, 500);
      let role = "";
      for (const x of ["owner", "teacher"]) if (!role && secretOf(env, x) && await same(given, secretOf(env, x))) role = x;
      if (!role) throw new Refused(401, "passcode");
      const now = Date.now();
      return json({ pass: await pass(secretOf(env, role), role, now), owner: role === "owner",
        view: await pass(secretOf(env, "view"), "view", now) });
    }
    // The student app adds only its own ?query, so here the pass is in the path.
    const seen = /^GET view\/([a-z]+\.\d+\.[0-9a-f]+)\/$/.exec(route);
    if (seen) {
      if (await roleOf(seen[1], env, Date.now()) !== "view") return new Response(null, { status: 403, headers });
      return await view(bucket, q, { ...headers, "Referrer-Policy": "no-referrer" });
    }
    const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
    const role = await roleOf(token, env, Date.now());
    if (role !== "owner" && role !== "teacher") throw new Refused(401, "pass");
    if (route === "GET home") {
      const [c, l, t] = await Promise.all([classes(bucket), lessons(bucket), tags(bucket)]);
      return json({ classes: c, lessons: l, tags: t });
    }
    if (route === "GET lesson") return json(await openLesson(bucket, q.get("name")));
    if (route === "GET file") {
      const name = q.get("name"), file = q.get("file") || "";
      if (!goodName(name)) throw new Refused(404, "name");
      const root = TAKE.test(file) ? await lessonAbout(bucket, name) ? PRE + "lessons/" : "originals/" : SOURCE.test(file) ? "originals/" : /^(?:wavs\/)?\d{3,}\.wav$/i.test(file) ? (await lessonAbout(bucket, name) ? PRE : "") + "lessons/" : "";
      const o = root && await bucket.get(root + name + "/" + file);
      if (!o) throw new Refused(404, "file");
      return new Response(o.body, { headers: { ...headers, "Content-Type": "application/octet-stream" } });
    }
    if (route === "GET model") {
      const file = q.get("file") || "", o = /^[a-z0-9.-]+\.(?:onnx|wasm|json|traineddata)$/.test(file) && await bucket.get("models/" + file);
      if (!o) throw new Refused(404, "model");
      return new Response(o.body, { headers: { ...headers, "Content-Type": "application/octet-stream" } });
    }
    if (route === "PUT upload") {
      const id = q.get("id"), file = q.get("file") || "";
      if (!goodId(id) || !(STAGED.test(file) || FULL.test(file))) throw new Refused(400, "file");
      await bucket.put("uploads/" + id + "/" + file, await upload(request, file.endsWith(".wav") ? MAX_CLIP : MAX_TEXT));
      return json({ ok: true });
    }
    if (route === "PUT recording") {
      const name = q.get("name"), file = q.get("file") || "";
      if (!goodName(name) || !SOURCE.test(file)) throw new Refused(400, "file");
      const k = "originals/" + name + "/" + file;
      // A recording is never replaced: each one has its own name.
      if (!await bucket.head(k)) await bucket.put(k, await upload(request, MAX_RECORDING));
      return json({ ok: true });
    }
    if (route === "POST finish") return json(await finish(bucket, await request.json()));
    if (route === "POST practice") return json(await savePractice(bucket, await request.json()));
    if (route === "POST list") return json(await saveList(bucket, await request.json()));
    if (route === "POST class") {
      if (role !== "owner") throw new Refused(403, "class");
      return json(await newClass(bucket, await request.json()));
    }
    if (route === "POST dropclass") {
      if (role !== "owner") throw new Refused(403, "class");
      return json(await dropClass(bucket, await request.json()));
    }
    if (route === "POST tags") {
      if (role !== "owner") throw new Refused(403, "tags");
      return json(await saveTags(bucket, await request.json()));
    }
    if (route === "POST discard") return json(await discard(bucket, await request.json()));
    if (route === "POST publish") {
      if (role !== "owner") throw new Refused(403, "owner");
      return json(await publish(bucket, await request.json()));
    }
    throw new Refused(404, "route");
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.message }, e.status);
    return json({ error: "failed" }, 503);
  }
}
