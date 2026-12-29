// A file opened in the default browser and WebView2 use separate local storage.
(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const leagues=window.LeagueData?.leagues||[];
  const validIds=new Set(leagues.map(l=>l.id));
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const limit=4*1024*1024;
  function valid(key,raw){
    if(typeof raw!=='string')return false;
    if(key==='kadercheck.rail')return ['small','full'].includes(raw);
    const club=/^kadercheck\.club\.([a-z0-9-]+)\.\d{4}-\d\d-\d\d \d\d:\d\d$/.exec(key);
    if(!club||!validIds.has(club[1]))return false;
    const value=JSON.parse(raw);
    return value===null||object(value)&&object(value.sales)&&object(value.buys)&&Array.isArray(value.slots);
  }
  // Sicherungen bis 1.6 enthalten auch Pläne des entfernten Planers.
  const retired=key=>/^kadercheck\.(league|room|pitch)\.26-27\.v1(\.[a-z0-9-]+)?$/.test(key);
  let pending=null;
  $('planExport').onclick=()=>{
    try{
      const entries={};
      for(const key of Object.keys(localStorage)){
        if(!key.startsWith('kadercheck.'))continue;
        const raw=localStorage.getItem(key);
        if(valid(key,raw))entries[key]=raw;
      }
      if(!Object.keys(entries).length){$('planStatus').textContent='Noch keine Pläne';return}
      const blob=new Blob([JSON.stringify({format:'kadercheck-plans-1',entries})],{type:'application/json'});
      if(blob.size>limit)throw Error();
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='Kadercheck-Plaene.json';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      $('planStatus').textContent='Gesichert, bitte privat aufbewahren';
    }catch{$('planStatus').textContent='Sicherung fehlgeschlagen'}
  };
  $('planImport').onchange=async e=>{
    pending=null;
    $('planApply').hidden=true;
    const file=e.target.files[0];
    e.target.value='';
    if(!file)return;
    try{
      if(file.size>limit)throw Error();
      const data=JSON.parse(await file.text());
      if(data.format!=='kadercheck-plans-1'||!object(data.entries))throw Error();
      const rows=Object.entries(data.entries).filter(([key])=>!retired(key));
      if(!rows.length||!rows.every(([key,raw])=>valid(key,raw)))throw Error();
      pending=rows;
      $('planStatus').textContent='Ersetzt gleichnamige Pläne';
      $('planApply').hidden=false;
    }catch{$('planStatus').textContent='Keine gültige Sicherung'}
  };
  $('planApply').onclick=()=>{
    if(!pending)return;
    const undo=[];
    try{
      for(const [key,value] of pending){
        undo.push([key,localStorage.getItem(key)]);
        localStorage.setItem(key,value);
      }
      location.reload();
    }catch{
      for(const [key,old] of undo.reverse())old===null?localStorage.removeItem(key):localStorage.setItem(key,old);
      $('planStatus').textContent='Zu wenig Speicher';
    }
  };
})();
