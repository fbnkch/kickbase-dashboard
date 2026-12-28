'use strict';
function leagueDate(iso,clock=false){
  return new Date(iso).toLocaleString('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',
    ...(clock?{hour:'2-digit',minute:'2-digit'}:{})});
}

// Shows a story inside the app. The daily sync brings the opening of LigaInsider stories, kicker shares a teaser in its feed.
function createNewsReader({safe,crest}){
  const dialog=document.createElement('dialog');
  dialog.id='newsReader';
  dialog.className='profileDrawer';
  dialog.setAttribute('aria-labelledby','newsReaderTitle');
  document.body.append(dialog);
  const close=()=>dialog.open&&dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target.closest('[data-close]')||(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left))close();
  });
  dialog.addEventListener('close',()=>document.body.classList.remove('profileDrawerOpen'));
  window.addEventListener('popstate',close);
  function open(item){
    const text=item.source==='LigaInsider'?Daily.texts[new URL(item.url).pathname]||[]:item.teaser?[item.teaser]:[];
    const note=item.source==='kicker'?'kicker gibt nur den Anfang der Meldung frei.':
      text.length?(Daily.fullTexts?'':'Das ist der Anfang der Meldung.'):'Der Text ist noch nicht geladen. Der nächste Abgleich holt weitere Meldungen nach.';
    dialog.innerHTML=`<div class="drawerToolbar"><span>${item.source}</span><button type="button" data-close>Schließen</button></div>
      <article class="drawerContent">
        <p class="readerMeta">${item.club?crest(item.club)+`<b>${safe(item.club)}</b>`:''}<time datetime="${safe(item.published)}">${leagueDate(item.published,true)} Uhr</time></p>
        <h2 id="newsReaderTitle">${safe(item.title)}</h2>
        ${text.map(part=>part.startsWith('# ')?`<h3>${safe(part.slice(2))}</h3>`:`<p>${safe(part)}</p>`).join('')}
        ${note?`<p class="drawerNote">${note}</p>`:''}
        <a class="readerSource" href="${safe(item.url)}" target="_blank" rel="noopener noreferrer">${text.length&&!note?'Original bei':'Weiterlesen bei'} ${item.source} <i class="ico ico-out" aria-hidden="true"></i></a>
      </article>`;
    document.body.classList.add('profileDrawerOpen');
    dialog.showModal();
    dialog.scrollTop=0;
  }
  return {open};
}

function createBundesligaNews({$,safe,crest,codes,onChange,openClub}){
  const clubs=Object.keys(codes).sort((a,b)=>a.localeCompare(b,'de'));
  $('newsClub').add(new Option('Alle Vereine',''));
  for(const name of clubs){
    $('newsClub').add(new Option(name,name));
    $('lineupClub').add(new Option(name,name));
  }
  const feed=Daily.headlines;
  const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  const links=new Map();
  function add(item,player=''){
    if(!item.title||!Number.isFinite(Date.parse(item.published)))return;
    let url;
    try{url=new URL(item.url)}catch{return}
    const domain=item.source==='LigaInsider'?'www.ligainsider.de':item.source==='kicker'?'www.kicker.de':null;
    if(url.protocol!=='https:'||url.host!==domain||url.username||url.password)return;
    const href=url.origin+url.pathname;
    const club=clubs.includes(item.club)?item.club:links.get(href)?.club||'';
    links.set(href,{...item,url:href,club,search:normalize([item.title,player,club,item.category].join(' '))});
  }
  for(const item of feed?.data?.items||[])add(item);
  for(const p of snapshot){
    const row=Daily.articles?.[p.slug];
    if(row?.club!==p.club)continue;
    for(const a of row.items||[]){
      if(/^\/[a-z0-9_-]+_\d+\/[a-z0-9_-]+-\d+\/$/.test(a.path)){
        add({...a,url:'https://www.ligainsider.de'+a.path,club:p.club,source:'LigaInsider'},p.name);
      }
    }
  }
  const all=[...links.values()].sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));
  const size=15;
  let limit=size;
  function story(item,compact=false){
    return `<button type="button" class="leagueStory" data-news="${safe(item.url)}">
      ${compact?'':`<span class="newsBadge">${item.club?crest(item.club):''}</span>`}
      <span><small>${!compact&&item.club?`<b>${safe(item.club)}</b>`:''}${item.source}<time datetime="${safe(item.published)}">${leagueDate(item.published,true)}</time></small>
      <span>${safe(item.title)}</span></span><span class="launchIcon"><i class="ico ico-next" aria-hidden="true"></i></span></button>`;
  }
  const reader=createNewsReader({safe,crest});
  document.addEventListener('click',e=>{
    const item=links.get(e.target.closest('[data-news]')?.dataset.news);
    if(item)reader.open(item);
  });
  function show(){
    const q=normalize($('newsSearch').value),club=$('newsClub').value,source=$('newsSource').value;
    $('newsTeam').hidden=!club;
    $('newsStamp').textContent=feed?.data?'Geprüft '+leagueDate(feed.data.asOf,true):'';
    const filtered=all.filter(a=>(!club||a.club===club)&&(!source||source===a.source)&&a.search.includes(q));
    $('newsNotice').textContent=!all.length?'Noch keine News geladen. Starte Kadercheck über die Verknüpfung.':
      !filtered.length?'Keine Meldung für diese Auswahl.':
      !feed?.data||feed.error||feed.data.failed||Date.now()-Date.parse(feed.data.asOf)>36*3600000?'Gespeicherte Meldungen. Details im Datencheck.':'';
    $('newsList').innerHTML=filtered.slice(0,limit).map(a=>story(a)).join('');
    $('newsMore').hidden=filtered.length<=limit;
  }
  function read(){
    const params=new URLSearchParams();
    for(const [key,id] of Object.entries(fields))if($(id).value)params.set(key,$(id).value);
    if(limit!==size)params.set('anzahl',limit);
    return params;
  }
  const fields={verein:'newsClub',quelle:'newsSource',suche:'newsSearch'};
  function restore(params){
    for(const [key,id] of Object.entries(fields)){
      const input=$(id);
      input.value=params.get(key)||'';
      if(input.selectedIndex===-1)input.selectedIndex=0;
    }
    limit=Math.max(size,Math.min(all.length,parseInt(params.get('anzahl'),10)||size));
  }
  $('newsClub').onchange=$('newsSource').onchange=()=>{limit=size;show();onChange()};
  $('newsSearch').oninput=()=>{limit=size;show();onChange(true)};
  $('newsTeam').onclick=()=>openClub($('newsClub').value);
  $('newsMore').onclick=()=>{
    const firstNew=limit;
    limit+=size;
    show();
    $('newsList').children[firstNew]?.focus({preventScroll:true});
    onChange();
  };
  return {show,read,restore,forClub:club=>all.filter(a=>a.club===club).slice(0,3).map(a=>story(a,true)).join('')};
}

function createLineups({$,number,portrait,crest,codes,safe,news,lookup,openNews}){
  const roster=new Map(Daily.roster.map(p=>[p.slug,p]));
  const matchdayContext=Forecast.buildContext(Math.min(Daily.closed,13),Daily.closed);
  function value(p,first){
    const key=$('lineupMetric').value;
    if(key==='price')return number(p.price/1e6,1);
    if(key==='ppm')return number(Strategy.perMillion(p),1);
    if(key==='next'){
      const xp=p.games?.find(g=>g.round===first)?.xp??Forecast.plan(p,13,'near',first,matchdayContext).next;
      return number(xp,0);
    }
    return number(p[key],0);
  }
  function form(club){
    const games=Daily.games.filter(g=>g.round<=Daily.closed&&g.hg!=null&&g.ag!=null&&(g.home===club||g.away===club))
      .sort((a,b)=>a.round-b.round).slice(-9).map(g=>{
        const home=g.home===club,gf=home?g.hg:g.ag,ga=home?g.ag:g.hg;
        return {round:g.round,opponent:home?g.away:g.home,home,result:gf>ga?'S':gf===ga?'U':'N',score:gf+':'+ga};
      });
    if(!games.length)return '';
    const n=games.length;
    const results={S:['Sieg',12,'positive'],U:['Remis',46,''],N:['Niederlage',80,'negative']};
    const totals=Object.entries(results).map(([r,[label,,tone]])=>`<span class="${tone}" title="${label}">${games.filter(g=>g.result===r).length} ${r}</span>`).join('');
    const points=games.map((g,i)=>`${50+i*100},${results[g.result][1]}`).join(' ');
    return `<div class="pair"><h3>Bundesliga-Form</h3><div class="resultCounts">${totals}</div></div>
      <div class="leagueGraph" style="--results:${n}">
        <svg viewBox="0 0 ${100*n} 92" preserveAspectRatio="none" aria-hidden="true">
          <polyline vector-effect="non-scaling-stroke" points="${points}"/>
        </svg>
        ${games.map(g=>{
          const [label,y,tone]=results[g.result];
          return `<span class="resultColumn" title="ST ${g.round}, ${g.home?'Heim':'Auswärts'} gegen ${g.opponent}, ${label} ${g.score}">
            <span class="graphPoint ${tone}" style="top:${y}px">${g.result}</span>
            <span>${codes[g.opponent]}</span><b>${g.score}</b><small>${g.home?'H':'A'}</small></span>`;
        }).join('')}
      </div>`;
  }
  function fixtures(plan){
    if(!plan.games.length)return '';
    return `<div class="pair"><h3>Nächste Spiele</h3><small>1 leicht, 5 schwer</small></div>
      <div class="lineupStrip">${plan.games.map(g=>`<div class="f${g.level}" data-round="${g.round}" title="${g.home?'Heim':'Auswärts'} gegen ${g.opponent}">
        <small>ST ${g.round}</small>${crest(g.opponent)}<span>${codes[g.opponent]} ${g.home?'H':'A'}</span><b>${g.level}</b></div>`).join('')}</div>`;
  }
  function show(club,plan,first){
    $('lineupClub').value=club;
    const game=plan.games[0],source=Daily.lineups,row=source?.data?.rows?.[club];
    const valid=game&&row?.round===first&&row.opponent===game.opponent&&row.lines.flat().length===11
      &&row.lines.flat().every(slot=>roster.get(slot.slug)?.club===club);
    $('lineupFixture').innerHTML=game?`${crest(club)} ${game.home?'Heim gegen':'Auswärts bei'} <b>${game.opponent}</b> ${game.date?`<small>${leagueDate(game.date,true)}</small>`:''}`:'Saisonende';
    $('lineupMatches').innerHTML=fixtures(plan);
    $('lineupForm').innerHTML=form(club);
    $('lineupStories').innerHTML=news.forClub(club)||'<small>Keine Vereinsnews im aktuellen Feed.</small>';
    $('lineupNews').onclick=()=>openNews(club);
    $('lineupMetric').disabled=!valid;
    $('lineupOptions').innerHTML='';
    const sourceUrl=teamNews.clubs[club].url.replace('/bundesliga/team/','/');
    const link=`<a href="${sourceUrl}" target="_blank" rel="noopener noreferrer">LigaInsider <i class="ico ico-out" aria-hidden="true"></i></a>`;
    if(!valid){
      $('lineupPitch').innerHTML=`<p>${game?'Für Spieltag '+first+' liegt noch keine Prognose vor.':'Die Saison ist beendet.'}</p>`;
      $('lineupCredit').innerHTML=link;
      return;
    }
    const metric=$('lineupMetric').selectedOptions[0].textContent;
    const alternatives=[];
    const absent=(row.absent||[]).map(a=>{
      const tag=a.slug?'button':'div';
      return `<${tag}${a.slug?' data-player="'+safe(a.slug)+'"':''}>${safe(a.name)} <small>${safe(a.reason)}</small></${tag}>`;
    });
    const field=row.lines.map(line=>`<div class="squadLine">${line.map(slot=>{
      const p=lookup(slot.slug)||Scouting.analyse(roster.get(slot.slug));
      const score=value(p,first);
      const points=p.game.slice(-5);
      const recent='ST 9 bis 13, Punkte: '+points.map(n=>n??'kein Einsatz').join(', ');
      const trend=points.map(n=>{
        const level=n==null?0:n<0?1:n<50?2:n<100?3:n<150?4:5;
        return `<i class="trend${level}"></i>`;
      }).join('');
      for(const slug of slot.alternatives){
        const alt=roster.get(slug);
        if(alt?.club===club)alternatives.push(`<button data-player="${slug}">${safe(alt.name)} <small>für ${safe(slot.name)}</small></button>`);
      }
      return `<button data-player="${p.slug}" style="--offset:${slot.offset||0}" title="${recent}" aria-label="${safe(p.name)}, ${metric} ${score}, ${recent}, Profil öffnen">
        <span class="pitchPortrait">${portrait(p)}<b>${score}</b></span>
        <span class="pointTrend" aria-hidden="true">${trend}</span><span class="pitchName">${safe(slot.name)}</span></button>`;
    }).join('')}</div>`).join('');
    $('lineupPitch').innerHTML=`<div class="pitchHeading"><h2>Voraussichtliche Elf</h2><span>${row.lines.slice(0,-1).reverse().map(l=>l.length).join('–')}</span></div>
      <div class="forecastField"><div class="pitchLines" aria-hidden="true"><i></i></div>${field}</div>`;
    const late=source.error||source.data.stale?.includes(club)||Date.now()-Date.parse(row.checked)>36*3600000;
    const key=$('lineupMetric').value;
    const metricDate=key==='price'?'Marktwert vom '+Daily.marketDate:key==='next'?'Modell für ST '+first:'Punkte bis ST 13';
    $('lineupCredit').innerHTML=`<span>${link} ${row.updated?safe(row.updated):''}</span><span>${metricDate}</span>${late?'<span class="warn">Gespeicherte Prognose, Abruf prüfen</span>':''}`;
    $('lineupOptions').innerHTML=`<small>Balken unter den Spielern zeigen die Punkte an ST 9–13.</small>
      ${alternatives.length?`<h3>Alternativen</h3>${alternatives.join('')}`:''}
      ${absent.length?`<h3>Fehlen laut LigaInsider</h3>${absent.join('')}`:''}`;
  }
  $('lineupPanel').onclick=e=>{
    const button=e.target.closest('button[data-player]');
    if(button)window.openLeagueProfile(button.dataset.player);
  };
  return {show};
}
