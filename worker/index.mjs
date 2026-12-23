import {teacher} from "./teacher.mjs";
import {allowed,entry,types,inFolders,folderEntry} from "./files.mjs";
// Keep the entire bucket private. A class link grants read access only to
// folders listed in that class's lessons.txt, including for direct clip URLs.
const part = /^[^./\\\r\n][^/\\\r\n]*$/u;
async function list(bucket, folder, names) {
  const files = [];
  let cursor;
  do {
    const page = await bucket.list({prefix:"lessons/"+folder+"/", cursor});
    for (const obj of page.objects) {
      const key = obj.key.slice("lessons/".length);
      if (allowed(key,names)) files.push(entry(key,obj));
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return files;
}
export default {
  async fetch(request, env) {
    if(new URL(request.url).pathname.startsWith("/teach/"))return teacher(request,env);
    const headers = {"Access-Control-Allow-Origin":"*", "Cache-Control":"no-store",
      "X-Content-Type-Options":"nosniff"};
    const reply = (body,status=200) => new Response(body,{status,headers});
    if (request.method !== "GET") return reply(null,405);
    const q = new URL(request.url).searchParams;
    const code=q.get("class")||"";
    if(!/^[A-Za-z0-9_-]{16,128}$/.test(code))return reply(null,403);
    const bucket=env.LESSONS, root="classes/"+code+"/";
    try {
      const access=await bucket.get(root+"lessons.txt");
      if(!access)return reply(null,403);
      const lessons=[...inFolders(await access.text())].filter(([n])=>part.test(n));
      const names=new Set(lessons.map(([n])=>n));
      if (q.has("file")) {
        const key = q.get("file");
        const assignment=key==="assignment.txt";
        if (!assignment && !allowed(key,names)) return reply(null,404);
        const obj = await bucket.get((assignment?root:"lessons/")+key);
        if (!obj) return reply(null,404);
        if (q.get("v") !== obj.etag) return reply(null,409);
        headers["Content-Type"] = types[key.split(".").pop().toLowerCase()];
        return reply(obj.body);
      }
      const folder = q.get("folder") || "";
      headers["Content-Type"] = "application/json";
      if(folder){
        if(!names.has(folder))return reply(null,404);
        return reply(JSON.stringify(await list(bucket,folder,names)));
      }
      const [assignment,version]=await Promise.all([
        bucket.head(root+"assignment.txt"),bucket.head(root+"version.txt")]);
      const files=lessons.map(folderEntry);
      if(assignment) files.push(entry("assignment.txt",assignment));
      files.push({name:"version.txt",mimeType:"version",id:version?.etag||"initial"});
      return reply(JSON.stringify(files));
    } catch {
      return reply(null,503);
    }
  }
};
