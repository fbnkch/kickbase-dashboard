const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Rating=require(fs.existsSync(path.join(__dirname,'../src'))?'../src/rating':'../rating');
const usual=price=>20*Math.sqrt(price);
const player=(slug,price,perRound,extra={})=>({slug,pos:'Mittelfeld',price:price*1e6,points:perRound*10,apps:10,minutes:900,
  mean:perRound,game:Array(10).fill(perRound),weighted:perRound,...extra});
const pool=()=>Array.from({length:24},(_,i)=>player('p'+i,1+i*2,usual(1+i*2)+(i%2?6:-6)));

test('Wer für seinen Preis üblich punktet, liegt bei 50, mehr hebt und weniger senkt das Rating',()=>{
  const r=Rating.rate([...pool(),player('mitte',16,usual(16)),player('stark',16,120),player('schwach',16,40)],10);
  assert.ok(Math.abs(r.get('mitte').score-50)<=8,String(r.get('mitte').score));
  assert.equal(r.get('stark').label,'Lohnt sich');
  assert.equal(r.get('schwach').label,'Überteuert');
  assert.ok(r.get('stark').parts.season.diff>0&&r.get('schwach').parts.forecast.diff<0);
});
test('Gleiche Punkte zum höheren Preis ergeben ein schlechteres Rating',()=>{
  const r=Rating.rate([...pool(),player('billig',9,70),player('teuer',25,70)],10);
  assert.ok(r.get('billig').score>r.get('teuer').score);
});
test('Torhüter werden untereinander verglichen',()=>{
  const keepers=Array.from({length:14},(_,i)=>player('t'+i,1+i,usual(1+i)+30+(i%2?4:-4),{pos:'Torwart'}));
  const r=Rating.rate([...pool(),...keepers],10);
  const mean=keepers.reduce((sum,p)=>sum+r.get(p.slug).score,0)/keepers.length;
  assert.ok(Math.abs(mean-50)<8,String(mean));
});
test('Zu wenig Einsätze, alter Preis oder zu kleiner Vergleich ergeben kein Rating',()=>{
  const r=Rating.rate([...pool(),player('neu',5,50,{apps:2}),player('kurz',5,50,{minutes:100}),player('alt',5,50,{stalePrice:true})],10);
  for(const id of ['neu','kurz','alt'])assert.equal(r.has(id),false,id);
  assert.equal(Rating.rate(pool().slice(0,5),10).size,0);
});
test('Ohne Einzelspiele und Prognose zählt der Saisonwert aus der Liga',()=>{
  const live=pool().map(p=>({...p,apps:null,minutes:null,game:Array(10).fill(null),weighted:null}));
  const r=Rating.rate(live,10);
  assert.equal(r.size,24);
  assert.deepEqual(Object.keys(r.get('p3').parts),['season']);
});
test('Verpasste Spieltage drücken Saison und Form',()=>{
  const hurt=player('verletzt',16,80,{points:400,apps:5,game:[80,80,80,80,80,null,null,null,null,null]});
  const r=Rating.rate([...pool(),hurt,player('fit',16,80)],10);
  assert.equal(r.get('verletzt').parts.form.value,0);
  assert.equal(r.get('verletzt').parts.season.value,40);
  assert.ok(r.get('verletzt').score<r.get('fit').score);
});
test('Der faire Höchstpreis liegt genau an der Grenze zwischen Fair und Teuer',()=>{
  const rate=price=>Rating.rate([...pool(),player('ziel',price,90)],10).get('ziel');
  const max=rate(16).max;
  assert.ok(max>16e6&&max<30e6,String(max));
  // Der Spieler selbst verschiebt die Kurve minimal, deshalb mit Abstand zur Grenze prüfen.
  assert.ok(rate(max/1e6*.95).level<=3);
  assert.ok(rate(max/1e6*1.1).level>=4);
});
test('Ohne Leistung gibt es keinen fairen Preis, über dem teuersten Spieler bleibt er offen',()=>{
  const r=Rating.rate([...pool(),player('nichts',8,-20),player('alles',20,400)],10);
  assert.equal(r.get('nichts').max,null);
  assert.equal(r.get('alles').open,true);
  assert.equal(r.get('alles').max,47e6);
});
