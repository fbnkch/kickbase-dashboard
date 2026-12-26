// Deterministic example season. Only identity and club mappings come from the player index.
'use strict';
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const fixtures = require('../fixtures');
const index = require('../daten/spieler-index.json');
const {clubs, links} = require('../daten/quellen.json');
const roles = {}, sources = {};
const snapshot = index.map(({slug,name,club,pos}) => {
  const seed = createHash('sha256').update(slug).digest();
  const games = fixtures.filter(g=>g.round<=13 && [g.home,g.away].includes(club));
  const game=[], played=[], opponents=[];
  roles[slug]=[];
  const base=20+seed[0]%132;
  for (const [i,g] of games.entries()) {
    const start=seed[i+1]%6!==0;
    const active=start||seed[i+14]%3!==0;
    roles[slug].push(active?Number(start):null);
    game.push(active?Math.round(base*(start?1:0.35)+seed[i+14]%131-52):null);
    played.push(active?(start?70+seed[i+1]%21:10+seed[i+1]%18):null);
    opponents.push(!active?null:club===g.home?'vs. '+g.away:'@ '+g.home);
  }
  const total=a=>a.reduce((s,n)=>s+(n||0),0);
  const apps=game.filter(n=>n!==null).length, keeper=pos==='Torwart', attack=pos==='Sturm';
  const goals=keeper?0:seed[28]%(attack?9:5), assists=keeper?0:seed[29]%6;
  const price=Math.round((base*base*1400+500000)/10000)*10000;
  return {slug,name,club,pos,game,played,opponents,apps,starts:total(roles[slug]),minutes:total(played),
    points:total(game),price,change:(seed[4]-128)*1300,week:(seed[6]-128)*9800,goals,assists,
    xg:keeper?0:Math.max(0,goals+(seed[27]%42-19)/10),xa:keeper?0:Math.max(0,assists+(seed[26]%36-16)/10),
    shots:keeper?0:goals+seed[22]%27,onTarget:keeper?0:goals+Math.floor(seed[22]%27/2),
    keypasses:seed[17]%32,tackles:seed[16]%33,recoveries:seed[18]%70,passes:seed[21]%69+12,
    aerial:seed[22]%55/10,intercepts:seed[23]%32/10,clearances:seed[24]%68/10,
    saves:keeper?seed[28]%48+8:null,raw:Math.round(base*0.68),rawApps:apps,photo:false,
    date:'16.12.2026',marketDate:'17.12.2026'};
});
function write(file,name,data){
  fs.writeFileSync(file,'// DEMO · Generierte Beispieldaten, keine realen Spielerleistungen.\nconst '+name+
    ' = '+JSON.stringify(data,null,2)+';\nif(typeof module!=="undefined") module.exports='+name+';\n');
}
write('snapshot.js','snapshot',snapshot);
write('history.js','historyData',roles);
for (const club in clubs) sources[club]={};
write('events.js','matchEvents',{events:{},sources});
write('team-news.js','teamNews',{asOf:'17.12.2026',round:14,clubs,signals:{},links});
require('./export.cjs');
fs.copyFileSync('daten/ausblick-st14-18-2026-27.csv','daten/prognosen-2026-27-st14-18.csv');
const csv=fs.readFileSync('daten/spieler-2026-27-st13.csv','utf8');
fs.writeFileSync('daten/bundesliga-2026-27-st13.csv',csv.split('\r\n').slice(0,18).join('\r\n')+'\r\n');
