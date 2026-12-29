'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Review=require('../src/review.js');
const {dates,curve,rounds,overlap}=require('../scripts/league-career.cjs');

test('Transferdaten erhalten über den Jahreswechsel das richtige Jahr',()=>{
  assert.deepEqual(dates(['3h ago','Yesterday','Jan 2','Dec 30','Aug 7'],'2027-01-04'),['2027-01-04','2027-01-03','2027-01-02','2026-12-30','2026-08-07']);
  assert.throws(()=>dates(['neulich'],'2027-01-04'));
});
test('Teamwertkurve wird an ihren beschrifteten Enden geeicht',()=>{
  const graph={label:'Team value: $0 on Dec 25 to $200,000,000 on Dec 28',d:'M0,118 L1,118 L2,60 L3,2'};
  assert.deepEqual(curve(graph,'2026-12-28'),{end:'2026-12-28',values:[100000000,200000000]});
  assert.equal(curve({label:'Team value: $5 on Dec 27 to $5 on Dec 28',d:'M0,9 L1,9'},'2026-12-28'),null);
});
test('Spieltage ohne Wertung zählen nicht',()=>{
  assert.deepEqual(rounds([100,300,0,null],[[200,100,0,null],[300,200,0,null]]),[
    {round:1,points:100,avg:200,best:300,place:3},{round:2,points:300,avg:200,best:300,place:1}]);
});
test('Bekannte Transfers werden wiedererkannt',()=>{
  const row=(id,date)=>({id,type:'buy',amount:1,date});
  assert.equal(overlap([row('3','c'),row('2','b'),row('1','a')],[row('2','b'),row('1','a')]),1);
  assert.equal(overlap([row('3','c')],[row('2','b')]),-1);
  assert.equal(overlap([row('3','c')],[]),-1);
});
test('Gewinn zählt nur Verkäufe mit bekanntem Kaufpreis',()=>{
  const row=(id,type,amount)=>({id,name:id,type,amount,date:'2026-12-01'});
  // Neueste zuerst: A zweimal gehandelt, B zugeteilt, C noch im Kader.
  const result=Review.trades([row('c','buy',9),row('a','sell',7),row('a','buy',10),row('b','sell',50),row('a','sell',8),row('a','buy',5)]);
  assert.deepEqual([result.profit,result.won,result.unpaid,result.closed.length],[0,1,1,2]);
  assert.deepEqual(result.closed.map(t=>t.profit),[3,-3]);
});
test('Punkte und Kadergewinn',()=>{
  assert.equal(Review.points([]),null);
  const score=Review.points([{points:100,avg:80},{points:50,avg:90}]);
  assert.deepEqual([score.mean,score.diff,score.above],[75,-10,1]);
  assert.equal(Review.squad({squad:[{profit:5},{profit:-8},{profit:null}]}).profit,-3);
  assert.deepEqual(Review.scale(1688),[0,1000,2000]);
});
