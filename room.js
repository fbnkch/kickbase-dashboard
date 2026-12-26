'use strict';
function createRoom({$,state,planner,openPlayer,number,pct,safe,positions,portrait,crest,codes,normal}){
  const key='kadercheck.room.26-27.v1';
  const colors={FCB:'#ff4358',BVB:'#ffdb35',RBL:'#f2f1e9',B04:'#f3434f',VFB:'#eeeff2',M05:'#ff5964',KOE:'#f0f0ee',
    SVW:'#5dd49c',HSV:'#7ebaff',SCP:'#8bbfee',S04:'#76aaff',SCF:'#f2f2ef',FCA:'#f45653',BMG:'#b2e2bd',
    FCU:'#ff663f',SGE:'#f35357',SVE:'#e7e8e5',TSG:'#7aa9ff'};
  const color=p=>colors[codes[p.club]]||'#abe4c8';
  const cost=n=>Number.isFinite(n)?number(n/1e6,2)+' M':'–';
  const short=p=>p.name.trim().split(' ').slice(1).join(' ')||p.name;
  const surname=p=>safe(short(p));
  const last=p=>safe(p.name.trim().split(' ').at(-1));
  const get=id=>pool.get(id);
  const sum=rows=>rows.reduce((s,p)=>s+p.price,0);
  const act=($id,label,cls='')=>`<button id="${$id}" class="${cls}">${label}</button>`;
  const inspect=(p,html,cls='')=>`<button title="${safe(p.name)}" class="${cls}" data-inspect="${p.slug}" aria-label="Profil von ${safe(p.name)}">${html}</button>`;
  const face=p=>`<span class="roomFace">${portrait(p)}</span>`;
  const idCard=p=>`${face(p)}<span class="playerLabel"><strong>${surname(p)}</strong><small>${crest(p.club)}${safe(p.club)}</small></span>`;
  const euro=n=>'€ '+cost(n);
  const room=$('room'),dialog=$('roomDialog');
  let pool,queue,draft,config,role,sort,desc,queueOpen,boardOpen,preview,stars,wanted,locked,feature,plan,timer;
  let prices;
  const price=p=>Strategy.priceOf(p,prices);
  const spend=players=>players.reduce((total,p)=>total+price(p),0);
  const priceDelta=value=>(value>0?'+':'')+cost(value);
  const userPicks=()=>DraftEngine.roster(draft,0);
  const next=()=>draft?DraftEngine.turn(draft):null;
  const owner=()=>draft&&next()!=null?safe(draft.names[next()]):'';
  const label=()=>state().first>34?'Saisonende':`ST ${state().first}–${Math.min(34,state().first+4)}`;
  function message(text){
    clearTimeout(timer);
    $('roomMessage').textContent=text;
    $('roomMessage').hidden=false;
    timer=setTimeout(()=>$('roomMessage').hidden=true,3300);
  }
  function save(){
    if(!state().original||!config)return;
    try{localStorage.setItem(key,JSON.stringify({queue,draft,config:{...config,exclude:undefined}}))}
    catch{message('Speichern im Browser nicht möglich.')}
  }
  function reset(){
    pool=new Map(state().players.map(p=>[p.slug,p]));
    role='';sort='points';desc=true;queueOpen=boardOpen=false;
    queue=[];draft=null;feature=null;config=null;
    $('findPlayer').value=$('skillFilter').value=$('maxPrice').value='';
    $('sideFilter').innerHTML=$('club').innerHTML;
    $('roomOptions').hidden=true;
    $('roomFilter').setAttribute('aria-expanded','false');
    if(!state().original)return;
    try{
      const data=JSON.parse(localStorage.getItem(key));
      if(!data)return;
      const c=data.config;
      if(c&&Number.isSafeInteger(c.budget)&&c.budget>0&&Number.isSafeInteger(c.reserve)&&c.reserve>=0&&
        Array.isArray(c.stars)&&c.stars.length<=3&&c.stars.every(s=>get(s.slug)&&(s.bid==null||Number.isSafeInteger(s.bid)))){
        planner.applySelection(c);
      }
      if(Array.isArray(data.queue))queue=[...new Set(data.queue.filter(id=>pool.has(id)))];
      if(data.draft){
        let restored=DraftEngine.create(data.draft);
        for(const entry of data.draft.picks){
          if(entry.slug!=null&&!pool.has(entry.slug))throw Error();
          restored=DraftEngine.pick(restored,entry.slug==null?null:{...get(entry.slug),price:entry.price,stalePrice:false});
        }
        draft=restored;
      }
    }catch{message('Gespeicherte Planung nur teilweise geladen.')}
  }
  function show(){
    config=planner.selection();
    render();
  }
  function calculate(){
    const fixed=draft?userPicks().map(p=>({slug:p.slug,bid:p.price})):config.stars;
    locked=new Set(draft?draft.picks.map(p=>p.slug):fixed.map(p=>p.slug));
    stars=fixed.map(s=>get(s.slug));
    wanted=queue.filter(id=>!locked.has(id)).map(get);
    const budget=draft?draft.budget:config.budget;
    const reserve=draft?0:config.reserve;
    prices=draft?null:planner.prices();
    const paid=fixed.map((s,i)=>s.bid??price(stars[i]));
    const free=budget-reserve-paid.reduce((a,b)=>a+b,0);
    const staged=draft?[]:wanted.slice(0,11-stars.length);
    const chosen=stars.concat(staged);
    const exclude=draft?locked:config.exclude;
    plan=Strategy.room(draft?[]:state().players,chosen,{budget,reserve,bids:fixed.map(s=>s.bid),exclude,flex:config.flex,prices});
    preview={budget,free,chosen,after:free-spend(wanted)};
  }
  function banner(){
    const latest=draft?.picks.filter(p=>p.slug).at(-1);
    const featured=get(feature)||get(latest?.slug)||wanted[0]||stars[0]||plan.recommendations[0]||state().players[0];
    const current=next(), n=draft?.names.length;
    const round=draft?Math.min(draft.rounds,1+Math.floor(draft.picks.length/n)):0;
    const title=draft?current==null?'Draft beendet':current===0?'Du bist am Zug':owner()+' ist am Zug':'Deine Startelf';
    const meta=draft?`Lokaler Draft · Runde ${round} / ${draft.rounds} · Pick ${Math.min(draft.picks.length+1,n*draft.rounds)} / ${n*draft.rounds}`:
      `Bundesliga · ${label()}<span class="roomWeights"> · ${state().mode==='near'?'30 / 25 / 20 / 15 / 10 %':state().mode==='equal'?'Gleich gewichtet':'Nächster Spieltag'}</span>`;
    const row=(p,i)=>inspect(p,`${face(p)}<span><small>${i<stars.length?'Fixplatz':'Queue '+(i-stars.length+1)}</small><b>${surname(p)}</b></span>`,'stripPerson');
    const order=[];
    if(draft){
      let tmp=draft;
      while(DraftEngine.turn(tmp)!=null&&order.length<7){
        const m=DraftEngine.turn(tmp);
        order.push(`<span class="stripPerson ${m===0?'mine':''}"><i>${safe(draft.names[m].slice(0,1))}</i><span><small>Pick ${tmp.picks.length+1}</small><b>${safe(draft.names[m])}</b></span></span>`);
        tmp=DraftEngine.pick(tmp,null);
      }
    }
    const choices=stars.concat(wanted);
    const strip=draft?order.join('')||'Alle Runden gespielt':
      choices.slice(0,6).map(row).join('')+act('addTarget','<span>+</span> Spieler suchen','addTarget');
    const ribbon=inspect(featured,`<span class="flashCopy"><small>${feature?'Im Fokus':latest?'Letzter Pick':wanted.length?'Queue #1':stars.length?'Fixplatz #1':'Empfehlung'}</small>
      <strong>${surname(featured)}</strong><span><b>${positions[featured.pos]}</b><b>${euro(price(featured))}</b></span></span>
      ${crest(featured.club)}${portrait(featured)}`,'flash');
    $('roomBanner').innerHTML=`<div class="bannerContent">
      <div class="roomTop"><div class="roomAvatar"><svg viewBox="0 0 32 32" width="30" aria-hidden="true"><path d="M10 4 3 8l2 7 4-2v14h14V13l4 2 2-7-7-4a6 6 0 0 1-12 0Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13v7m5-7v7" stroke="currentColor" stroke-width="2"/></svg></div>
      <div class="roomHeading"><small>${meta}</small><h1>${title}</h1></div>
      <div class="roomControls">${draft?`<div class="roomToggle"><button id="deskTab" aria-pressed="${!boardOpen}">Raum</button><button id="boardTab" aria-pressed="${boardOpen}">Board</button></div>
      ${draft.picks.length?act('undoPick','Zurück','ghost'):''}${act('endDraft','Beenden','ghost')}`:act('roomEdit','Budget','ghost')+act('draftSetup','Draft starten','orange')}</div></div>
      <div class="pickStrip"><small>${draft?'Am Zug':$('example').value==='free'?'Auswahl':'Beispiel'}</small>${strip}</div></div>
      <div class="flashWrap" style="--team:${color(featured)}">${ribbon}</div>`;
  }
  function queueButton(p){
    const index=wanted.indexOf(p);
    if(locked.has(p.slug))return `<span class="taken">${stars.includes(p)?'Kader':'Vergeben'}</span>`;
    const action=index<0?'Zur Queue hinzufügen':'Aus der Queue entfernen';
    return `<button data-queue="${p.slug}" class="queueBtn" aria-pressed="${index>=0}" title="${action}" aria-label="${safe(p.name)} · ${action}">${index<0?'+':'#'+(index+1)+' ×'}</button>`;
  }
  function offerButton(p){
    const q=prices.get(p.slug);
    return `<button data-offer="${p.slug}" class="offerBtn" aria-label="Gebot für ${safe(p.name)} bearbeiten" title="Marktwert ${euro(p.price)} · Gebot bearbeiten">
      ${cost(q.price)}<small class="${q.own?'positive':'warn'}">${q.own?'Eig. ':''}${q.premium?priceDelta(q.premium):'MW'}</small></button>`;
  }
  function table(){
    const search=normal($('findPlayer').value),side=$('sideFilter').value,max=+$('maxPrice').value*1e6,filter=$('skillFilter').value;
    $('roleFilter').innerHTML=Object.entries(positions).map(([pos,abbr])=>`<button data-role="${pos}" aria-pressed="${pos===role}" aria-label="${pos}">${abbr}</button>`).join('');
    const compare=filter==='adjusted';
    const optional=['rank','value','adjusted'].includes(filter)?filter:'weighted';
    const stats=compare?{mean:'Ø Pkt.',adjusted:'Ø xPts'}:{points:'Pkt.',mean:'Ø',[optional]:optional==='rank'?'Plan':optional==='value'?'xP/M':'xPts'};
    const columns={name:'Spieler',pos:'Pos.',price:draft?'Wert':'Gebot',...stats};
    $('sortButtons').classList.toggle('compareSeason',compare);
    $('sortButtons').innerHTML=Object.entries(columns).map(([k,v])=>`<button data-sort="${k}" class="${sort===k?'sorted':''}">${v}${sort===k?(desc?' ↓':' ↑'):''}</button>`).join('')+'<span></span>';
    const rows=state().players.filter(p=>(!role||p.pos===role)&&(!side||side===p.club)&&(!max||price(p)<=max)&&
      (filter!=='available'||!locked.has(p.slug))&&(filter!=='start'||p.start>=.6)&&normal(p.name+' '+p.club).includes(search));
    const metric=p=>sort==='price'?price(p):sort==='value'?Strategy.efficiency(p,prices):p[sort];
    rows.sort((a,b)=>{
      const x=metric(a),y=metric(b);
      if(x==null||y==null)return (x==null)-(y==null);
      return (desc?-1:1)*(typeof x==='string'?x.localeCompare(y,'de'):x-y)||a.name.localeCompare(b.name,'de');
    });
    $('playersTable').innerHTML=rows.map(p=>{
      const reason=draft?DraftEngine.reason(draft,p):'';
      const pick=draft&&!locked.has(p.slug)?`<button data-pick="${p.slug}" title="${safe(reason||'Jetzt auswählen')}" aria-label="${safe(p.name)} draften" ${reason?'disabled':''}>Pick</button>`:'';
      return `<div class="tablePlayer draftGrid ${compare?'compareSeason':''} ${locked.has(p.slug)?'owned':''}">
        ${inspect(p,idCard(p),'tableIdentity')}<span>${positions[p.pos]}</span>${draft?`<span>${cost(p.price)}</span>`:offerButton(p)}
        ${compare?`<span class="seasonAverage">${number(p.mean)}</span><b class="seasonAverage">${number(p.adjusted)}</b>`:
          `<span>${number(p.points,0)}</span><span>${number(p.mean,0)}</span><b>${optional==='value'?number(Strategy.efficiency(p,prices),1):number(p[optional],0)}</b>`}
        <div class="tableActions">${queueButton(p)}${pick}</div></div>`;
    }).join('')||'<p class="roomEmpty">Keine Treffer. Prüfe Position und Filter.</p>';
    $('roomCount').textContent=rows.length+' Spieler';
    $('roomTime').textContent=state().original?'Marktwerte · '+Daily.marketDate:'Eigene Daten';
  }
  function pitch(){
    const lineup=draft?stars:plan.best?.players||preview.chosen;
    const formation=plan.formation||'4-4-2';
    const counts=[1,...formation.split('-').map(Number)];
    const rows=Object.keys(positions).map((pos,i)=>{
      const group=lineup.filter(p=>p.pos===pos);
      const n=plan.formation?counts[i]:group.length;
      if(!n)return '';
      const cells=Array.from({length:n},(_,j)=>{
        const p=group[j];
        if(!p)return `<button class="slot vacant" data-role="${pos}" aria-label="${pos} suchen">+</button>`;
        const type=stars.includes(p)?'fixed':wanted.includes(p)?'queued':'idea';
        return inspect(p,`${portrait(p)}<span>${last(p)}</span>`,'slot '+type);
      });
      return `<div class="line" style="--places:${n}">${cells.join('')}</div>`;
    });
    $('pitch').innerHTML=`<svg viewBox="0 0 300 380" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="1.25"><rect x="10" y="12" width="280" height="356"/><path d="M10 190h280M66 12v60h168V12M109 12v22h82V12M66 368v-60h168v60M109 368v-22h82v22M121 72q29 27 58 0M121 308q29-27 58 0"/><circle cx="150" cy="190" r="44"/><path d="M17 12q-1 6-7 7M283 12q1 6 7 7M10 361q6 1 7 7M290 361q-6 1-7 7"/></g>
      <g fill="currentColor"><circle cx="150" cy="190" r="2"/><circle cx="150" cy="53" r="2"/><circle cx="150" cy="327" r="2"/></g></svg>
      ${rows.reverse().join('')}`;
    if(draft){
      const available=next()===null?null:draft.budget-sum(DraftEngine.roster(draft,next()));
      $('pitchInfo').innerHTML=`<div class="pair"><b>Deine Picks · ${stars.length}</b><span>${available==null?'Draft beendet':owner()+' · '+euro(available)+' frei'}</span></div>`;
      return;
    }
    $('pitchInfo').innerHTML=`<div class="pair"><b>${plan.formation||'Freie Auswahl'}</b><span>${plan.best?number(plan.best.xp,0)+' xPts / ST':'Keine passende Elf'}</span></div>
      <div class="legend"><span>Fix</span><span>Queue</span><span>Vorschlag</span></div>`;
  }
  function selection(){
    const {free,budget,after}=preview;
    const remainingSlots=draft?draft.rounds-draft.picks.filter(p=>p.manager===0).length:11-stars.length;
    const afterSlots=remainingSlots-wanted.length;
    const queueBalance=afterSlots>0?euro(after/afterSlots)+' pro Platz · '+afterSlots+' offen':
      afterSlots===0?'Alle Plätze verplant':(-afterSlots)+' mehr als offene Plätze';
    const per=remainingSlots>0?euro(free/remainingSlots)+' pro Platz':'Vollständig';
    const active=queueOpen&&wanted.length?after:free;
    const planned=queueOpen?stars.concat(wanted):stars;
    const premium=spend(planned)-sum(planned);
    $('squadTab').textContent=`Kader  ${stars.length}/${draft?draft.rounds:11}`;
    $('queueTab').textContent=`Queue  ${wanted.length}`;
    $('squadTab').setAttribute('aria-pressed',String(!queueOpen));
    $('queueTab').setAttribute('aria-pressed',String(queueOpen));
    $('squadView').hidden=queueOpen;
    $('queueList').hidden=!queueOpen;
    $('funds').innerHTML=`<div><strong class="${active<0?'negative':'positive'}">${euro(active)}</strong> ${queueOpen&&wanted.length?'nach Queue':'von '+euro(budget)+' frei'}</div>
      <div class="fundBar"><i style="width:${Math.min(100,Math.max(0,100*active/budget))||0}%"></i></div>
      <small>${queueOpen&&wanted.length?euro(spend(wanted))+' für '+wanted.length+' Wunschspieler':per+' · '+remainingSlots+' offen'}</small>
      ${!draft?`<small class="premiumLine">Aufpreis ${queueOpen?'inkl. Queue':'Fixplätze'} <b class="${premium>0?'warn':'positive'}">${priceDelta(premium)}</b></small>`:''}
      ${queueOpen&&wanted.length?`<small>${queueBalance}</small>`:''}
      ${!queueOpen&&wanted.length?`<small>Nach Queue <b class="${after<0?'negative':'positive'}">${euro(after)}</b></small>`:''}`;
    pitch();
    $('queueList').innerHTML=wanted.map((p,i)=>`<div class="queueRow" draggable="true" data-entry="${p.slug}">
      <span>${i+1}</span>${inspect(p,face(p)+`<span class="playerLabel"><strong>${surname(p)}</strong><small>${positions[p.pos]} · ${euro(price(p))}</small></span>`,'tableIdentity')}
      ${draft?'':`<button data-offer="${p.slug}" class="queueBid" aria-label="Gebot für ${safe(p.name)} bearbeiten">Gebot ${priceDelta(price(p)-p.price)} ✎</button>`}
      <button data-up="${p.slug}" aria-label="${safe(p.name)} höher" ${i?'':'disabled'}>↑</button><button data-down="${p.slug}" aria-label="${safe(p.name)} tiefer" ${i===wanted.length-1?'disabled':''}>↓</button>
      <button data-remove="${p.slug}" aria-label="${safe(p.name)} entfernen">×</button></div>`).join('')||
      '<p class="roomEmpty">Wähle in der Spielerliste „Queue“, um deine Wunschspieler zu sortieren.</p>';
    $('squadActions').innerHTML=`${!draft&&plan.reason?`<p class="warn">${safe(plan.reason)}</p>`:''}
      ${draft?currentActions():`${wanted.length&&stars.length<3?act('applyQueue',Math.min(wanted.length,3-stars.length)===1?'Ersten Wunsch fixieren':'Erste '+Math.min(wanted.length,3-stars.length)+' Wünsche fixieren','filled'):''}${act('goPlan','Kaderplan öffnen ↗','ghost')}`}`;
  }
  function currentActions(){
    if(next()===null)return act('endReview','Draft auswerten','filled');
    return (next()===0?act('autopick','Autopick aus Queue','filled'):'')+act('skipPick','Pick überspringen','ghost');
  }
  function ideas(){
    if(draft){
      $('ideas').innerHTML=`<div class="sideHeading"><h2>Picks</h2><small>${draft.picks.length} / ${draft.rounds*draft.names.length}</small></div>
      ${draft.picks.map((entry,i)=>{
        const p=get(entry.slug),label=`#${i+1} · ${safe(draft.names[entry.manager])}`;
        return p?card(p,label,euro(entry.price),false):`<p class="roomEmpty">${label} · Ausgesetzt</p>`;
      }).reverse().join('')||'<p class="roomEmpty">Hier erscheinen die Picks aller Manager.</p>'}`;
      return;
    }
    const gap=plan.minimum==null?0:plan.minimum-plan.remaining;
    const hint=gap>0?`Für elf Spieler fehlen ${euro(gap)}.`:plan.reason?'Passe die Auswahl oder das Budget an.':'Alle Plätze sind belegt.';
    const risk=plan.reason&&!config.flex&&plan.remaining>=0&&plan.formation?act('moreRisk','Mehr Risiko zulassen','ghost'):
      config.flex?act('lessRisk','Nur Stammkräfte','ghost'):'';
    $('ideas').innerHTML=`<div class="sideHeading"><h2>Empfehlungen</h2><small>${label()}</small></div>
      <div class="ideaList">${plan.recommendations.map(p=>card(p,`${positions[p.pos]} · ${euro(price(p))}`,`${number(Strategy.efficiency(p,prices),1)} xPts/Mio. · ${pct(p.start)} Start`,true)).join('')||
      `<p class="roomEmpty">${hint}</p>`}</div>${risk}`;
  }
  function card(p,top,bottom,add){
    return `<div class="pickCard">
      ${inspect(p,`${portrait(p)}<span><small>${top}</small><strong>${surname(p)}</strong><small>${bottom}</small></span>${crest(p.club)}`,'cardLink')}
      ${add?`<button data-queue="${p.slug}" aria-label="${safe(p.name)} auf die Queue">+</button>`:''}</div>`;
  }
  function board(){
    $('board').hidden=!boardOpen;
    $('desk').hidden=boardOpen;
    if(!boardOpen)return;
    const n=draft.names.length;
    const headers=draft.order.map(i=>`<th scope="col" class="${i===0?'mine':''}">${safe(draft.names[i])}<small>${euro(draft.budget-sum(DraftEngine.roster(draft,i)))}</small></th>`);
    const body=Array.from({length:draft.rounds},(_,r)=>{
      const cells=draft.order.map((m,i)=>{
        const j=r*n+(r%2?n-1-i:i),pick=draft.picks[j],p=get(pick?.slug);
        const content=p?inspect(p,face(p)+`<span class="playerLabel"><strong>${surname(p)}</strong><small>${positions[p.pos]} · ${euro(pick.price)}</small></span>`,'tableIdentity'):
          pick?'Ausgesetzt':j===draft.picks.length?'<button id="nowPick">Jetzt wählen ↗</button>':'#'+(j+1);
        return `<td class="${j===draft.picks.length?'now':''}">${content}</td>`;
      });
      return `<tr><th scope="row">R${r+1} ${r%2?'←':'→'}</th>${cells.join('')}</tr>`;
    });
    $('board').innerHTML=`<table><thead><tr><th>Runde</th>${headers.join('')}</tr></thead><tbody>${body.join('')}</tbody></table>`;
  }
  function render(){
    calculate();
    banner();table();selection();ideas();board();
    room.classList.toggle('drafting',!!draft);
    save();
  }
  function visit(id){
    const y=window.scrollY;
    feature=id;
    planner.show('playersTab');
    openPlayer(get(id));
    const back=$('profile').querySelector('.back');
    back.id='backToRoom';back.className='origin';
    back.textContent='‹ Draft';back.setAttribute('aria-label','Zurück zum Draft');
    back.onclick=()=>{planner.show('roomTab');window.scrollTo(0,y)};
  }
  function toggle(id){
    if(locked.has(id))return;
    if(queue.includes(id))queue=queue.filter(x=>x!==id);
    else queue.push(id);
    feature=null;
    render();
  }
  function reorder(id,target){
    if(!id||!target||id===target||!queue.includes(id)||!queue.includes(target))return;
    const to=queue.indexOf(target);
    queue.splice(queue.indexOf(id),1);
    queue.splice(to,0,id);
    render();
    $('queueList').querySelector(`[data-inspect="${id}"]`)?.focus({preventScroll:true});
  }
  function pick(p){
    try{
      draft=DraftEngine.pick(draft,p);
      feature=null;
      $('findPlayer').value='';
      render();
    }catch(error){message(error.message)}
  }
  function popup(title,body,button,action){
    dialog.innerHTML=`<form><div class="pair"><h2 id="dialogTitle">${title}</h2><button type="button" id="closeDialog" aria-label="Schließen">×</button></div>
      ${body}<p id="inputError" role="alert" class="warn"></p>${button}</form>`;
    $('closeDialog').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      try{action();dialog.close();feature=null;render()}catch(error){$('inputError').textContent=error.message}
    };
    dialog.showModal();
  }
  function parseMoney(id){
    const value=$(id).value.trim();
    if(!/^\d{1,5}([.,]\d{1,6})?$/.test(value))throw Error('Betrag in Millionen Euro eingeben.');
    return Math.round(Number(value.replace(',','.'))*1e6);
  }
  const input=(id,label,value,options='inputmode="decimal"')=>`<label>${label}<input required id="${id}" value="${value}" ${options}></label>`;
  function editOffer(p){
    const q=prices.get(p.slug);
    const estimate=p.price+q.estimate;
    const comparison=q.median!=null?`Median bei ähnlichen xPts · ${euro(q.median)}`:'';
    popup(safe(p.name),`<div class="offerBreakdown">
      <div class="pair"><span>Marktwert</span><strong>${euro(p.price)}</strong></div>
      <div class="pair"><span>Geschätzter Aufpreis</span><strong class="warn">${priceDelta(q.estimate)}</strong></div>
      <div class="pair"><span>Planpreis</span><strong>${euro(estimate)}</strong></div>
      <small>${number(p.weighted,1)} xPts / ST${comparison?' · '+comparison:''}</small></div>
      <label>Eigenes Gesamtgebot · Mio. €
        <input id="personalBid" data-market="${p.price}" inputmode="decimal" placeholder="${number(estimate/1e6,2)}" value="${q.own?String(q.price/1e6).replace('.',','):''}">
      </label>
      <div class="quickOffer"><small>Aufpreis auf den Marktwert</small>
        <button type="button" data-premium="5000000">+5 Mio.</button>
        <button type="button" data-premium="7500000">+7,5 Mio.</button>
        <button type="button" data-premium="10000000">+10 Mio.</button>
      </div>
      <p>Leer lassen, um die Schätzung zu nutzen.</p>`,act('saveOffer','Gebot übernehmen','filled'),()=>{
      const value=$('personalBid').value.trim()?parseMoney('personalBid'):null;
      if(value===0)throw Error('Das Gebot muss größer als null sein.');
      planner.setBid(p.slug,value);
      config=planner.selection();
    });
    for(const button of dialog.querySelectorAll('[data-premium]')){
      button.onclick=()=>{
        $('personalBid').value=String((p.price+Number(button.dataset.premium))/1e6).replace('.',',');
      };
    }
    $('personalBid').select();
  }
  function editBudget(){
    popup('Budget & Fixplätze',`<div class="setupGrid">${input('roomCapital','Budget · Mio. €',config.budget/1e6)}${input('roomReserve','Trading · Mio. €',config.reserve/1e6)}</div>
      <label>Overpay<select id="roomPressure">${$('pressure').innerHTML}</select></label>
      <div class="editStars">${stars.map((p,i)=>`<label><input type="checkbox" checked id="keep${i}">${safe(p.name)} <small>${euro(price(p))}</small></label>`).join('')}</div>
      <p>Eigene Gebote bleiben bestehen. Schätzungen beruhen auf xPts und Marktwerten. Im Snake-Draft gilt der Marktwert.</p>`,act('saveBudget','Übernehmen','filled'),()=>{
      const budget=parseMoney('roomCapital'),reserve=parseMoney('roomReserve');
      if(!budget||reserve>budget)throw Error('Prüfe Budget und Trading-Reserve.');
      config={...config,budget,reserve,pressure:$('roomPressure').value,stars:config.stars.filter((s,i)=>$('keep'+i).checked)};
      planner.applySelection(config);
    });
    $('roomPressure').value=config.pressure;
  }
  function setup(){
    popup('Snake-Draft',`<p>Lokale Simulation. Du spielst alle Manager. Die Queue gehört dir.</p>
      <label>Manager · ein Name je Zeile, du zuerst<textarea id="managerNames" rows="4" required>Ich
Manager 2
Manager 3
Manager 4</textarea></label>
      <div class="setupGrid">${input('draftRounds','Runden',11,'type="number" min="1" max="11"')}
      ${input('draftCapital','Mio. € je Manager',config.budget/1e6)}
      ${input('draftLimit','Pro Verein · 0 = frei',0,'type="number" min="0" max="11"')}
      <label>Reihenfolge<select id="orderMode"><option value="fixed">Wie oben</option><option value="random">Auslosen</option><option value="reverse">Umgekehrt</option></select></label></div>
      <p>Jeder Pick kostet den Marktwert. Nach jeder Runde dreht sich die Reihenfolge um. Dein Kaderplan bleibt erhalten.</p>`,act('beginDraft','Draft starten','orange'),()=>{
      const names=$('managerNames').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(names.some(v=>v.length>22))throw Error('Namen auf 22 Zeichen kürzen.');
      const budget=parseMoney('draftCapital');
      if(!budget)throw Error('Budget muss größer als null sein.');
      const order=names.map((_,i)=>i);
      if($('orderMode').value==='random'){
        for(let i=order.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1));
          [order[i],order[j]]=[order[j],order[i]];
        }
      }else if($('orderMode').value==='reverse')order.reverse();
      draft=DraftEngine.create({names,order,rounds:+$('draftRounds').value,budget,clubLimit:+$('draftLimit').value});
      queueOpen=boardOpen=false;
      role='';sort='points';desc=true;
      $('findPlayer').value=$('skillFilter').value=$('maxPrice').value=$('sideFilter').value='';
    });
  }
  function end(){
    popup('Draft beenden?',`<p>Das lokale Board wird gelöscht. Deine Queue bleibt erhalten.</p>
      ${userPicks().length?'<label class="inline"><input type="checkbox" id="keepPicks">Erste drei eigenen Picks als Fixplätze übernehmen</label>':''}`,
      act('confirmEnd','Draft beenden','orange'),()=>{
        if($('keepPicks')?.checked){
          config={...config,stars:userPicks().slice(0,3).map(p=>({slug:p.slug,bid:p.price})),budget:draft.budget,reserve:0};
          planner.applySelection(config);
        }
        draft=null;queueOpen=boardOpen=false;
      });
  }
  function applyQueue(){
    const available=3-stars.length;
    if(!available)return message('Alle drei Fixplätze sind belegt. Unter Budget kannst du sie freigeben.');
    const add=wanted.slice(0,available);
    if(!add.length)return;
    config={...config,stars:config.stars.concat(add.map(p=>({slug:p.slug,bid:config.manual[p.slug]??null})))};
    queue=queue.filter(id=>!add.includes(get(id)));
    planner.applySelection(config);
    queueOpen=false;feature=null;render();
    message(add.length===1?'Ein Fixplatz übernommen.':add.length+' Fixplätze übernommen.');
  }
  function setRisk(flex){
    config.flex=flex;
    $('depth').value=flex?'flex':'regular';
    render();
  }
  const actions={
    moreRisk:()=>setRisk(true),lessRisk:()=>setRisk(false),
    roomEdit:editBudget,draftSetup:setup,endDraft:end,goPlan:()=>planner.show('planTab'),
    addTarget:()=>{$('findPlayer').focus();$('findPlayer').select()},
    boardTab:()=>{boardOpen=true;banner();board()},deskTab:()=>{boardOpen=false;banner();board()},
    nowPick:()=>actions.deskTab(),endReview:()=>actions.boardTab(),
    queueTab:()=>{queueOpen=true;selection()},squadTab:()=>{queueOpen=false;selection()},
    roomFilter:()=>{const el=$('roomOptions');el.hidden=!el.hidden;$('roomFilter').setAttribute('aria-expanded',String(!el.hidden))},
    skipPick:()=>pick(null),undoPick:()=>{draft={...draft,picks:draft.picks.slice(0,-1)};feature=null;render()},
    autopick:()=>{
      const player=DraftEngine.auto(draft,state().players,queue);
      if(player)pick(player);else message('Kein verfügbarer Spieler in deiner Queue.');
    },
    applyQueue
  };
  room.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.closest('dialog'))return;
    if(Object.hasOwn(actions,button.id))return actions[button.id]();
    const d=button.dataset;
    if(d.offer&&!draft)return editOffer(get(d.offer));
    if(d.inspect)return visit(d.inspect);
    if(d.pick)return pick(get(d.pick));
    if(d.queue||d.remove){
      const inList=button.closest('#playersTable');
      toggle(d.queue||d.remove);
      if(inList)$('playersTable').querySelector(`[data-queue="${d.queue}"]`)?.focus({preventScroll:true});
      return;
    }
    if(d.up||d.down){
      const id=d.up||d.down;
      return reorder(id,wanted[wanted.indexOf(get(id))+(d.up?-1:1)]?.slug);
    }
    if(d.sort){desc=sort===d.sort?!desc:!['pos','name'].includes(d.sort);sort=d.sort}
    if(d.role){
      role=role===d.role&&!button.classList.contains('vacant')?'':d.role;
      if(button.classList.contains('vacant')){$('findPlayer').value='';$('findPlayer').focus()}
    }
    if(d.role||d.sort){$('playersTable').scrollTop=0;table()}
  });
  $('queueList').ondragstart=e=>{const el=e.target.closest('[data-entry]');if(el)e.dataTransfer.setData('text/plain',el.dataset.entry)};
  $('queueList').ondragover=e=>e.preventDefault();
  $('queueList').ondrop=e=>{e.preventDefault();reorder(e.dataTransfer.getData('text/plain'),e.target.closest('[data-entry]')?.dataset.entry)};
  for(const id of ['findPlayer','sideFilter','maxPrice','skillFilter'])$(id).oninput=()=>{
    if(id==='skillFilter'){
        sort=['rank','value','adjusted'].includes($(id).value)?$(id).value:'points';
      desc=true;
    }
    $('playersTable').scrollTop=0;
    table();
  };
  $('plan').addEventListener('change',()=>{
    if(!state().original||!$('core').childElementCount)return;
    const current=planner.selection();
    if(current.budget>0&&current.reserve>=0&&current.stars.every(s=>s.bid==null||s.bid>0)){
      config=current;
      save();
    }
  });
  function profileQueue(p){
    const button=$('profileQueue');
    if(!button||!p)return;
    const taken=draft?draft.picks.some(pick=>pick.slug===p.slug):planner.selection().stars.some(s=>s.slug===p.slug);
    const queued=queue.includes(p.slug);
    button.disabled=taken;
    button.textContent=taken?(draft?'Vergeben':'Fixplatz'):queued?'Queue ×':'+ Queue';
    button.setAttribute('aria-pressed',String(!taken&&queued));
    button.setAttribute('aria-label',taken?'Bereits vergeben':queued?'Von der Queue entfernen':'Auf die Queue setzen');
    button.onclick=()=>{
      if(taken)return;
      if(queued)queue=queue.filter(id=>id!==p.slug);
      else queue.push(p.slug);
      feature=null;
      config=planner.selection();
      save();
      profileQueue(p);
    };
  }
  $('playersTab').addEventListener('click',()=>{
    const current=$('list').querySelector('[aria-pressed=true]');
    if(current)profileQueue(get(current.dataset.id));
  });
  return {show,reset,profileQueue};
}
