// Expanding-window validation of the points/minutes/fixtures baseline only.
const roster = require('../src/snapshot');
const {buildContext,project}=require('../src/forecast');
const {plan}=require('../src/forecast');
const roles=require('../src/history');
const calendar=require('../src/fixtures');
const rows=[];
for(let day=7;day<=13;day++){
  const ctx=buildContext(day-1);
  for(const p of roster){
    const history=p.game.slice(0,day-1);
    if(history.filter(Number.isFinite).length<3)continue;
    const inconsistent=p.opponents.some((s,i)=>i<day-1&&s&&!calendar.some(g=>g.round===i+1&&
      (p.club===g.home?'vs. '+g.away:p.club===g.away?'@ '+g.home:'')===s));
    if(inconsistent)continue;
    const forecast=project(p,day-1,'near',ctx,false);
    const actual=p.game[day-1]??0;
    const train={...p,game:history,played:p.played.slice(0,day-1),delta:0,passes:null,aerial:null,
      starts:roles[p.slug].slice(0,day-1).filter(x=>x===1).length,apps:history.filter(Number.isFinite).length,
      minutes:p.played.slice(0,day-1).reduce((a,b)=>a+(b??0),0)};
    const guess=plan(train,day-1,'near',day,ctx);
    const started=Number(roles[p.slug][day-1]===1);
    const present=Number(p.game[day-1]!==null);
    rows.push({day,actual,role:guess.next,minuteError:Math.abs(guess.minutes-Math.min(90,p.played[day-1]??0)),
      brier:(guess.start-started)**2,naive:(train.starts/(day-1)-started)**2,appBrier:(guess.chance-present)**2,appNaive:(train.apps/(day-1)-present)**2,xp:forecast.next,base:forecast.base,
      mean:history.reduce((s,n)=>s+(n??0),0)/history.length});
  }
}
function compare(sample){
  const mae=field=>sample.reduce((s,r)=>s+Math.abs(r[field]-r.actual),0)/sample.length;
  const avg=field=>(sample.reduce((s,r)=>s+r[field],0)/sample.length).toFixed(4);
  return {count:sample.length,role:mae('role').toFixed(2),mins:avg('minuteError'),brier:avg('brier'),naive:avg('naive'),app:avg('appBrier'),appNaive:avg('appNaive'),matchup:mae('xp').toFixed(2),noMatchup:mae('base').toFixed(2),mean:mae('mean').toFixed(2)};
}
console.table([7,8,9,10,11,12,13].map(day=>({day,...compare(rows.filter(x=>x.day===day))})));
console.log(compare(rows));
