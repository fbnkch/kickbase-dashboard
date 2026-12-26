const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/strategy');
const player=(slug,pos,price=5,weighted=60)=>({
  slug,pos,price:price*1e6,weighted,minutes:650,start:.75,minutesExpected:69,games:[{out:false}]
});

test('arrange moves overflow to the bench, fills vacancies, deduplicates and reforms without mutation',()=>{
  const defenders=Array.from({length:5},(_,i)=>player(`d${i}`,'Abwehr'));
  const midfielders=Array.from({length:4},(_,i)=>player(`m${i}`,'Mittelfeld'));
  const keeper=player('gk','Torwart'),striker=player('s','Sturm'),reserve=player('reserve','Sturm');
  const selected=[keeper,...defenders,...midfielders,striker,defenders[0]];
  const bench=[reserve,{...defenders[0]},reserve];
  const result=S.arrange('4-3-3',selected,bench);
  assert.deepEqual(result.slots.map(slot=>slot.player?.slug??null),[
    'gk','d0','d1','d2','d3','m0','m1','m2','s','reserve',null
  ]);
  assert.deepEqual(result.bench,[defenders[4],midfielders[3]]);
  assert.equal(selected.length,12);
  assert.equal(bench.length,3);
  const reformed=S.arrange('5-4-1',result.slots.map(slot=>slot.player).filter(Boolean),result.bench);
  assert.deepEqual(reformed.slots.map(slot=>slot.player.slug),[
    'gk','d0','d1','d2','d3','d4','m0','m1','m2','m3','s'
  ]);
  assert.deepEqual(reformed.bench,[reserve]);
});

test('arrange creates eleven ordered position slots and retains compatible selected players',()=>{
  const keeper=player('gk','Torwart'),defender=player('d','Abwehr'),striker=player('s','Sturm');
  const selected=[striker,keeper,defender];
  const result=S.arrange('4-3-3',selected);
  assert.deepEqual(result.slots.map(slot=>slot.pos),[
    'Torwart','Abwehr','Abwehr','Abwehr','Abwehr','Mittelfeld','Mittelfeld','Mittelfeld','Sturm','Sturm','Sturm'
  ]);
  assert.deepEqual(result.slots.map(slot=>slot.player),[keeper,defender,null,null,null,null,null,null,striker,null,null]);
  assert.deepEqual(result.bench,[]);
  assert.deepEqual(selected,[striker,keeper,defender]);
  assert.throws(()=>S.arrange('2-5-3',[]),/Formation/);
});

const pool=()=>[
  player('gk','Torwart'),
  ...Array.from({length:4},(_,i)=>player(`d${i}`,'Abwehr')),
  ...Array.from({length:4},(_,i)=>player(`m${i}`,'Mittelfeld')),
  ...Array.from({length:3},(_,i)=>player(`s${i}`,'Sturm',5,100))
];

test('plan can restrict optimization to one published formation and keeps its default search',()=>{
  assert.deepEqual(S.formations,['4-4-2','4-2-4','3-4-3','4-3-3','5-3-2','3-5-2','5-4-1','4-5-1','3-6-1','5-2-3']);
  const players=pool();
  assert.equal(S.plan(players,[],{budget:60e6}).best.formation,'3-4-3');
  const result=S.plan(players,[],{budget:60e6,formation:'4-4-2'});
  assert.equal(result.best.formation,'4-4-2');
  assert.equal(result.best.xp,740);
  assert.equal(result.best.cost,55e6);
  assert.equal(S.plan(players,players.slice(-3),{budget:60e6,formation:'4-4-2'}).best,null);
  assert.throws(()=>S.plan(players,[],{budget:60e6,formation:'2-5-3'}),/Formation/);
  const published=S.formations.pop();
  try{
    assert.equal(S.arrange(published,[]).slots.length,11);
  }finally{
    S.formations.push(published);
  }
});

test('restricted plan counts reserve, fixed bids and scenario prices at the exact euro boundary',()=>{
  const players=pool(),fixed=[players[0]];
  const prices=new Map([['d0',{price:7e6}]]);
  const options={budget:60e6,reserve:2e6,bids:[6e6],prices,formation:'4-4-2'};
  const result=S.plan(players,fixed,options);
  assert.equal(result.cost,6e6);
  assert.equal(result.remaining,52e6);
  assert.equal(result.perSlot,5.2e6);
  assert.equal(result.minimum,52e6);
  assert.equal(result.best.cost,58e6);
  assert.equal(result.best.xp,740);
  assert.equal(result.best.players[0],fixed[0]);
  assert.equal(S.plan(players,fixed,{...options,budget:59999999}).best,null);
  assert.equal(S.plan(players,fixed,{...options,prices:undefined}).best.cost,56e6);
  assert.equal(S.plan(players,fixed,{...options,exclude:new Set(['d0'])}).minimum,null);
});
