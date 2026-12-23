/* Meerly offline: the app itself is kept on the phone, so the
   home-screen app opens without a network.
   Bump CACHE when shipping changes so old shells are dropped. */
var CACHE="meerly-v100";
var SHELL=[
  "./","index.html",
  "css/colors.css","styles.css","config.js",
  "manifest.webmanifest",
  "assets/mirabai.js","assets/mirabai.webp",
  "assets/icon-192.png","assets/icon-512.png",
  "assets/apple-touch-icon.png",
  "worker/rules.js","js/shared/ui.js","js/shared/helpers.js",
  "js/student/views.js","js/student/practice-lines.js","js/student/downloads.js","js/student/state.js","js/student/lessons.js",
  "js/student/waveform-controls.js","js/student/lesson-lines.js",
  "js/student/playback.js","js/student/controls.js",
  "js/student/start.js",
  "js/shared/youtube.js",
  "js/student/youtube-playback.js",
  "js/shared/full-song.js"
];
self.addEventListener("install",function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(SHELL.map(function(u){
      return c.add(u).catch(function(){});
    }));
  }).then(function(){return self.skipWaiting()}));
});
self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){
      return k!==CACHE&&/^meerly-v[0-9]+$/.test(k)?caches.delete(k):null;
    }));
  }).then(function(){return self.clients.claim()}));
});
self.addEventListener("fetch",function(e){
  var req=e.request;
  if(req.method!=="GET")return;
  var url=new URL(req.url);
  if(url.origin!==self.location.origin)return; /* lessons: read by the app */
  if(url.pathname.endsWith("/branch.txt"))return; /* Live deployment metadata */
  /* The installed app opens the class it was installed from. */
  if(/\/manifest\.webmanifest$/.test(url.pathname)){
    var code=url.searchParams.get("class")||"";
    if(/^[A-Za-z0-9_-]{4,128}$/.test(code)){
      e.respondWith(fetch("manifest.webmanifest").catch(function(){return caches.match("manifest.webmanifest")}).then(function(r){return r.json()}).then(function(man){
        man.id=".";man.start_url=".?class="+encodeURIComponent(code);
        return new Response(JSON.stringify(man),{headers:{"Content-Type":"application/manifest+json"}})}));
      return;
    }
  }
  if(/\.(css|html|js)(\?|$)/.test(url.pathname+url.search)){
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var copy=r.clone();
        caches.open(CACHE).then(function(c){c.put(req,copy)});}
      return r;
    }).catch(function(){return caches.match(req,{ignoreSearch:true})}));
    return;
  }
  if(req.mode==="navigate"){
    /* no-cache: ask the host, so a new release is not held back by
       the browser's own copy of the page. */
    e.respondWith(fetch(req,{cache:"no-cache"}).then(function(r){
      var copy=r.clone();
      caches.open(CACHE).then(function(c){c.put(req,copy)});
      return r;
    }).catch(function(){
      /* Offline: this exact page, else the app shell. The query
         (?class=) may differ from the copy cached at install. */
      return caches.match(req).then(function(hit){
        return hit||caches.match(req,{ignoreSearch:true})})}));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    var net=fetch(req).then(function(r){
      if(r&&r.ok){var copy=r.clone();
        caches.open(CACHE).then(function(c){c.put(req,copy)});}
      return r;
    }).catch(function(){return hit});
    return hit||net;
  }));
});
