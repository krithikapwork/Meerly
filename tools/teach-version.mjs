// Stamps teach.html with a version made from the files it loads, so a phone never
// mixes old and new ones. Run after changing the teacher page: node tools/teach-version.mjs
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
const at=f=>new URL("../"+f,import.meta.url),FILE=/(?:href|src)="([^"?]+)\?v=\w+"/g;
export function stamped(){
  const html=readFileSync(at("teach.html"),"utf8"),plain=html.replace(/\?v=\w+"/g,'?v=0"'),h=createHash("sha256").update(plain);
  for(const [,f] of html.matchAll(FILE))h.update(readFileSync(at(f)));
  return[html,plain.replaceAll('?v=0"','?v='+h.digest("hex").slice(0,8)+'"')];
}
if(process.argv[1]&&import.meta.url.endsWith("/"+process.argv[1].split("/").pop()))writeFileSync(at("teach.html"),stamped()[1]);
