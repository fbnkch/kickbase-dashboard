'use strict';
function createPitch({$,state,selection,prices,setBid,applySelection,amount,number,money,portrait,crest,positions,pct,safe,codes,matchupFilter,view,openProfile,held,storageKey}){
  const key='kadercheck.pitch.26-27.v1';
  const formation=$('xiFormation'), search=$('xiSearch'), panel=$('xiPicker');
  const minMarket=$('xiMinMarket'), maxMarket=$('xiMaxMarket'), sort=$('xiSort');
  const matchups=matchupFilter('xiMatchups',candidates);
  const dialog=$('xiDialog'), history=[];
  const compact=n=>number(n/1e6,2)+' M';
  const surname=p=>safe(p.name.split(' ').slice(1).join(' ')||p.name);
  const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  const mobile=()=>matchMedia('(max-width: 840px)').matches;
  const byId=id=>state().players.find(p=>p.slug===id);
  let lineup=null, active=0, quotes, available, config;
  const starting=()=>lineup.slots.map(s=>s.player).filter(Boolean);
  const price=p=>p?quotes.get(p.slug).price:0;
  const firstFree=()=>{
    const index=lineup.slots.findIndex(s=>s.pos==='Sturm'&&!s.player);
    return index>=0?index:Math.max(0,lineup.slots.findIndex(s=>!s.player));
  };
  const snapshot=()=>({formation:lineup.formation,slots:lineup.slots.map(s=>s.player?.slug??null),
    bench:lineup.bench.map(p=>p.slug),active});
  function restore(saved){
    const data=Strategy.arrange(saved.formation,[]);
    const seen=new Set();
    if(saved.slots.length!==11)throw Error('Ungültige Elf');
    for(const [i,id] of saved.slots.entries()){
      const p=byId(id);
      if(!p||data.slots[i].pos!==p.pos||seen.has(id))continue;
      data.slots[i].player=p;
      seen.add(id);
    }
    for(const id of [...held.keys(),...saved.bench]){
      const p=byId(id);
      if(p&&!seen.has(id)&&seen.size<Strategy.squadLimit){data.bench.push(p);seen.add(id)}
    }
    formation.value=saved.formation;
    lineup=data;
    active=Number.isInteger(saved.active)&&data.slots[saved.active]?saved.active:firstFree();
  }
  function remember(){
    if(!state().original)return;
    try{localStorage.setItem(storageKey(key),JSON.stringify(snapshot()))}
    catch{$('xiStatus').textContent='Der Browser kann diese Elf nur für die Sitzung behalten.'}
  }
  function checkpoint(){
    history.push(snapshot());
    if(history.length>30)history.shift();
  }
  function reset(){
    lineup=null;
    history.length=0;
    formation.innerHTML=Strategy.formations.map(f=>`<option>${f}</option>`).join('');
    formation.value='4-3-3';
    search.value='';
    clearMarket();
    matchups.clear();
    toggleFilters(false);
    sort.value='xp';
    $('xiAffordable').checked=false;
    $('xiStatus').textContent='';
  }
  function initialize(){
    if(lineup)return;
    config=selection();
    if(!lineup&&state().original){
      try{
        const saved=JSON.parse(localStorage.getItem(storageKey(key)));
        if(saved)restore(saved);
      }catch{$('xiStatus').textContent='Gespeicherte Formation nicht lesbar.'}
    }
    if(!lineup){
      const fixed=config.stars.map(s=>byId(s.slug)).filter(Boolean);
      lineup=Strategy.arrange(formation.value,fixed,[...held.keys()].map(byId));
      active=firstFree();
    }
  }
  function roster(){
    initialize();
    return {team:starting(),bench:lineup.bench};
  }
  function secured(){
    if(!lineup)return [...held.keys()].map(byId);
    return lineup.bench.concat(starting().filter(p=>held.has(p.slug)));
  }
  function editRoster(p,action){
    initialize();
    history.length=0;
    for(const slot of lineup.slots)if(slot.player===p)slot.player=null;
    lineup.bench=lineup.bench.filter(x=>x!==p);
    const slot=lineup.slots.find(s=>!s.player&&s.pos===p.pos);
    if(action==='keep'&&slot)slot.player=p;
    else if(action!=='remove')lineup.bench.push(p);
    active=firstFree();
    $('xiStatus').textContent='';
    remember();
  }
  function show(){
    initialize();
    render();
  }
  function focus(){
    $('xiPitch').querySelector('[data-slot="'+active+'"]')?.focus({preventScroll:true});
  }
  function backToPitch(){
    focus();
    if(mobile())$('xi').scrollIntoView({block:'start'});
  }
  function change(note=''){
    search.value='';
    $('xiStatus').textContent=note;
    render();
    remember();
    backToPitch();
  }
  function take(best){
    if(!lineup)show();
    checkpoint();
    formation.value=best.formation;
    lineup=Strategy.arrange(best.formation,best.players,best.bench);
    active=0;
    view(true);
    change('Vorschlag übernommen. Mit „Zurück“ holst du die vorige Elf wieder.');
    $('xi').scrollIntoView({block:'start'});
  }
  function render(){
    lineup.formation=formation.value;
    quotes=prices();
    config=selection();
    const team=starting(), open=11-team.length;
    const all=team.concat(lineup.bench);
    const cost=all.reduce((total,p)=>total+price(p),0);
    const extra=all.reduce((total,p)=>total+quotes.get(p.slug).premium,0);
    const xp=team.every(p=>Number.isFinite(p.weighted))?team.reduce((total,p)=>total+p.weighted,0):null;
    const valid=config.budget>0&&config.reserve>=0;
    available=valid?config.budget-config.reserve-cost:NaN;
    $('xiBudget').innerHTML=`<div class="xiTotals">
      <div><small>${available<0?'Über Budget':'Verfügbar'}</small><b id="xiFree" data-euros="${available}" class="${available<0?'negative':'positive'}">${valid?money(Math.abs(available)):'–'}</b></div>
      <div><small>Pro Platz</small><b>${valid&&open&&available>=0?money(available/open):'–'}</b></div>
      <div><small>xPts / ST</small><b>${team.length?number(xp,1):'–'}</b></div></div>
      <div class="xiMeter"><i style="width:${valid?Math.min(100,100*cost/config.budget):0}%;background:${available<0?'var(--red)':'var(--green)'}"></i></div>
      <div class="pair xiCosts"><small>${money(cost)} von ${money(config.budget)} €</small>
      <small>${config.reserve?'Reserve '+money(config.reserve)+', ':''}Overpay ${extra>0?'+':''}${money(extra)}</small></div>
      ${valid?'':'<p class="warn">Bitte Budget und Reserve prüfen.</p>'}`;
    $('xiCount').textContent=team.length+' / 11';
    $('xiUndo').disabled=!history.length;
    $('xiClear').disabled=!team.length;
    $('xiFill').disabled=!open||!valid||state().first>34;
    draw();
    picker();
  }
  function draw(){
    const lines=Object.keys(positions).reverse().map(pos=>{
      const cells=lineup.slots.flatMap(({pos:role,player:p},i)=>{
        if(role!==pos)return [];
        const label=p?p.name+' wechseln':pos+' besetzen';
        const content=p?`<span class="xiFace">${portrait(p)}${crest(p.club)}</span>
          <strong>${surname(p)}</strong><small>${compact(price(p))}</small>`:
          `<span class="xiPlus"><i class="ico ico-plus" aria-hidden="true"></i></span><strong>${positions[pos]}</strong>`;
        return [`<button data-slot="${i}" data-pos="${pos}" ${p?`data-slug="${p.slug}"`:''} aria-pressed="${i===active}"
          aria-label="${safe(label)}" title="${safe(label)}">${content}</button>`];
      });
      return `<div class="xiLine" style="--places:${cells.length}">${cells.join('')}</div>`;
    });
    $('xiPitch').innerHTML=lines.join('');
    $('xiBench').hidden=!lineup.bench.length;
    $('xiBench').innerHTML='<small>Kader '+(starting().length+lineup.bench.length)+'/18, Bank '+money(lineup.bench.reduce((sum,p)=>sum+price(p),0))+'</small>'+lineup.bench.map(p=>
      `<button data-bench="${p.slug}" title="Zum Einwechseln auswählen">${positions[p.pos]}, ${surname(p)}</button>`).join('');
  }
  function season(p){
    const total=number(p.expected,Number.isInteger(p.expected)?0:1);
    return `<span class="xiSeason" title="ST 1–${state().rounds}, ${p.apps} Einsätze, ${total} Saison-xPts">
      <span>Ø Pkt. <strong>${number(p.mean)}</strong></span><span>Ø xPts <strong>${number(p.adjusted)}</strong></span></span>`;
  }
  function opponents(p){
    return p.games.map(g=>{
      const label=`ST ${g.round}, ${g.home?'Heim gegen':'Auswärts bei'} ${g.opponent}, Schwierigkeit ${g.fdr}/5`;
      return `<span class="f${g.fdr}${matchups.highlight(g)?' chosenGame':''}" title="${label}">${codes[g.opponent]} <b>${g.fdr}</b></span>`;
    }).join('');
  }
  function picker(){
    const {pos,player:p}=lineup.slots[active];
    const current=p?`<div class="xiCurrent">
      <button id="xiProfile" title="Profil öffnen">${portrait(p)}<span>${safe(p.name)} <i class="ico ico-out" aria-hidden="true"></i><small>${compact(price(p))}, ${number(p.weighted,0)} xPts / ST</small>${season(p)}</span></button>
      <button id="xiOffer" ${held.has(p.slug)?'hidden':''}>Gebot</button>
      <button id="xiRemove">${held.has(p.slug)?'Auf die Bank':'Entfernen'}</button></div>`:'';
    $('xiSelected').innerHTML=`<div class="pair"><h3>${pos} ${p?'wechseln':'besetzen'}</h3>
      <small>${p&&held.has(p.slug)?'Startkader':p&&Number.isFinite(available)?'Frei nach Wechsel '+compact(available+price(p)):''}</small></div>${current}`;
    if(p){
      $('xiProfile').onclick=()=>openProfile(p);
      $('xiOffer').onclick=()=>{
        const quote=quotes.get(p.slug);
        $('xiBidTitle').textContent=p.name;
        $('xiBidHint').textContent='Marktwert '+money(p.price)+', Schätzung '+money(p.price+quote.estimate);
        $('xiBid').value=quote.own?String(quote.price/1e6).replace('.',','):'';
        $('xiBid').placeholder=number((p.price+quote.estimate)/1e6,2);
        $('xiBidError').textContent='';
        $('xiBidDialog').showModal();
        $('xiBid').select();
      };
      $('xiRemove').onclick=()=>{
        checkpoint();
        lineup.slots[active].player=null;
        if(held.has(p.slug))lineup.bench.push(p);
        change(p.name+(held.has(p.slug)?' sitzt jetzt auf der Bank.':' entfernt.'));
      };
    }
    candidates();
  }
  function clearMarket(){
    minMarket.value=maxMarket.value='';
    $('xiResetMarket').disabled=true;
  }
  function toggleFilters(open){
    $('xiFilterPanel').hidden=!open;
    $('xiToggleFilters').setAttribute('aria-expanded',String(open));
    $('xiActive').hidden=open||!$('xiActive').textContent;
  }
  function filterSummary(error){
    const min=minMarket.value.trim(),max=maxMarket.value.trim();
    const range=min&&max?min+'–'+max:min?'ab '+min:max?'bis '+max:'';
    const summary=[error||(range&&range+' Mio. €'),matchups.summary()].filter(Boolean).join(', ');
    const active=$('xiActive');
    active.textContent=summary?summary+' zurücksetzen':'';
    active.hidden=!$('xiFilterPanel').hidden||!summary;
    active.setAttribute('aria-label',summary+', Filter löschen');
  }
  function candidates(){
    matchups.sync();
    const {pos,player:current}=lineup.slots[active];
    const selected=new Set(starting().map(p=>p.slug));
    const canReplace=current&&!held.has(current.slug);
    const full=selected.size+lineup.bench.length>=Strategy.squadLimit&&!canReplace;
    const query=normalize(search.value),max=available+(canReplace?price(current):0);
    const low=minMarket.value.trim()?amount(minMarket.id):0;
    const high=maxMarket.value.trim()?amount(maxMarket.id):Infinity;
    $('xiResetMarket').disabled=!minMarket.value&&!maxMarket.value;
    const error=Number.isNaN(low)||Number.isNaN(high)?'Gib den Marktwert in Mio. € ein, z. B. 6,5.':
      low>high?'Die Obergrenze liegt unter der Untergrenze.':'';
    filterSummary(error);
    const score=({
      xp:p=>p.weighted, value:p=>Strategy.efficiency(p,quotes), cheap:p=>-price(p),
      marketAsc:p=>-p.price, marketDesc:p=>p.price, start:p=>p.start,
      expected:p=>p.expected, adjusted:p=>p.adjusted, mean:p=>p.mean, rank:matchups.score
    })[sort.value];
    const rows=state().players.filter(p=>p.pos===pos&&!selected.has(p.slug)&&
      p.price>=low&&p.price<=high&&matchups.matches(p)&&
      (lineup.bench.includes(p)||(!full&&(!$('xiAffordable').checked||price(p)<=max)))&&normalize(p.name+' '+p.club).includes(query));
    rows.sort((a,b)=>(score(b)??-Infinity)-(score(a)??-Infinity)||a.name.localeCompare(b.name,'de'));
    const showValue=sort.value==='value', showTotal=sort.value==='expected';
    const asc=sort.value==='marketAsc', desc=sort.value==='marketDesc';
    panel.dataset.sort=sort.value;
    $('xiMarketSort').textContent=asc?'MW ↑':desc?'MW ↓':'MW ↕';
    $('xiMarketSort').setAttribute('aria-label',asc?'Marktwert absteigend sortieren':'Marktwert aufsteigend sortieren');
    $('xiMarketSort').classList.toggle('sorted',asc||desc);
    const forecastHeader=panel.querySelector('.xiHeader span:nth-child(3)');
    forecastHeader.textContent=showValue?'xP/M':showTotal?'Σ xPts':'xPts/ST';
    forecastHeader.title=showValue?'Prognose pro Million Gebot':showTotal?'Saison-xPts':'Gewichtete Prognose pro Spieltag';
    $('xiMatches').textContent=full?'Kader voll, nur Bank':rows.length+' Spieler';
    $('xiCandidates').innerHTML=rows.map(p=>{
      const status=p.stalePrice?'Alter Preis':p.games[0]?.out?'Ausfall':lineup.bench.includes(p)?'Bank':p.report?.signal?.status;
      const warning=!lineup.bench.includes(p)&&price(p)>max;
      const info=status?`<span class="warn">, ${safe(status)}</span>`:'';
      const schedule=p.games.map(g=>`ST ${g.round} ${g.opponent}, Schwierigkeit ${g.fdr}`).join(', ');
      return `<button class="xiEntry" data-add="${p.slug}" data-euros="${price(p)}" aria-label="${safe(p.name)} für ${money(price(p))} einsetzen${warning?', über Budget':''}, Marktwert ${money(p.price)}" aria-description="Saison ${number(p.expected)} xPts, Ø ${number(p.mean)} Punkte und Ø ${number(p.adjusted)} xPts pro Einsatz. Prognose ${number(p.weighted)} pro Spieltag. ${schedule}">
        <span class="xiPlayer">${portrait(p)}<span><b title="${safe(p.name)}">${p.name.includes(' ')?`<span>${safe(p.name.split(' ')[0])} </span>`:''}${surname(p)}</b><small>${crest(p.club)}${safe(p.club)}${info}</small></span></span>
        <span>${pct(p.start)}</span><b>${showValue?number(Strategy.efficiency(p,quotes),1):showTotal?number(p.expected,Number.isInteger(p.expected)?0:1):number(p.weighted,0)}</b>
        <span class="xiMarket">${compact(p.price)}</span>
        <span class="${warning?'negative':''}">${compact(price(p))}</span><i class="ico-plus" aria-hidden="true"></i>
        <span class="xiDetails">${season(p)}<span class="xiGames">${opponents(p)}</span></span></button>`;
    }).join('')||`<p class="roomEmpty" role="status">${error||'Kein Treffer. Prüfe Suche und Filter.'}</p>`;
    $('xiCandidates').scrollTop=0;
  }
  function select(index,query=''){
    active=index;
    search.value=query;
    $('xiStatus').textContent='';
    for(const b of $('xiPitch').querySelectorAll('button'))b.setAttribute('aria-pressed',String(+b.dataset.slot===index));
    picker();
    if(mobile())$('xiBudget').scrollIntoView({block:'start'});
    else search.focus({preventScroll:true});
  }
  $('xiPitch').onclick=e=>{
    const button=e.target.closest('button[data-slot]');
    if(button)select(+button.dataset.slot);
  };
  $('xiBench').onclick=e=>{
    const p=byId(e.target.closest('[data-bench]')?.dataset.bench);
    if(!p)return;
    const index=lineup.slots[active].pos===p.pos?active:lineup.slots.findIndex(s=>s.pos===p.pos&&!s.player);
    $('xiAffordable').checked=false;
    clearMarket();
    matchups.clear();
    select(index>=0?index:lineup.slots.findIndex(s=>s.pos===p.pos),p.name);
  };
  $('xiCandidates').onclick=e=>{
    const p=byId(e.target.closest('[data-add]')?.dataset.add);
    if(!p||p.pos!==lineup.slots[active].pos||starting().includes(p))return;
    const old=lineup.slots[active].player;
    const keepOld=old&&held.has(old.slug);
    if(!lineup.bench.includes(p)&&(!old||keepOld)&&starting().length+lineup.bench.length>=Strategy.squadLimit)return;
    checkpoint();
    if(lineup.bench.includes(p)){
      lineup.bench=lineup.bench.filter(x=>x!==p);
      if(old)lineup.bench.push(old);
    }else if(keepOld)lineup.bench.push(old);
    lineup.slots[active].player=p;
    change(old?p.name+' für '+old.name+'.':p.name+' aufgestellt.');
  };
  search.oninput=minMarket.oninput=maxMarket.oninput=candidates;
  $('xiToggleFilters').onclick=()=>toggleFilters($('xiFilterPanel').hidden);
  $('xiActive').onclick=()=>{
    clearMarket();
    matchups.clear();
    candidates();
    $('xiToggleFilters').focus();
  };
  sort.onchange=$('xiAffordable').onchange=candidates;
  $('xiResetMarket').onclick=()=>{clearMarket();candidates();minMarket.focus()};
  $('xiMarketSort').onclick=()=>{
    sort.value=sort.value==='marketAsc'?'marketDesc':'marketAsc';
    candidates();
  };
  formation.onchange=()=>{
    checkpoint();
    lineup=Strategy.arrange(formation.value,starting(),lineup.bench);
    active=firstFree();
    change(lineup.bench.length?'Überzählige Spieler stehen auf der Bank.':'');
  };
  $('xiUndo').onclick=()=>{if(history.length){restore(history.pop());change('Letzte Änderung zurückgenommen.')}};
  $('xiClear').onclick=()=>{
    checkpoint();
    const bench=secured();
    lineup=Strategy.arrange(formation.value,[]);
    lineup.bench=bench;
    active=firstFree();
    change('Elf geleert. „Zurück“ stellt sie wieder her.');
  };
  $('xiFill').onclick=()=>{
    const fixed=starting();
    const plan=Strategy.plan(state().players,fixed,{...config,prices:quotes,formation:formation.value,secured:secured()});
    if(!plan.best){
      $('xiStatus').textContent=plan.minimum!=null&&plan.minimum>plan.remaining?
        'Für diese Formation fehlen '+number(plan.minimum-plan.remaining,0)+' €.':
        'Keine passende Elf. Prüfe die Einsatzchancen oder wähle eine andere Formation.';
      return;
    }
    checkpoint();
    const additions=plan.best.players.filter(p=>!fixed.includes(p));
    for(const slot of lineup.slots)if(!slot.player)slot.player=additions.find(p=>p.pos===slot.pos&&!starting().includes(p));
    lineup.bench=lineup.bench.filter(p=>!starting().includes(p));
    change('Offene Plätze aufgefüllt.');
  };
  $('xiBidCancel').onclick=()=>$('xiBidDialog').close();
  $('xiBidDialog').querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const bid=$('xiBid').value.trim()?amount('xiBid'):null;
    if(bid!==null&&!(bid>0)){
      $('xiBidError').textContent='Gib einen positiven Betrag in Mio. € ein.';
      return;
    }
    setBid(lineup.slots[active].player.slug,bid);
    $('pressure').dispatchEvent(new Event('change',{bubbles:true}));
    $('xiBidDialog').close();
    change('Gebot für die Kaderplanung übernommen.');
  };
  $('xiSettings').onclick=()=>{
    $('xiCapital').value=String(config.budget/1e6).replace('.',',');
    $('xiReserve').value=String(config.reserve/1e6).replace('.',',');
    for(const [field,source] of [['xiPressure','pressure'],['xiDepth','depth']]){
      $(field).innerHTML=$(source).innerHTML;
      $(field).value=$(source).value;
    }
    $('xiError').textContent='';
    dialog.showModal();
  };
  $('xiCancel').onclick=()=>dialog.close();
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const budget=amount('xiCapital'),reserve=amount('xiReserve');
    if(!(budget>0)||!(reserve>=0)||reserve>budget){
      $('xiError').textContent='Prüfe Budget und Reserve.';
      return;
    }
    applySelection({...config,budget,reserve,pressure:$('xiPressure').value,flex:$('xiDepth').value==='flex'});
    $('pressure').dispatchEvent(new Event('change',{bubbles:true}));
    dialog.close();
    render();
  };
  function readNavigation(params){
    for(const [id,fallback] of Object.entries({xiSearch:'',xiMinMarket:'',xiMaxMarket:'',xiSort:'xp'})){
      if($(id).value!==fallback)params.set(id,$(id).value);
    }
    for(const selector of ['matchRound','matchFilter']){
      const value=$('xiMatchups').querySelector('.'+selector).value;
      if(value)params.set('xi'+selector,value);
    }
    if($('xiAffordable').checked)params.set('xiBudget','1');
    if(!$('xiFilterPanel').hidden)params.set('xiFilter','1');
    if(lineup)params.set('platz',active);
  }
  function restoreNavigation(params){
    initialize();
    const slot=Number(params.get('platz'));
    if(params.has('platz')&&Number.isInteger(slot)&&lineup.slots[slot])active=slot;
    render();
    for(const [id,fallback] of Object.entries({xiSearch:'',xiMinMarket:'',xiMaxMarket:'',xiSort:'xp'})){
      const field=$(id),value=params.get(id)??fallback;
      if(!(field instanceof HTMLSelectElement)||[...field.options].some(option=>option.value===value))field.value=value;
    }
    for(const selector of ['matchRound','matchFilter']){
      const field=$('xiMatchups').querySelector('.'+selector),value=params.get('xi'+selector)||'';
      field.value=[...field.options].some(option=>option.value===value)?value:'';
    }
    $('xiAffordable').checked=params.get('xiBudget')==='1';
    toggleFilters(params.get('xiFilter')==='1');
    candidates();
  }
  return {reset,show,take,focus,roster,editRoster,secured,readNavigation,restoreNavigation};
}
