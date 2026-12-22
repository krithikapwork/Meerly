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
