'use strict';
const Scouting = (() => {
  const values = {Torwart:[120,55], Sturm:[80,35], Mittelfeld:[90,35], Abwehr:[100,45]};
  const fields = 'price points apps starts minutes goals assists xg xa shots onTarget keypasses tackles recoveries'.split(' ');
  const fixed = ['slug','name','club','pos',...fields,'date'];
  function readPlayers(text) {
    const [header,...lines] = text.trim().split(/\r?\n/);
    const columns = header.split(';').map(x=>x.trim());
    const rounds = columns.length - fixed.length;
    const days = Array.from({length:rounds},(_,i)=>'st'+(i+1));
    if (rounds<1 || rounds>34 || !lines.length || [...fixed,...days].some(key=>!columns.includes(key)))
      throw new Error('Vorlage mit vollständigen Spalten st1 bis zum letzten Spieltag (max. 34) verwenden.');
    const seen = new Set();
    const dates=[];
    const players = lines.map((line,i)=>{
      const cells = line.split(';').map(x=>x.trim());
      const row = Object.fromEntries(columns.map((key,j)=>[key,cells[j]]));
      const fail = why=>{ throw new Error('Zeile '+(i+2)+' – '+why); };
      if (columns.length!==cells.length || !row.name || !row.club || !Object.hasOwn(values,row.pos) ||
          !/^[a-z0-9-]+$/.test(row.slug) || seen.has(row.slug) || !/^\d{2}\.\d{2}\.\d{4}$/.test(row.date))
        fail('Ungültige Stammdaten, Position, Datum oder doppelte Spieler-ID.');
      const [d,m,y]=row.date.split('.').map(Number);
      const date=new Date(Date.UTC(y,m-1,d));
      if (date.getUTCDate()!==d || date.getUTCMonth()!==m-1 ||
          date<Date.UTC(2026,7,28) || date>Date.UTC(2027,5,30))
        fail('Ungültiger Datenstand für die Saison 2026/27.');
      dates.push(date.getTime());
      seen.add(row.slug);
      function number(field,decimal=false,signed=false) {
        const val=row[field].replace(',','.');
        if (!/^-?\d+(\.\d+)?$/.test(val) || !Number.isSafeInteger(Math.trunc(Number(val))) ||
            (!decimal && !Number.isInteger(Number(val))) || (!signed && Number(val)<0))
          fail('Ungültiger Wert für '+field+'.');
        return Number(val);
      }
      const p={name:row.name,slug:row.slug,club:row.club,pos:row.pos,date:row.date};
      for (const key of fields) {
        const missing=!p.apps && row[key]==='' && !['price','apps','points'].includes(key);
        p[key]=missing?null:number(key,['xg','xa'].includes(key),key==='points');
      }
      p.game=days.map(day=>row[day]===''?null:number(day,false,true));
      const played=p.game.filter(v=>v!==null);
      if ((p.apps>0 && !p.minutes) || (!p.apps && fields.slice(3).some(k=>p[k]>0)) || !p.price || p.starts>p.apps || p.onTarget>p.shots ||
          played.length!==p.apps || played.reduce((a,b)=>a+b,0)!==p.points)
        fail('Einsätze, Spieltagswerte, Summe oder Saisonstatistik stimmen nicht überein.');
      return p;
    });
    if (players.every(p=>p.game.at(-1)===null)) throw new Error('Letzter Spieltag ist vollständig leer.');
    if(rounds>=14 && dates.some(date=>date<Date.UTC(2026,11,20)))
      throw new Error('Für ST 14 alle Profile nach dem letzten Spiel am 20.12.2026 aktualisieren.');
    return {players, rounds};
  }

  function analyse(p) {
    if(!p.apps) return {...p,dg:null,da:null,delta:null,expected:null,median:null,rates:[],mean:p.accountAverage??null,adjusted:null,eff:null};
    const [goal,assist]=values[p.pos];
    const dg=Math.round((p.xg-p.goals)*goal*100)/100;
    const da=Math.round((p.xa-p.assists)*assist*100)/100;
    const delta=dg+da, expected=p.points+delta;
    const scores=p.game.filter(x=>x!==null).sort((a,b)=>a-b);
    const median=(scores[Math.floor(p.apps/2)]+scores[Math.ceil(p.apps/2)-1])/2;
    const rates=[0,50,100,150,200].map(min=>scores.filter(n=>n>=min).length/p.apps);
    return {...p,dg,da,delta,expected,median,rates,mean:p.points/p.apps,
      adjusted:expected/p.apps,eff:expected/p.apps/(p.price/1e6)};
  }

  const profileAxes=[
    ['mean','Ø Punkte',p=>p.mean],
    ['adjusted','Ø xPts',p=>p.adjusted],
    ['raw','Ø Roh',p=>p.raw],
    ['over50','50+ Pkt.',p=>p.rates[1]*100],
    ['over100','100+ Pkt.',p=>p.rates[2]*100],
    ['over150','150+ Pkt.',p=>p.rates[3]*100],
    ['ppm','Pkt./Mio.',p=>p.ppm]
  ];
  function pointSources(p){
    if(!p.apps)return null;
    const [goal,assist]=values[p.pos];
    const total=p.points/p.apps, goals=p.goals*goal/p.apps, assists=p.assists*assist/p.apps;
    const raw=p.rawApps===p.apps&&Number.isFinite(p.raw)?p.raw:null;
    return {total,raw,goals,assists,rest:raw===null?null:total-raw-goals-assists};
  }
  // These four fields already contain rates per 90 minutes in the source.
  const per90=new Set(['passes','aerial','intercepts','clearances']);
  const actions={
    passes:'Pässe',tackles:'Tacklings',recoveries:'Ballgewinne',keypasses:'Torschussvorl.',
    assists:'Vorlagen',goals:'Tore',onTarget:'Aufs Tor',shots:'Schüsse',saves:'Paraden',
    aerial:'Luftduelle',intercepts:'Abgefangen',clearances:'Klärungen',scorers:'Tor + Vorlage'
  };
  const roles={
    Mittelfeld:['passes','keypasses','assists','goals','onTarget','tackles','recoveries'],
    Abwehr:['passes','keypasses','scorers','aerial','clearances','intercepts','tackles','recoveries'],
    Sturm:['shots','onTarget','goals','assists','keypasses','tackles','recoveries'],
    Torwart:['saves','passes','recoveries']
  };
  function actionAxes(pos){
    return roles[pos].map(key=>[key,actions[key],p=>{
      if(per90.has(key))return p[key];
      const n=key==='scorers'?p.goals+p.assists:p[key];
      return Number.isFinite(n)&&p.minutes>0?n*90/p.minutes:null;
    }]);
  }
  function rankAxes(player,peers,definitions){
    const axes=definitions.map(([key,label,read])=>{
      const value=player.apps?read(player):null;
      const scores=peers.map(read).filter(Number.isFinite);
      // Midrank: a tied group shares the middle of its percentile interval.
      const percentile=Number.isFinite(value)&&scores.length>=5?
        100*scores.reduce((n,x)=>n+(x<value?1:x===value?0.5:0),0)/scores.length:null;
      return {key,label,value:Number.isFinite(value)?value:null,percentile,count:scores.length};
    });
    return {axes,size:peers.length};
  }
  const reference=(player,pool)=>pool.filter(x=>x.pos===player.pos&&x.apps>=5);
  const pointsProfile=(p,pool)=>rankAxes(p,reference(p,pool),profileAxes);
  const actionProfile=(p,pool)=>rankAxes(p,reference(p,pool),actionAxes(p.pos));
  function similarActions(player,pool,limit=3){
    if(!player.apps)return [];
    const peers=reference(player,pool), definitions=actionAxes(player.pos);
    const {axes}=rankAxes(player,peers,definitions);
    const used=axes.map((a,i)=>i).filter(i=>axes[i].percentile!=null);
    if(used.length<3)return [];
    return peers.filter(p=>p.slug!==player.slug).flatMap(p=>{
      const other=rankAxes(p,peers,definitions).axes;
      if(used.some(i=>other[i].percentile==null))return [];
      const gap=used.reduce((sum,i)=>sum+Math.abs(axes[i].percentile-other[i].percentile),0);
      return [{...p,match:100-gap/used.length}];
    }).sort((a,b)=>b.match-a.match||b.minutes-a.minutes).slice(0,limit);
  }
  function similar(player,pool,limit=3){
    if(!player.apps)return [];
    return pool.filter(p=>p.apps>0 && p.pos===player.pos && p.slug!==player.slug).map(p=>{
      const distance=player.rates.reduce((s,t,i)=>s+Math.abs(t-p.rates[i]),0);
      return {...p,match:100*(1-distance/player.rates.length)};
    }).sort((a,b)=>b.match-a.match).slice(0,limit);
  }
  return {readPlayers,analyse,similar,pointsProfile,pointSources,actionProfile,similarActions};
})();
if (typeof module !== "undefined") module.exports = Scouting;
