/* Small pieces of screen that every page shares: icons,
   the time display and the speed control. Colours are in css/colors.css. */
var MeerlyUI=(function(){
  /* [what is drawn, line width]. Without a width the shape is filled. */
  var ICONS={
    play:['<path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z"/>'],
    pause:['<rect x="6" y="5" width="4.5" height="14" rx="1.5"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.5"/>'],
    loop:['<path d="M17 2.5 20.5 6 17 9.5M3.5 11.5V10a4 4 0 0 1 4-4h13M7 21.5 3.5 18 7 14.5M20.5 12.5V14a4 4 0 0 1-4 4h-13"/>',2.4],
    back:['<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',2.4],
    next:['<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',2.4],
    home:['<path d="M4 11.5 12 4.5l8 7M6 10v9.5h4.5v-5h3v5H18V10"/>',2.4],
    mic:['<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11v1a6.5 6.5 0 0 0 13 0v-1M12 18.5V22"/>',2],
    edit:['<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',2],
    trash:['<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',2],
    tag:['<path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.5" cy="8.5" r="1.2"/>',2],
    dots:['<circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/>']
  };
  function icon(name,size){
    var i=ICONS[name];
    return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" '+(i[1]?
      'fill="none" stroke="currentColor" stroke-width="'+i[1]+'" stroke-linecap="round" stroke-linejoin="round"':'fill="currentColor"')+
      ' aria-hidden="true">'+i[0]+'</svg>';
  }
  /* The outline alone, to draw on a canvas. */
  function shape(name){return ICONS[name][0].match(/ d="([^"]+)"/)[1]}
  /* 75.26 is "1:15", or "1:15.3" with tenths. */
  function clock(s,tenths){
    s=isFinite(s)&&s>0?s:0;
    var n=tenths?Math.round(s*10):Math.floor(s)*10,sec=Math.floor(n/10)%60;
    return Math.floor(n/600)+":"+(sec<10?"0":"")+sec+(tenths?"."+n%10:"");
  }
  /* The − 1× + buttons: 0.5 to 2 in steps of 0.25. change(rate) is called for
     every new rate. Returns a function that sets it. */
  function speed(less,label,more,change){
    var rate=1;
    function set(v){
      rate=Math.max(.5,Math.min(2,Math.round((+v||1)*4)/4));
      label.textContent=rate+"×";less.disabled=rate===.5;more.disabled=rate===2;
      change(rate);
    }
    less.onclick=function(){set(rate-.25)};more.onclick=function(){set(rate+.25)};
    return set;
  }
  /* <span data-icon="play" data-size="24"></span> in a page becomes the icon. */
  document.querySelectorAll("[data-icon]").forEach(function(e){
    if(e.dataset)e.outerHTML=icon(e.dataset.icon,e.dataset.size||20)});
  return{icon:icon,shape:shape,clock:clock,speed:speed};
})();
