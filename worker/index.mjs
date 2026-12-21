// Publish only the pilot prefix. Keep the bucket itself private.
const root = "pilot/";
const part = /^[^./\\][^/\\]*$/u;
const types = {wav:"audio/wav", mp3:"audio/mpeg", m4a:"audio/mp4", txt:"text/plain; charset=utf-8"};
function allowed(key) {
  if (key === "assignment.txt") return true;
  const [folder, ...rest] = key.split("/");
  return part.test(folder) &&
    /^(?:(?:wavs\/)?\d{3,}\.wav|000\s*-\s*full\.(?:wav|mp3|m4a)|(?:lines|captions(?:-devanagari)?)\.txt)$/i.test(rest.join("/"));
}
async function list(bucket, folder) {
  const prefix = root + (folder ? folder + "/" : "");
  const files = [];
  let cursor;
  do {
    const page = await bucket.list({prefix, cursor, delimiter:folder ? undefined : "/"});
    for (const path of page.delimitedPrefixes || []) {
      const name = path.slice(root.length,-1);
      if (part.test(name)) files.push({id:name,name,mimeType:"folder"});
    }
    for (const obj of page.objects) {
      const key = obj.key.slice(root.length);
      if (!allowed(key)) continue;
      const name = key.split("/").pop();
      files.push({name,size:obj.size,mimeType:types[name.split(".").pop().toLowerCase()],
        id:"?file="+encodeURIComponent(key)+"&v="+encodeURIComponent(obj.etag)});
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return files;
}
export default {
  async fetch(request, env) {
    const headers = {"Access-Control-Allow-Origin":"*", "Cache-Control":"no-store",
      "X-Content-Type-Options":"nosniff"};
    const reply = (body,status=200) => new Response(body,{status,headers});
    if (request.method !== "GET") return reply(null,405);
    const q = new URL(request.url).searchParams;
    try {
      if (q.has("file")) {
        const key = q.get("file");
        if (!allowed(key)) return reply(null,404);
        const obj = await env.LESSONS.get(root + key);
        if (!obj) return reply(null,404);
        if (q.get("v") !== obj.etag) return reply(null,409);
        headers["Content-Type"] = types[key.split(".").pop().toLowerCase()];
        return reply(obj.body);
      }
      const folder = q.get("folder") || "";
      if (folder && !part.test(folder)) return reply(null,400);
      headers["Content-Type"] = "application/json";
      return reply(JSON.stringify(await list(env.LESSONS,folder)));
    } catch {
      return reply(null,503);
    }
  }
};
