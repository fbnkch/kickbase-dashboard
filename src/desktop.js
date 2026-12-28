// The installed Windows app supplies a narrow command bridge. The web edition stays standalone.
(()=>{
  const host=window.chrome?.webview;
  if(!host||window!==window.top)return;
  const $=id=>document.getElementById(id);
  const check=$('updates'),dock=document.createElement('div');
  dock.id='desktopDock';
  check.before(dock);
  dock.append(check);
  const actions=document.createElement('div');
  actions.id='desktopActions';
  dock.append(actions);
  const status=document.createElement('output');
  status.id='syncState';
  actions.append(status);
  function button(parent,id,label,command,path){
    const b=document.createElement('button');
    b.type='button';
    b.id=id;
    b.title=label;
    b.setAttribute('aria-label',label);
    if(path)b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
    else b.textContent=label;
    b.onclick=()=>host.postMessage(command);
    parent.append(b);
    return b;
  }
  const back=button(actions,'deskBack','Zurück (Alt + ←)','back','M15 5l-7 7 7 7');
  const next=button(actions,'deskNext','Vor (Alt + →)','next','M9 5l7 7-7 7');
  const league=button(actions,'updateLeagues','Kader und Transfers aller Ligen aktualisieren','leagues','M20 6v5h-5 M4 18v-5h5 M19.5 10a8 8 0 0 0-15-2 M4.5 14a8 8 0 0 0 15 2');
  const caption=document.createElement('span');
  league.append(caption);
  const screen=button(actions,'deskFullscreen','Vollbild (F11)','fullscreen','M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5');
  const more=document.createElement('div');
  more.id='syncOptions';
  check.querySelector('summary').after(more);
  const all=button(more,'updateAll','Alle Daten aktualisieren','all');
  const sources=button(more,'updateSources','Nur Bundesliga-Daten','sources');
  const version=button(more,'deskVersion','Auf Updates prüfen','version');
  let full=false,pending=false;
  league.onclick=()=>host.postMessage(pending?'apply':'leagues');
  function render(state){
    full=!!state.full;
    pending=!!state.pending;
    back.disabled=!state.canBack;
    next.disabled=!state.canForward;
    screen.title=full?'Vollbild verlassen (Esc)':'Vollbild (F11)';
    screen.setAttribute('aria-label',screen.title);
    screen.setAttribute('aria-pressed',String(full));
    screen.querySelector('path').setAttribute('d',full?'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5':'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5');
    league.disabled=!!state.busy;
    all.disabled=sources.disabled=league.disabled||pending;
    caption.textContent=pending?'Stand laden':'Kader aktualisieren';
    league.title=pending?'Neue Daten übernehmen':'Kader und Transfers aller Ligen aktualisieren';
    league.setAttribute('aria-label',league.title);
    // Older app versions still send middle dots as separators.
    const plain=text=>(text||'').replaceAll(' · ',', ');
    status.textContent=plain(state.status);
    status.classList.toggle('warn',!!state.error);
    dock.classList.toggle('syncing',!!state.busy);
    version.hidden=!state.version;
    version.textContent=plain(state.version);
    version.setAttribute('aria-label',version.textContent+', auf Updates prüfen');
  }
  render({busy:true});
  host.addEventListener('message',event=>render(event.data));
  check.open=sessionStorage.getItem('kc.check')==='open';
  const saveCheck=()=>sessionStorage.setItem('kc.check',check.open?'open':'closed');
  check.addEventListener('toggle',saveCheck);
  window.addEventListener('pagehide',saveCheck);
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.isComposing)return;
    const cmd=e.key==='F11'?'fullscreen':
      e.key==='Escape'&&full&&!document.querySelector('dialog[open],#dealAmount')?'exit':
      e.altKey&&e.key==='ArrowLeft'?'back':e.altKey&&e.key==='ArrowRight'?'next':
      e.key==='F5'||(e.ctrlKey&&e.key.toLowerCase()==='r')?(pending?'apply':'all'):null;
    if(cmd){e.preventDefault();e.stopPropagation();host.postMessage(cmd)}
  },true);
})();
