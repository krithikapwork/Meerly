/* Each line owns a fractional range. List and Focus edit the same values. */
(function(M){
  if(!M.useR2)return;
  const $=id=>document.getElementById(id);
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const focus=$("focusTrim");
  let shown=null,dragging=null;
  function update(line){
    line.el.classList.toggle("trimmed",line.start>0||line.end<1);
    const a=Math.round(line.start*1000),b=Math.round(line.end*1000);
    for(const bar of line.sliders){
      bar.style.setProperty("--a",a/10+"%");
      bar.style.setProperty("--b",b/10+"%");
      const [left,right]=bar.querySelectorAll("[role=slider]");
      left.setAttribute("aria-valuemax",(b-30)/10);
      right.setAttribute("aria-valuemin",(a+30)/10);
      left.setAttribute("aria-valuenow",a/10);
      right.setAttribute("aria-valuenow",b/10);
    }
  }
  function adjust(line,part,a,b,delta){
    if(part==="start")a=clamp(a+delta,0,b-30);
    else if(part==="end")b=clamp(b+delta,a+30,1000);
    else{
      const shift=clamp(delta,-a,1000-b);
      a+=shift;b+=shift;
    }
    line.start=a/1000;line.end=b/1000;
    update(line);
    M.refreshButtons();
  }
  function slider(line,index){
    const bar=document.createElement("div");
    bar.className="portionBar";
    bar.innerHTML='<div class="rail"><span class="rangeFill"></span></div>';
    const rail=bar.firstChild;
    for(const part of ["start","end"]){
      const thumb=document.createElement("span");
      thumb.className=part;
      thumb.tabIndex=0;
      thumb.setAttribute("role","slider");
      thumb.setAttribute("aria-label","Line "+(index+1)+" "+part);
      thumb.setAttribute("aria-valuemin","0");
      thumb.setAttribute("aria-valuemax","100");
      thumb.onkeydown=e=>{
        const step={ArrowLeft:-10,ArrowDown:-10,ArrowRight:10,ArrowUp:10,Home:-1000,End:1000}[e.key];
        if(!step)return;
        e.preventDefault();
        adjust(line,e.shiftKey?"move":part,Math.round(line.start*1000),Math.round(line.end*1000),step);
      };
      rail.append(thumb);
    }
    bar.onpointerdown=e=>{
      if(dragging||!e.isPrimary||e.button!==0||line.error)return;
      const {left,width}=rail.getBoundingClientRect();
      const x=e.clientX-left,a=line.start*width,b=line.end*width;
      // Leave the centre draggable even for narrow portions.
      const hit=Math.min(20,(b-a)/3);
      const part=x<=a+hit?"start":x>=b-hit?"end":"move";
      dragging={bar,id:e.pointerId,part,width,x:e.clientX,a:Math.round(line.start*1000),b:Math.round(line.end*1000)};
      bar.setPointerCapture(e.pointerId);
      bar.classList.add("dragging");
    };
    bar.onpointermove=e=>{
      const d=dragging;
      if(!d||d.bar!==bar||e.pointerId!==d.id)return;
      adjust(line,d.part,d.a,d.b,Math.round(1000*(e.clientX-d.x)/d.width));
    };
    bar.onlostpointercapture=bar.onpointercancel=bar.onpointerup=e=>{
      if(dragging?.bar!==bar||dragging.id!==e.pointerId)return;
      dragging=null;bar.classList.remove("dragging");M.paintView();
    };
    return bar;
  }
  M.revealPortion=function(line){
    const screen=$("practiceScreen");
    if(dragging||!screen.classList.contains("editing")||screen.classList.contains("single"))return;
    const list=$("lines"),bar=line.sliders?.[0];
    if(!bar)return;
    const bottom=bar.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom;
    if(bottom>0)list.scrollBy({top:bottom,behavior:"smooth"});
  };
  M.addTrims=function(){
    dragging=null;shown=null;
    focus.replaceChildren();
    M.current.lines.forEach((line,index)=>{
      line.sliders=[];
      if(!line.el||line.inScope===false)return;
      const bar=slider(line,index);
      line.el.after(bar);
      line.sliders.push(bar);update(line);
    });
  };
  M.showTrim=function(line,index){
    if(dragging?.bar.parentElement===focus)return;
    if(shown!==line){
      shown=line;
      focus.replaceChildren();
      if(line?.sliders?.length){
        if(!line.sliders[1])line.sliders.push(slider(line,index));
        focus.append(line.sliders[1]);update(line);
      }
    }
    $("focusCheck").hidden=!line;
    $("focusCheck").setAttribute("aria-pressed",String(!!line?.sel));
    $("focusCheck").textContent=line?.sel?"✓ Line "+(index+1):"○ Line "+(index+1);
  };
  $("focusCheck").onclick=()=>{if(shown)M.setSel(shown,!shown.sel)};
  $("clearPortions").textContent="Reset portions";
  $("clearPortions").onclick=()=>{
    for(const line of M.current.lines){
      if(!line.el||line.inScope===false)continue;
      line.start=0;line.end=1;update(line);
    }
    M.refreshButtons();
  };
})(window.MeerlyStudent);
