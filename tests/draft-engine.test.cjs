const test = require('node:test');
const assert = require('node:assert/strict');
const DraftEngine = require('../draft-engine.js');

const create = options => DraftEngine.create({names:['Ich','Alex','Kim'], rounds:3, budget:100, clubLimit:0, ...options});

test('snake order repeats the endpoint and respects a custom starting order', () => {
  let state = create({order:[2,0,1]});
  const turns = [];
  for (let i=0; i<9; i++) {
    turns.push(DraftEngine.turn(state));
    state = DraftEngine.pick(state, null);
  }
  assert.deepEqual(turns, [2,0,1,1,0,2,2,0,1]);
  assert.equal(DraftEngine.turn(state), null);
  assert.equal(state.picks.length, 9);
  assert.deepEqual(DraftEngine.roster(state, 0), []);
  assert.throws(() => DraftEngine.pick(state, null), /beendet/);
});

test('picks enforce exact budgets, unique ownership and per-manager club limits', () => {
  const first = {slug:'one', club:'Bayern', price:60};
  const second = {slug:'two', club:'Bayern', price:40};
  let state = create({clubLimit:1});
  const original = state;
  const before = JSON.stringify(state);
  state = DraftEngine.pick(state, first);
  assert.equal(JSON.stringify(original), before);
  assert.deepEqual(DraftEngine.roster(state,0), [{manager:0, slug:'one', price:60, club:'Bayern'}]);
  assert.match(DraftEngine.reason(state,first), /vergeben/);
  state = DraftEngine.pick(state, second); // Club limit applies separately to Alex.
  for(let i=0;i<3;i++) state=DraftEngine.pick(state,null);
  assert.equal(DraftEngine.turn(state),0);
  assert.match(DraftEngine.reason(state,{slug:'three', club:'Bayern',price:40}), /Vereinslimit/);
  assert.match(DraftEngine.reason(state,{slug:'four', club:'Mainz',price:41}), /Budget/);
  state=DraftEngine.pick(state,{slug:'four',club:'Mainz',price:40});
  assert.equal(DraftEngine.roster(state,0).reduce((sum,p)=>sum+p.price,0),100);
  assert.match(DraftEngine.reason(state,{slug:'stale',club:'Mainz',price:1,stalePrice:true}), /veraltet/);
  for(const price of [0,-1,NaN,Infinity,1.5,'1',Number.MAX_SAFE_INTEGER+1]) {
    assert.match(DraftEngine.reason(state,{slug:'bad',club:'Mainz',price}), /Preis/);
    assert.throws(()=>DraftEngine.pick(state,{slug:'bad',club:'Mainz',price}),/Preis/);
  }
});

test('configuration accepts the published limits and rejects malformed drafts', () => {
  assert.equal(create({names:['Solo'],rounds:1,budget:0,clubLimit:0}).rounds,1);
  assert.equal(create({names:Array.from({length:12},(_,i)=>'Team '+i),rounds:11,clubLimit:11}).names.length,12);
  for(const options of [
    {names:[]},{names:['  ']},{names:['Alex',' Alex ']},{names:[42]},
    {names:Array(13).fill('X')},{rounds:0},{rounds:12},{rounds:1.5},
    {budget:-1},{budget:1.5},{budget:Infinity},{budget:Number.MAX_SAFE_INTEGER+1},
    {clubLimit:-1},{clubLimit:12},{clubLimit:1.5},
    {order:[0,0,1]},{order:[0,1]},{order:[0,1,3]},{order:['0',1,2]}
  ]) assert.throws(()=>create(options));
  const names=[' Ich ','Alex'];
  const order=[1,0];
  const state=create({names,order});
  names[0]='Changed'; order[0]=0;
  assert.deepEqual(state.names,['Ich','Alex']);
  assert.deepEqual(state.order,[1,0]);
  assert.deepEqual(JSON.parse(JSON.stringify(state)),state);
});

test('auto selects the first eligible queued player and never falls back to the pool', () => {
  const players=[
    {slug:'pricey',club:'Bayern',price:101},
    {slug:'stale',club:'Bayern',price:20,stalePrice:true},
    {slug:'first',club:'Bayern',price:50},
    {slug:'second',club:'Mainz',price:30}
  ];
  const state=create();
  const before=JSON.stringify({state,players});
  assert.equal(DraftEngine.auto(state,players,['missing','pricey','stale','second','first']),players[3]);
  assert.equal(DraftEngine.auto(state,players,['missing','pricey','stale']),null);
  assert.equal(DraftEngine.auto(state,players,[]),null);
  assert.equal(JSON.stringify({state,players}),before);
  let solo=create({names:['Solo'],rounds:2});
  solo=DraftEngine.pick(solo,players[2]);
  assert.equal(DraftEngine.auto(solo,players,['first','second']),players[3]);
  solo=DraftEngine.pick(solo,null);
  assert.equal(DraftEngine.auto(solo,players,['second']),null);
  assert.match(DraftEngine.reason(solo,players[3]),/beendet/);
});
