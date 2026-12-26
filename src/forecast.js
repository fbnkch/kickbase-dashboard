'use strict';
function createForecast(roster, fixtures, later, styles){
  const calendar=[...fixtures,...later];
  const positions=['Torwart','Abwehr','Mittelfeld','Sturm'];
  const clubs=Object.keys(styles);
  const sum=arr=>arr.reduce((s,n)=>s+n,0);
  const avg=arr=>arr.length?sum(arr)/arr.length:0;
  const clamp=(n,min=-1,max=1)=>Math.max(min,Math.min(max,n));
  const weights={near:[30,25,20,15,10],equal:[20,20,20,20,20],next:[100,0,0,0,0]};
  function rank(values,mode='near'){
    if(values.some(x=>!Number.isFinite(x))||!values.length)return null;
    const w=weights[mode].slice(0,values.length);
    return sum(values.map((x,i)=>x*w[i]))/sum(w);
  }
  function gameFor(club,m){
    const home=club===m.home;
    return {round:m.round,date:m.date,home,opponent:home?m.away:m.home,
      gf:home?m.hg:m.ag,ga:home?m.ag:m.hg};
  }
  const schedules=Object.fromEntries(clubs.map(c=>[c,calendar.filter(m=>[m.home,m.away].includes(c)).map(m=>gameFor(c,m))]));
  // A past opponent may differ from the current club's schedule after a transfer.
  function past(p,i){
    const recorded=p.opponents?.[i];
    if(recorded)return {home:recorded.startsWith('vs.'),opponent:recorded.replace(/^(@ |vs\. )/,'')};
    return Object.hasOwn(schedules,p.club)?schedules[p.club].find(m=>m.round===i+1):undefined;
  }
  function buildContext(cutoff,resultsThrough=cutoff){
    const games=calendar.filter(m=>m.round<=resultsThrough && m.hg!=null);
    const leagueGoals=avg(games.flatMap(m=>[m.hg,m.ag]));
    const stats={};
    for(const c of clubs){
      const team=schedules[c].filter(m=>m.round<=resultsThrough && m.gf!=null);
      const points=m=>m.gf>m.ga?3:m.gf===m.ga?1:0;
      stats[c]={gf:avg(team.map(m=>m.gf)),ga:avg(team.map(m=>m.ga)),form:avg(team.slice(-5).map(points)),
        home:avg(team.filter(m=>m.home).map(points)),away:avg(team.filter(m=>!m.home).map(points))};
    }
    const units={};
    for(const pos of positions){
      const conceded=Object.fromEntries(clubs.map(c=>[c,[]]));
      let total=0,time=0;
      for(const p of roster.filter(x=>x.pos===pos)){
        p.game.slice(0,cutoff).forEach((value,i)=>{
          if(value===null)return;
          const opponent=past(p,i)?.opponent;
          if(conceded[opponent])conceded[opponent].push(value);
          total+=value;
          time+=Math.min(90,p.played[i]??0);
        });
      }
      const mean=avg(Object.values(conceded).flat());
      units[pos]={per90:time?90*total/time:0,ratio:{}};
      for(const [club,list] of Object.entries(conceded)){
        units[pos].ratio[club]=mean?(sum(list)+12*mean)/((list.length+12)*mean):1;
      }
    }
    return {stats,leagueGoals,units,cutoff};
  }
  const context=buildContext(13);
  function difficulty(score){
    if(!Number.isFinite(score))return null;
    return score>=36?1:score>=12?2:score>-12?3:score>-36?4:5;
  }
  function components(p,fixture,ctx=context,style=true){
    const rival=fixture.opponent, opp=ctx.stats[rival], team=ctx.stats[p.club];
    const allowed=ctx.units[p.pos].ratio[rival];
    const attack={Sturm:1,Mittelfeld:.65,Abwehr:.2,Torwart:0}[p.pos];
    const goals=(opp.ga-ctx.leagueGoals)*attack+(ctx.leagueGoals-opp.gf)*(1-attack);
    const difference=fixture.home?team.home-opp.away:team.away-opp.home;
    const [possession,crosses,aerials]=style?styles[rival]:[null,null,null];
    // Crosses are a proxy for aerial opportunity, not a count of all high balls.
    let fit=0;
    if(style && p.pos==='Abwehr'){
      const aerial=p.aerial==null?0:clamp((p.aerial-1)/3,0,1);
      const passer=p.passes==null?0:clamp(p.passes/65,0,1);
      fit=.6*aerial*clamp((crosses-110)/55)+.4*passer*clamp((50-possession)/8);
    }else if(style && p.pos==='Mittelfeld' && p.passes!=null){
      fit=clamp(p.passes/65,0,1)*clamp((50-possession)/8);
    }
    const parts=[
      35*clamp((allowed-1)/.32),25*clamp(goals/1.1),
      20*clamp((fixture.home ? .45 : -.45)+difference/4),
      10*clamp((team.form-opp.form)/2),10*fit
    ];
    const score=sum(parts);
    return {score,parts,allowed,possession,crosses,aerials,goals,form:opp.form,
      fdr:difficulty(score)};
  }
  function baseline(player,rounds,ctx=context,adjust=true){
    const history=player.game.slice(0,rounds);
    const apps=history.filter(Number.isFinite).length;
    if(!apps)return {base:null,minutes:null,rate:null};
    const fallback=adjust?player.minutes/player.apps:0;
    const minutes=history.map((v,i)=>v===null?0:clamp(player.played?.[i]??fallback,0,90));
    const total=sum(minutes);
    const expectedMinutes=.55*avg(minutes)+.45*avg(minutes.slice(-5));
    const points=sum(history.filter(Number.isFinite));
    const corrected=points+(adjust?(player.delta??0)*.5:0);
    const rate=(90*corrected+450*ctx.units[player.pos].per90)/(total+450);
    return {base:rate*expectedMinutes/90,minutes:expectedMinutes,rate};
  }
  function project(p,rounds=13,mode='near',ctx=rounds<13?buildContext(rounds):context,adjust=true,first=rounds+1){
    const base=baseline(p,rounds,ctx,adjust);
    const next=(Object.hasOwn(schedules,p.club)?schedules[p.club]:[]).filter(m=>m.round>=first).slice(0,5);
    const games=next.map(m=>{
      const c=components(p,m,ctx,adjust && rounds>=13);
      const xp=base.base==null?null:base.base*(1+c.score*.003);
      return {round:m.round,date:m.date,home:m.home,opponent:m.opponent,...c,xp};
    });
    const five=games.length===5&&base.base!=null?sum(games.map(m=>m.xp)):null;
    return {...base,games,five,next:games[0]?.xp??null,rank:rank(games.map(m=>m.score),mode),
      weighted:rank(games.map(m=>m.xp),mode)};
  }
  const availability=typeof module==='undefined'?Availability:require('./availability');
  function plan(p,rounds=13,mode='near',first=rounds+1,ctx){
    const previous=project(p,rounds,mode,ctx,true,Math.max(first,rounds+1));
    const report=availability.profile(p,rounds);
    const games=previous.games.map(g=>{
      const a=availability.estimate(p,report,g,schedules[p.club],rounds);
      const xp=a.minutes==null?null:previous.rate*a.minutes/90*(1+g.score*.003);
      return {...g,...a,originalXp:g.xp,xp};
    });
    const firstGame=games[0];
    const weighted=rank(games.map(m=>m.xp),mode);
    return {...previous,games,report,weighted,next:firstGame?.xp??null,minutes:firstGame?.minutes??null,
      start:firstGame?.start??null,chance:firstGame?.chance??null,
      value:weighted==null?null:weighted/(p.price/1e6),
      five:games.length===5&&previous.base!=null?sum(games.map(m=>m.xp)):null};
  }
  function isCandidate(player,forecast){
    return player.delta>0 && player.minutes>=450 && forecast.start>=.6 && forecast.minutes>=55;
  }
  return {project,plan,isCandidate,rank,difficulty,components,buildContext,past,weights};
}
const Forecast=typeof module==='undefined' ? createForecast(snapshot,Daily.games,[],teamStyles)
 : createForecast(require('./snapshot'),require('./fixtures'),require('./schedule'),require('./styles-data'));
if(typeof module!=='undefined') module.exports=Forecast;
