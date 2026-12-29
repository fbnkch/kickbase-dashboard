(function dashboard(){
  'use strict';
  const $=id=>document.getElementById(id);
  const number=(v,places=1)=>Number.isFinite(v)?v.toLocaleString('de-DE',{minimumFractionDigits:places,maximumFractionDigits:places}):'–';
  const signed=n=>n==null?'–':(n>0?'+':'')+number(n,Number.isInteger(n)?0:1);
  const tone=n=>n>0?'positive':n<0?'negative':'';
  const difference=n=>`<span class="${tone(n)}">${signed(n)}</span>`;
  const countLabel=(n,one,many)=>(n??'–')+' '+(n===1?one:many);
  const money=n=>number(n/1e6,2)+' Mio.';
  const safe=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const normal=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  const positions={Torwart:'TW',Abwehr:'ABW',Mittelfeld:'MF',Sturm:'ST'};
  const codes={Bayern:'FCB',Dortmund:'BVB',Leipzig:'RBL',Leverkusen:'B04',Stuttgart:'VFB',Mainz:'M05',Köln:'KOE',Bremen:'SVW',Hamburg:'HSV',Paderborn:'SCP',Elversberg:'SVE',Schalke:'S04','Union Berlin':'FCU',Freiburg:'SCF',Hoffenheim:'TSG',Frankfurt:'SGE',"M'gladbach":'BMG',Augsburg:'FCA'};
  let players=[],rounds,first,forecastContext,focus,other,original,mode='near',selectedFixture=0;
  const pct=v=>v==null?'–':number(100*v,0)+' %';
  const bySlug=slug=>players.find(p=>p.slug===slug);
  document.addEventListener('error',e=>{
    if(e.target.matches?.('img.crest'))e.target.hidden=true;
    if(e.target.matches?.('.portrait img'))e.target.parentElement.innerHTML=shirt(e.target.dataset.fallback);
  },true);
  function crest(club){
    if(window.communityEdition)return '';
    return Object.hasOwn(codes,club)?`<img class="crest" width="32" height="32" alt="" src="assets/clubs/${codes[club]}.png">`:'';
  }
  // Das Foto hat Vorrang und wird immer versucht. Fehlt die Datei, steht dort ein Trikot in Vereinsfarben, die Farben liegen in styles.css.
  const shirt=initials=>`<svg class="shirt" viewBox="0 0 64 64"><path class="cloth" d="M22 7 10 12 2 27l11 6 2-4v29h34V29l2 4 11-6-8-15-12-5c-2 6-18 6-20 0Z"/><path class="trim" d="m2 27 11 6 1.7-3.4L4 23.4ZM62 27l-11 6-1.7-3.4L60 23.4ZM22 7c2 6 18 6 20 0l2.6 1.1C42 16.5 22 16.5 19.4 8.1Z"/><text x="32" y="44" font-size="17">${safe(initials)}</text></svg>`;
  function portrait(p){
    const initials=p.name.split(' ').map(w=>w[0]).join('').slice(0,2),club=Object.hasOwn(codes,p.club)?codes[p.club]:'';
    return `<span class="portrait" data-club="${club}">${window.communityEdition?shirt(initials):`<img alt="" data-fallback="${safe(initials)}" loading="${p===focus?'eager':'lazy'}" src="daten/bilder/${p.slug}.webp">`}</span>`;
  }
  // Rating als Zahl mit Farbe, die Einzelteile stehen im Hinweis.
  // Höchster fairer Preis in Mio. €, das Plus heißt: kein teurerer Vergleich auf der Position.
  const fair=p=>p?.rating?.max?number(p.rating.max/1e6,1)+(p.rating.open?'+':''):'–';
  function worth(p){
    const r=p?.rating;
    if(!r)return '<span class="worth" title="Zu wenig Einsätze">–</span>';
    const names={season:'Saison',form:'Form',forecast:'Prognose'};
    const parts=Object.entries(r.parts).map(([key,x])=>`${names[key]} ${signed(Math.round(x.diff))}`).join(', ');
    return `<span class="worth f${r.level}" title="${r.label}${r.max?', fair bis '+fair(p)+' Mio. €':''}\n${parts} Punkte" role="img" aria-label="Rating ${r.score}, ${r.label}">${r.score}</span>`;
  }
  function matchupFilter(id,refresh){
    const box=$(id);
    box.innerHTML=`<select class="matchRound" aria-label="Spieltag für Matchups"></select>
      <select class="matchFilter" aria-label="Matchups nach Schwierigkeit oder Gegner filtern">
        <option value="">Alle Matchups</option>
        <optgroup label="Schwierigkeit">
          <option value="easy">Leicht, 1–2</option><option value="medium">Mittel, 3</option>
          <option value="hard">Schwer, 4–5</option>
        </optgroup><optgroup label="Gegner"></optgroup>
      </select>`;
    const period=box.querySelector('.matchRound'), filter=box.querySelector('.matchFilter');
    const opponents=filter.lastElementChild;
    for(const club of Object.keys(codes).sort((a,b)=>a.localeCompare(b,'de')))opponents.append(new Option('Gegen '+club,club));
    period.onchange=filter.onchange=refresh;
    function clear(){period.value=filter.value=''}
    function sync(){
      const last=Math.min(34,first+4);
      box.hidden=first>34;
      if(period.dataset.first!==String(first)){
        period.dataset.first=first;
        period.replaceChildren(new Option(first===last?'ST '+first:`ST ${first}–${last}`,''));
        if(first<last)for(let i=first;i<=last;i++)period.add(new Option('ST '+i,i));
        if(first>34)clear();
      }
      period.title=period.value?'Spieltag '+period.value:'Spielplan, '+Forecast.weights[mode].join(' / ')+' %';
      filter.title=filter.selectedOptions[0].textContent;
      filter.classList.toggle('active',!!filter.value);
    }
    const round=()=>Number(period.value);
    const score=p=>round()?p.games.find(g=>g.round===round())?.score??null:p.rank;
    function matches(p){
      if(!filter.value)return true;
      if(Object.hasOwn(codes,filter.value))return p.games.some(g=>(!round()||g.round===round())&&g.opponent===filter.value);
      const level=Forecast.difficulty(score(p));
      return level!==null&&(filter.value==='easy'?level<=2:filter.value==='medium'?level===3:level>=4);
    }
    const highlight=g=>round()?g.round===round():filter.value===g.opponent;
    function summary(){
      if(!filter.value&&!period.value)return '';
      return [period.selectedOptions[0].textContent,filter.value&&filter.selectedOptions[0].textContent].filter(Boolean).join(', ');
    }
    return {sync,clear,score,matches,highlight,summary,active:()=>!!filter.value||!!period.value};
  }
  const poolMatchups=matchupFilter('poolMatchups',()=>{
    showList();
    if(!$('profile').hidden)showProfile();
  });
  function loadData(switched=false){
    rounds=SeasonImport.rounds||13;
    original=true;
    const completed=Math.max(rounds,Daily.closed);
    first=completed===13?15:completed+1;
    $('window').innerHTML=completed===13?'<option value="15">ST 15–19</option><option value="14">ST 14–18</option>':completed===34?'<option>Saisonende</option>':`<option value="${first}">ST ${first}–${Math.min(34,first+4)}</option>`;
    $('budget').value=$('availability').value='';
    forecastContext=completed===13?undefined:Forecast.buildContext(Math.min(13,rounds),completed);
    players=Daily.roster.map(row=>{
      const p=Scouting.analyse(row);
      const {minutes,...plan}=Forecast.plan(p,rounds,mode,first,forecastContext);
      return {...p,...plan,ppm:Strategy.perMillion(p),dayRate:Strategy.dayRate(p),minutesExpected:minutes};
    });
    const ratings=Rating.rate(players,completed);
    for(const p of players)p.rating=ratings.get(p.slug);
    $('club').innerHTML='<option value="">Alle Vereine</option>'+[...new Set(players.map(x=>x.club))].sort().map(c=>`<option>${safe(c)}</option>`).join('');
    $('pos').value=$('q').value='';
    $('min').value='0';
    $('order').value=Daily.live?'mean':'delta';
    poolMatchups.clear();
    focus=Daily.live?null:players.reduce((a,b)=>(a.delta??-Infinity)>(b.delta??-Infinity)?a:b);
    other=null;
    $('period').textContent=rounds===13?'ST 1–13':rounds===14?'ST 1–14':`ST 1–${rounds}`;
    $('stand').textContent=original?Daily.marketDate:'Eigene CSV';
    $('stand').title='Stand der Marktwerte';
    if(Daily.live){
      const own=players.filter(p=>p.source==='Kickbase').length;
      const note=own?own+' Spieler aus deiner Liga':'Marktübersicht vom '+Daily.marketDate;
      $('sampleNotice').textContent=note+'';
      $('sampleNotice').classList.add('accountReady');
      $('stand').textContent=own&&Daily.live.hasMarket?'Liga und Marktübersicht':own?'Werte aus deiner Liga':Daily.marketDate;
      $('period').textContent='Saison 26/27';
    }
    if(switched)return;
    views.reset();
    showList();
    showProfile();
    views.start();
  }
  const filters={
    starter:p=>p.start>=.75,out:p=>p.games[0]?.out,risk:p=>p.games[0]?.rotation==='hoch',
    ban:p=>p.report.signal.ban,cards:p=>p.report.signal.yellow,
    medical:p=>{const s=p.report.signal;return s.flag||(!s.ban&&s.status&&s.status!=='Nicht im Kader')},
    consensus:p=>{const {li,bt}=p.report.signal;return li&&bt&&li!=='alternative'&&bt!=='alternative'}
  };
  const metrics={
    rating:['Rating',p=>worth(p)],
    ppm:['Pkt./Mio.',p=>number(p.ppm,2)],start:['Start',p=>pct(p.start)],chance:['Einsatz',p=>pct(p.chance)],value:['xPts/Mio.',p=>number(p.value)],
    delta:['Lücke',p=>signed(p.delta)],next:['xPts',p=>number(p.next,0)],five:['Σ xPts',p=>number(p.five,0)],
    rank:['Plan',p=>Forecast.difficulty(poolMatchups.score(p))??'–'],
    weighted:['Ø xPts',p=>number(p.weighted)],eff:['Ø / Mio.',p=>number(p.eff,2)],
    expected:['Σ xPts',p=>number(p.expected,Number.isInteger(p.expected)?0:1)],
    adjusted:['Ø xPts',p=>number(p.adjusted)],mean:['Ø Ist',p=>number(p.mean)],raw:['Ø Roh',p=>number(p.raw)],
    minutes:['Min.',p=>number(p.minutes,0)],price:['Mio. €',p=>number(p.price/1e6,2)]
  };
  const matchupOrders=new Set(['rank','next','weighted','five','start','chance','value']);
  function showList(){
    const search=normal($('q').value), pos=$('pos').value, club=$('club').value, min=+$('min').value;
    const order=$('order').value,preview=matchupOrders.has(order);
    poolMatchups.sync();
    $('poolMatchups').hidden=first>34||!(preview||poolMatchups.active()||!$('extraFilters').hidden);
    const sortValue=order==='rank'?poolMatchups.score:order==='rating'?p=>p.rating?.score:p=>p[order];
    const filter=$('availability').value;
    $('criteria').textContent=filter==='cards'?'Sperrgefahr':filter==='ban'||filter==='consensus'?'Stand vor ST 14':'Prognose ab ST '+first;
    const budget=Number($('budget').value)*1e6;
    const filtered=players.filter(p=>poolMatchups.matches(p)&&(!budget||p.price<=budget)&&(!filter||filters[filter](p))&&(!pos||p.pos===pos)&&(!club||p.club===club)&&(p.minutes??0)>=min&&normal(p.name+' '+p.club).includes(search))
      .sort((a,b)=>(sortValue(b)??-Infinity)-(sortValue(a)??-Infinity)||a.name.localeCompare(b.name,'de'));
    $('profile').hidden=!filtered.length;
    if(filtered.length && !filtered.includes(focus)){
      focus=filtered[0];
      showProfile();
    }
    $('counter').textContent=filtered.length===players.length?number(players.length,0):filtered.length+' / '+players.length;
    $('counter').setAttribute('aria-label',filtered.length+' von '+players.length+' Spielern');
    const activeFilters=['pos','availability','budget','min','club'].filter(id=>$(id).value&&$(id).value!=='0');
    $('filters').classList.toggle('active',!!activeFilters.length);
    $('filters').setAttribute('aria-label',activeFilters.length?activeFilters.length+' Filter aktiv':'Weitere Filter');
    $('filters').title=activeFilters.map(id=>$(id).selectedOptions[0].textContent).join(', ')||'Position, Preis und Matchups';
    $('appliedFilters').hidden=!activeFilters.length||!$('quickFilters').hidden;
    $('appliedFilters').textContent=$('filters').title;
    for(const id of ['order','pos','availability','budget','min','club']){
      const select=$(id);
      select.title=select.selectedOptions[0]?.textContent||'';
    }
    $('criteria').hidden=!['cards','ban','consensus'].includes(filter);
    $('key').textContent=order==='rank'?'1 leicht, 5 schwer':order==='delta'?'Positiv = unter Erwartung':'Absteigend sortiert';
    const [label,format]=metrics[order];
    const compareAverage=!Daily.live&&(order==='mean'||order==='adjusted');
    const otherSeason=Daily.live?null:order==='adjusted'?'mean':['mean','expected'].includes(order)?'adjusted':null;
    const middleLabel=otherSeason?metrics[otherSeason][0]:order==='delta'?'Saison-xPts':'ST '+first;
    function middleValue(p){
      if(otherSeason)return metrics[otherSeason][1](p);
      if(order==='delta')return metrics.expected[1](p)+'<small title="Ø xPts pro Einsatz">Ø '+number(p.adjusted)+'</small>';
      const game=p.games[0];
      return game?codes[game.opponent]+'<small>'+(game.home?'Heim':'Ausw.')+'</small>':'–';
    }

    const view=preview?'matchups':'review';
    for(const id of ['matchups','review'])$(id).setAttribute('aria-pressed',String(id===view));
    $('pool').classList.toggle('planning',preview);
    if(preview)$('key').textContent=order==='rank'?'1 leicht, 5 schwer':order==='five'?'Summe über fünf Spiele':['next','start','chance'].includes(order)?'Prognose ST '+first:'Gewichteter Schnitt';
    const strip=p=>p.games.map(g=>`<span class="mini f${g.fdr}${poolMatchups.highlight(g)?' chosenGame':''}" role="img" aria-label="Spieltag ${g.round}, ${g.home?'Heim gegen':'auswärts bei'} ${g.opponent}, Schwierigkeit ${g.fdr} von 5" title="ST ${g.round}, ${g.home?'Heim':'Auswärts'}, ${g.opponent}, FDR ${g.fdr}"><b>${codes[g.opponent]}</b><small>${g.home?'H':'A'} ${g.fdr}</small></span>`).join('')||'–';
    $('head').innerHTML=`<span>Name</span>${preview?'<span class="window">'+(first>34?'Saisonende':'ST '+first+' – '+Math.min(first+4,34)+', Gegner')+'</span>':'<span>Punkte</span><span>'+middleLabel+'</span>'}<span>${label} <i class="ico ico-sort-${order==='rank'?'up':'down'}" aria-hidden="true"></i></span>`;
    $('list').innerHTML=filtered.map(p=>`<button class="trackrow row" aria-pressed="${p===focus}" data-id="${p.slug}">
      <span class="identity"><span class="face">${portrait(p)}${crest(p.club)}</span><span class="identityText"><strong>${safe(p.name)}</strong><small><span class="pos">${positions[p.pos]}</span> ${Object.hasOwn(codes,p.club)?codes[p.club]:safe(p.club)} <span class="value">${money(p.price)}</span></small>${p.games[0]?.out?'<small class="negative">'+p.games[0].reason+'</small>':p.report.signal.yellow?'<small class="warn">4 Gelbe, ST 13</small>':''}</span></span>
      ${preview?`<span class="strip">${strip(p)}</span>`:`<span>${number(p.points,0)}<small title="${compareAverage?countLabel(p.apps,'Einsatz','Einsätze'):'Ø Punkte pro Einsatz'}">${compareAverage?p.apps+' Sp.':'Ø '+number(p.mean)}</small></span>
      <span>${middleValue(p)}</span>`}
      <span class="metric ${order==='delta'?tone(p.delta):order==='rank'?'f'+Forecast.difficulty(poolMatchups.score(p)):''}">${format(p)}</span></button>`).join('')||'<p class="empty">Keine Treffer</p>';
    $('list').scrollTop=0;
  }
  function calendarView(p){
    if(first>34)return '<section id="fixturesView">Saison beendet</section>';
    if(!p.games.length)return '<section id="fixturesView">Kein Spielplan</section>';
    return `<section id="fixturesView" class="outlook"><div class="pair"><h3>${p.games.length===5?'Nächste Spiele':'Restprogramm'}</h3>
      <select id="weight" aria-label="Gewichtung der nächsten fünf Spiele" title="Gewichtet: 30 / 25 / 20 / 15 / 10 %">
      ${[['near','Gewichtet'],['equal','Alle gleich'],['next','Nur nächstes']].map(([key,title])=>`<option value="${key}" ${mode===key?'selected':''}>${title}</option>`).join('')}</select></div>
      <div class="fixtures">${p.games.map((g,i)=>`<button type="button" class="fixture f${g.fdr}" aria-pressed="${selectedFixture===i}" data-index="${i}" aria-label="ST ${g.round} ${g.home?'Heim':'Auswärts'} gegen ${g.opponent}, Schwierigkeit ${g.fdr}, ${number(g.xp,0)} Punkte">
      <small>ST ${g.round} ${g.home?'H':'A'}</small>${crest(g.opponent)}<strong>${codes[g.opponent]}</strong><span title="Schwierigkeit des Gegners, 1 leicht, 5 schwer">${g.fdr}/5</span><b>${number(g.xp,0)} <small>xPts</small></b></button>`).join('')}</div>
      <div class="pair hint"><span id="rankNote" title="Spielplan und gewichtete Prognose pro Spieltag">${rankLabel(p)}</span></div>
      <div id="lineup" aria-live="polite">${playerNews(p)}</div>
      <details id="explain">${explain(p)}</details></section>`;
  }
  function rankLabel(p){
    return `Spielplan ${difference(Math.round(p.rank))}, Ø ${number(p.weighted)} xPts`;
  }
  function playerNews(p){
    const g=p.games[selectedFixture],s=p.report.signal,club=teamNews.clubs[p.club];
    const link=(url,title)=>`<a href="${url}" target="_blank" rel="noopener">${title} <i class="ico ico-out" aria-hidden="true"></i></a>`;
    const labels={start:'Startelf',vorne:'erste Wahl',alternative:'Alternative',gesetzt:'gesetzt',wahrscheinlich:'wahrscheinlich',offen:'offen'};
    const tags=[s.ban?'ST 14, '+s.ban:s.status||s.flag,s.yellow?'4 Gelbe nach ST 13':''].filter(Boolean);
    const tip=t=>Boolean(t&&t!=='alternative');
    const conflict=s.ban&&(s.li||s.bt)?'Widerspruch, Sperre gilt':
      tip(s.li)!==tip(s.bt)?'Startelf nur laut einer Quelle':'';
    const msg=s.note||(!s.ban&&s.status&&s.status!=='Nicht im Kader'?'Rückkehr offen':'');
    const advice=g.rest?.days<=4?`${g.rest.days} Tage Pause`:'';
    const sources=club&&rounds>=13&&rounds<=19&&Object.hasOwn(teamNews.clubs,p.club)?`<details class="evidence"><summary>${Daily.closed>=14?'Quellen':'Quellen, ST 14'}</summary>
      ${Daily.closed>=14?'':`<p>${link(club.url,'LigaInsider')}, ${labels[s.li]||'nicht genannt'}, ${club.date}</p>
      <p>${link(teamNews.links.bt,'BuLi-Tipphilfe')}, ${labels[s.bt]||'nicht genannt'}, 17.12.2026</p>`}
      <p>${s.ban?link(teamNews.links.dfb,'DFB-Sperre, 14.12.'):''}
      ${s.flag||s.status&&!s.ban?link(teamNews.links.abs,'Personalstatus'):''} ${s.news?link(s.news,'Meldung'):''}
      ${s.report?link(s.report,'Rückkehrbericht'):''} ${s.yellow?link(teamNews.links.cards,'Kartenstand'):''}</p></details>`:'';
    return `<div class="pair"><b>ST ${g.round}${g.reason==='Rollenmodell'?'':`, <span class="${g.out?'negative':''}">${g.reason}</span>`}</b><small class="${g.rotation==='hoch'?'warn':''}">Rotation ${g.rotation}</small></div>
      <div class="prob"><div>Startelf<b>${pct(g.start)}</b></div><div>Einsatz<b>${pct(g.chance)}</b></div><div title="Erwartete Minuten">Min.<b>${number(g.minutes,0)}</b></div><div>xPts<b class="forecast">${number(g.xp,0)}</b></div></div>
      ${p.base!=null&&p.minutes<450?'<small class="warn">Unter 450 Min.</small>':''}
      ${tags.length?`<small class="warn">${tags.join(', ')}</small>`:''}
      ${conflict?`<small class="warn">${conflict}</small>`:''}
      ${msg||advice?`<p class="note">${[msg,advice].filter(Boolean).join(', ')}</p>`:''}
      ${g.out&&!g.ban?`<small>Ausfall bis ST ${s.through} angenommen</small>`:''}
      ${sources}`;
  }
  function explain(p){
    const g=p.games[selectedFixture];
    const date=g.date?new Date(g.date).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'}):'Termin offen';
    const adjustment=Math.round(g.score*3)/10;
    const relative=Math.round((g.allowed-1)*100);
    return `<summary><span>ST ${g.round} ${g.home?'gegen':'bei'} ${g.opponent}</span>
      <span class="impact">Matchup <b class="${tone(adjustment)}">${signed(adjustment)} %</b></span></summary>
      <div class="pair kickoff"><span>${date}</span><span>${p.base==null?'Einzelspiele fehlen':`Basis ${number(p.rate*g.minutes/90)} Pkt., ${number(g.minutes,0)} Min.`}</span></div>
      <div class="factors">${['Position','Tore','Spielort','Form','Stil'].map((title,i)=>`<div>${title}<b>${difference(Math.round(g.parts[i]))}</b></div>`).join('')}</div>
      <p class="note" title="Punkte gegen ${g.opponent} im Vergleich zum Ligaschnitt">Gegnerpunkte (${positions[p.pos]}) ${difference(relative)} %</p>
      ${g.possession==null?'':`<small>${g.possession} % Ballbesitz, ${number(g.crosses/13)} Flanken</small>`}
      ${p.base==null?'':`<small>Basismodell ${number(g.originalXp,0)} xPts</small>`}`;
  }
  function roundDetail(p,i){
    const g=Forecast.past(p,i);
    const v=p.game[i];
    const vs=g?(g.home?'Heim gegen ':'Auswärts bei ')+safe(g.opponent):'Gegner unbekannt';
    const role=p.report.roles[i];
    const x=role==null?{}:matchEvents.events[p.slug]?.[i+1]||{};
    const facts=[role===1?'Startelf':role===0?'Eingewechselt':'',x.in?'rein '+x.in+'′':'',x.out?'raus '+x.out+'′':'',
      x.card?({yellow:'Gelb','yellow-red':'Gelb-Rot',red:'Rot'}[x.card]+' '+x.cardMinute+'′'):'',
      x.goals?x.goals+(x.goals===1?' Tor':' Tore'):'',x.own?'Eigentor':''].filter(Boolean);
    return `${vs}, ${v==null?'kein Einsatz erfasst':number(v,0)+' Pkt.'+(p.played?.[i]!=null?', '+p.played[i]+' Min.':'')}${facts.length?', '+facts.join(', '):''}`;
  }
  function daySource(p,i){
    if(p.report.roles[i]==null)return '';
    const club=p.slug==='rayan-philippe'&&i===0?'Hamburg':p.club;
    const url=matchEvents.sources[club]?.[i+1];
    return url?`<a id="matchSource" href="${url}" target="_blank" rel="noopener">DFB <i class="ico ico-out" aria-hidden="true"></i></a>`:'';
  }
  function recent(p){
    const from=Math.max(0,rounds-5);
    const roles=p.report.roles.slice(from);
    const unknown=roles.some((v,i)=>v==null&&p.game[from+i]!=null);
    const goals=Object.values(matchEvents.events[p.slug]||{}).reduce((s,e)=>s+(e.goals??0),0);
    const diff=original&&p.apps&&goals!==p.goals?`<p class="note warn">Tore: DFB ${goals}, Kickbased ${p.goals}</p>`:'';
    return `<div id="recent"><div class="pair"><b>ST ${from+1}–${rounds}</b><small>${unknown?'':countLabel(p.report.lastStarts,'Start','Starts')+', '+countLabel(p.report.lastSubs,'Einwechslung','Einwechslungen')}</small></div>
      <div class="usage">${roles.map((v,i)=>`<button data-recent="${from+i+1}"><small>ST ${from+i+1}</small><b class="${v===1?'positive':''}">${v===1?'Start':v===0?'Joker':p.game[from+i]==null?'–':'offen'}</b><small>${p.played?.[from+i]!=null?p.played[from+i]+' Min.':'–'}</small></button>`).join('')}</div></div>${diff}`;
  }
  function timeline(p){
    const scale=Math.max(1,...p.game)/65;
    const units=Math.max(scale,-Math.min(...p.game)/12);
    return Array.from({length:Math.max(rounds,14)},(_,i)=>{
      const v=p.game[i], future=i>=rounds, missing=v==null;
      const label=future?(original&&i<Daily.closed?'Einzelwert fehlt':'offen'):missing?'–':String(v);
      const h=missing?0:Math.abs(v)/units;
      const bar=missing?'':`<i class="${v<0?'minus':''}" style="top:${v<0?80:80-h}px;height:${h}px"></i>`;
      const top=future?50:missing?65:v<0?81+h:64-h;
      return `<button class="col ${future?'pending':''}" data-day="${i+1}" ${future?'disabled':''} aria-pressed="${i+1===rounds}" aria-label="Spieltag ${i+1}, ${future?'offen':missing?'kein erfasster Einsatz':v+' Punkte'}">${bar}<span style="top:${top}px">${future?'':label}</span><small>${i+1}</small></button>`;
    }).join('');
  }
  function source(p){
    return original?`<a target="_blank" rel="noopener" href="https://kickbased.de/kickbase-marktwerte/${p.slug}/">${safe(p.name)} <i class="ico ico-out" aria-hidden="true"></i></a>`:safe(p.name);
  }
  function comparison(){
    const p=focus,b=other;
    const market=[
      ['Marktwert',x=>money(x.price)+' €'],
      ['Seit gestern',x=>x.change==null?'–':difference(x.change)+' €'],
      ['7 Tage',x=>x.week==null?'–':difference(x.week)+' €']
    ];
    const overview=[
      market[0],['Ø Punkte',x=>number(x.mean)],['Ø xPts',x=>number(x.adjusted)],
      ['Ø Pkt. / Mio.',x=>number(x.ppm,2),'ppm'],
      ['Ø Rohpunkte',x=>number(x.raw)],['Startelf, ST '+first,x=>pct(x.start)],
      ['Erw. Min., ST '+first,x=>number(x.minutesExpected,0)],
      ['xPts, ST '+first,x=>number(x.next),'next'],
      ['xPts, 5 Spiele',x=>number(x.five),'five'],
      ['xPts / Mio. (gew.)',x=>number(x.value,2),'value']
    ];
    const season=[
      ...market.slice(1),['Punkte',x=>number(x.points,0)],['Saison-xPts',metrics.expected[1]],['Einsätze / Starts',x=>x.apps+' / '+x.starts],
      ['Minuten',x=>number(x.minutes,0)],
      ['Tore / xG',x=>x.goals+' / '+number(x.xg)],
      ['Vorlagen / xA',x=>x.assists+' / '+number(x.xa)],
      ['Schüsse / aufs Tor',x=>x.shots+' / '+x.onTarget],
      ['Torschussvorlagen',x=>x.keypasses],
      ['Tacklings / Ballgewinne',x=>x.tackles+' / '+x.recoveries],
      ['Angekommene Pässe / 90',x=>number(x.passes)],
      ['Kopfballduelle gew. / 90',x=>number(x.aerial)],
      ['Klärungen / 90',x=>number(x.clearances)],
      ['Paraden',x=>number(x.saves,0)]
    ];
    const role=[
      ['Einsatzchance',x=>pct(x.chance)],
      ['Rotationsrisiko',x=>x.games[0]?.rotation??'–'],
      ['Letzte 5, Starts / Joker',x=>x.report.roles.slice(-5).some((v,i)=>v==null&&x.game.slice(-5)[i]!=null)?'–':x.report.lastStarts+' / '+x.report.lastSubs]
    ];
    const profile=[
      ['Ø bereinigt / Mio.',x=>number(x.eff,2)],
      ['Median',x=>number(x.median)],
      ...[0,50,100,150,200].map((cut,i)=>['≥ '+cut+' Punkte',x=>pct(x.rates[i])])
    ];
    const table=(title,rows)=>`<table class="comp"><thead><tr><th>${title}</th><th>${safe(p.name)}</th>${b?`<th>${safe(b.name)}</th>`:''}</tr></thead>
      <tbody>${rows.map(row=>{
        const [label,format,key]=row;
        const value=x=>x.apps||market.includes(row)||(x.summaryOnly&&['Punkte','Ø Punkte','Ø Pkt. / Mio.'].includes(row[0]))?format(x):'–';
        const cell=(x,y)=>{
          const leads=key&&y&&Number.isFinite(x[key])&&Number.isFinite(y[key])&&x[key]>y[key]&&value(x)!==value(y);
          return `<td>${leads?`<strong class="positive">${value(x)}<span class="sr"> höherer Wert</span></strong>`:value(x)}</td>`;
        };
        return `<tr><th scope="row">${label}</th>${cell(p,b)}${b?cell(b,p):''}</tr>`;
      }).join('')}</tbody></table>`;
    const group=(id,label,title,rows)=>`<details id="${id}" ${$(id)?.open?'open':''}><summary>${label}</summary>${table(title,rows)}</details>`;
    return `${table('Überblick',overview)}
      ${group('duelRole','Einsatz','ST '+first,role)}
      ${group('duelSeason','Saison','Saison',season)}
      ${group('duelRates','Punkteprofil','Punktegrenzen',profile)}
      <div class="source">${Daily.live?'Datenstand':SeasonImport.rounds?'Eigene CSV':'Beispielsaison'}, ${source(p)} (${p.date})${b?', '+source(b)+' ('+b.date+')':''}</div>`;
  }
  function profileName(p){
    const words=p.name.trim().split(/\s+/);
    const surname=words.length>1?words.slice(1).join(' '):words[0];
    const title=words.length>1?`<span>${safe(words[0])}</span> `:'';
    return `<h2 class="${surname.length>13?'long':surname.length>9?'wide':''}">${title}${safe(surname)}</h2>`;
  }
  function newsView(p){
    const row=Daily.newsFor(p);
    const base='https://www.ligainsider.de';
    const external='target="_blank" rel="noopener noreferrer"';
    const profile=row&&/^\/[a-z0-9_-]+_\d+\/$/.test(row.profile)?row.profile:null;
    const source=profile?`<a href="${base}${profile}" ${external}>LigaInsider <i class="ico ico-out" aria-hidden="true"></i></a>`:'LigaInsider';
    const items=profile?row.items.filter(item=>item.path.startsWith(profile)&&
      /^\/[a-z0-9_-]+_\d+\/[a-z0-9_-]+-\d+\/$/.test(item.path)&&Number.isFinite(Date.parse(item.published))).slice(0,3):[];
    function story(item){
      const date=new Date(item.published).toLocaleString('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
      const label=item.category==='Tribünengast / Nicht im Kader'?'Nicht im Kader':(item.category||'').split(' / ')[0];
      const color=label==='Fit'?'positive':/Verletzung|Karte|Sperre/.test(label)?'negative':'warn';
      const tag=label&&label!=='Sonstiges'?`<b class="${color}">${safe(label)}</b>`:'';
      return `<button type="button" class="story" data-news="${base}${item.path}">
        <small><time datetime="${safe(item.published)}">${date}</time>${tag}</small>
        <span>${safe(item.title)}</span><i class="ico ico-next" aria-hidden="true"></i></button>`;
    }
    const empty=!Daily.articlesLoaded?'Noch nicht geladen':!profile?'Kein Profil':
      !row.checked?'Noch nicht geladen':'Keine in 60 Tagen';
    const more=items.length>1?`<details><summary>${items.length-1} weitere</summary>${items.slice(1).map(story).join('')}</details>`:'';
    return `<section id="playerNews" aria-labelledby="newsTitle">
      <div class="pair"><h3 id="newsTitle">Spielernews</h3><small>${source}</small></div>
      ${items.length?story(items[0])+more:`<p class="note">${empty}</p>`}
      ${Daily.newsError||row?.failed?'<small class="warn">Nicht aktuell</small>':''}</section>`;
  }
  function ratingView(p){
    const r=p.rating;
    if(!r)return '';
    const names={season:['Saison','Punkte pro Spieltag'],form:['Form','Letzte fünf Spieltage, verpasste zählen null'],forecast:['Prognose','xPts der nächsten fünf Spieltage']};
    return `<section id="ratingBox" aria-label="Rating"><div class="ratingVerdict">${worth(p)}<div><b>${r.label}</b><small>${r.max?`Fair bis <strong>${fair(p)} Mio. €</strong>`:'Zu keinem Preis fair'}</small></div></div>
      <dl>${Object.entries(r.parts).map(([key,x])=>`<div title="${names[key][1]}, üblich ${number(x.usual,0)}"><dt>${names[key][0]}</dt><dd><b class="${tone(Math.round(x.diff))}">${signed(Math.round(x.diff))}</b><small>${number(x.value,0)} statt ${number(x.usual,0)}</small></dd></div>`).join('')}</dl></section>`;
  }
  function showProfile(){
    const p=focus;
    const matches=Scouting.similarActions(p,players);
    const options=players.filter(x=>x!==p).sort((a,b)=>a.name.localeCompare(b.name,'de'));
    other=bySlug(matches[0]?.slug)||options[0];
    selectedFixture=Math.max(0,p.games.findIndex(poolMatchups.highlight));
    $('profile').innerHTML=`<div class="profiletop">
      <button class="back iconButton" aria-label="Zurück zur Spielerliste" title="Zur Liste"><i class="ico ico-back" aria-hidden="true"></i></button>
      <div class="hero">
        <div class="portraitArea">${portrait(p)}</div>
        <div class="who">
          <div class="team">${Object.hasOwn(codes,p.club)?`<button id="profileTeam" title="Team anzeigen">${crest(p.club)}${safe(p.club)} <i class="ico ico-next" aria-hidden="true"></i></button>`:safe(p.club)} <span class="pos">${positions[p.pos]}</span></div>
          ${profileName(p)}
          <div class="price">${number(p.price,0)} € ${p.change==null?'':`<span class="${tone(p.change)}" title="Änderung seit gestern">${signed(p.change)} €</span>`}</div>
          <small>${p.summaryOnly?safe(p.source)+', '+safe(p.date):countLabel(p.apps,'Einsatz','Einsätze')+', '+countLabel(p.starts,'Start','Starts')+', '+number(p.minutes,0)+' Min.'}</small>
        </div>
      </div>
      <div class="total">
        <div><small>Punkte</small><b>${number(p.points,0)}</b><small class="seasonAverage">Ø ${number(p.mean)}</small></div>
        <div><small>xPts</small><b>${metrics.expected[1](p)}</b><small class="seasonAverage">Ø ${number(p.adjusted)}</small></div>
        <div><small title="Ø Rohpunkte">Ø Roh</small><b>${number(p.raw)}</b></div>
        <div><small title="xPts der nächsten fünf Spiele">Nächste 5</small><b>${number(p.five,0)}</b></div>
      </div></div>
      <div class="body">
      <div class="efficiency"><span>Ø Pkt./Mio. <b>${number(p.ppm,2)}</b></span>
        <div class="profileActions"><button id="openRadar" class="iconButton" aria-haspopup="dialog" aria-controls="pointsRadar" aria-label="Punkteprofil" title="Punkteprofil"><i class="ico ico-profile" aria-hidden="true"></i></button></div>
        <span>xPts/Mio. <b>${number(p.value,2)}</b></span></div>
      ${ratingView(p)}
      ${p.stalePrice||p.reportedPoints!=null&&p.reportedPoints!==p.points?`<div class="profileNotes">${p.stalePrice?`<small class="warn">Alter Marktwert vom ${p.marketDate}</small>`:''}${p.reportedPoints!=null&&p.reportedPoints!==p.points?`<small class="warn" title="Einzelwerte bis ST 13">Vorläufig ${number(p.reportedPoints,0)} Punkte</small>`:''}</div>`:''}
      <nav class="profileNav" aria-label="Im Spielerprofil"><a href="#fixturesView">Spiele</a><a href="#playerNews">News</a><a href="#historyView">Punkte</a><a href="#duel">Vergleich</a></nav>
      ${calendarView(p)}
      ${newsView(p)}
      <section id="historyView"><h3>Punkte</h3>
      ${recent(p)}<div class="plotScroll"><div class="barplot" style="grid-template-columns:repeat(${Math.max(rounds,14)},minmax(21px,1fr))">${timeline(p)}</div></div>
      <div class="dayline"><select id="datePick" aria-label="Spieltag anzeigen">${p.game.map((_,i)=>`<option value="${i+1}" ${i+1===rounds?'selected':''}>ST ${i+1}</option>`).join('')}</select><span id="roundDetail">${roundDetail(p,rounds-1)}</span><span id="matchLink">${daySource(p,rounds-1)}</span></div></section>
      <section id="pointGap"><h3 title="xPts minus Punkte">Lücke ${difference(p.delta)}</h3>
      ${p.apps?`<p class="note">${p.goals} ${p.goals===1?'Tor':'Tore'} bei ${number(p.xg)} xG <i class="ico ico-right" aria-hidden="true"></i> <b>${difference(p.dg)} Pkt.</b><br>${p.assists} ${p.assists===1?'Vorlage':'Vorlagen'} bei ${number(p.xa)} xA <i class="ico ico-right" aria-hidden="true"></i> <b>${difference(p.da)} Pkt.</b></p>
      `:'<p class="note">Noch kein Einsatz</p>'}</section>
      <section id="similarPlayers"><h3 title="Aktionen pro 90 Minuten">Ähnliche Spieler</h3>
        ${matches.map(x=>`<button class="match" data-match="${x.slug}">${crest(x.club)}<span>${safe(x.name)} <small>${safe(x.club)}, ${money(x.price)}</small></span><i><em style="width:${x.match}%"></em></i><b>${number(x.match,0)} %</b></button>`).join('')||'<p class="note">Keine Daten</p>'}
      </section>
      <section id="duel"><div class="tabs"><h3>Vergleich</h3>
        ${options.length?`<select id="compare" aria-label="Vergleichsspieler">${options.map(x=>`<option value="${x.slug}" ${other===x?'selected':''}>${safe(x.name)}</option>`).join('')}</select>`:''}</div>
        <div id="matrix">${comparison()}</div></section></div>`;
    if(p.summaryOnly){
      $('historyView').innerHTML='<h3>Punkte</h3><p class="note">Keine Einzelspiele</p>';
      $('pointGap').hidden=true;
      $('similarPlayers').hidden=true;
      $('openRadar').hidden=true;
    }
    const plot=document.querySelector('.plotScroll');
    if(plot)plot.scrollLeft=plot.scrollWidth;
  }
  $('window').onchange=()=>{
    first=Number($('window').value);
    for(const p of players){
      const {minutes,...plan}=Forecast.plan(p,rounds,mode,first,forecastContext);
      Object.assign(p,plan,{minutesExpected:minutes});
    }
    showList();
    if(!$('profile').hidden)showProfile();
  };
  $('availability').onchange=()=>{
    focus=null;showList();
  };
  for(const key of ['q','pos','club','min','budget']) $(key).oninput=showList;
  for(const [id,key] of Object.entries({review:Daily.live?'mean':'delta',matchups:'rank'})){
    $(id).onclick=()=>{
      $('order').value=key;
      showList();
      $('list').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    };
  }
  $('order').oninput=showList;
  function showFilters(open){
    $('quickFilters').hidden=!open;
    $('extraFilters').hidden=!open;
    $('filters').setAttribute('aria-expanded',String(open));
  }
  $('filters').onclick=()=>{showFilters($('extraFilters').hidden);showList()};
  $('appliedFilters').onclick=()=>{$('filters').click();$('pos').focus()};
  $('clear').onclick=()=>{
    showFilters(false);
    poolMatchups.clear();
    $('filters').focus({preventScroll:true});
    focus=null;
    $('pos').value=$('q').value=$('club').value='';
    $('budget').value=$('availability').value='';$('min').value='0';$('order').value=Daily.live?'mean':'delta';showList();
  };
  $('list').onclick=e=>{
    const button=e.target.closest('[data-id]');
    if(!button)return;
    focus=bySlug(button.dataset.id);
    for(const row of $('list').children)row.setAttribute('aria-pressed',String(row===button));
    showProfile();
    $('profile').focus({preventScroll:true});
    if(matchMedia('(max-width: 979px)').matches||$('profile').getBoundingClientRect().top<0)$('profile').scrollIntoView({block:'start'});
  };
  const radar=createPointsRadar({$,number,safe,crest,portrait});
  $('profile').onclick=e=>{
    if(e.target.closest('#profileTeam')){
      const params=teams.read();
      params.set('verein',focus.club);
      if(matchupOrders.has($('order').value)){
        params.set('ansicht','matchups');
        params.set('position',focus.pos);
      }else params.delete('ansicht');
      views.navigate('teamsTab',params);
      return;
    }
    const anchor=e.target.closest('.profileNav a');
    if(anchor){
      e.preventDefault();
      const target=$(anchor.getAttribute('href').slice(1));
      target?.scrollIntoView({block:'start'});
      return;
    }
    if(e.target.closest('#openRadar'))return radar.open(focus,players,rounds);
    const day=e.target.closest('[data-day],[data-recent]');
    if(day){
      $('datePick').value=day.dataset.day||day.dataset.recent;
      $('datePick').dispatchEvent(new Event('change',{bubbles:true}));
      return;
    }
    const button=e.target.closest('.fixture');
    if(button){
      selectedFixture=Number(button.dataset.index);
      document.querySelectorAll('.fixture').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      $('explain').innerHTML=explain(focus);
      $('lineup').innerHTML=playerNews(focus);
      return;
    }
    if(e.target.closest('.back')){
      ($('list').querySelector('[aria-pressed=true]')||$('q')).focus();
      $('pool').scrollIntoView();
    }
    const match=e.target.closest('[data-match]');
    if(!match)return;
    other=bySlug(match.dataset.match);
    $('compare').value=other.slug;
    $('matrix').innerHTML=comparison();
    $('compare').focus({preventScroll:true});
    $('duel').scrollIntoView({block:'nearest'});
  };
  $('profile').onchange=e=>{
    if(e.target.id==='datePick'){
      $('roundDetail').textContent=roundDetail(focus,Number(e.target.value)-1);
      $('matchLink').innerHTML=daySource(focus,Number(e.target.value)-1);
      document.querySelectorAll('[data-day]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.day===e.target.value)));
    }
    if(e.target.id==='weight'){
      mode=e.target.value;
      for(const p of players){
        p.rank=Forecast.rank(p.games.map(m=>m.score),mode);
        p.weighted=Forecast.rank(p.games.map(m=>m.xp),mode);
        p.value=p.weighted==null?null:p.weighted/(p.price/1e6);
      }
      $('rankNote').innerHTML=rankLabel(focus);
      $('matrix').innerHTML=comparison();
      showList();
    }
    if(e.target.id!=='compare')return;
    other=bySlug(e.target.value);
    $('matrix').innerHTML=comparison();
  };
  $('how').onclick=e=>{e.preventDefault();$('method').open=true;$('method').scrollIntoView({block:'start'})};
  $('openFile').onclick=e=>{e.preventDefault();$('upload').open=true;$('upload').scrollIntoView({block:'start'})};
  let pending=null;
  function clearPending(){
    pending=null;
    $('confirm').hidden=true;
  }
  $('confirm').onclick=()=>{
    if(!pending)return;
    SeasonImport.save(pending);
    clearPending();
    $('status').textContent=`Bestätigte Datei für ${rounds} Spieltage geöffnet.`;
  };
  $('file').onchange=async e=>{
    clearPending();
    const file=e.target.files[0];if(!file)return;
    try{
      const csv=await file.text();
      const imported=Scouting.readPlayers(csv).rounds;
      if(imported>=14){
        pending=csv;
        $('status').textContent=`Punkte geprüft. Sind nach ST ${imported} alle Saisonwerte aktuell, auch xG, xA und Minuten?`;
        $('confirm').textContent=`Saisonwerte bestätigen und ST ${imported} laden`;
        $('confirm').hidden=false;
        return;
      }
      SeasonImport.save(csv);
      $('status').textContent='Lokale Datei geöffnet. '+players.length+' Spieler bis ST '+rounds+'.';
    }catch(error){$('status').textContent='Bisherige Daten behalten. '+error.message}
    $('file').value='';
  };
  $('reset').onclick=()=>{SeasonImport.clear()};
  const playerRouteFields={q:'',pos:'',club:'',min:'0',budget:'',availability:'',order:Daily.live?'mean':'delta',window:'15'};
  const navigation={
    read(){
      const params=new URLSearchParams();
      for(const [id,value] of Object.entries(playerRouteFields))if($(id).value!==value)params.set(id,$(id).value);
      for(const selector of ['matchRound','matchFilter']){
        const value=$('poolMatchups').querySelector('.'+selector).value;
        if(value)params.set(selector,value);
      }
      if(!$('extraFilters').hidden)params.set('filter','1');
      if(focus)params.set('auswahl',focus.slug);
      if(mode!=='near')params.set('gewicht',mode);
      return params;
    },
    restore(params){
      for(const [id,fallback] of Object.entries(playerRouteFields)){
        const field=$(id),value=params.get(id)??fallback;
        if(!(field instanceof HTMLSelectElement)||[...field.options].some(option=>option.value===value))field.value=value;
      }
      mode=['near','equal','next'].includes(params.get('gewicht'))?params.get('gewicht'):'near';
      $('window').onchange();
      for(const selector of ['matchRound','matchFilter']){
        const field=$('poolMatchups').querySelector('.'+selector),value=params.get(selector)||'';
        field.value=[...field.options].some(option=>option.value===value)?value:'';
      }
      showFilters(params.get('filter')==='1');
      focus=bySlug(params.get('auswahl'));
      showList();
      if(focus)showProfile();
    },
    afterRestore(params){
      if(params.has('profil'))window.openLeagueProfile(params.get('profil'),{},true);
    }
  };
  const news=createBundesligaNews({$,safe,crest,codes,onChange:replace=>views.syncLocation(replace),
    openClub:club=>views.navigate('teamsTab',new URLSearchParams({verein:club,ansicht:'aufstellungen'}))
  });
  const lineups=createLineups({$,number,portrait,crest,codes,safe,news,
    lookup:slug=>original?bySlug(slug):null,
    openNews:club=>views.navigate('newsTab',new URLSearchParams({verein:club}))
  });
  const teams=createTeams({$,number,crest,codes,lineups,onChange:()=>views.syncLocation(),
    openPlayers(club,match,position){
      const params=new URLSearchParams({club,order:match?'rank':'delta',pos:match?position:''});
      views.navigate('playersTab',params);
    }
  });
  const shared={teams,news,changeLeague(id){
    if(!Daily.live)return;
    const rows=Daily.live.forLeague(id);
    if(!rows.length)return;
    snapshot.splice(0,snapshot.length,...rows);
    loadData(true);
  },$,number,countLabel,difference,safe,positions,portrait,crest,money,codes,worth,fair,navigation,
    state:()=>({players,rounds,first,mode,original}),
    openPlayer:p=>{
      $('clear').click();
      focus=p;
      showList();
      showProfile();
      $('profile').focus({preventScroll:true});
      $('list').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
      $('profile').scrollIntoView({block:'start'});
    }
  };
  const views=createViews(shared);
  window.openLeagueProfile=(slug,context={},restore=false)=>{
    if(restore){
      const leagueId=location.hash.slice(1).split('/')[1]?.split('?')[0];
      const league=window.LeagueData?.leagues.find(row=>row.id===leagueId);
      const row=league?.squad.concat(league.market).find(row=>row.slug===slug);
      if(row&&!location.hash.startsWith('#teams/'))context={...row,league:league.name,stamp:league.stamp};
    }else{
      const from=location.hash;
      const [base,query]=from.split('?'),params=new URLSearchParams(query||'');
      params.set('profil',slug);
      history.pushState({drawerFrom:from},'',base+'?'+params);
    }
    const p=bySlug(slug)||{slug,name:context.name||slug,club:context.club||'',pos:context.position||'',photo:false,game:[]};
    window.ProfileDrawer.open(p,context,{
      portrait,crest,rounds,worth,fair,
      full:bySlug(slug)?row=>{
        const [path,query]=location.hash.split('?'),params=new URLSearchParams(query||'');
        params.delete('profil');
        const from=history.state?.drawerFrom||path+(params.size?'?'+params:'');
        views.profile(row,path.startsWith('#teams/')?'lineup':'club',from);
      }:null,
      roundDetail:p.report?(row,index)=>roundDetail(row,index):null,
      daySource:p.report?(row,index)=>daySource(row,index).replace(' id="matchSource"',''):null
    });
  };
  document.addEventListener('close',event=>{
    if(event.target.id!=='leagueProfileDrawer'||event.target.open)return;
    const [base,query]=location.hash.split('?'),params=new URLSearchParams(query||'');
    if(!params.has('profil'))return;
    if(history.state?.drawerFrom){history.back();return}
    params.delete('profil');
    history.replaceState(null,'',base+(params.size?'?'+params:''));
  },true);
  loadData();
})();
