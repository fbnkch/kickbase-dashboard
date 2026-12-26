const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/strategy');
const player=(slug,pos,price=5,weighted=60)=>({
  slug,pos,price:price*1e6,weighted,mean:75,minutes:650,start:.75,minutesExpected:69,
  games:[{out:false}],report:{signal:{}}
});
const eleven=['Torwart',...Array(4).fill('Abwehr'),...Array(4).fill('Mittelfeld'),'Sturm','Sturm']
  .map((pos,i)=>player(String(i),pos,i>=9?50:5));
const stars=eleven.slice(9);
test('Startkader und Verkäufe bilden das Budget ohne Bonus oder doppelten Kauf',()=>{
 const kept=new Map([['9',50e6],['2',5e6]]);
 assert.deepEqual(S.startBudget(kept),{basis:55e6,sales:45e6,capital:150e6,cash:95e6});
 assert.equal(S.startBudget(kept,0).cash,50e6);
 assert.equal(S.startBudget(kept,47e6).capital,152e6);
 assert.throws(()=>S.startBudget(new Map([['a',1],['b',1],['c',1],['d',1]])));
 assert.throws(()=>S.startBudget(new Map([['a',101e6]])));
});
test('Die bezahlte Bank und übernommene Spieler zählen genau einmal, auch beim Auffüllen',()=>{
 const bench=player('extra','Torwart',4,15);
 const secured=[eleven[9],bench];
 const config={budget:150e6,reserve:1e6,secured,prices:S.pricing([...eleven,bench],'market')};
 const plan=S.plan([...eleven,bench],stars,config);
 assert.equal(plan.best.cost,149e6);
 assert.deepEqual(plan.best.bench,[bench]);
 assert.equal(plan.remaining,45e6);
 assert.equal(S.plan([...eleven,bench],[],{...config,budget:149e6,exclude:new Set(['extra'])}).best,null);
});
test('Bei acht bezahlten Reservisten muss mindestens einer in die Elf',()=>{
 const secured=Array.from({length:8},(_,i)=>player('b'+i,'Torwart',1,5));
 const plan=S.plan([...eleven,...secured],[],{budget:200e6,secured});
 assert.equal(plan.best.bench.length,7);
 assert.equal(plan.best.cost,148e6);
 assert.equal(S.plan(eleven,[],{budget:200e6,secured}).best,null);
});
test('Bei 150 Mio. ohne Reserve zählen Gebote in Euro. Neun Plätze bleiben nach zwei Käufen.',()=>{
 const result=S.plan(eleven,stars,{budget:150e6,reserve:0,bids:[51e6,54e6]});
 assert.equal(result.remaining,45e6);
 assert.equal(result.perSlot,5e6);
 assert.equal(result.best.cost,150e6);
 assert.equal(result.best.formation,'4-4-2');
 assert.equal(result.best.xp,660);
 assert.equal(new Set(result.best.players).size,11);
 assert.equal(S.perMillion(stars[0]),1.5);
 assert.equal(S.perMillion({...stars[0],mean:null}),null);
});
test('Reserve, alternative Formation, ausgeschlossene Spieler und exakte Budgetgrenze',()=>{
 const bench=player('extra','Abwehr',5,89);
 const pool=eleven.concat(bench);
 assert.equal(S.plan(pool,stars,{budget:150e6,reserve:5000001}).best,null);
 assert.equal(S.plan(pool,stars,{budget:150e6,reserve:5000001}).minimum,45e6);
 const plan=S.plan(pool,[...stars,eleven[1]],{budget:150e6,reserve:5e6});
 assert.equal(plan.best.xp,689);
 assert.ok(plan.best.players.includes(bench));
 assert.equal(S.plan(pool,stars,{budget:150e6,exclude:new Set(['extra'])}).best.xp,660);
 assert.equal(S.plan(pool,stars,{budget:150e6,exclude:new Set(['0'])}).best,null);
 assert.throws(()=>S.plan(pool,[stars[0],stars[0]],{budget:150e6}),/doppelt/);
});
test('Keine billigen Ausfälle als Stammspieler. Risikomodus verlangt eigene Spielzeit.',()=>{
 const joker={...player('joker','Sturm',.5,120),minutes:200,start:.4,minutesExpected:35};
 assert.equal(S.eligible(joker,false),false);
 assert.equal(S.eligible(joker,true),true);
 assert.equal(S.eligible({...joker,games:[{out:true}]},true),false);
 assert.equal(S.eligible({...joker,weighted:null},true),false);
});
test('Aufbau, Verletzung und Tagesplus nach Wochenminus bleiben getrennt',()=>{
 const signal=status=>({...player('x','Sturm'),report:{signal:{status}},price:2e6,change:50000,week:-80000});
 assert.equal(S.trade(signal('Aufbautraining'),'rehab'),true);
 assert.equal(S.trade(signal('Verletzung'),'rehab'),false);
 assert.equal(S.trade(signal('Verletzung'),'injured'),true);
 assert.equal(S.trade(signal('5. Gelbe Karte'),'injured'),false);
 assert.equal(S.trade(signal('Verletzung'),'turn'),true);
 assert.equal(S.trade({...signal('Verletzung'),week:null},'turn'),false);
 assert.equal(S.dayRate(signal('Verletzung')),50000/1950000);
 assert.equal(S.dayRate(player('y','Sturm')),null);
});
