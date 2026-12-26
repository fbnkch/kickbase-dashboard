'use strict';
function availabilityModel(news,history,roster){
  const known=new Map(roster.map(p=>[p.slug,p]));
  const mean=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
  function role(p,i){
    const row=known.get(p.slug);
    return row && row.club===p.club && row.game[i]===p.game[i] && p.game[i]!=null ? history[p.slug]?.[i]??null:null;
  }
  function evidence(p,rounds){
    const row=known.get(p.slug);
    if(rounds<13||rounds>19||row?.club!==p.club)return {};
    const signal=news.signals[p.slug]||{};
    if(p.game.slice(13,rounds).some(Number.isFinite)){
      const {li,bt,ban,yellow}=signal;
      return {li,bt,ban,yellow};
    }
    return signal;
  }
  function profile(p,rounds){
    const signal=evidence(p,rounds);
    const games=p.game.slice(0,rounds);
    const roles=games.map((_,i)=>role(p,i));
    const starts=roles.filter(v=>v===1).length;
    const subs=roles.filter(v=>v===0).length;
    const unseen=p.apps-starts-subs;
    const fallback=unseen>0?Math.max(0,Math.min(1,(p.starts-starts)/unseen)):0;
    const roleRate=games.map((v,i)=>v==null?0:roles[i]??fallback);
    const minutes=games.map((v,i)=>v==null?0:Math.min(90,p.played?.[i]??p.minutes/p.apps));
    const blend=values=>.55*mean(values)+.45*mean(values.slice(-5));
    const duration=(kind,prior)=>{
      const sample=minutes.filter((_,i)=>roles[i]===kind);
      return (sample.reduce((s,n)=>s+n,0)+2*prior)/(sample.length+2);
    };
    return {signal,roles,starts,subs,minutes,regular:blend(roleRate),
      appearance:blend(games.map(v=>Number(v!=null))),asStarter:duration(1,p.pos==='Torwart'?90:80),
      asSub:duration(0,22),lastStarts:roles.slice(-5).filter(v=>v===1).length,
      lastSubs:roles.slice(-5).filter(v=>v===0).length};
  }
  function shortRest(club,game,schedule){
    if(!game.date)return null;
    const previous=schedule.find(g=>g.round===game.round-1)?.date;
    if(!previous)return null;
    const date=iso=>Date.parse(iso.slice(0,10));
    const extras=(news.clubs[club]?.extra||[]).map(d=>Date.parse(d.split('.').reverse().join('-')));
    const last=Math.max(date(previous),...extras.filter(t=>t>date(previous)&&t<date(game.date)));
    return {days:(date(game.date)-last)/86400000,international:last!==date(previous)};
  }
  function lineup(signal){
    const li={start:.90,vorne:.63,alternative:.29}[signal.li]??.09;
    const bt={gesetzt:.90,wahrscheinlich:.74,offen:.56,alternative:.32}[signal.bt]??.09;
    return (li+bt)/2;
  }
  function estimate(p,report,game,schedule,rounds){
    const {regular,appearance,signal:s}=report;
    const rest=shortRest(p.club,game,schedule);
    const now=game.round===news.round && rounds===news.round-1 && known.get(p.slug)?.club===p.club;
    const ban=Boolean(now && s.ban);
    const out=ban || game.round<=s.through;
    const recent=rounds<=14 && game.round<=19;
    const rehab=s.status==='Aufbautraining';
    const injury=s.status==='Verletzung';
    const fragile=Boolean(s.flag||s.status==='Schwerer angeschlagen');
    const risk=regular<.5?'hoch':regular<.8?'mittel':'gering';
    const load=rest?.days<=4 && p.pos!=='Torwart';
    const rotation=load?(risk==='gering'?'mittel':'hoch'):risk;
    const reason=ban?'Gesperrt':out?'Ausfall eingeplant':now && s.status?s.status:
      now && fragile?'Angeschlagen':recent && (injury||rehab)?'Rückkehr offen':
      now && s.li && s.bt && s.li!=='alternative' && s.bt!=='alternative'?'Beide sehen Startelf':
      now && (s.li||s.bt)?'Startelf offen':now?'In keiner Prognose':'Rollenmodell';
    const details={reason,rotation:out||!p.apps?'–':rotation,rest,ban,out,now};
    if(!p.apps)return {...details,minutes:null,start:null,chance:null,xp:null};
    if(out)return {...details,minutes:0,start:0,chance:0,xp:0};
    let fit=1;
    if(now)fit=injury||s.status==='Nicht im Kader' ? .06:rehab ? .24:fragile ? .7 :1;
    else if(recent && (injury||rehab)){
      const since=game.round-(s.through||14);
      fit=(rehab?[.75,.9,1]:[.6,.75,.9,1])[since-1]??1;
    }
    const fatigue=load?(risk==='gering' ? .96:.90):1;
    const startBase=now ? .35*regular+.65*lineup(s):regular;
    const start=Math.min(.99,startBase*fatigue)*fit;
    const subWhenBenched=regular<1?Math.min(.95,(appearance-regular)/(1-regular)):0;
    const sub=(fit-start)*Math.max(0,subWhenBenched);
    const minutes=start*report.asStarter+sub*report.asSub;
    return {...details,start,chance:start+sub,minutes,fit};
  }
  return {profile,estimate,role};
}
const Availability=typeof module==='undefined'?availabilityModel(Daily.news,historyData,snapshot)
 :availabilityModel(require('./team-news'),require('./history'),require('./snapshot'));
if(typeof module!=='undefined')module.exports=Availability;
