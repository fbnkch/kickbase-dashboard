'use strict';
const fs=require('node:fs');
const path=require('node:path');
const Strategy=require('../strategy.js');
function serializeSnapshot(data){
  return '// Privater Ligastand. Nur lokal verwenden.\nwindow.LeagueData='+JSON.stringify(data,null,2).replace(/</g,'\\u003c')+';\n';
}
const root=path.resolve(__dirname,'..');

// Runs inside the visible web app. Never read credentials, cookies or network traffic.
function readPage(){
  const root=document.querySelector('main');
  const label=selector=>root.querySelector(selector)?.innerText.trim();
  const result={league:document.querySelector('aside button[aria-current="true"]')?.title,path:location.pathname};
  if(!root)return result;
  if(result.path==='/dashboard'){
    result.teamValue=[...root.querySelectorAll('.stat-item')].find(el=>/team value|teamwert/i.test(el.innerText))?.querySelector('.value')?.innerText;
    return result;
  }
  result.roster=label('.roster-count');
  result.lineup=label('.lineup-count');
  result.formation=root.querySelector('select')?.value;
  result.tabs=[...root.querySelectorAll('button.option[aria-pressed]')].map(b=>b.innerText.trim());
  result.active=root.querySelector('button.option[aria-pressed="true"]')?.innerText;
  result.balances=[...document.querySelectorAll('.balance-item')].map(b=>b.innerText.trim());
  let position;
  result.rows=[];
  for(const row of root.querySelectorAll('tbody tr')){
    if(!row.getClientRects().length)continue;
    if(row.cells.length===1){position=row.innerText.trim();continue}
    const name=row.querySelector('.name')?.textContent.trim();
    const club=row.querySelector('.club-name')?.textContent.trim();
    const cells=[...row.cells].map(c=>c.innerText.trim());
    const status=row.querySelector('.probability-icon')?.alt;
    const action=row.cells[row.cells.length-1].querySelector('button')?.getAttribute('aria-label');
    const amount=row.querySelector('input.price-input,input.bid-input,input[inputmode="numeric"]')?.value;
    result.rows.push({amount,name,club,position,status,action,cells});
  }
  return result;
}

const roles={GK:'Torwart',DEF:'Abwehr',MID:'Mittelfeld',FWD:'Sturm',TW:'Torwart',ABW:'Abwehr',MF:'Mittelfeld',ST:'Sturm'};
const status={'Guaranteed starter':'sicher','Expected to start':'wahrscheinlich','50-50 chance to start':'unsicher','Not playing':'spielt nicht'};
function check(ok,msg){if(!ok)throw Error(msg)}
function integer(s){
  const value=String(s).replace(/[€$+\s]/g,'').replace('−','-');
  check(/^-?(?:\d+|\d{1,3}(?:[.,]\d{3})+)$/.test(value),'Zahl fehlt oder ist unklar');
  const n=Number(value.replace(/[.,]/g,''));
  check(Number.isSafeInteger(n),'Ungültige Zahl');
  return n;
}
function minutes(s){
  const match=s?.trim().match(/^(?:(\d+)\s*d\s*)?(?:(\d+)\s*h\s*)?(?:(\d+)\s*m(?:in)?\s*)?(?:\d+\s*s)?$/i);
  check(s&&match,'Restzeit fehlt');
  return (+match[1]||0)*1440+(+match[2]||0)*60+(+match[3]||0);
}
function numberOnTab(label){
  const n=label?.match(/(\d+)\s*$/);
  check(n,'Anzahl auf dem Transfermarkt fehlt');
  return Number(n[1]);
}
const norm=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/ø/g,'o').replace(/ß/g,'ss').replace(/[-’']/g,' ').trim();
function parseLeague(old,{home,squad,buy,bids,sell},players,stamp){
  check(stamp>=old.stamp,'Älterer Ligastand');
  check([home,squad,buy].every(p=>p?.league===old.name),'Liga gewechselt');
  check(Strategy.formations.includes(squad.formation),'Unbekannte Formation');
  const [size,limit]=squad.roster.split('/').map(integer);
  const [starters,max]=squad.lineup.split('/').map(integer);
  check(size===squad.rows.length&&size<=limit&&limit>0&&max===11,'Kader unvollständig');
  const teamValue=integer(home.teamValue);
  const budget=integer(buy.balances.find(s=>/^(current|aktuell|kontostand)/i.test(s))?.split('\n').pop());
  function identify(r){
    check(r.name&&r.club,'Spieler oder Verein fehlt');
    const target=norm(r.name);
    const matches=players.filter(p=>norm(p.club)===norm(r.club)&&(' '+norm(p.name)).endsWith(' '+target));
    check(matches.length===1,'Spieler nicht eindeutig: '+r.name+' ('+r.club+')');
    const p=matches[0];
    return {slug:p.slug,name:p.name,club:p.club};
  }
  function section(index,page){
    const count=numberOnTab(buy.tabs[index]);
    if(!count&&!page)return [];
    check(page?.league===old.name&&page.active===buy.tabs[index]&&page.rows.length===count,'Transferliste unvollständig');
    return page.rows;
  }
  const trades=section(0,buy),offers=section(2,sell);
  const sales=offers.map(r=>{
    const values=r.cells[8].split('\n').filter(line=>/[\d]/.test(line)).map(integer);
    const ask=integer(r.amount);
    check(ask>0&&values.every(v=>v>0),'Verkaufsangebot unklar');
    return {slug:identify(r).slug,ask,offer:values.length?Math.max(...values):null};
  });
  const squadRows=squad.rows.map(r=>{
    const player=identify(r),[price,profit]=r.cells[1].split('\n').map(integer);
    check(price>0&&Number.isInteger(profit)&&roles[r.position],'Kaderwert fehlt');
    check(['Add to lineup','Remove from lineup'].includes(r.action),'Aufstellung unklar');
    const listed=sales.some(s=>s.slug===player.slug);
    check(listed===/\bLISTED\b/i.test(r.cells[0]),'Verkaufsstatus abweichend');
    return {...player,position:roles[r.position],price,profit,avg:integer(r.cells[2]),points:integer(r.cells[3]),
      next:/^[A-Z0-9]{2,5}$/.test(r.cells[5])?r.cells[5]:'',starter:r.action==='Remove from lineup',listed,status:status[r.status]||''};
  });
  check(squadRows.reduce((n,p)=>n+p.price,0)===teamValue&&squadRows.filter(p=>p.starter).length===starters,'Teamwert oder Startelf stimmt nicht');
  const market=trades.map(r=>{
    const position=roles[r.cells[1]],price=integer(r.cells[2]);
    check(position&&price>0,'Position oder Marktwert fehlt');
    return {...identify(r),position,price,avg:integer(r.cells[3]),points:integer(r.cells[4]),minutesLeft:minutes(r.cells[8])};
  });
  const open=section(1,bids).map(r=>{
    const slug=identify(r).slug;
    const amount=integer(r.amount||r.cells.at(-1)?.split('\n').find(s=>/[$€]/.test(s)));
    check(amount>0&&market.some(p=>p.slug===slug),'Offenes Gebot unklar');
    return {slug,amount};
  });
  for(const rows of [squadRows,market,open,sales]){
    check(new Set(rows.map(r=>r.slug)).size===rows.length,'Spieler doppelt');
  }
  check(sales.every(s=>squadRows.some(p=>p.slug===s.slug)),'Verkauf fehlt im Kader');
  check(!market.some(p=>squadRows.some(r=>r.slug===p.slug)),'Eigener Spieler im Kaufangebot');
  return {id:old.id,name:old.name,stamp,formation:squad.formation,limit,teamValue,budget,bids:open,sales,squad:squadRows,market};
}
function load(){
  const raw=fs.readFileSync(path.join(root,'leagues.local.js'),'utf8');
  const data=JSON.parse(raw.replace(/^[\s\S]*?window\.LeagueData\s*=\s*/,'').trim().replace(/;$/,''));
  const players=fs.readFileSync(path.join(root,'daten/marktwerte-st13-2026-27.csv'),'utf8')
    .trim().split(/\r?\n/).slice(1).map(row=>{const [slug,name,club]=row.split(';');return {slug,name,club}});
  return {data,players};
}
function publish(data){
  const file=path.join(root,'leagues.local.js'),temp=file+'.'+process.pid+'.tmp';
  try{
    fs.writeFileSync(temp,serializeSnapshot(data),{flag:'wx'});
    fs.renameSync(temp,file);
  }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
}
module.exports={readPage,parseLeague,numberOnTab,load,publish,serializeSnapshot};
