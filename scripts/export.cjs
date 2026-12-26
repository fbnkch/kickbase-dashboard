const fs=require('node:fs');
const roster=require('../src/snapshot');
fs.mkdirSync('dist/exports',{recursive:true});
const fields='slug name club pos price points apps starts minutes goals assists xg xa shots onTarget keypasses tackles recoveries date'.split(' ');
function save(name,lines,period='st13'){
  const csv=lines.map(row=>row.map(v=>v??'').join(';')).join('\r\n');
  fs.writeFileSync((name==='spieler'?'daten/':'dist/exports/')+name+'-2026-27-'+period+'.csv','\uFEFF'+csv+'\r\n');
}
save('spieler',[[...fields,...roster[0].game.map((_,i)=>'st'+(i+1))],
  ...roster.map(p=>[...fields.map(k=>p[k]),...p.game])]);
save('einsaetze',[['slug','name','spieltag','heim_auswaerts','gegner','minuten','punkte','stand'],
  ...roster.flatMap(p=>p.game.flatMap((points,i)=>{
    if(points===null)return [];
    const vs=p.opponents[i];
    return [[p.slug,p.name,i+1,vs.startsWith('@')?'A':'H',vs.replace(/^(@ |vs\. )/,''),p.played[i],points,p.date]];
  }))]);
// The baseline from 16 December is a frozen evaluation set. Never regenerate it.
require('./season.cjs');
