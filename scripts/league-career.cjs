'use strict';
// Saisonbilanz aus den sichtbaren Kickbase-Seiten Rangliste und Managerprofil.
// Von anderen Managern bleibt nur der Ligaschnitt je Spieltag, keine Namen und keine Einzelwerte.
const fs=require('node:fs');
const path=require('node:path');
const {integer}=require('./league-live.cjs');
const site='https://play.kickbase.com';
const wait={timeout:10000};
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const iso=day=>day.toISOString().slice(0,10);
const shift=(date,days)=>{const day=new Date(date+'T00:00:00Z');day.setUTCDate(day.getUTCDate()+days);return iso(day)};
const seasonStart=date=>(Number(date.slice(0,4))-(date.slice(5)<'07-01'?1:0))+'-07-01';
const points=text=>/\d/.test(text||'')?integer(text):null;

// Kickbase nennt nur Tag und Monat, neueste zuerst.
function dates(labels,today){
  let last=shift(today,1);
  return labels.map(label=>{
    const text=label.trim();
    if(/^today|^now|^\d+\s*(?:s|m|h)/i.test(text))return last=today;
    if(/^yesterday/i.test(text))return last=shift(today,-1);
    const match=text.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})$/i),month=months.indexOf(match?.[1].toLowerCase());
    if(month<0)throw Error('Transferdatum unklar');
    const rest='-'+String(month+1).padStart(2,'0')+'-'+match[2].padStart(2,'0');
    let year=Number(last.slice(0,4));
    if(year+rest>shift(last,1))year--;
    return last=year+rest;
  });
}
// Die Kurve hat einen Punkt je Tag. Beschriftet sind nur erster und letzter Wert.
function curve(graph,today){
  const ends=graph?.label.match(/-?[$€]\s?-?[\d.,]+/g)?.map(integer);
  const ys=[...(graph?.d||'').matchAll(/[ML]\s*-?[\d.]+[ ,](-?[\d.]+)/g)].map(m=>Number(m[1]));
  if(ends?.length!==2||ys.length<2||Math.abs(ys.at(-1)-ys[0])<3)return null;
  const scale=(ends[1]-ends[0])/(ys.at(-1)-ys[0]);
  let values=ys.map(y=>Math.max(0,Math.round((ends[0]+(y-ys[0])*scale)/1e4)*1e4));
  values[values.length-1]=ends[1];
  const from=seasonStart(today);
  values=values.filter((_,i)=>shift(today,i-values.length+1)>=from);
  const first=values.findIndex(v=>v>5e5);
  return first<0?null:{end:today,values:values.slice(first)};
}
function rounds(mine,others){
  const all=[mine,...others];
  return mine.map((own,i)=>{
    const scores=all.map(list=>list[i]).filter(n=>n!=null);
    if(own==null||!scores.some(Boolean))return null;
    return {round:i+1,points:own,avg:Math.round(scores.reduce((a,b)=>a+b,0)/scores.length),
      best:Math.max(...scores),place:1+scores.filter(n=>n>own).length};
  }).filter(Boolean);
}
const same=(a,b)=>a&&b&&['id','type','amount','date'].every(key=>a[key]===b[key]);
function overlap(fresh,known){
  const size=Math.min(3,known.length);
  return size?fresh.findIndex((_,i)=>known.slice(0,size).every((row,k)=>same(fresh[i+k],row))):-1;
}

// Diese Funktionen laufen in der sichtbaren Seite.
function readRanking(){
  return [...document.querySelectorAll('main a.row')].map(row=>({href:row.getAttribute('href'),me:row.classList.contains('is-me'),
    points:row.querySelector('.points')?.textContent.trim()}));
}
function readProfile(){
  const graph=document.querySelector('main svg.graph');
  return {rounds:[...document.querySelectorAll('main .matchday-cell .points-value')].map(el=>el.textContent.trim()),
    graph:graph&&{label:graph.getAttribute('aria-label')||'',d:graph.querySelector('path')?.getAttribute('d')||''}};
}
function readTransfers(){
  return [...document.querySelectorAll('main .transfer-body')].map(row=>{
    const player=row.querySelector('.player-name');
    return {id:player?.getAttribute('href')?.split('/').pop(),name:player?.textContent.trim(),
      text:row.querySelector('.transfer-text')?.textContent||'',
      amount:row.querySelector('.transfer-text .kb-text-badge')?.textContent,date:row.querySelector('.transfer-date')?.textContent||''};
  });
}
function parseTransfers(rows,today){
  const days=dates(rows.map(r=>r.date),today);
  return rows.map((r,i)=>{
    const type=/bought from/i.test(r.text)?'buy':/sold to/i.test(r.text)?'sell':null;
    if(!type||!r.id||!r.name)throw Error('Transfer unklar');
    return {id:r.id,name:r.name,type,amount:integer(r.amount),date:days[i]};
  });
}

async function profile(page,href,total){
  await page.goto(new URL(href,site).href,{waitUntil:'domcontentloaded',timeout:25000});
  if(new URL(page.url()).origin!==site)throw Error('Anmeldung erforderlich');
  // Stimmt die Summe mit der Rangliste überein, sind alle Spieltage geladen.
  // Nach Strafpunkten weicht sie dauerhaft ab, dann genügt eine geladene Liste.
  const loaded=(expected,timeout)=>page.waitForFunction(expected=>{
    const cells=[...document.querySelectorAll('main .matchday-cell .points-value')];
    const sum=cells.reduce((n,el)=>n+(Number(el.textContent.replace(/[^\d-]/g,''))||0),0);
    return cells.length&&(expected===null?sum!==0:sum===expected);
  },expected,{timeout});
  await loaded(total,4000).catch(()=>loaded(null,wait.timeout));
  return page.evaluate(readProfile);
}
async function teamCurve(page,today){
  await page.locator('main svg.graph').waitFor(wait);
  const short=curve((await page.evaluate(readProfile)).graph,today);
  const year=page.locator('main button.pill').nth(1);
  if(!await year.count())return short;
  const before=await page.locator('main svg.graph').getAttribute('aria-label');
  await year.evaluate(button=>button.click());
  await page.waitForFunction(old=>{const g=document.querySelector('main svg.graph');return g&&g.getAttribute('aria-label')!==old},before,wait).catch(()=>{});
  return curve((await page.evaluate(readProfile)).graph,today)||short;
}
async function transfers(page,known,today){
  await page.locator('main button.profile-tab').nth(2).evaluate(button=>button.click());
  const rows=page.locator('main .transfer-body');
  await rows.first().waitFor(wait);
  for(let i=0;i<80;i++){
    const fresh=parseTransfers(await page.evaluate(readTransfers),today),index=overlap(fresh,known);
    if(index>=0)return [...fresh.slice(0,index),...known];
    const more=page.locator('main button',{hasText:/load more|mehr laden/i});
    // Der Knopf erscheint erst kurz nach der Liste.
    if(!await more.first().waitFor({timeout:2500}).then(()=>true,()=>false))return fresh;
    const count=fresh.length;
    await more.first().evaluate(button=>button.click());
    await page.waitForFunction(n=>document.querySelectorAll('main .transfer-body').length>n||
      ![...document.querySelectorAll('main button')].some(b=>/load more|mehr laden/i.test(b.textContent)),count,wait);
  }
  throw Error('Transferliste zu lang');
}

// Fällt ein Teil aus, bleibt dessen letzter Stand. Der Ligaabgleich selbst hängt nicht davon ab.
async function collectCareer(page,league,old={}){
  const today=league.stamp.slice(0,10);
  const next={...old,wealth:[...(old.wealth||[]).filter(w=>w.date<today),{date:today,team:league.teamValue,cash:league.budget}]};
  const attempt=async task=>{try{await task()}catch(error){next.incomplete=true}};
  delete next.incomplete;
  await attempt(async()=>{
    await page.goto(site+'/ranking',{waitUntil:'domcontentloaded',timeout:25000});
    await page.locator('main a.row.is-me').waitFor(wait);
    const ranking=(await page.evaluate(readRanking)).map(row=>({...row,points:points(row.points)??0}));
    const me=ranking.find(row=>row.me),others=ranking.filter(row=>!row.me);
    const total=ranking.reduce((n,row)=>n+row.points,0);
    const own=await profile(page,me.href,me.points);
    await attempt(async()=>{next.curve=await teamCurve(page,today)||next.curve});
    await attempt(async()=>{next.transfers=await transfers(page,old.transfers||[],today)});
    if(old.rounds&&old.total===total&&old.managers===ranking.length&&old.points===me.points)return;
    const scores=[];
    if(total)for(const row of others)scores.push((await profile(page,row.href,row.points)).rounds.map(points));
    Object.assign(next,{rounds:rounds(own.rounds.map(points),scores),total,managers:ranking.length,points:me.points,
      rank:1+others.filter(row=>row.points>me.points).length});
  });
  return next;
}
const file=store=>path.join(store,'bilanz.json');
function loadCareers(store){
  try{return JSON.parse(fs.readFileSync(file(store),'utf8'))}catch{return {}}
}
function saveCareers(store,careers){
  const temp=file(store)+'.'+process.pid+'.tmp';
  fs.mkdirSync(store,{recursive:true});
  fs.writeFileSync(temp,JSON.stringify(careers));
  fs.renameSync(temp,file(store));
}
module.exports={collectCareer,loadCareers,saveCareers,dates,curve,rounds,overlap,parseTransfers};
