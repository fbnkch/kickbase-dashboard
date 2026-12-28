const test=require('node:test');
const assert=require('node:assert/strict');
const {parseLeague}=require('../scripts/league-live.cjs');
const league={id:'test',name:'Beispiel',stamp:'2026-12-01 09:00'};
const players=[{name:'Ada Muster',club:'Bremen',slug:'ada'},{name:'Bea Beispiel',club:'Köln',slug:'bea'}];
const page={league:'Beispiel'};
function sample(){
  return {
    home:{...page,teamValue:'$12,300,000'},
    squad:{...page,formation:'3-4-3',roster:'1/18',lineup:'1/11',rows:[
      {name:'Muster',club:'Bremen',position:'FWD',action:'Remove from lineup',cells:['Muster\nBremen\nLISTED','$12,300,000\n$-500,000','-4','-45','','FCU']}
    ]},
    buy:{...page,tabs:['BUY\n1','MY BIDS\n1','SELL\n1'],active:'BUY\n1',balances:['CURRENT\n$7,654,320'],rows:[
      {name:'Beispiel',club:'Köln',cells:['','MID','$2,500,000','45','123','','','','3h 2m']}
    ]},
    bids:{...page,active:'MY BIDS\n1',rows:[{name:'Beispiel',club:'Köln',amount:'$3,000,000',cells:[]}]},
    sell:{...page,active:'SELL\n1',rows:[{name:'Muster',club:'Bremen',amount:'$12,800,000',cells:['','','','','','','','','$12,500,000\n✓\n✕\n$12,300,000']}]}
  };
}
const parse=data=>parseLeague(league,data,players,'2026-12-23 20:34');
test('Sichtbarer Kontostand, aktuelle Startelf, Gebote und höchstes Angebot',()=>{
 const next=parse(sample());
 assert.equal(next.budget,7654320);
 assert.deepEqual([next.squad[0].price,next.squad[0].avg,next.squad[0].points],[12300000,-4,-45]);
 assert.deepEqual([next.market[0].price,next.market[0].avg,next.market[0].points],[2500000,45,123]);
 assert.equal(next.squad[0].profit,-500000);
 assert.equal(next.squad[0].starter,true);
 assert.equal(next.market[0].minutesLeft,182);
 assert.equal(next.bids[0].amount,3000000);
 assert.equal(next.sales[0].offer,12500000);
});
test('Bei unvollständiger Seite, falscher Liga oder uneindeutiger Zuordnung bleibt der Stand geschützt',()=>{
 for(const bad of [d=>d.squad.rows.pop(),d=>d.home.teamValue='$5',d=>d.buy.league='Falsch',d=>d.buy.rows[0].name='Unbekannt',
   d=>d.buy.rows.pop(),d=>d.sell.rows.pop(),d=>d.bids.rows[0].amount='',d=>d.squad.rows[0].action='Unklar']){
   const d=sample();bad(d);assert.throws(()=>parse(d));
 }
});
test('Leere Gebots- und Verkaufslisten lösen alte Gebote ab',()=>{
 const data=sample();
 data.buy.tabs=['BUY\n1','MY BIDS\n0','SELL\n0'];
 data.squad.rows[0].cells[0]='Muster';
 delete data.bids;delete data.sell;
 assert.deepEqual(parse(data).bids,[]);
 assert.deepEqual(parse(data).sales,[]);
});

test('Angebote ohne angezeigte Frist blockieren den Kader nicht',()=>{
 const data=sample();
 for(const marker of ['–','—','-']){
   data.buy.rows[0].cells[8]=marker;
   assert.equal(parse(data).market[0].minutesLeft,null);
 }
 for(const invalid of ['','Lädt','1x']){
   data.buy.rows[0].cells[8]=invalid;
   assert.throws(()=>parse(data),/Restzeit/);
 }
});
