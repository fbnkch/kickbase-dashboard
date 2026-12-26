const test=require('node:test');
const assert=require('node:assert/strict');
const {standings,matchups}=require('../src/teams');
const Forecast=require('../src/forecast');
const snapshot=require('../src/snapshot');
const styles=require('../src/styles-data');
const games=[...require('../src/fixtures'),...require('../src/schedule')];
const clubs=Object.keys(styles);

test('Verein am jeweiligen Spieltag, echte Nullpunkte und fehlende Einsätze',()=>{
  const results=[
    {round:2,home:'B',away:'A',hg:0,ag:0},
    {round:1,home:'A',away:'B',hg:1,ag:0},
    {round:3,home:'A',away:'B',hg:0,ag:4}
  ];
  const players=[{club:'B',game:[-2,0],opponents:['vs. B','@ B']},{game:[5,null],opponents:['@ A',null]}];
  const [a,b]=standings(['A','B'],results,players,2);
  assert.deepEqual([a.club,a.points,a.gf,a.ga,a.form,a.average],['A',4,1,0,['S','U'],-1]);
  assert.equal(b.average,5);
  assert.equal(standings(['A','B'],results,players,2,'home').find(t=>t.club==='B').average,null);
});
test('Alle Spielereinsätze aus ST 1–13 zählen zum damaligen Verein',()=>{
  const rows=standings(clubs,games,snapshot,13);
  assert.equal(rows.length,18);
  for(const club of clubs){
    const total=snapshot.reduce((s,p)=>s+p.game.reduce((sum,pts,i)=>{
      if(pts==null)return sum;
      const game=games.find(g=>g.round===i+1 && (g.home===p.club||g.away===p.club));
      const opponent=p.opponents[i]?.replace(/^(@ |vs\. )/,'');
      const actual=opponent===game.home||opponent===game.away?p.club:
        (p.opponents[i]?.startsWith('@')?games.find(g=>g.round===i+1&&g.home===opponent)?.away:
          games.find(g=>g.round===i+1&&g.away===opponent)?.home);
      return sum+(actual===club?pts:0);
    },0),0);
    assert.equal(rows.find(t=>t.club===club).average,total/13);
  }
  assert.equal(rows.reduce((n,t)=>n+t.played,0),234);
});
test('Fünf Gegner mit 30/25/20/15/10 je Position, kurze Restprogramme und Saisonende',()=>{
  const ctx=Forecast.buildContext(13);
  const rank=(first,pos)=>matchups(clubs,games,Forecast,ctx,first,pos).find(t=>t.club==='Mainz');
  const row=rank(15,'Abwehr');
  assert.deepEqual(row.games.map(g=>g.opponent),['Dortmund','Hoffenheim','Stuttgart','Paderborn','Hamburg']);
  const scores=row.games.map(g=>Forecast.components({club:'Mainz',pos:'Abwehr'},g,ctx,false).score);
  assert.ok(Math.abs(row.score-scores.reduce((sum,n,i)=>sum+n*[.3,.25,.2,.15,.1][i],0))<1e-8);
  assert.notEqual(rank(15,'Sturm').score,row.score);
  assert.equal(rank(34).games.length,1);
  assert.equal(rank(35).score,null);
});
