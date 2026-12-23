// Which files of a lesson a class may read, and how they are listed.
export const types = {wav:"audio/wav", mp3:"audio/mpeg", m4a:"audio/mp4", txt:"text/plain; charset=utf-8"};
export function allowed(key, names) {
  const [folder, ...rest] = key.split("/");
  return names.has(folder) &&
    /^(?:(?:wavs\/)?\d{3,}\.wav|000\s*-\s*full\.(?:wav|mp3|m4a)|(?:lines|captions(?:-devanagari)?)\.txt)$/i.test(rest.join("/"));
}
export function entry(key, obj) {
  const name=key.split("/").pop();
  return {name,size:obj.size,mimeType:types[name.split(".").pop().toLowerCase()],
    id:"?file="+encodeURIComponent(key)+"&v="+encodeURIComponent(obj.etag)};
}
/* A class's lessons.txt: a lesson on each row, and "# Name" starts a folder.
   Gives each lesson with its folder, "" for none. */
export function inFolders(text) {
  const out = new Map(); let folder = "";
  for (const r of text.split(/\r?\n/).map(s => s.trim()).filter(Boolean))
    if (r[0] === "#") folder = r.slice(1).trim(); else if (!out.has(r)) out.set(r, folder);
  return out;
}
export const folderEntry = ([name, group]) => ({ id: name, name, mimeType: "folder", ...(group && { group }) });
