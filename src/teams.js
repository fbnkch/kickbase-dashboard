'use strict';
const TeamAnalysis=(()=>{
  const roles=['Torwart','Abwehr','Mittelfeld','Sturm'];

  function standings(clubs,games,players,closed,venue=''){

    // Index by opponent and venue so a later transfer never moves old points.
    const appearances=new Map();
    for(const p of players){
      p.game.forEach((value,i)=>{
        const opponent=p.opponents?.[i];
        if(!opponent||!Number.isFinite(value))return;
        const key=(i+1)+'/'+opponent;
        appearances.set(key,(appearances.get(key)??0)+value);
      });
    }
    const results=games.filter(g=>g.round<=closed&&Number.isInteger(g.hg)&&Number.isInteger(g.ag)).sort((a,b)=>a.round-b.round);
    return clubs.map(club=>{
      const row={club,points:0,gf:0,ga:0,played:0,form:[],wins:0,draws:0,losses:0};
      let total=0,samples=0;
      for(const g of results){
        const home=g.home===club;
        if(!home&&g.away!==club||venue&&venue!==(home?'home':'away'))continue;
        const gf=home?g.hg:g.ag,ga=home?g.ag:g.hg;
        row.gf+=gf;
        row.ga+=ga;
        row.played++;
        row[gf===ga?'draws':gf>ga?'wins':'losses']++;
        row.points+=gf===ga?1:gf>ga?3:0;
        row.form.push(gf===ga?'U':gf>ga?'S':'N');
        const key=g.round+'/'+(home?'vs. '+g.away:'@ '+g.home);
        if(appearances.has(key)){
          total+=appearances.get(key);
          samples++;
        }
      }
      return {...row,form:row.form.slice(-5),samples,average:samples?total/samples:null};
    }).sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.club.localeCompare(b.club,'de'));
  }

  function matchups(clubs,games,forecast,ctx,first,position=''){
    const positions=position?[position]:roles;
    const window=games.filter(g=>g.round>=first&&g.round<first+5).sort((a,b)=>a.round-b.round);
    return clubs.map(club=>{
      const fixtures=window.filter(g=>g.home===club||g.away===club).map(g=>{
        const home=g.home===club;
        const fixture={round:g.round,date:g.date,home,opponent:home?g.away:g.home};
        const scores=positions.map(pos=>forecast.components({club,pos},fixture,ctx,false).score);
        const score=scores.reduce((a,b)=>a+b,0)/scores.length;
        return {...fixture,score,level:forecast.difficulty(score)};
      });
      const score=forecast.rank(fixtures.map(g=>g.score));
      return {club,games:fixtures,score,level:forecast.difficulty(score)};
    }).sort((a,b)=>(b.score??-Infinity)-(a.score??-Infinity)||a.club.localeCompare(b.club,'de'));
  }
  return {standings,matchups};
})();
if(typeof module!=='undefined')module.exports=TeamAnalysis;

function createTeams({$,number,crest,codes,lineups,onChange,openPlayers}){
  const clubs=Object.keys(teamStyles);
  const closed=Daily.closed,first=closed===13?15:closed+1;
  const ctx=Forecast.buildContext(Math.min(13,closed),closed);
  let selected='',forecast=false,pitch=false,rows=[];
  const controls={ort:'teamVenue',sort:'teamSort',position:'teamPosition',wert:'lineupMetric'};
  function read(){
    const params=new URLSearchParams();
    if(selected)params.set('verein',selected);
    if(pitch)params.set('ansicht','aufstellungen');
    else if(forecast)params.set('ansicht','matchups');
    for(const [key,id] of Object.entries(controls)){
      if($(id).selectedIndex>0)params.set(key,$(id).value);
    }
    return params;
  }
  function restore(params){
    forecast=params.get('ansicht')==='matchups';
    pitch=params.get('ansicht')==='aufstellungen';
    selected=clubs.includes(params.get('verein'))?params.get('verein'):'';
    for(const [key,id] of Object.entries(controls)){
      const field=$(id);
      field.value=params.get(key)||'';
      if(field.selectedIndex<0)field.selectedIndex=0;
    }
  }
  const stat=(label,value)=>`<div><small>${label}</small><strong>${value}</strong></div>`;
  const colors={S:'positive',N:'negative',U:''};
  const outcomes={S:'Sieg',U:'Unentschieden',N:'Niederlage'};
  function statsDetail(row){
    const [possession,crosses,aerials]=teamStyles[row.club];
    const venue=$('teamVenue').selectedOptions[0].textContent;
    return `<h3>${venue}</h3>
      <div class="teamNumbers">${stat('Siege',row.wins)}${stat('Remis',row.draws)}${stat('Niederlagen',row.losses)}</div>
      <div class="recentForm"><small>Letzte Spiele</small>${row.form.map(r=>`<b class="${colors[r]}" aria-label="${outcomes[r]}" title="${outcomes[r]}">${r}</b>`).join('')}</div>
      <div class="kbMean"><span>Ø Kickbase-Punkte<small>${row.samples} Spiele bis ST 13</small></span><strong>${number(row.average,0)}</strong></div>
      <h3>Spielweise <small>Alle Spiele bis ST 13</small></h3>
      <div class="teamNumbers">${stat('Ballbesitz',possession+' %')}${stat('Flanken',crosses)}${stat('Luftduelle gewonnen',aerials)}</div>`;
  }
  function matchDetail(row){
    if(!row.games.length)return '<p>Saison abgeschlossen.</p>';
    const role=$('teamPosition').value;
    return `<h3>${role||'Alle Positionen'} <small>1 leicht, 5 schwer</small></h3>
      ${row.games.map(g=>`<div class="teamGame f${g.level}" data-round="${g.round}"><small>ST ${g.round}</small>${crest(g.opponent)}<span>${g.opponent}</span><small>${g.home?'Heim':'Auswärts'}</small><b>${g.level}</b></div>`).join('')}
      <details><summary>Wie wird gewichtet?</summary>
        <p>Die nächsten fünf Spiele zählen zu 30, 25, 20, 15 und 10 %. Bei weniger Spielen verteilen sich die Gewichte anteilig.</p>
        <p>${Daily.live?'Tore, Spielort und Form bestimmen die Schwierigkeit. Ohne Einzelspiele bleiben Gegnerpunkte neutral.':'Gegnerpunkte je Position, Tore, Spielort und Form bestimmen die Schwierigkeit.'} Ohne Filter zählen alle vier Positionen gleich. Das persönliche Punkteprofil fließt erst bei den Spielern ein.</p>
      </details>`;
  }
  function detail(){
    const row=rows.find(t=>t.club===selected);
    $('teamDetail').innerHTML=`<div class="teamTitle">${crest(row.club)}<h2>${row.club}</h2>
      <button id="teamOtherView">${forecast?'Statistiken':'Matchups'} <span aria-hidden="true">→</span></button></div>
      ${forecast?matchDetail(row):statsDetail(row)}
      <button id="teamPlayers">Spieler anzeigen <span aria-hidden="true">→</span></button>`;
    $('teamPlayers').onclick=()=>openPlayers(row.club,forecast,$('teamPosition').value);
    $('teamOtherView').onclick=()=>switchView(!forecast,true);
  }
  function show(){
    const board=$('teams');
    board.classList.toggle('lineupOpen',pitch);
    $('teamLineups').setAttribute('aria-pressed',String(pitch));
    $('lineupPanel').hidden=!pitch;
    $('teamDetail').hidden=pitch;
    board.classList.toggle('teamSchedule',forecast);
    $('teamStats').setAttribute('aria-pressed',String(!forecast&&!pitch));
    $('teamMatchups').setAttribute('aria-pressed',String(forecast));
    $('teamPosition').hidden=$('teamScale').hidden=!forecast;
    $('teamVenue').hidden=$('teamSort').hidden=forecast;
    if(pitch){
      selected=selected||clubs[0];
      $('teamPeriod').textContent=first>34?'Saisonende':'Spieltag '+first;
      const plan=TeamAnalysis.matchups(clubs,Daily.games,Forecast,ctx,first).find(row=>row.club===selected);
      lineups.show(selected,plan,first);
      return;
    }
    const sort=$('teamSort').value;
    if(forecast){
      rows=TeamAnalysis.matchups(clubs,Daily.games,Forecast,ctx,first,$('teamPosition').value);
    }else{
      rows=TeamAnalysis.standings(clubs,Daily.games,snapshot,closed,$('teamVenue').value);
      if(sort!=='points')rows.sort((a,b)=>sort==='ga'?a.ga-b.ga:(b[sort]??-Infinity)-(a[sort]??-Infinity));
    }
    if(!selected)selected=rows[0].club;
    const rounds=Array.from({length:Math.max(0,Math.min(5,35-first))},(_,i)=>first+i);
    $('teamPeriod').textContent=forecast?(first>34?'Saisonende':'ST '+first+(rounds.length>1?'–'+rounds.at(-1):'')):'Bis ST '+closed;
    const columns=forecast?[...rounds.map(n=>'ST '+n),'Plan']:['Sp.','Tore','Ø KB','Pkt.'];
    $('teamHead').innerHTML=['#','Verein',...columns].map(c=>`<span>${c}</span>`).join('');
    board.style.setProperty('--games',Math.max(1,rounds.length));
    const cells=row=>rounds.map(n=>{
      const g=row.games.find(game=>game.round===n);
      if(!g)return '<span>–</span>';
      const label=`ST ${n}, ${g.home?'Heim':'Auswärts'} gegen ${g.opponent}, Schwierigkeit ${g.level}`;
      return `<span class="teamRival f${g.level}" title="${label}" aria-label="${label}">${codes[g.opponent]} <b>${g.level}</b></span>`;
    }).join('');
    $('teamRows').innerHTML=rows.map((row,i)=>`<button class="teamLine" data-team="${row.club}" aria-pressed="${selected===row.club}" aria-controls="teamDetail">
      <small>${i+1}</small><span class="teamName">${crest(row.club)}<span>${row.club}</span><abbr>${codes[row.club]}</abbr></span>
      ${forecast?`${cells(row)}<strong class="f${row.level}">${row.level??'–'}</strong>`:
        `<span>${row.played}</span><span>${row.gf}:${row.ga}</span><span>${number(row.average,0)}</span><strong>${row.points}</strong>`}
    </button>`).join('');
    $('teamSource').textContent=forecast?'Nach Schwierigkeit sortiert. Der leichteste Spielplan steht oben.':'Ø KB zeigt, wie viele Punkte alle Spieler eines Teams im Schnitt pro Spiel holen (bis ST 13).';
    detail();
  }
  function switchView(next,fromDetail=false){
    pitch=false;
    forecast=next;
    show();
    onChange();
    if(fromDetail)$('teamDetail').focus({preventScroll:true});
  }
  $('teamRows').onclick=e=>{
    const button=e.target.closest('[data-team]');
    if(!button)return;
    selected=button.dataset.team;
    for(const b of $('teamRows').children)b.setAttribute('aria-pressed',String(b===button));
    detail();
    onChange();
    if(matchMedia('(max-width: 979px)').matches)$('teamDetail').scrollIntoView({block:'start'});
  };
  $('teamLineups').onclick=()=>{pitch=true;forecast=false;show();onChange()};
  $('lineupClub').onchange=()=>{selected=$('lineupClub').value;show();onChange()};
  $('teamStats').onclick=()=>switchView(false);
  $('teamMatchups').onclick=()=>switchView(true);
  for(const id of Object.values(controls))$(id).onchange=()=>{show();onChange()};
  return {show,read,restore};
}
