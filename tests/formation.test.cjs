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
