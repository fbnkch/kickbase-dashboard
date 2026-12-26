// Separate files keep the forecast from 16 December intact.
const fs=require('node:fs');
const {analyse}=require('../src/model');
const {plan,weights,isCandidate}=require('../src/forecast');
const roles=require('../src/history');
fs.mkdirSync('dist/exports',{recursive:true});
const {events,sources}=require('../src/events');
const news=require('../src/team-news');
const roster=require('../src/snapshot').map(analyse);
const num=n=>n==null?'':n.toFixed(6).replace('.',',');
function save(name,rows){
 const text=rows.map(row=>row.map(v=>v??'').join(';')).join('\r\n');
 fs.writeFileSync('dist/exports/'+name+'-2026-27.csv','\uFEFF'+text+'\r\n');
}
save('marktwerte-st13',[['slug','name','verein','marktwert','veraenderung_tag','veraenderung_woche','stand'],
 ...roster.map(p=>[p.slug,p.name,p.club,p.price,p.change,p.week,p.marketDate])]);
save('spielberichte-st1-13',[['slug','name','spieltag','gegner','rolle','minuten','punkte','rein','raus','karte','kartenminute','dfb_tore','dfb_eigentore','quelle','stand_dfb','stand_punkte'],
 ...roster.flatMap(p=>p.game.flatMap((v,i)=>{
   if(v==null)return [];
   const e=events[p.slug]?.[i+1]||{};
   const club=p.slug==='rayan-philippe'&&i===0?'Hamburg':p.club;
   return [[p.slug,p.name,i+1,p.opponents[i],roles[p.slug][i]===1?'Startelf':'Einwechslung',p.played[i],v,e.in,e.out,e.card,e.cardMinute,e.goals??0,e.own??0,sources[club][i+1],news.asOf,p.date]];
 }))]);
save('personal-st14',[['slug','name','verein','prognose_li','stand_li','prognose_bt','meldung','dfb_sperre','vier_gelbe','modell_ausfall_bis_st','quelle_li','quelle_meldung','stand_personal','stand_sperren','quelle_bt'],
 ...roster.map(p=>{
   const s=news.signals[p.slug]||{},c=news.clubs[p.club];
   return [p.slug,p.name,p.club,s.li,c.date,s.bt,s.status||s.flag,s.ban,s.yellow?1:0,s.through,c.url,s.ban?news.links.dfb:s.report||s.news,news.asOf,'14.12.2026',news.links.bt];
 })]);
for(const first of [14,15]){
 const projections=roster.map(p=>({p,f:plan(p,13,'near',first)}));
 if(first===15){
   const targets=projections.filter(({p,f})=>isCandidate(p,f)).sort((a,b)=>b.f.weighted-a.f.weighted);
   save('kandidaten-st15',[['name','verein','pos','marktwert','trend_7_tage','luecke','minuten_saison','start_pct_st15','minuten_st15','gegner_st15','xpts_st15','xpts_st16','xpts_st17','xpts_st18','xpts_st19','gewichtete_xpts','xpts_pro_mio','gelbgefahr_st13','stand'],
    ...targets.map(({p,f})=>[p.name,p.club,p.pos,p.price,p.week,num(p.delta),p.minutes,num(f.start*100),num(f.minutes),f.games[0].opponent,...f.games.map(g=>num(g.xp)),num(f.weighted),num(f.value),f.report.signal.yellow?1:0,news.asOf])]);
 }
 save(first===14?'ausblick-st14-18':'ligastart-st15-19',[
 ['stand','slug','name','verein','pos','preis','luecke','spieltag','gewicht','ort','gegner','fdr','start_pct','einsatz_pct','rotation','minuten','grund','xpts_vorher','xpts','gewichteter_schnitt','summe_5','stand_punkte','stand_marktwert'],
 ...projections.flatMap(({p,f})=>f.games.map((g,i)=>[news.asOf,p.slug,p.name,p.club,p.pos,p.price,num(p.delta),g.round,weights.near[i],g.home?'H':'A',g.opponent,g.fdr,
   num(g.start==null?null:100*g.start),num(g.chance==null?null:100*g.chance),g.rotation,num(g.minutes),g.reason,num(g.originalXp),num(g.xp),num(f.weighted),num(f.five),p.date,p.marketDate]))]);
}
