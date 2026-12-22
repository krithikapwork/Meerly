// Everything the teacher page can do. The passcode is the Worker secret
// TEACHER_PASSCODE. Signing in is rate limited and returns a pass that lasts
// 12 hours; changing the secret ends every pass.
const enc = new TextEncoder();
const HOURS = 12, MAX_LINES = 200, MAX_CLIP = 25e6, MAX_TEXT = 3e5, MAX_RECORDING = 95e6;
const goodName = s => typeof s === "string" && s === s.trim() && s.length <= 80 &&
  /^[^./\\\u0000-\u001f][^/\\\u0000-\u001f]*$/u.test(s) && !/^(?:lines?\s*)?\d+\s*(?:[-–—]\s*\d+)?$/i.test(s);
const goodCode = s => /^[A-Za-z0-9_-]{16,128}$/.test(s || "");
const goodId = s => /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(s || "");
const STAGED = /^(?:\d{3}\.wav|(?:lines|captions(?:-devanagari)?)\.txt|notes\.json)$/;
const SOURCE = /^[0-9a-f]{8}-recording\.(?:wav|mp3|m4a|aac|ogg|flac|mp4|webm)$/;
const type = f => /\.wav$/.test(f) ? "audio/wav" : /\.txt$/.test(f) ? "text/plain; charset=utf-8" : "application/octet-stream";
const rows = t => t.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const text = async o => o ? await o.text() : "";
class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, "0")).join("");
const key = secret => crypto.subtle.importKey("raw", enc.encode("meerly-teacher:" + secret),
  { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
async function pass(secret, now) {
  const until = String(now + HOURS * 3600e3);
  return until + "." + hex(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(until)));
}
async function valid(token, secret, now) {
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(token);
  if (!m || +m[1] < now) return false;
  return crypto.subtle.verify("HMAC", await key(secret),
    Uint8Array.from(m[2].match(/../g), x => parseInt(x, 16)), enc.encode(m[1]));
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
async function copy(bucket, from, to) {
  const o = await bucket.get(from);
  if (!o) throw new Refused(409, "missing");
  await bucket.put(to, o.body, { httpMetadata: { contentType: type(to) } });
}
async function classes(bucket) {
  const codes = (await all(bucket, "classes/")).map(o => /^classes\/([^/]+)\/lessons\.txt$/.exec(o.key))
    .filter(m => m && goodCode(m[1])).map(m => m[1]);
  return Promise.all(codes.map(async code => {
    const [l, a] = await Promise.all(["lessons.txt", "assignment.txt"].map(f => bucket.get("classes/" + code + "/" + f)));
    return { code, lessons: rows(await text(l)), assignment: await text(a), base: (l?.etag || "") + "/" + (a?.etag || "") };
  }));
}
async function lessons(bucket) {
  const found = new Map();
  for (const o of await all(bucket, "lessons/")) {
    const [name, ...rest] = o.key.slice(8).split("/"), file = rest.join("/");
    if (!file || !goodName(name)) continue;
    const l = found.get(name) || { name, count: 0, video: false, lines: false };
    if (/^(?:wavs\/)?\d{3,}\.wav$/i.test(file)) l.count++;
    if (file === "lines.txt") l.lines = true;
    found.set(name, l);
  }
  await each([...found.values()].filter(l => !l.count && l.lines), async l => {
    const t = await text(await bucket.get("lessons/" + l.name + "/lines.txt"));
    l.video = /youtu\.?be/i.test(t);
    l.count = rows(t).filter(r => /^[\d:.]+\s*[-–]\s*[\d:.]+/.test(r)).length;
  });
  return [...found.values()].map(({ name, count, video }) => ({ name, count, video }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
const bump = (bucket, code, stamp) => bucket.put("classes/" + code + "/version.txt", stamp);

async function openLesson(bucket, name) {
  if (!goodName(name)) throw new Refused(404, "name");
  const prefix = "lessons/" + name + "/", keys = (await all(bucket, prefix)).map(o => o.key.slice(prefix.length));
  const read = f => keys.includes(f) ? bucket.get(prefix + f).then(text) : "";
  const [captions, devanagari, lines] = await Promise.all(["captions.txt", "captions-devanagari.txt", "lines.txt"].map(read));
  const clips = keys.filter(k => /^(?:wavs\/)?\d{3,}\.wav$/i.test(k)).sort();
  const source = rows(lines)[1] || "";
  const kept = SOURCE.test(source) && await bucket.head("originals/" + name + "/" + source);
  const notes = await text(await bucket.get("originals/" + name + "/notes.json"));
  return { captions, devanagari, lines, clips, notes, source: kept ? source : "" };
}
// Uploads wait in uploads/<id>/ and only a complete set replaces a lesson.
// Each call copies a few files and says whether there is more, which keeps it
// inside the free plan's limits. The list of copies is written down first, so
// repeating a call after a lost connection carries on from the same place.
const STEP = 25;
async function finish(bucket, { id, name, count, replace }) {
  if (!goodId(id) || !goodName(name) || !Number.isInteger(count) || count < 1 || count > MAX_LINES)
    throw new Refused(400, "request");
  const from = "uploads/" + id + "/", to = "lessons/" + name + "/";
  if (await bucket.head(from + "done")) return { more: false };
  let job = JSON.parse(await text(await bucket.get(from + "job")) || "null");
  if (!job) {
    const staged = (await all(bucket, from)).map(o => o.key.slice(from.length)).filter(f => STAGED.test(f));
    const clips = staged.filter(f => f.endsWith(".wav")).sort();
    if (!staged.includes("captions.txt") || clips.length !== count ||
        clips.some((f, i) => f !== String(i + 1).padStart(3, "0") + ".wav")) throw new Refused(409, "incomplete");
    const old = (await all(bucket, to)).map(o => o.key);
    if (old.length && !replace) throw new Refused(409, "exists");
    const stamp = new Date().toISOString(), backup = "originals/backup-" + stamp.slice(0, 10) + "-" + id.slice(0, 8) + "/" + name + "/";
    const saved = old.map(k => [k, backup + k.slice(to.length)]);
    // Teachers' notes stay out of the folder that students read.
    const notes = "originals/" + name + "/notes.json";
    if (await bucket.head(notes)) saved.push([notes, backup + "notes.json"]);
    job = { name, stamp, next: 0, backups: saved.length, copies: [...saved,
      ...staged.map(f => [from + f, f === "notes.json" ? notes : to + f])], extra: old.filter(k => !staged.includes(k.slice(to.length))) };
  } else if (job.name !== name) throw new Refused(400, "request");
  // A step never mixes the two, so nothing is replaced before its backup exists.
  const end = Math.min(job.next + STEP, job.next < job.backups ? job.backups : job.copies.length);
  await bucket.put(from + "job", JSON.stringify(job));
  await each(job.copies.slice(job.next, end), c => copy(bucket, ...c));
  job.next = end;
  if (end < job.copies.length) {
    await bucket.put(from + "job", JSON.stringify(job));
    return { more: true };
  }
  if (job.extra.length) await bucket.delete(job.extra);
  for (const c of await classes(bucket)) if (c.lessons.includes(name)) await bump(bucket, c.code, job.stamp + " " + id);
  await bucket.put(from + "done", job.stamp);
  await bucket.delete([...job.copies.slice(job.backups).map(c => c[0]), from + "job"]);
  return { more: false };
}
async function practice(bucket, { code, assignment, base, names }) {
  if (!goodCode(code) || typeof assignment !== "string" || assignment.length > 1e4 ||
      !Array.isArray(names) || names.length > 100 || !names.every(goodName)) throw new Refused(400, "request");
  const now = (await classes(bucket)).find(c => c.code === code);
  if (!now) throw new Refused(404, "class");
  if (now.base !== base) throw new Refused(409, "changed");
  const have = new Set((await lessons(bucket)).map(l => l.name));
  if (!names.every(n => have.has(n))) throw new Refused(409, "lesson");
  const root = "classes/" + code + "/", stamp = new Date().toISOString(), put = (k, v) =>
    bucket.put(k, v, { httpMetadata: { contentType: type(k) } });
  const added = [...new Set(names)].filter(n => !now.lessons.includes(n));
  const kept = "originals/" + root + stamp.replace(/:/g, "-") + "-";
  await put(kept + "assignment.txt", now.assignment);
  if (added.length) {
    await put(kept + "lessons.txt", now.lessons.join("\n") + "\n");
    await put(root + "lessons.txt", [...now.lessons, ...added].join("\n") + "\n");
  }
  await put(root + "assignment.txt", assignment);
  await bump(bucket, code, stamp);
  return (await classes(bucket)).find(c => c.code === code);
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
  const url = new URL(request.url), q = url.searchParams, bucket = env.LESSONS, secret = env.TEACHER_PASSCODE || "";
  const route = request.method + " " + url.pathname.slice("/teach/".length);
  try {
    // Without a long secret and the limiter, nothing can be published.
    if (secret.length < 16 || !env.TEACHER_TRIES) throw new Refused(503, "setup");
    if (route === "POST login") {
      const { success } = await env.TEACHER_TRIES.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
      if (!success) throw new Refused(429, "wait");
      const given = (await request.text()).slice(0, 500);
      if (!await same(given, secret)) throw new Refused(401, "passcode");
      return json({ pass: await pass(secret, Date.now()) });
    }
    const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
    if (!await valid(token, secret, Date.now())) throw new Refused(401, "pass");
    if (route === "GET home") {
      const [c, l] = await Promise.all([classes(bucket), lessons(bucket)]);
      return json({ classes: c, lessons: l });
    }
    if (route === "GET lesson") return json(await openLesson(bucket, q.get("name")));
    if (route === "GET file") {
      const name = q.get("name"), file = q.get("file") || "";
      if (!goodName(name)) throw new Refused(404, "name");
      const root = SOURCE.test(file) ? "originals/" : /^(?:wavs\/)?\d{3,}\.wav$/i.test(file) ? "lessons/" : "";
      const o = root && await bucket.get(root + name + "/" + file);
      if (!o) throw new Refused(404, "file");
      return new Response(o.body, { headers: { ...headers, "Content-Type": "application/octet-stream" } });
    }
    if (route === "GET model") {
      const file = q.get("file") || "", o = /^[a-z0-9.-]+\.(?:onnx|wasm|json)$/.test(file) && await bucket.get("models/" + file);
      if (!o) throw new Refused(404, "model");
      return new Response(o.body, { headers: { ...headers, "Content-Type": "application/octet-stream" } });
    }
    if (route === "PUT upload") {
      const id = q.get("id"), file = q.get("file") || "";
      if (!goodId(id) || !STAGED.test(file)) throw new Refused(400, "file");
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
    if (route === "POST practice") return json(await practice(bucket, await request.json()));
    throw new Refused(404, "route");
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.message }, e.status);
    return json({ error: "failed" }, 503);
  }
}
