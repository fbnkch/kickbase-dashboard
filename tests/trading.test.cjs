const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/strategy');
const player=(slug,pos,price=5,weighted=60)=>({
  slug,pos,price:price*1e6,weighted,mean:75,minutes:650,start:.75,minutesExpected:69,
  games:[{out:false}],report:{signal:{}}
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
