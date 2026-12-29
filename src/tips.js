'use strict';
// Zeigt title-Texte sofort als eigenen Hinweis, auch bei Tastaturfokus und über Dialogen.
(()=>{
  const tip=document.createElement('div');
  tip.id='tip';
  tip.setAttribute('popover','manual');
  tip.setAttribute('aria-hidden','true');
  document.body.append(tip);
  let owner=null,pressed=null,text='',timer;
  function hide(){
    clearTimeout(timer);
    // Ein während der Anzeige neu gesetzter Text hat Vorrang.
    if(owner&&!owner.title)owner.title=text;
    owner=null;
    if(tip.matches(':popover-open'))tip.hidePopover();
  }
  function place(){
    if(!owner?.isConnected)return hide();
    tip.textContent=text;
    tip.showPopover();
    const box=owner.getBoundingClientRect(),size=tip.getBoundingClientRect();
    const left=box.left+box.width/2-size.width/2;
    const below=box.bottom+8+size.height<innerHeight;
    tip.style.left=Math.max(8,Math.min(innerWidth-size.width-8,left))+'px';
    tip.style.top=(below?box.bottom+8:box.top-size.height-8)+'px';
  }
  function show(target,delay){
    const next=target.closest?.('[title]:not([title=""],select,option)');
    if(owner&&(owner===next||(!next&&owner.contains(target))))return;
    hide();
    if(!next)return;
    owner=next;
    text=next.title;
    // Verhindert den doppelten Hinweis des Systems.
    next.removeAttribute('title');
    timer=setTimeout(place,delay);
  }
  document.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch')return;
    // Nach dem Klick bleibt der Hinweis aus, bis der Zeiger das Element verlässt.
    if(pressed?.contains(e.target))return;
    pressed=null;
    show(e.target,350);
  });
  document.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))show(e.target,350)});
  document.addEventListener('focusout',hide);
  document.addEventListener('pointerdown',e=>{
    hide();
    pressed=e.target.closest?.('[title]');
  });
  document.addEventListener('scroll',hide,true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
  document.documentElement.addEventListener('pointerleave',hide);
})();
