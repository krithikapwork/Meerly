/* Teacher: Google sign-in + Drive API, loading lessons. */
(function(M){
/* ---- Google sign-in + Drive ---- */
M.api=function api(path,opts){
  opts=opts||{};opts.headers=Object.assign({Authorization:"Bearer "+M.token},opts.headers||{});
  return fetch("https://www.googleapis.com/drive/v3/"+path,opts).then(function(r){
    if(r.status===401){M.clearCachedToken();var e=new Error("drive");e.status=401;throw e}
    if(!r.ok)throw new Error("drive");return r.status===204?null:r.json()});
}
M.driveList=function driveList(parent){
  var q=encodeURIComponent("'"+parent+"' in parents and trashed=false");
  return M.api("files?q="+q+"&fields=files(id,name,mimeType,size)&orderBy=name&pageSize=1000")
    .then(function(j){return (Array.isArray(j.files)?j.files:[]).filter(function(f){return f&&f.id&&f.name})});
}
M.createFolder=function createFolder(name,parent){
  var meta={name:name,mimeType:"application/vnd.google-apps.folder"};
  if(parent)meta.parents=[parent];
  return M.api("files?fields=id,name",{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify(meta)});
}
M.loadDriveLessons=async function loadDriveLessons(){
  var q=encodeURIComponent("name='Meerly Lessons' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  var found=await M.api("files?q="+q+"&fields=files(id,name)&pageSize=10");
  M.rootId=found.files&&found.files.length?found.files[0].id:(await M.createFolder("Meerly Lessons")).id;
  var top=await M.driveList(M.rootId),
      folders=top.filter(function(f){return /folder/.test(f.mimeType||"")});
  /* current lesson: assignment.txt lives in this root folder,
     beside the lesson folders; read it back for the panel */
  if(M.readDriveAssignment){
    try{await M.readDriveAssignment(top)}catch(e){}}
  var loaded=[];
  for(var i=0;i<folders.length;i++){
   try{
    var fs=await M.driveList(folders[i].id);
    /* Same precedence as the student read (see
       lessons-drive.js): lines.txt YouTube, then line wavs +
       full/manifest (Prahlada), then legacy full segments,
       then legacy YouTube marker, then plain media. Captions
       separate for every type; legacy embedded/filename
       captions are fallback only. */
    var FS=window.MeerlyFullSong,CAP=window.MeerlyCaptions;
    function firstT(pred){return fs.filter(pred)[0]||null}
    var fullFile=firstT(function(f){return FS.isFullFile(f)}),
        linesFile=firstT(function(f){return FS.isLinesFile(f)}),
        legacyLinesFile=firstT(function(f){
          return FS.isLegacyLinesFile(f)}),
        capFile=firstT(function(f){return CAP.isFile(f)}),
        capDevFile=firstT(function(f){
          return CAP.isDevanagariFile(f)});
    var mediaFiles=fs.filter(function(f){
      return (/audio|video/.test(f.mimeType||"")||
        /\.(wav|mp3|m4a|aac|ogg|opus|flac|mp4|mov|webm)$/i
          .test(f.name||""))&&!FS.isFullFile(f)});
    async function textT(file){
      if(!file)return null;
      try{
        var r=await fetch(
          "https://www.googleapis.com/drive/v3/files/"+file.id+
          "?alt=media",
          {headers:{Authorization:"Bearer "+M.token}});
        return r.ok?await r.text():null;
      }catch(e){return null}
    }
    var linesText=await textT(linesFile),
        legacyText=await textT(legacyLinesFile),
        capsText=await textT(capFile),
        capsDevText=await textT(capDevFile);
    var caps=capsText==null?null:CAP.parse(capsText),
        capsDev=capsDevText==null?null:CAP.parse(capsDevText);
    function applyCapsT(lesson){
      if(caps){lesson.captionsFileId=capFile.id;
        lesson.extraCaptions=CAP.apply(lesson.lines,caps)}
      if(capsDev){lesson.captionsDevFileId=capDevFile.id;
        lesson.extraCaptionsDevanagari=
          CAP.applyDevanagari(lesson.lines,capsDev)}
      return lesson;
    }
    function baseT(){
      return{id:folders[i].id,name:folders[i].name,
        driveName:folders[i].name,
        captionsFileId:null,captionsDevFileId:null,
        extraCaptions:[],extraCaptionsDevanagari:[]};
    }
    var ytParsed=linesText?
      window.MeerlyYouTube.parseMarkers(linesText):null;
    if(ytParsed){
      var ytLesson=baseT();
      ytLesson.type="youtube";
      ytLesson.youtubeId=ytParsed.youtubeId;
      ytLesson.linesFileId=linesFile.id;
      ytLesson.lines=ytParsed.lines.map(function(l,k){
        return Object.assign({},l,{num:k+1,ytDrive:true,size:0})});
      loaded.push(applyCapsT(ytLesson));
      continue;
    }
    var fullParsed=(linesText?FS.parseManifest(linesText):null)||
      (legacyText?FS.parseManifest(legacyText):null);
    function fullBaseT(){
      var l=baseT();
      l.type="full";
      l.fullId=fullFile?fullFile.id:null;
      l.fullName=fullFile?fullFile.name:null;
      l.fullExt=fullFile?
        ((fullFile.name.match(/(\.[^.]+)$/)||[])[1]||".m4a")
          .toLowerCase():null;
      l.fullMime=fullFile?fullFile.mimeType:null;
      l.fullSize=fullFile?(+fullFile.size||0):0;
      l.linesFileId=linesFile?linesFile.id:null;
      l.legacyLinesFileId=legacyLinesFile?legacyLinesFile.id:null;
      l.fullDur=fullParsed?fullParsed.lines.reduce(
        function(a,x){return Math.max(a,x.fsEnd)},0):0;
      return l;
    }
    if(mediaFiles.length&&(fullFile||fullParsed)){
      var wavLesson=fullBaseT();
      wavLesson.lines=mediaFiles.map(function(f){
        var m=String(f.name||"").match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
        return{id:f.id,name:f.name,mimeType:f.mimeType,
          num:m?+m[1]:999,
          caption:m&&m[2]?m[2]:
            String(f.name||"").replace(/\.[^.]+$/,""),
          size:+f.size||0,src:null,segment:false,fsDrive:true};
      }).sort(function(a,b){return a.num-b.num||
        String(a.name||"").localeCompare(String(b.name||""))});
      wavLesson.lines.forEach(function(l,k){
        var t=fullParsed&&fullParsed.lines[k];
        l.num=k+1;
        if(t){l.fsStart=t.fsStart;l.fsEnd=t.fsEnd;l.dur=t.dur;
          if(t.caption)l.caption=t.caption}
      });
      loaded.push(applyCapsT(wavLesson));
      continue;
    }
    if(fullFile&&fullParsed){
      var segLesson=fullBaseT();
      segLesson.lines=fullParsed.lines.map(function(x,k){
        return{num:k+1,caption:x.caption,fsStart:x.fsStart,
          fsEnd:x.fsEnd,dur:x.dur,size:0,id:fullFile.id,
          fsDrive:true,segment:true,
          mimeType:fullFile.mimeType,src:null}});
      loaded.push(applyCapsT(segLesson));
      continue;
    }
    var ytFiles=window.MeerlyYouTube.markerCandidates(
      fs,folders[i].name).filter(function(f){
        return !linesFile||f.id!==linesFile.id});
    var ytDone=false;
    for(var yi=0;yi<ytFiles.length&&!ytDone;yi++){
      var ytText=await textT(ytFiles[yi]);
      var parsed=ytText?
        window.MeerlyYouTube.parseMarkers(ytText):null;
      if(parsed){
        var legacyYt=baseT();
        legacyYt.type="youtube";
        legacyYt.youtubeId=parsed.youtubeId;
        legacyYt.ytFileId=ytFiles[yi].id;
        legacyYt.ytFileName=ytFiles[yi].name;
        legacyYt.lines=parsed.lines.map(function(l,k){
          return Object.assign({},l,{num:k+1,ytDrive:true,size:0})});
        loaded.push(applyCapsT(legacyYt));
        ytDone=true;
      }
    }
    if(ytDone)continue;
    /* stray/malformed entries are skipped; usable media is kept */
    var mediaLesson=baseT();
    mediaLesson.lines=mediaFiles.map(function(f){
      var m=String(f.name||"").match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
      return{id:f.id,name:f.name,mimeType:f.mimeType,
        num:m?+m[1]:999,
        caption:m&&m[2]?m[2]:
          String(f.name||"").replace(/\.[^.]+$/,""),
        size:+f.size||0,src:null};
    }).sort(function(a,b){return a.num-b.num||
      String(a.name||"").localeCompare(String(b.name||""))});
    loaded.push(applyCapsT(mediaLesson));
   }catch(e){/* one unreadable lesson must not break the others */}
  }
  if(!loaded.some(function(l){return l.name.toLowerCase()===window.MEERLY_BUNDLED.name.toLowerCase()}))
    loaded.unshift(M.bundledLesson());
  /* local-first: unsynced local lessons win over the Drive copy,
     and locally deleted lessons stay deleted until Push */
  var tomb=M.pendingLessonDeletes?M.pendingLessonDeletes():[];
  loaded=loaded.filter(function(d){
    return !tomb.some(function(p){return p.id===d.id})});
  var localKeep=M.tLessons.filter(function(l){
    return !l.bundled&&(l.unsynced||(l.pendingDeletes&&l.pendingDeletes.length)||
      (!l.id&&!loaded.some(function(d){
        return d.name.toLowerCase()===l.name.toLowerCase()})))});
  /* Name collision: an unpushed local lesson whose name matches
     a DIFFERENT Drive folder is not that lesson — never merge or
     overwrite it. Both stay visible; the local one stays orange
     with a plain rename message until renamed and pushed. The
     same tracked folder (same id) is the normal update path. */
  localKeep.forEach(function(l){
    l.nameConflict=loaded.some(function(d){
      return d.id&&d.id!==l.id&&
        String(d.name||"").trim().toLowerCase()===
        String(l.name||"").trim().toLowerCase()});
    if(l.nameConflict)l.unsynced=true});
  loaded=loaded.filter(function(d){
    return !localKeep.some(function(l){return l.id&&l.id===d.id})});
  M.tLessons=loaded.concat(localKeep);M.picked=0;M.saveLocal();
}
M.signingIn=false;
M.paintSignin=function paintSignin(){M.$("googleSigninBtn").disabled=M.signingIn}
/* Token persistence (teacher page only): Google access tokens
   live ~1 hour. Cache token + expiry locally so reopening the
   teacher link goes straight to Your lessons while valid;
   when expired, try a silent refresh before showing sign-in.
   Sign out / a 401 clears the cache. */
M.TOKEN_KEY="meerlyTeacherToken";
M.cacheToken=function cacheToken(r){
  M.token=r.access_token;
  try{localStorage.setItem(M.TOKEN_KEY,JSON.stringify(
    {token:r.access_token,exp:Date.now()+(+r.expires_in||3600)*1000}))}catch(e){}
};
M.cachedToken=function cachedToken(){
  try{var c=JSON.parse(localStorage.getItem(M.TOKEN_KEY)||"null");
    if(c&&c.token&&c.exp>Date.now()+30000)return c;
    if(c&&c.token)return{token:c.token,exp:c.exp,expired:true};
  }catch(e){}
  return null};
M.clearCachedToken=function clearCachedToken(){
  M.token=null;M.entered=false;
  try{localStorage.removeItem(M.TOKEN_KEY)}catch(e){}
  var so=M.$("signOutBtn");if(so)so.classList.add("hidden");
  /* a background 401 must not yank her out of student view */
  var tv=M.$("teacherView");
  if(M.show&&(!tv||!tv.classList.contains("hidden")))
    M.show("tSigninScreen")};
M.enterTeacher=async function enterTeacher(){
  M.entered=true;
  try{await M.loadLocal()}catch(e){}
  var tv=M.$("teacherView");
  if(tv&&tv.classList.contains("hidden")){
    /* silent refresh finished while she is in student view:
       token is cached, lessons load, screen stays put */
    try{await M.loadDriveLessons()}catch(e){}
    return}
  M.renderTeacherLessons();
  try{await M.loadDriveLessons();M.renderTeacherLessons()}
  catch(e){if(e&&e.status===401)return;
    var ds=M.$("tDriveStatus");
    if(ds)ds.textContent="Couldn't open your Drive. Try again."}
};
M.requestToken=function requestToken(silent){
  if(M.signingIn)return;
  if(!M.CFG.GOOGLE_CLIENT_ID){if(!silent)M.signinMsg("Google sign-in isn't connected yet.");return}
  if(!window.google||!google.accounts){
    if(!silent)M.signinMsg("Couldn't reach Google. Try again.");return}
  M.signinMsg("");M.signingIn=true;M.paintSignin();
  var tc=google.accounts.oauth2.initTokenClient({
    client_id:M.CFG.GOOGLE_CLIENT_ID,
    scope:"https://www.googleapis.com/auth/drive.file",
    callback:function(r){
      M.signingIn=false;M.paintSignin();
      if(!r||!r.access_token){
        M.signinMsg(silent?"Sign-in expired. Sign in again.":
          "Sign-in didn't finish. Try again.");
        return}
      M.cacheToken(r);M.enterTeacher();
    },
    error_callback:function(){
      M.signingIn=false;M.paintSignin();
      M.signinMsg(silent?"Sign-in expired. Sign in again.":
        "Sign-in didn't finish. Try again.");
    }
  });
  /* silent refresh: empty prompt reuses prior consent, no UI */
  tc.requestAccessToken(silent?{prompt:""}:undefined);
};
M.$("googleSigninBtn").onclick=function(){M.requestToken(false)};
M.$("signOutBtn").onclick=function(){
  M.clearCachedToken();M.signinMsg("")};
/* Restore on load: valid cache -> straight to Your lessons;
   expired cache -> silent refresh first, sign-in only if that
   fails; no cache -> sign-in. */
M.restoreSignin=function restoreSignin(){
  var c=M.cachedToken();
  if(c&&!c.expired){M.token=c.token;M.enterTeacher();return}
  if(c&&c.expired&&M.CFG.GOOGLE_CLIENT_ID){
    var tries=0;
    (function waitGis(){
      if(window.google&&google.accounts){M.requestToken(true);return}
      if(++tries<30)setTimeout(waitGis,100);
      else M.signinMsg("Sign-in expired. Sign in again.");
    })();
  }
};
/* Until the Google keys are added, Continue opens the teacher pages;
   recording then stays on this phone for the session. Once a client
   ID is set, sign-in is the only way in. */
if(!M.CFG.GOOGLE_CLIENT_ID)M.$("tContinueBtn").classList.remove("hidden");
M.$("tContinueBtn").onclick=async function(){await M.loadLocal();M.entered=true;M.renderTeacherLessons()};
/* after every teacher script has loaded (renderTeacherLessons
   is defined later); a valid cache hides sign-in at once */
(function(){var c=M.cachedToken();
  if(c&&!c.expired){M.token=c.token;M.entered=true;M.show("tLessonsScreen")}})();
setTimeout(M.restoreSignin,0);

})(window.MeerlyTeacher);
