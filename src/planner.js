'use strict';
function createPlanner({$,number,countLabel,difference,safe,positions,portrait,crest,pct,money,state,openPlayer,codes,matchupFilter,navigation,teams,news,changeLeague}){
  const exclude=new Set(),watch=new Set(),manual=new Map();
  const held=new Map();
  function prices(){
    const quotes=Strategy.pricing(state().players,$('pressure').value,manual);
    for(const [id,price] of held)quotes.set(id,{price,estimate:0,premium:0,held:true});
    return quotes;
  }
  const decimal=n=>n==null?'':String(n/1e6).replace('.',',');
  function setBid(slug,bid){
    if(bid==null)manual.delete(slug);
    else if(Number.isSafeInteger(bid)&&bid>0)manual.set(slug,bid);
    for(const i of slots)if($('star'+i)?.value===slug)$('bid'+i).value=decimal(manual.get(slug));
  }
  const slots=[0,1,2];
  const presets={two:['michael-olise','fabian-rieder'],three:['aleix-garcia','fabian-rieder','willi-orban'],free:[]};
  const panels={newsTab:'bundesligaNews',teamsTab:'teams',playersTab:'scout',planTab:'plan',tradeTab:'trades',clubTab:'clubSquad',dealsTab:'clubMarket'};
  const byId=id=>state().players.find(p=>p.slug===id);
  const euro=n=>number(n,0)+' €';
  const position=p=>`<span class="pos">${positions[p.pos]}</span> ${safe(p.club)}`;
  const name=(p,detail)=>`<span class="identity"><span class="face">${portrait(p)}${crest(p.club)}</span><span class="identityText"><strong>${safe(p.name)}</strong><small>${detail}</small></span></span>`;
  let proposal=null,profileState=null,openingProfile=false,pendingPlanParams=null;
  const clubs=createClubView({$,state,safe,number,money,portrait,crest,positions,codes,show,reset,changeLeague});
  const storageKey=key=>{
    // The original first league predates league-specific planner keys.
    if(!window.communityEdition&&clubs.id()===window.LeagueData?.leagues[0]?.id)return key;
    return key+'.'+(clubs.id()||'offline');
  };
  const pitch=createPitch({$,state,selection,prices,setBid,applySelection,amount,number,money,portrait,crest,positions,pct,safe,codes,matchupFilter,storageKey,
    held,view:() => setMode('xi'),openProfile:p=>profile(p,'field')});
  const league=createLeague({$,state,byId,held,pitch,prices,selection,applySelection,syncSlots,amount,decimal,money,name,position,profile,storageKey});
  const modes={leagueMode:'league',fieldMode:'xi',optimizerMode:'optimizer'};
  let mode='league';
  function setMode(next){
    mode=next;
    for(const [id,panel] of Object.entries(modes)){
      $(panel).hidden=panel!==mode;
      $(id).setAttribute('aria-pressed',String(panel===mode));
    }
    if(mode==='league')league.show();
    else if(mode==='xi')pitch.show();
    else renderPlan();
  }
  for(const [id,panel] of Object.entries(modes))$(id).onclick=()=>{setMode(panel);clubs.syncLocation()};
  $('optimizer').addEventListener('change',league.save);
  function show(id){
    clubs.view(id);
    for(const [tab,panel] of Object.entries(panels)){
      $(tab).setAttribute('aria-pressed',String(tab===id));
      $(panel).hidden=tab!==id;
    }
    if(id==='planTab'){
      renderPlan();
      setMode(mode);
      if(pendingPlanParams){
        pitch.restoreNavigation(pendingPlanParams);
        pendingPlanParams=null;
        if(mode==='league'){
          $('keepSearch').oninput();
          $('bankSearch').oninput();
        }
      }
    }
    if(id==='teamsTab')teams.show();
    if(id==='newsTab')news.show();
    if(id==='tradeTab')renderMarket();
  }
  for(const id of Object.keys(panels))$(id).onclick=()=>{profileState=null;show(id);clubs.syncLocation();window.scrollTo(0,0)};

  function chooseExample(){
    const preset=presets[$('example').value];
    exclude.clear();
    const sorted=state().players.slice().sort((a,b)=>(b.weighted??-Infinity)-(a.weighted??-Infinity)||a.name.localeCompare(b.name,'de'));
    const options=sorted.map(p=>`<option value="${p.slug}" title="${money(p.price)}, ${number(p.weighted,0)} xPts">${safe(p.name)}</option>`).join('');
    $('core').innerHTML=slots.map(i=>`<div class="starLine">
      <select aria-label="Fixplatz ${i+1}" id="star${i}" data-slot="${i}"><option value="">${i===2?'Dritter Star (optional)':'Spieler wählen'}</option>${options}</select>
      <input id="bid${i}" inputmode="decimal" aria-label="Gebot ${i+1} in Millionen Euro"><small class="bidNote" id="bidNote${i}"></small></div>`).join('');
    for(const i of slots)$('star'+i).value=byId(preset[i])?preset[i]:'';
    syncSlots();
  }
  function syncSlots(){
    const ids=slots.map(i=>$('star'+i).value);
    for(const i of slots){
      const select=$('star'+i),bid=$('bid'+i),p=byId(ids[i]);
      for(const option of select.options)option.disabled=!!option.value&&ids.some((v,j)=>i!==j&&v===option.value);
      bid.disabled=!p||held.has(p.slug);
      bid.value=p?decimal(held.get(p.slug)??manual.get(p.slug)):'';
      bid.title=p?'Marktwert '+euro(p.price):'';
      if(p)exclude.delete(p.slug);
    }
    renderPlan();
  }
  function amount(id){
    const value=$(id).value.trim();
    if(!/^\d{1,5}([.,]\d{0,6})?$/.test(value))return NaN;
    return Math.round(Number(value.replace(',','.'))*1e6);
  }
  function renderPlan(){
    proposal=null;
    const {players,first,mode,original}=state();
    const rounds=first>34?34:state().rounds;
    const flex=$('depth').value==='flex';
    const budget=amount('capital'),reserve=amount('reserve');
    const stars=[],bids=[],quotes=prices();
    for(const i of slots){
      const p=byId($('star'+i).value);
      const field=$('bid'+i),note=$('bidNote'+i);
      note.hidden=!p;
      if(!p){field.placeholder='–';continue}
      const q=quotes.get(p.slug);
      const price=q.held?q.price:field.value.trim()?amount('bid'+i):q.price;
      const extra=price-p.price;
      field.placeholder=number((p.price+q.estimate)/1e6,2);
      note.innerHTML=`Markt ${money(p.price)} <b class="${extra>0?'warn':'positive'}">${extra>0?'+':''}${money(extra)}</b>, ${field.value.trim()?'Eigenes Gebot':q.estimate?'Schätzung':'Marktwert'}`;
      if(q.held)note.textContent='Startkader, bereits bezahlt';
      stars.push(p);
      bids.push(price);
    }
    const weights=Forecast.weights[mode].slice(0,Math.max(0,35-first));
    const period=rounds===34?'Saisonende':'ST '+first+'–'+Math.min(34,first+4);
    const weighting=mode==='equal'?'Gleich gewichtet':mode==='next'?'Nur nächster ST':weights.join('/');
    $('planPeriod').textContent=['Saison bis ST '+state().rounds,period,original?'':'Eigene CSV'].filter(Boolean).join(', ');
    $('planPeriod').title=[rounds===34?'':weighting,original?'Markt '+Daily.marketDate:''].filter(Boolean).join(', ');
    $('undo').hidden=!exclude.size;
    $('undo').textContent='Ausgeschlossene zurückholen ('+exclude.size+')';
    $('threshold').textContent=flex?'Ab 180 Min., 35 % Startchance, 30 erw. Min.':'Ab 450 Min., 60 % Startchance, 50 erw. Min.';
    const stop=msg=>{$('eleven').innerHTML=`<p class="planMessage warn">${msg}</p>`};
    $('balance').replaceChildren();
    if(!(budget>0)||!(reserve>=0)||bids.some(v=>!(v>0)))return stop('Beträge in Mio. € eingeben, z. B. 12,5.');
    if(rounds===34)return stop('Die Saison ist beendet. Es gibt keine weiteren Spieltage.');
    if(stars.some(p=>p.stalePrice))return stop('Für einen Fixplatz fehlt der aktuelle Preis. Wähle einen anderen Spieler.');
    if(stars.some(p=>!Number.isFinite(p.weighted)))return stop('Für einen Fixplatz fehlen die xPts. Wähle einen Spieler mit Prognose.');
    const secured=pitch.secured();
    const plan=Strategy.plan(players,stars,{budget,reserve,bids,flex,exclude,prices:quotes,secured});
    const {cost,remaining,perSlot,minimum,best}=plan;
    const committed=budget-reserve-remaining;
    $('balance').innerHTML=committed>cost?`<div><small>Fixplätze</small><b>${money(cost)}</b></div>
      <div><small>Sonst gebunden</small><b>${money(committed-cost)}</b></div>
      <div><small>Verfügbar</small><b class="${remaining<0?'negative':'accent'}">${money(remaining)}</b></div>`:
      `<div><small>Fixplätze</small><b>${money(cost)}</b></div>
      <div><small>Für ${11-stars.length} Plätze</small><b class="${remaining<0?'negative':'accent'}">${money(remaining)}</b></div>
      <div><small>Ø pro Platz</small><b>${money(perSlot)}</b></div>`;
    if(minimum==null)return stop('Keine passende Formation. Ändere die Fixplätze oder die Anforderungen an die übrigen Spieler.');
    if(!best&&minimum<=remaining)return stop('Keine passende Elf mit maximal 18 Spielern. Prüfe deine Bank und die Fixplätze.');
    if(!best)return stop(`Für elf Spieler fehlen ${euro(minimum-remaining)}. Senke die Gebote oder wähle günstigere Spieler.`);
    proposal=best;
    const order=Object.keys(positions);
    const extra=best.players.concat(best.bench).reduce((sum,p)=>sum+quotes.get(p.slug).premium,0);
    const lineup=best.players.slice().sort((a,b)=>order.indexOf(a.pos)-order.indexOf(b.pos)||b.weighted-a.weighted);
    $('eleven').innerHTML=`<div class="pair resultTitle"><h3>Deine Elf im ${best.formation}</h3><span><b>${number(best.xp,1)}</b> xPts / ST</span></div>
      <div class="pair spend"><span>${euro(best.cost)} gesamt${best.bench.length?' inkl. Bank ('+best.bench.length+')':''}</span><span>${euro(budget-reserve-best.cost)} übrig</span></div>
      <button id="xiTake">Elf aufs Spielfeld übernehmen</button>
      <small class="totalPremium">Gegenüber Marktwert <b class="${extra>0?'warn':'positive'}">${extra>0?'+':''}${euro(extra)}</b></small>
      <div class="pickHeading pickCells"><span>Spieler</span><span>Gebot in M</span><span>Start</span><span title="Anteil der Einsätze mit mindestens 50 Punkten">50+</span><span>xPts</span><span>Pro Mio.</span></div>
      ${lineup.map(p=>{
        const i=stars.indexOf(p),price=bids[i]??quotes.get(p.slug).price;
        const signal=p.report.signal;
        const status=p.games[0]?.out?'Ausfall':signal.status==='Verletzung'?'Verletzt':signal.status==='Aufbautraining'?'Aufbau':signal.flag?'Fraglich':'';
        const tag=held.has(p.slug)?'<span class="accent">Startkader</span>':i>=0?'<span class="accent">Fix</span>':'';
        return `<div class="pickRow"><button class="pickCells" data-player="${p.slug}">${name(p,position(p)+' '+tag+(status?` <span class="warn">${status}</span>`:''))}
          <span title="Marktwert ${euro(p.price)}, Gebot ${euro(price)}">${number(price/1e6,2)}${price!==p.price?`<small class="bidDelta">${price>p.price?'+':''}${number((price-p.price)/1e6,2)}</small>`:''}</span><span>${pct(p.start)}</span><span>${pct(p.rates[1])}</span><b>${number(p.weighted,0)}</b><b class="${p.weighted>0?'positive':''}">${number(p.weighted*1e6/price)}</b></button>
          ${i<0?`<button class="exclude" data-exclude="${p.slug}" aria-label="${safe(p.name)} ersetzen"><i class="ico ico-x" aria-hidden="true"></i></button>`:''}</div>`;
      }).join('')}
      <small class="planFoot">Startchance an ST ${first}, 50+ = Einsätze mit mindestens 50 Punkten, xPts pro Spieltag</small>`;
  }
  const tradingPage=20;
  let tradingLimit=tradingPage;
  function renderMarket(){
    const {players,original}=state();
    const filter=$('tradeFilter').value,sort=$('tradeSort').value,limit=Number($('tradeLimit').value)*1e6;
    const rows=players.filter(p=>(!limit||p.price<=limit)&&(filter==='watch'?watch.has(p.slug):Strategy.trade(p,filter)));
    const score=p=>sort==='price'?-p.price:p[sort]??-Infinity;
    rows.sort((a,b)=>score(b)-score(a)||(b.mean??-Infinity)-(a.mean??-Infinity)||a.name.localeCompare(b.name,'de'));
    $('marketDate').textContent=original&&Daily.marketDate===Daily.medicalDate?'Stand '+Daily.marketDate:
      (original?'Markt '+Daily.marketDate:'CSV')+', Personal '+Daily.medicalDate;
    $('tradeNote').textContent={rehab:'Einsatz noch offen',injured:'Meldungen im Profil',watch:'Bis zum Neuladen oder CSV-Wechsel'}[filter]||'';
    $('watchCount').textContent=rows.length+' Treffer'+(watch.size?', '+watch.size+' gemerkt':'');
    $('market').classList.toggle('compareTrade',sort==='mean'||sort==='adjusted');
    $('market').innerHTML=`<div class="marketCells pickHeading"><span>Spieler</span><span>Mio. €</span><span>Tag €</span><span>7 Tage €</span><span>Ø Pkt.</span><span>Ø xPts</span></div>`+
      (rows.map((p,index)=>{
        const s=p.report.signal;
        const status=s.status||s.flag;
        const note=s.note||(!['rehab','injured'].includes(filter)?status:'');
        const tag=note?`<span class="warn">${safe(note)}</span>`:'';
        const rate=p.dayRate==null?null:Math.round(p.dayRate*1000)/10;
        return `<div class="pickRow" ${index>=tradingLimit?'hidden':''}><button class="marketCells" data-player="${p.slug}">${name(p,position(p)+', '+countLabel(p.apps,'Einsatz','Einsätze')+' '+tag)}
          <span>${number(p.price/1e6,2)}<small class="mobileStat">Ø ${number(p.mean)}</small></span>
          <span class="${p.change===0?'flat':''}">${difference(p.change)}${rate?'<small>'+difference(rate)+' %</small>':''}</span>
          <span class="${p.week===0?'flat':''}">${difference(p.week)}</span>
          <span>${number(p.mean)}</span><span>${number(p.adjusted)}</span></button>
          <button class="watch" data-watch="${p.slug}" aria-label="${safe(p.name)} merken" aria-pressed="${watch.has(p.slug)}"><i class="ico ico-star" aria-hidden="true"></i></button></div>`;
      }).join('')||'<p class="planMessage">Keine passenden Spieler.</p>');
    $('tradeMore').hidden=rows.length<=tradingLimit;
  }
  $('tradeMore').onclick=()=>{
    const first=tradingLimit;
    tradingLimit+=tradingPage;
    renderMarket();
    clubs.syncLocation(true);
    $('market').querySelectorAll('[data-player]')[first]?.focus();
  };
  $('example').onchange=chooseExample;
  $('core').onchange=e=>{
    if(!e.target.matches('select'))return;
    $('bid'+e.target.dataset.slot).value='';
    $('example').value='free';
    syncSlots();
  };
  $('plan').oninput=e=>{
    if(!e.target.matches('#capital,#reserve,#core input'))return;
    if(e.target.id.startsWith('bid')){
      const id=$('star'+e.target.id.slice(3)).value, price=amount(e.target.id);
      if(!e.target.value.trim())manual.delete(id);
      else if(price>0)manual.set(id,price);
    }
    renderPlan();
  };
  $('pressure').onchange=renderPlan;
  $('depth').onchange=renderPlan;
  $('undo').onclick=()=>{exclude.clear();renderPlan()};
  for(const id of ['tradeFilter','tradeSort','tradeLimit'])$(id).onchange=()=>{tradingLimit=tradingPage;renderMarket()};
  function profile(p,origin,returnHash){
    if(returnHash===undefined){clubs.syncLocation();returnHash=location.hash}
    const localRoute=/^#(kader|transfers|teams|news|spieler|planer|trading)\/([^/?#]+)(?:\/(?:buy|bids|sell|league|xi|optimizer))?(?:\?[^#]*)?$/.exec(returnHash);
    const publicRoute=localRoute?.[2]==='lokal'&&!clubs.id();
    if(!publicRoute&&(!localRoute||!window.LeagueData?.leagues.some(row=>row.id===localRoute[2])))returnHash='#spieler/'+(clubs.id()||'lokal');
    const market=origin==='market',field=origin==='field';
    const scroll=window.scrollY;
    openingProfile=true;
    show('playersTab');
    openPlayer(p);
    openingProfile=false;
    profileState={slug:p.slug,origin,returnHash};
    clubs.syncLocation(origin==='lineup'&&!!history.state?.drawerFrom);
    const back=$('profile').querySelector('.back');
    back.id='backToSelection';
    back.className='origin';
    back.innerHTML='<i class="ico ico-back" aria-hidden="true"></i>'+(origin==='lineup'?'Aufstellung':market?'Trading':origin==='club'?'Kader':'Kaderplan');
    back.setAttribute('aria-label',origin==='lineup'?'Zurück zur Aufstellung':market?'Zurück zum Trading':origin==='club'?'Zurück zum Kader':'Zurück zum Kaderplan');
    back.onclick=()=>{
      if(history.state?.profileFrom===returnHash){history.back();return}
      history.replaceState(null,'',returnHash);
      window.dispatchEvent(new PopStateEvent('popstate'));
      if(origin==='lineup')$('lineupPanel').querySelector('[data-player="'+p.slug+'"]')?.focus({preventScroll:true});
      else if(field)pitch.focus();
      else if(origin==='league')$('league').querySelector('[data-profile="'+p.slug+'"]')?.focus({preventScroll:true});
      else (market?$('market'):$('eleven')).querySelector('[data-player="'+p.slug+'"]')?.focus({preventScroll:true});
      window.scrollTo(0,scroll);
    };
  }
  function action(e){
    const b=e.target.closest('button');
    if(!b)return;
    const {player,exclude:skip,watch:id}=b.dataset;
    if(b.id==='xiTake'&&proposal){pitch.take(proposal);return}
    if(player)profile(byId(player),b.closest('#market')?'market':'plan');
    if(skip){exclude.add(skip);renderPlan();$('undo').focus({preventScroll:true})}
    if(id){
      if(watch.has(id))watch.delete(id);else watch.add(id);
      renderMarket();
      ($('market').querySelector('[data-watch="'+id+'"]')||$('tradeFilter')).focus({preventScroll:true});
    }
  }
  $('eleven').onclick=$('market').onclick=action;
  function reset(){
    pitch.reset();
    manual.clear();
    $('pressure').value='normal';
    watch.clear();
    exclude.clear();
    $('example').value='free';
    $('capital').value='150';
    $('reserve').value='0';
    $('depth').value='regular';
    $('tradeFilter').value='rehab';
    $('tradeLimit').value='';
    $('tradeSort').value='dayRate';
    $('core').replaceChildren();
    mode='league';
    league.reset();
    show('playersTab');
  }
  function selection(){
    if(!$('core').childElementCount)chooseExample();
    const stars=slots.map(i=>({slug:$('star'+i).value,bid:$('bid'+i).value.trim()?amount('bid'+i):null})).filter(s=>s.slug);
    return {stars,pressure:$('pressure').value,manual:Object.fromEntries(manual),budget:amount('capital'),reserve:amount('reserve'),flex:$('depth').value==='flex',exclude:new Set(exclude)};
  }
  function applySelection(config){
    $('pressure').value=['normal','hot','market'].includes(config.pressure)?config.pressure:'normal';
    manual.clear();
    for(const [id,bid] of Object.entries(config.manual||{})){
      if(byId(id)&&Number.isSafeInteger(bid)&&bid>0)manual.set(id,bid);
    }
    for(const s of config.stars)if(!held.has(s.slug)&&Number.isSafeInteger(s.bid)&&s.bid>0)manual.set(s.slug,s.bid);
    $('capital').value=String(config.budget/1e6).replace('.',',');
    $('reserve').value=String(config.reserve/1e6).replace('.',',');
    $('example').value='free';
    if(!$('core').childElementCount)chooseExample();
    for(const i of slots){
      $('star'+i).value=config.stars[i]?.slug||'';
    }
    $('depth').value=config.flex?'flex':'regular';
    syncSlots();
  }
  const routeFields={tradeTab:['tradeFilter','tradeSort','tradeLimit'],planTab:['capital','reserve','depth','pressure','example','star0','star1','star2','bid0','bid1','bid2','keepSearch','bankSearch']};
  const defaults={capital:'150',reserve:'0',depth:'regular',pressure:'normal',example:'free',tradeFilter:'rehab',tradeSort:'dayRate',tradeLimit:''};
  function readNavigation(tab){
    if(tab==='teamsTab')return teams.read();
    if(tab==='newsTab')return news.read();
    const params=tab==='playersTab'?navigation.read():new URLSearchParams();
    for(const id of routeFields[tab]||[])if($(id)?.value!==undefined&&$(id).value!==(defaults[id]??''))params.set(id,$(id).value);
    if(tab==='planTab'){
      params.set('ansicht',mode);
      if(manual.size)params.set('gebote',JSON.stringify(Object.fromEntries(manual)));
      if(exclude.size)params.set('ausgeschlossen',[...exclude].join(','));
      pitch.readNavigation(params);
    }
    if(tab==='playersTab'&&profileState){
      params.set('spielerprofil',profileState.slug);
      params.set('herkunft',profileState.origin);
      params.set('zurueck',profileState.returnHash);
    }
    if(tab==='tradeTab'&&tradingLimit>tradingPage)params.set('anzahl',tradingLimit);
    return params;
  }
  clubs.configure({
    read:readNavigation,
    subroute:tab=>tab==='planTab'?mode:null,
    leagueParams(params){
      for(const id of ['capital','reserve','depth','pressure','example','star0','star1','star2','bid0','bid1','bid2','platz','gebote','ausgeschlossen','spielerprofil','herkunft','zurueck','auswahl'])params.delete(id);
      return params;
    },
    restore(tab,params=new URLSearchParams(),sub,changedLeague=false){
      profileState=null;
      if(tab==='teamsTab')teams.restore(params);
      if(tab==='newsTab')news.restore(params);
      if(tab==='playersTab')navigation.restore(params);
      if(tab==='tradeTab')tradingLimit=Math.max(tradingPage,Math.min(1000,parseInt(params.get('anzahl'),10)||0));
      if(tab==='planTab'&&!$('core').childElementCount)chooseExample();
      for(const id of routeFields[tab]||[]){
        const field=$(id),value=params.get(id)??(changedLeague?field?.value:defaults[id]??'');
        if(field&&(!(field instanceof HTMLSelectElement)||[...field.options].some(option=>option.value===value)))field.value=value;
      }
      if(tab==='planTab'){
        mode=Object.values(modes).includes(sub)?sub:params.get('ansicht')||'league';
        if(!Object.values(modes).includes(mode))mode='league';
        if(!changedLeague)manual.clear();
        try{
          for(const [slug,bid] of Object.entries(JSON.parse(params.get('gebote')||'{}'))){
            if(byId(slug)&&Number.isSafeInteger(bid)&&bid>0)manual.set(slug,bid);
          }
        }catch{}
        exclude.clear();
        for(const slug of (params.get('ausgeschlossen')||'').split(','))if(byId(slug))exclude.add(slug);
        for(const i of slots){const bid=amount('bid'+i);if($('star'+i).value&&bid>0)manual.set($('star'+i).value,bid)}
        pendingPlanParams=params;
      }
    },
    afterRestore(params){
      const p=byId(params.get('spielerprofil'));
      if(p)profile(p,params.get('herkunft')||'plan',params.get('zurueck')||'#spieler/'+clubs.id());
      navigation.afterRestore?.(params);
    }
  });
  for(const id of ['scout','trades','plan']){
    for(const event of ['input','change'])$(id).addEventListener(event,e=>{
      if(!openingProfile&&e.target.matches('input,select')){profileState=null;clubs.syncLocation()}
    });
  }
  $('scout').addEventListener('click',e=>{
    if(!openingProfile&&e.target.closest('#filters,#clear,#review,#matchups,#list button')){profileState=null;clubs.syncLocation()}
  });
  $('plan').addEventListener('click',e=>{
    if(e.target.closest('#xiPitch button,#xiBench button,#xiToggleFilters,#xiActive,#xiResetMarket,#xiMarketSort'))clubs.syncLocation();
  });
  function navigate(tab,params){
    if(tab==='newsTab')news.restore(params);
    profileState=null;
    if(tab==='teamsTab')teams.restore(params);
    if(tab==='playersTab')navigation.restore(params);
    show(tab);
    clubs.syncLocation();
    window.scrollTo(0,0);
  }
  return {reset,show,navigate,start:clubs.start,favorite:league.favorite,profile,syncLocation:clubs.syncLocation};
}
