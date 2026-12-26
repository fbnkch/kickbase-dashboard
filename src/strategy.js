'use strict';
const Strategy=(()=>{
  // https://help.kickbase.com/help/spieler-symbole
  const formations=['4-4-2','4-2-4','3-4-3','4-3-3','5-3-2','3-5-2','5-4-1','4-5-1','3-6-1','5-2-3'];
  const positions=['Torwart','Abwehr','Mittelfeld','Sturm'];
  function formationCounts(formation){
    if(!formations.includes(formation))throw Error('Ungültige Formation.');
    return [1,...formation.split('-').map(Number)];
  }
  function arrange(formation,selected,bench=[]){
    const slots=formationCounts(formation).flatMap((count,i)=>
      Array.from({length:count},()=>({pos:positions[i],player:null})));
    const seen=new Set(),overflow=[];
    for(const player of selected){
      if(seen.has(player.slug))continue;
      seen.add(player.slug);
      const slot=slots.find(slot=>slot.pos===player.pos&&!slot.player);
      if(slot)slot.player=player;
      else overflow.push(player);
    }
    const waiting=[];
    for(const player of bench){
      if(seen.has(player.slug))continue;
      seen.add(player.slug);
      waiting.push(player);
    }
    const remaining=[];
    for(const player of waiting.concat(overflow)){
      const slot=slots.find(slot=>slot.pos===player.pos&&!slot.player);
      if(slot)slot.player=player;
      else remaining.push(player);
    }
    return {slots,bench:remaining};
  }
  const perMillion=p=>Number.isFinite(p.mean)&&p.price>0?p.mean*1e6/p.price:null;
  // Local auction scenarios. Peer prices are always unmodified market quotes.
  function pricing(pool,mode='normal',manual=new Map()){
    const peers=pool.filter(p=>eligible(p,false)&&p.price>0).sort((a,b)=>a.price-b.price);
    const factor=mode==='hot'?1.5:mode==='market'?0:1;
    const quotes=new Map();
    for(const p of pool){
      const xp=p.weighted;
      const active=Number.isFinite(xp)&&!p.stalePrice&&!p.games[0]?.out&&xp>=60;
      const similar=active?peers.filter(q=>q.slug!==p.slug&&Math.abs(q.weighted-xp)<=10):[];
      const n=similar.length;
      const median=n<5?null:(similar[Math.floor((n-1)/2)].price+similar[Math.floor(n/2)].price)/2;
      const strength=active?6e6*Math.min(1,(xp-60)/80)**2:0;
      const bargain=median==null?0:Math.min(4e6,Math.max(0,median-p.price)/4);
      const estimate=Math.min(10e6,Math.round((strength+bargain)*factor/1e5)*1e5);
      const bid=manual.get(p.slug);
      const own=Number.isSafeInteger(bid)&&bid>0;
      const price=own?bid:p.price+estimate;
      quotes.set(p.slug,{price,premium:price-p.price,estimate,median,own});
    }
    return quotes;
  }
  const priceOf=(p,prices)=>prices?.get(p.slug)?.price??p.price;
  const efficiency=(p,prices)=>!prices&&Number.isFinite(p.value)?p.value:
    Number.isFinite(p.weighted)&&priceOf(p,prices)>0?p.weighted*1e6/priceOf(p,prices):null;
  const squadLimit=18,keepLimit=3;
  function startBudget(held,proceeds=null){
    const basis=[...held.values()].reduce((sum,value)=>sum+value,0);
    const sales=proceeds??100e6-basis;
    if(held.size>keepLimit||basis>100e6||!Number.isSafeInteger(sales)||sales<0)
      throw Error('Startkader oder Verkaufserlös ungültig.');
    const cash=50e6+sales;
    return {basis,sales,cash,capital:cash+basis};
  }
  const empty={cost:0,xp:0,players:[],used:0};
  const add=(a,b)=>({cost:a.cost+b.cost,xp:a.xp+b.xp,players:a.players.concat(b.players),used:a.used+b.used});
  // At equal position and headcount a cheaper, higher-scoring lineup always wins.
  function frontier(rows){
    const high=[];
    return rows.sort((a,b)=>a.cost-b.cost||b.xp-a.xp).filter(row=>{
      if(row.xp<=high[row.used])return false;
      high[row.used]=row.xp;
      return true;
    });
  }
  function choices(pool,count,prices,paid,trackSlots){
    const groups=Array.from({length:count+1},()=>[]);
    groups[0]=[empty];
    for(const p of pool){
      const owned=paid.has(p.slug);
      const option={cost:owned?0:priceOf(p,prices),xp:p.weighted,players:[p],used:trackSlots&&owned?1:0};
      for(let n=count;n>0;n--){
        groups[n]=frontier(groups[n].concat(groups[n-1].map(a=>add(a,option))));
      }
    }
    return groups;
  }
  function eligible(p,flex){
    return !p.stalePrice&&Number.isFinite(p.weighted)&&!p.games[0]?.out&&
      p.minutes>=(flex?180:450)&&p.start>=(flex ? .35 : .60)&&p.minutesExpected>=(flex?30:50);
  }
  function plan(pool,stars,{budget,reserve=0,bids=[],flex=false,exclude=new Set(),prices,formation,secured=[]}){
    if(formation!==undefined)formationCounts(formation);
    const candidates=formation===undefined?formations:[formation];
    if(new Set(stars.map(p=>p.slug)).size!==stars.length)throw Error('Spieler doppelt gewählt.');
    const cost=stars.reduce((sum,p,i)=>sum+(bids[i]??priceOf(p,prices)),0);
    // Bank und Startkader bleiben bezahlt, auch wenn sie in die Elf rücken.
    const paid=new Map(secured.map(p=>[p.slug,p]));
    for(const p of stars)paid.delete(p.slug);
    const committed=[...paid.values()].reduce((sum,p)=>sum+priceOf(p,prices),0);
    const mustUse=Math.max(0,paid.size+11-squadLimit);
    const remaining=budget-reserve-cost-committed;
    const result={cost,remaining,perSlot:stars.length<11?remaining/(11-stars.length):0,minimum:null,best:null};
    if(stars.some(p=>!Number.isFinite(p.weighted)))return result;
    const fixed={players:stars,cost:cost+committed,xp:stars.reduce((sum,p)=>sum+p.weighted,0),used:0};
    const available=pool.filter(p=>!exclude.has(p.slug)&&!stars.some(s=>s.slug===p.slug)&&eligible(p,flex));
    const taken=positions.map(pos=>stars.filter(p=>p.pos===pos).length);
    const groups=positions.map((pos,i)=>choices(available.filter(p=>p.pos===pos),[1,5,6,4][i],prices,paid,mustUse>0));
    for(const formation of candidates){
      const needed=formationCounts(formation).map((n,i)=>n-taken[i]);
      const parts=needed.map((n,i)=>groups[i][n]);
      if(parts.some(rows=>!rows?.length))continue;
      const minimum=parts.reduce((sum,rows)=>sum+rows[0].cost,0);
      result.minimum=Math.min(result.minimum??Infinity,minimum);
      if(minimum>remaining)continue;
      let combos=[empty];
      let rest=minimum;
      for(const rows of parts){
        rest-=rows[0].cost;
        const next=[];
        for(const a of combos)for(const b of rows){
          if(a.cost+b.cost+rest>remaining)break;
          next.push(add(a,b));
        }
        combos=frontier(next);
      }
      for(const row of combos){
        if(row.used<mustUse)continue;
        const xp=fixed.xp+row.xp,cost=fixed.cost+row.cost,best=result.best;
        if(!best||xp>best.xp||(xp===best.xp&&cost<best.cost)){
          const players=stars.concat(row.players);
          const bench=[...paid.values()].filter(p=>!players.includes(p));
          result.best={cost,xp,players,formation,bench};
        }
      }
    }
    return result;
  }
  function compatible(fixed){
    if(fixed.length>11||new Set(fixed.map(p=>p.slug)).size!==fixed.length||
      fixed.some(p=>!positions.includes(p.pos)))return [];
    const taken=positions.map(pos=>fixed.filter(p=>p.pos===pos).length);
    return formations.filter(formation=>formationCounts(formation)
      .every((count,i)=>taken[i]<=count));
  }
  function fits(fixed,p){
    return compatible(fixed.concat(p)).length>0;
  }
  function room(pool,fixed,{budget,reserve=0,bids=[],exclude=new Set(),flex=false,prices}){
    const compatibleFormations=compatible(fixed);
    const euros=n=>Number.isSafeInteger(n)&&n>=0;
    const price=n=>euros(n)&&n>0;
    const amounts=fixed.map((p,i)=>bids[i]??priceOf(p,prices));
    const cost=amounts.reduce((sum,v)=>sum+(price(v)?v:0),0);
    const remaining=(euros(budget)?budget:0)-(euros(reserve)?reserve:0)-cost;
    const fail=reason=>({cost,remaining,perSlot:fixed.length<11?remaining/(11-fixed.length):0,
      minimum:null,best:null,formation:compatibleFormations[0]??null,recommendations:[],reason});
    if(!euros(budget)||!euros(reserve))return fail('Budget und Reserve müssen gültige Eurobeträge sein.');
    if(fixed.some((p,i)=>!price(amounts[i])||(bids[i]==null&&p.stalePrice)))
      return fail('Für einen Fixplatz fehlt ein aktueller Preis oder ein gültiges Gebot.');
    if(!compatibleFormations.length)return fail('Die Fixplätze passen in keine gültige Formation.');
    if(fixed.some(p=>!Number.isFinite(p.weighted)))return fail('Für einen Fixplatz fehlen die xPts.');
    if(remaining<0)return fail('Fixplätze und Reserve überschreiten das Budget.');
    const result=plan(pool.filter(p=>price(p.price)),fixed,{budget,reserve,bids,exclude,flex,prices});
    const chosen=new Set(fixed.map(p=>p.slug));
    return {...result,formation:result.best?.formation??compatibleFormations[0],
      recommendations:result.best?result.best.players.filter(p=>!chosen.has(p.slug)).sort((a,b)=>
        efficiency(b,prices)-efficiency(a,prices)||
        b.start-a.start||(b.rank??-Infinity)-(a.rank??-Infinity)||b.weighted-a.weighted||a.slug.localeCompare(b.slug)):[],
      reason:result.best?'':result.minimum==null?'Zu wenige geeignete Spieler für eine gültige Elf.':
        'Das Restbudget reicht für keine gültige Elf.'};
  }
  function dayRate(p){
    const yesterday=p.price-p.change;
    return Number.isFinite(p.change)&&yesterday>0?p.change/yesterday:null;
  }
  function trade(p,filter){
    const status=p.report.signal.status;
    if(filter==='rehab')return status==='Aufbautraining';
    if(filter==='injured')return status==='Verletzung';
    if(filter==='turn')return p.change>0&&p.week<0;
    return p.change>0;
  }
  return {formations:formations.slice(),arrange,pricing,priceOf,efficiency,plan,room,fits,perMillion,eligible,dayRate,trade,startBudget,squadLimit,keepLimit};
})();
if(typeof module!=='undefined')module.exports=Strategy;
