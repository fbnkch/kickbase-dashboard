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
  return {formations:formations.slice(),arrange,perMillion,dayRate,trade};
})();
if(typeof module!=='undefined')module.exports=Strategy;
