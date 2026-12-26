'use strict';
const ClubPlan=(()=>{
  const strategy=typeof module==='undefined'?Strategy:require('./strategy');
  const bids=league=>league.bids??(league.bid?[league.bid]:[]);
  const sales=league=>league.sales??(league.sale?[league.sale]:[]);
  function positions(formation){
    return strategy.arrange(formation,[]).slots.map(slot=>slot.pos);
  }
  function arrange(formation,players){
    return strategy.arrange(formation,players.map(p=>({...p,pos:p.position}))).slots.map(slot=>slot.player?.slug??null);
  }
  function initial(league){
    return {formation:league.formation,slots:arrange(league.formation,league.squad.filter(p=>p.starter)),buys:{},sales:{}};
  }
  function calculate(league,plan){
    const players=league.squad.filter(p=>!plan.sales[p.slug]).concat(league.market.filter(p=>plan.buys[p.slug]));
    const sum=deals=>Object.values(deals).reduce((a,b)=>a+b,0);
    const cash=league.budget-sum(plan.buys)+sum(plan.sales);
    const slots=plan.slots.map(id=>players.some(p=>p.slug===id)?id:null);
    return {players,slots,cash,afterBids:league.budget-bids(league).reduce((total,b)=>total+b.amount,0)};
  }
  function changeDeal(league,plan,type,id,value){
    const roster=type==='buys'?league.market:type==='sales'?league.squad:[];
    if(!roster.some(p=>p.slug===id))throw Error('Spieler fehlt im Ligastand.');
    if(value!==null&&(!Number.isSafeInteger(value)||value<=0||value>999999999))
      throw Error('Gib einen Betrag von 1 bis 999.999.999 ein.');
    const next={...plan,[type]:{...plan[type]}};
    if(value===null)delete next[type][id];else next[type][id]=value;
    const {players,slots}=calculate(league,next);
    if(players.length>league.limit)throw Error('Kader voll. Plane zuerst einen Abgang oder nimm einen Kauf zurück.');
    plan[type]=next[type];
    plan.slots=slots;
  }
  function assign(league,plan,id,index){
    const {players,slots}=calculate(league,plan);
    const p=players.find(player=>player.slug===id);
    if(!p||!Number.isInteger(index)||positions(plan.formation)[index]!==p.position)
      throw Error('Wähle einen passenden Platz.');
    plan.slots=slots.map((slug,i)=>i===index?id:slug===id?null:slug);
  }
  function formation(league,plan,value){
    const {players,slots}=calculate(league,plan);
    plan.slots=arrange(value,slots.filter(Boolean).map(id=>players.find(p=>p.slug===id)));
    plan.formation=value;
  }
  function restore(league,raw){
    try{
      const data=JSON.parse(raw);
      const plan=initial(league);
      for(const type of ['sales','buys']){
        for(const [id,value] of Object.entries(data[type]))changeDeal(league,plan,type,id,value);
      }
      const roles=positions(data.formation);
      const {players}=calculate(league,plan);
      if(!Array.isArray(data.slots)||data.slots.length!==roles.length||data.slots.some((id,i)=>id!==null&&
        (!players.some(p=>p.slug===id&&p.position===roles[i])||data.slots.indexOf(id)!==i)))return initial(league);
      return {...plan,formation:data.formation,slots:data.slots};
    }catch{return initial(league)}
  }
  function rebase(league,raw){
    try{
      const old=JSON.parse(raw);
      if(!strategy.formations.includes(old.formation)||!Array.isArray(old.slots))return initial(league);
      const plan=initial(league);
      plan.formation=old.formation;
      for(const type of ['sales','buys']){
        for(const [id,value] of Object.entries(old[type])){
          // A completed or expired transfer is no longer a hypothetical expense.
          const pool=type==='buys'?league.market:league.squad;
          if(!pool.some(p=>p.slug===id))continue;
          if(type==='buys'&&calculate(league,plan).players.length>=league.limit)break;
          changeDeal(league,plan,type,id,value);
        }
      }
      const {players}=calculate(league,plan);
      plan.slots=positions(plan.formation).map((role,i)=>{
        const id=old.slots[i];
        return old.slots.indexOf(id)===i&&players.some(p=>p.slug===id&&p.position===role)?id:null;
      });
      return plan;
    }catch{return initial(league)}
  }
  return {initial,calculate,changeDeal,assign,formation,restore,rebase,positions,bids,sales};
})();
if(typeof module!=='undefined')module.exports=ClubPlan;
