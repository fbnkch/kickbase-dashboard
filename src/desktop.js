// The installed Windows app supplies a narrow command bridge. The web edition stays standalone.
(()=>{
  const host=window.chrome?.webview;
  if(!host||window!==window.top)return;
  const $=id=>document.getElementById(id);
  const check=$('updates'),dock=document.createElement('div');
  dock.id='desktopDock';
  check.before(dock);
  dock.append(check);
  const notice=document.createElement('section');
  notice.id='appUpdate';
  notice.hidden=true;
  notice.setAttribute('aria-label','App-Update');
  notice.innerHTML='<strong role="status"></strong>'+
    '<button type="button" id="installUpdate" title="Kadercheck startet danach neu">Installieren</button>'+
    '<button type="button" id="laterUpdate" title="Später, beim Schließen" aria-label="Später installieren"><i class="ico ico-x" aria-hidden="true"></i></button>';
  dock.before(notice);
  const actions=document.createElement('div');
  actions.id='desktopActions';
  dock.append(actions);
  const status=document.createElement('output');
  status.id='syncState';
  actions.append(status);
  function button(parent,id,label,command,icon){
    const b=document.createElement('button');
    b.type='button';
    b.id=id;
    b.title=label;
    b.setAttribute('aria-label',label);
    if(icon)b.innerHTML='<i class="ico ico-'+icon+'" aria-hidden="true"></i>';
    else b.textContent=label;
    b.onclick=()=>host.postMessage(command);
    parent.append(b);
    return b;
  }
  const back=button(actions,'deskBack','Zurück (Alt + ←)','back','back');
  const next=button(actions,'deskNext','Vor (Alt + →)','next','next');
  const league=button(actions,'updateLeagues','Ligen aktualisieren','leagues','refresh');
  const screen=button(actions,'deskFullscreen','Vollbild (F11)','fullscreen','full');
  const more=document.createElement('div');
  more.id='syncOptions';
  check.querySelector('summary').after(more);
  const all=button(more,'updateAll','Alles aktualisieren','all');
  const sources=button(more,'updateSources','Nur Bundesliga','sources');
  const version=button(more,'deskVersion','Auf Updates prüfen','version');
  let full=false,pending=false,offered='';
  $('installUpdate').onclick=()=>host.postMessage('install');
  $('laterUpdate').onclick=()=>{sessionStorage.setItem('kc.later',offered);notice.hidden=true;league.focus()};
  league.onclick=()=>host.postMessage(pending?'apply':'leagues');
  function render(state){
    full=!!state.full;
    pending=!!state.pending;
    back.disabled=!state.canBack;
    next.disabled=!state.canForward;
    screen.title=full?'Vollbild verlassen (Esc)':'Vollbild (F11)';
    screen.setAttribute('aria-label',screen.title);
    screen.setAttribute('aria-pressed',String(full));
    screen.querySelector('.ico').className='ico ico-'+(full?'window':'full');
    league.disabled=!!state.busy;
    all.disabled=sources.disabled=league.disabled||pending;
    league.title=pending?'Neue Daten laden':'Ligen aktualisieren';
    league.setAttribute('aria-label',league.title);
    // Older app versions still send middle dots as separators.
    const plain=text=>(text||'').replaceAll(' · ',', ');
    status.textContent=plain(state.status);
    status.classList.toggle('warn',!!state.error);
    status.classList.toggle('pending',pending);
    dock.classList.toggle('syncing',!!state.busy);
    version.hidden=!state.version;
    version.textContent=plain(state.version);
    version.setAttribute('aria-label',version.textContent);
    offered=state.update||'';
    notice.hidden=!offered||!state.installing&&sessionStorage.getItem('kc.later')===offered;
    notice.firstChild.textContent=state.installing?(state.busy?'Update startet nach dem Abgleich':'Update wird installiert'):
      state.updateFailed?'Update auf '+state.update+' fehlgeschlagen':'Version '+state.update+' ist verfügbar';
    notice.classList.toggle('warn',!!state.updateFailed&&!state.installing);
    $('installUpdate').textContent=state.updateFailed?'Erneut versuchen':'Installieren';
    $('installUpdate').disabled=!!state.installing;
    $('laterUpdate').hidden=!!state.installing;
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
