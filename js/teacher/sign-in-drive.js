/* Teacher: Google sign-in + Drive API, loading lessons. */
(function(M){
/* ---- Google sign-in + Drive ---- */
M.api=function api(path,opts){
  opts=opts||{};opts.headers=Object.assign({Authorization:"Bearer "+M.token},opts.headers||{});
  return fetch("https://www.googleapis.com/drive/v3/"+path,opts).then(function(r){
    if(!r.ok)throw new Error("drive");return r.status===204?null:r.json()});
}
M.driveList=function driveList(parent){
  var q=encodeURIComponent("'"+parent+"' in parents and trashed=false");
  return M.api("files?q="+q+"&fields=files(id,name,mimeType,size)&orderBy=name&pageSize=1000")
    .then(function(j){return j.files||[]});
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
      folders=top.filter(function(f){return f.mimeType.indexOf("folder")>=0});
  var loaded=[];
  for(var i=0;i<folders.length;i++){
    var fs=await M.driveList(folders[i].id);
    var ytFile=fs.filter(function(f){return /^000\s*-\s*youtube\.txt$/i.test(f.name||"")})[0];
    if(ytFile){
      var parsed=null;
      try{
        var rr=await fetch("https://www.googleapis.com/drive/v3/files/"+ytFile.id+"?alt=media",
          {headers:{Authorization:"Bearer "+M.token}});
        if(rr.ok)parsed=window.MeerlyYouTube.parseMarkers(await rr.text());
      }catch(e){}
      if(parsed){
        loaded.push({id:folders[i].id,name:folders[i].name,type:"youtube",
          youtubeId:parsed.youtubeId,ytFileId:ytFile.id,
          lines:parsed.lines.map(function(l,k){
            return Object.assign({},l,{num:k+1,ytDrive:true,size:0})})});
        continue;
      }
    }
    var lines=fs.filter(function(f){return /audio|video/.test(f.mimeType||"")})
      .map(function(f){
        var m=f.name.match(/^(\d+)\s*-?\s*(.*?)\.[^.]+$/);
        return{id:f.id,name:f.name,mimeType:f.mimeType,
          num:m?+m[1]:999,caption:m?m[2]:"",size:+f.size||0,src:null};
      }).sort(function(a,b){return a.num-b.num});
    loaded.push({id:folders[i].id,name:folders[i].name,lines:lines});
  }
  if(!loaded.some(function(l){return l.name.toLowerCase()===window.MEERLY_BUNDLED.name.toLowerCase()}))
    loaded.unshift(M.bundledLesson());
  var localOnly=M.tLessons.filter(function(l){return !l.id&&!l.bundled&&!loaded.some(function(d){return d.name.toLowerCase()===l.name.toLowerCase()})});
  M.tLessons=loaded.concat(localOnly);M.picked=0;M.saveLocal();
}
M.signingIn=false;
M.paintSignin=function paintSignin(){M.$("googleSigninBtn").disabled=M.signingIn}
M.$("googleSigninBtn").onclick=function(){
  if(M.signingIn)return;
  if(!M.CFG.GOOGLE_CLIENT_ID){M.signinMsg("Google sign-in isn't connected yet.");return}
  if(!window.google||!google.accounts){M.signinMsg("Couldn't reach Google. Try again.");return}
  M.signinMsg("");M.signingIn=true;M.paintSignin();
  var tc=google.accounts.oauth2.initTokenClient({
    client_id:M.CFG.GOOGLE_CLIENT_ID,
    scope:"https://www.googleapis.com/auth/drive.file",
    callback:function(r){
      if(!r||!r.access_token){M.signingIn=false;M.paintSignin();
        M.signinMsg("Sign-in didn't finish. Try again.");return}
      M.token=r.access_token;
      M.loadDriveLessons().then(function(){M.entered=true;M.renderTeacherLessons()})
        .catch(function(){M.signinMsg("Couldn't open your Drive. Try again.")})
        .then(function(){M.signingIn=false;M.paintSignin()});
    },
    error_callback:function(){M.signingIn=false;M.paintSignin();
      M.signinMsg("Sign-in didn't finish. Try again.")}
  });
  tc.requestAccessToken();
};
/* Until the Google keys are added, Continue opens the teacher pages;
   recording then stays on this phone for the session. Once a client
   ID is set, sign-in is the only way in. */
if(!M.CFG.GOOGLE_CLIENT_ID)M.$("tContinueBtn").classList.remove("hidden");
M.$("tContinueBtn").onclick=async function(){await M.loadLocal();M.entered=true;M.renderTeacherLessons()};

})(window.MeerlyTeacher);
