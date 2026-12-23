/* Meerly offline: app shell + bundled lesson cached, so the
   home-screen app opens and plays Hare Rama without a network.
   Bump CACHE when shipping changes so old shells are dropped. */
var CACHE="meerly-v99";
var SHELL=[
  "./","index.html",
  "css/colors.css","styles.css","config.js",
  "manifest.webmanifest",
  "assets/mirabai.js","assets/mirabai.webp","assets/bundled-lesson.js",
  "assets/lessons/hare-rama/line-1.mp3",
  "assets/lessons/hare-rama/line-2.mp3",
  "assets/icon-192.png","assets/icon-512.png",
  "assets/apple-touch-icon.png",
  "worker/rules.js","js/shared/ui.js","js/shared/helpers.js",
  "js/student/views.js","js/student/practice-lines.js","js/student/downloads.js","js/student/state.js","js/student/lessons-drive.js",
  "js/student/waveform-controls.js","js/student/lesson-lines.js",
  "js/student/playback.js","js/student/controls-settings.js",
  "js/student/connect-settings.js",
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
  if(url.origin!==self.location.origin)return; /* Drive/Google: network */
  if(url.pathname.endsWith("/branch.txt"))return; /* Live deployment metadata */
  /* Dynamic install manifest: ?folder= must survive Add to Home
     Screen (static start_url drops it; home-screen storage is
     separate from Safari). Names/icons match the static files. */
  if(/\/manifest\.webmanifest$/.test(url.pathname)){
    var code=url.searchParams.get("class")||"";
    var useClass=/^[A-Za-z0-9_-]{4,128}$/.test(code);
    var folder=useClass?code:url.searchParams.get("folder")||"";
    if(useClass||/^[A-Za-z0-9_-]{10,}$/.test(folder)){
      var man={
        name:"Meerly \u2014 More than just practice",short_name:"Meerly",
        id:".",start_url:(useClass?".?class=":".?folder=")+encodeURIComponent(folder),
        scope:".",display:"standalone",
        background_color:"#fffaf0",theme_color:"#6d1220",
        icons:[{src:"assets/icon-192.png",sizes:"192x192",type:"image/png"},
               {src:"assets/icon-512.png",sizes:"512x512",type:"image/png"}]
      };
      e.respondWith(new Response(JSON.stringify(man),{
        headers:{"Content-Type":"application/manifest+json"}}));
      return;
    }
  }
  /* lessons are always latest: Drive is cross-origin (network
     above); same-origin lesson audio is network-first, cache
     only as offline fallback — never serve stale lessons */
  if(/\/assets\/lessons\//.test(url.pathname)){
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var copy=r.clone();
        caches.open(CACHE).then(function(c){c.put(req,copy)});}
      return r;
    }).catch(function(){return caches.match(req)}));
    return;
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
