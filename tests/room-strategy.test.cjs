const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/strategy');
const player=(slug,pos,price=5,weighted=60)=>({
  slug,pos,price:price*1e6,weighted,value:weighted/price,rank:0,mean:75,
  minutes:650,start:.75,minutesExpected:69,games:[{out:false}]
});

test('invalid prices and missing forecasts cannot create a lineup; paid bids override stale quotes',()=>{
  const pool=eleven();
  for(const price of [0,-1,NaN,Infinity,1.5]){
    const invalid={...pool[0],price};
    const result=S.room([invalid,...pool.slice(1)],[],{budget:150e6});
    assert.equal(result.best,null);
    assert.ok(result.reason);
    assert.equal(S.room(pool,[invalid],{budget:150e6}).best,null);
  }
  const stale={...pool[0],stalePrice:true};
  assert.equal(S.room(pool,[stale],{budget:150e6}).best,null);
  assert.equal(S.room(pool,[stale],{budget:150e6,bids:[5e6]}).best.xp,660);
  assert.equal(S.room(pool,[{...pool[0],weighted:null}],{budget:150e6}).best,null);
  for(const options of [{budget:NaN},{budget:150e6,reserve:-1},{budget:150e6,bids:[-1]},
    {budget:150e6,bids:[1.5]},{budget:1}]){
    const result=S.room(pool,[pool[0]],options);
    assert.equal(result.best,null);
    assert.ok(result.reason);
    assert.ok(Number.isFinite(result.cost));
    assert.ok(Number.isFinite(result.remaining));
    assert.ok(Number.isFinite(result.perSlot));
  }
});
const eleven=()=>['Torwart',...Array(4).fill('Abwehr'),...Array(4).fill('Mittelfeld'),'Sturm','Sturm']
  .map((pos,i)=>player(String(i),pos,i>=9?50:5));

test('room respects euro bids, reserve and fixed order while recommending the optimal eleven',()=>{
  const pool=eleven(),fixed=pool.slice(9).reverse();
  const result=S.room(pool,fixed,{budget:155e6,reserve:5e6,bids:[51e6,54e6]});
  assert.equal(result.cost,105e6);
  assert.equal(result.remaining,45e6);
  assert.equal(result.perSlot,5e6);
  assert.equal(result.minimum,45e6);
  assert.equal(result.best.cost,150e6);
  assert.equal(result.best.xp,660);
  assert.equal(result.formation,'4-4-2');
  assert.deepEqual(result.best.players.slice(0,2),fixed);
  assert.deepEqual(new Set(result.recommendations),new Set(pool.slice(0,9)));
  assert.equal(result.reason,'');
});

test('full and incompatible rooms stop gracefully and fits checks all legal formations',()=>{
  const pool=eleven();
  const full=S.room(pool,pool,{budget:150e6});
  assert.equal(full.best.xp,660);
  assert.equal(full.perSlot,0);
  assert.equal(full.minimum,0);
  assert.deepEqual(full.recommendations,[]);
  assert.equal(full.reason,'');
  assert.equal(S.plan(pool,pool,{budget:150e6}).perSlot,0);
  assert.equal(S.fits(pool,player('extra','Abwehr')),false);
  assert.equal(S.fits([pool[0]],player('gk','Torwart')),false);
  assert.equal(S.fits([pool[9]],pool[9]),false);
  assert.equal(S.fits([],player('bad','Libero')),false);
  assert.equal(S.fits(pool.slice(0,9),pool[9]),true);
  for(const fixed of [[pool[0],pool[0]],pool.concat(player('extra','Abwehr')),
    [pool[0],player('gk','Torwart')],[player('bad','Libero')]]){
    const result=S.room(pool,fixed,{budget:200e6});
    assert.equal(result.best,null);
    assert.equal(result.formation,null);
    assert.deepEqual(result.recommendations,[]);
    assert.ok(result.reason.length>0);
  }
});

test('recommendations maximize xPts, retain exclusion and flex rules, then rank value, start and fixtures',()=>{
  const pool=eleven();
  const upgrade={...player('upgrade','Abwehr',5,90),value:18};
  const joker={...player('joker','Sturm',1,120),minutes:200,start:.4,minutesExpected:35};
  const result=S.room(pool.concat(upgrade,joker),pool.slice(9),{budget:145e6});
  assert.equal(result.best.xp,690);
  assert.equal(result.recommendations[0],upgrade);
  assert.equal(S.room(pool.concat(upgrade),pool.slice(9),{budget:145e6,exclude:new Set(['upgrade'])}).best.xp,660);
  const flex=S.room(pool.concat(joker),pool.slice(0,9),{budget:150e6,flex:true});
  assert.equal(flex.best.xp,720);
  assert.equal(flex.recommendations[0],joker);
  assert.equal(S.room(pool,pool.slice(9),{budget:144999999}).minimum,45e6);
  assert.equal(S.room(pool,pool.slice(9),{budget:144999999}).best,null);
  const ordered=pool.map((p,i)=>({...p,value:12,start:i===2?.9:.75,rank:i===3?10:0}));
  assert.deepEqual(S.room(ordered,[],{budget:145e6}).recommendations.slice(0,2).map(p=>p.slug),['2','3']);
});
