'use strict';
function createClubView({$,state,safe,number,money,portrait,crest,positions,codes,worth,fair,show,reset,changeLeague}){
  const leagues=window.LeagueData?.leagues||[];
  const routes={clubTab:'kader',dealsTab:'transfers',reviewTab:'bilanz',teamsTab:'teams',playersTab:'spieler',ratingTab:'rating',tradeTab:'trading',newsTab:'news'};
  // Alte Adressen aus der Zeit des Planers führen zum Rating.
  const route=()=>location.hash.slice(1).replace(/^planer(?=\/|\?|$)/,'rating').split('?')[0].split('/');
  let navigation={},restoring=false;
  const filterKeys={suche:'dealSearch',position:'dealPosition',verein:'dealClub',max:'dealMax',spielplan:'dealMatch'};
  const pageSize=10;
  let visibleRows=pageSize;
  const storage={
    read(key){try{return localStorage.getItem(key)}catch{return null}},
    write(key,value){try{localStorage.setItem(key,value)}catch{message('Plan gilt nur für diese Sitzung')}}
  };
  const id=()=>league?.id;
  let league=leagues.find(l=>l.id===route()[1])||leagues[0];
  if(!league){
    // Public sections also support browser history before the first login.
    let current;
    function restorePublic(){
      const dest=Object.keys(routes).find(key=>routes[key]===route()[0]&&!['clubTab','dealsTab','reviewTab'].includes(key))||'ratingTab';
      const params=new URLSearchParams(location.hash.split('?')[1]||'');
      window.ProfileDrawer?.close();
      navigation.restore?.(dest,params);
      show(dest);
      navigation.afterRestore?.(params);
    }
    window.addEventListener('popstate',restorePublic);
    return {id,league:()=>null,start:restorePublic,view(tab){current=tab},configure(config){navigation=config},
      syncLocation(replace=false){
        if(!current)return;
        const params=navigation.read(current);
        const hash='#'+routes[current]+'/lokal'+(params.size?'?'+params:'');
        const from=params.get('zurueck');
        if(location.hash!==hash)history[replace===true?'replaceState':'pushState'](from?{profileFrom:from}:null,'',hash);
      }};
  }
  const key=l=>'kadercheck.club.'+l.id+'.'+l.stamp;
  function loadPlan(l){
    const raw=storage.read(key(l));
    if(raw)return ClubPlan.restore(l,raw);
    try{
      const prefix='kadercheck.club.'+l.id+'.';
      const latest=Object.keys(localStorage).filter(k=>k.startsWith(prefix)&&k<key(l)).sort().pop();
      if(latest){
        const previous=storage.read(latest);
        if(previous==='null')return ClubPlan.initial(l);
        const next=ClubPlan.rebase(l,previous);
        localStorage.setItem(key(l),JSON.stringify(next));
        return next;
      }
    }catch{}
    return ClubPlan.initial(l);
  }
  const plans=new Map(leagues.map(l=>[l,loadPlan(l)]));
  const bidFor=slug=>ClubPlan.bids(league).find(b=>b.slug===slug);
  const saleFor=slug=>ClubPlan.sales(league).find(s=>s.slug===slug);
  const undo=new Map(leagues.map(l=>[l,[]]));
  const plan=()=>plans.get(league);
  const account=()=>ClubPlan.calculate(league,plan());
  const bySlug=slug=>state().players.find(p=>p.slug===slug);
  const shortName=p=>safe(({'tiago-tomas':'Tiago Tomás','mert-can-ayhan':'Ayhan'})[p.slug]||p.name.split(' ').slice(1).join(' ')||p.name);
  const euro=n=>number(n,0)+' €';
  const displayDate=l=>l.stamp.slice(0,10).split('-').reverse().join('.')+', '+l.stamp.slice(11);
  const standText=l=>{
    const day=new Date(),key=()=>[day.getFullYear(),day.getMonth()+1,day.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
    const date=l.stamp.slice(0,10),time=l.stamp.slice(11);
    if(date===key())return 'Heute, '+time;
    day.setDate(day.getDate()-1);
    return date===key()?'Gestern, '+time:displayDate(l);
  };
  const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  const badge=p=>{
    const icon={'sicher':'check','wahrscheinlich':'up','unsicher':'ask','spielt nicht':'x'}[p.status];
    return icon?`<span class="kcStatus" data-state="${safe(p.status)}" title="Startelf laut Kickbase – ${safe(p.status)}" role="img" aria-label="Startelf ${safe(p.status)}"><i class="ico ico-${icon}"></i></span>`:'';
  };
  const rival=p=>{
    const code=p.next||codes[bySlug(p.slug)?.games?.[0]?.opponent]||'',club=Object.keys(codes).find(c=>codes[c]===code)||code;
    return `<span class="kcNext" title="Nächster Gegner${club?': '+safe(club):''}"><span>vs</span>${crest(club)||safe(code||'–')}</span>`;
  };
  const identity=p=>`<button class="kcName" data-kprofile="${p.slug}" aria-label="Profil von ${safe(p.name)} öffnen">
    ${portrait(p)}<span><b>${shortName(p)}</b>${badge(p)}<small>${crest(p.club)}${safe(p.club)}${p.listed?' <i class="ico ico-tag" role="img" aria-label="Auf dem Transfermarkt" title="Auf dem Transfermarkt"></i>':''}</small></span></button>`;
  let tab='',dealView='buy',selected=null,sort='minutesLeft',ascending=true,noticeTimer;
  function message(text){
    clearTimeout(noticeTimer);
    $('clubMessage').textContent=text;
    $('clubMessage').hidden=!text;
    if(text)noticeTimer=setTimeout(()=>{$('clubMessage').hidden=true},4800);
  }
  function change(fn){
    const old=structuredClone(plan());
    try{fn(plan())}catch(e){message(e.message);return}
    const history=undo.get(league);
    history.push(old);
    if(history.length>35)history.shift();
    save();
  }
  function save(){
    selected=null;
    message('');
    const raw=JSON.stringify(plan());
    storage.write(key(league),raw===JSON.stringify(ClubPlan.initial(league))?'null':raw);
    render();
  }
  function rail(){
    $('clubList').innerHTML=leagues.map(l=>{
      const words=l.name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      const initials=words.slice(0,2).map(word=>[...word][0]).join('').toLocaleUpperCase('de-DE')||'L';
      return `<button data-club="${l.id}" aria-pressed="${league===l}" aria-label="${safe(l.name)}">
        <span class="kcEmblem" aria-hidden="true">${safe(initials)}</span><span class="kcLeagueName"><b>${safe(l.name)}</b>
        </span></button>`;
    }).join('');
    $('clubDate').textContent=standText(league);
    $('clubDate').title='Stand der Ligadaten';
  }
  function collapse(value){
    document.body.classList.toggle('kcCompact',value);
    $('railToggle').setAttribute('aria-expanded',String(!value));
    $('railToggle').setAttribute('aria-label',value?'Seitenleiste ausklappen':'Seitenleiste einklappen');
  }
  collapse(storage.read('kadercheck.rail')==='small');
  $('railToggle').onclick=()=>{
    const small=!document.body.classList.contains('kcCompact');
    collapse(small);
    storage.write('kadercheck.rail',small?'small':'full');
  };
  function switchLeague(l,target,restore=false){
    const changedLeague=league!==l;
    let saved=navigation.read?.(target);
    if(changedLeague){
      saved=navigation.leagueParams?.(saved)||saved;
      league=l;
      selected=null;
      resetFilters();
      changeLeague(l.id);
      reset();
    }
    if(restore&&target==='dealsTab')restoreFilters();
    if(target!=='dealsTab')navigation.restore?.(target,restore?new URLSearchParams(location.hash.split('?')[1]||''):saved);
    show(target);
    window.scrollTo(0,0);
  }
  $('clubList').onclick=e=>{
    const next=leagues.find(l=>l.id===e.target.closest('[data-club]')?.dataset.club);
    if(next)switchLeague(next,tab||'clubTab');
  };
  function funds(){
    const {cash,afterBids}=account();
    const open=ClubPlan.bids(league).length;
    const {buys,sales}=plan();
    const planned=Object.keys(buys).length+Object.keys(sales).length>0;
    const amount=(value,text,title,id='')=>`<p title="${title}"><b${id}${value<0?' class="negative"':''}>${euro(value)}</b> <span>${text}</span></p>`;
    const cashId=` id="kcCash" data-euros="${cash}"`;
    $('clubFunds').innerHTML=amount(league.budget,'Konto','Kontostand bei Kickbase',planned?'':cashId)
      +(open?amount(afterBids,open===1?'nach Gebot':`nach ${open} Geboten`,'Falls deine offenen Gebote durchgehen'):'')
      +(planned?amount(cash,'nach Plan','Nach deinen geplanten Käufen und Verkäufen, ohne offene Gebote',cashId):'');
  }
  function render(){
    rail();
    if(tab==='clubTab')squad();
    if(tab==='dealsTab')market();
    if(tab==='reviewTab')ClubReview.render($('clubReview'),league,{number,safe});
    funds();
  }
  const compactHeader=matchMedia('(max-width: 410px)');
  const utilities=$('how').closest('nav'),header=utilities.parentElement;
  function placeUtilities(){
    const target=compactHeader.matches&&!$('clubRail').hidden?$('clubRail'):header;
    if(utilities.parentElement!==target)target.append(utilities);
  }
  compactHeader.addEventListener('change',placeUtilities);
  function view(next){
    tab=next;
    const enabled=state().original;
    const active=enabled&&['clubTab','dealsTab','reviewTab'].includes(tab);
    document.body.classList.toggle('kcApp',enabled);
    document.body.classList.toggle('kcActive',active);
    for(const k of ['clubRail','clubTab','dealsTab','reviewTab'])$(k).hidden=!enabled;
    placeUtilities();
    $('clubFunds').hidden=!active;
    message('');
    if(!enabled)return;
    if(tab!=='clubTab')selected=null;
    render();
  }
  function start(){
    restoreRoute();
    syncLocation(true);
  }
  function syncLocation(replace=false){
    if(restoring||!state().original||!tab)return;
    let hash='#'+routes[tab]+'/'+id();
    if(tab==='dealsTab'){
      const params=new URLSearchParams();
      for(const [key,field] of Object.entries(filterKeys))if($(field).value)params.set(key,$(field).value);
      if($('dealAffordable').checked)params.set('budget','1');
      if(sort!=='minutesLeft'||!ascending)params.set('sort',(ascending?'':'-')+sort);
      if(visibleRows>pageSize)params.set('anzahl',visibleRows);
      if(!$('dealFilters').hidden)params.set('filter','1');
      hash+='/'+dealView+(params.size?'?'+params:'');
    }else{
      const params=navigation.read?.(tab)||new URLSearchParams();
      if(params.size)hash+='?'+params;
    }
    if(location.hash!==hash){
      const from=new URLSearchParams(hash.split('?')[1]||'').get('zurueck');
      history[replace===true?'replaceState':'pushState'](from?{profileFrom:from}:null,'',hash);
    }
  }
  function restoreRoute(){
    if(!state().original)return;
    const [page,leagueId]=route();
    const l=leagues.find(row=>row.id===leagueId);
    const dest=Object.keys(routes).find(key=>routes[key]===page);
    restoring=true;
    try{
      window.ProfileDrawer?.close();
      switchLeague(l||league,dest||'clubTab',true);
      navigation.afterRestore?.(new URLSearchParams(location.hash.split('?')[1]||''));
    }finally{restoring=false}
  }
  window.addEventListener('popstate',restoreRoute);
  window.addEventListener('hashchange',restoreRoute);
  document.querySelector('nav.sections').addEventListener('click',syncLocation);
  $('clubList').addEventListener('click',syncLocation);
  const form=p=>{
    if(Daily.live)return '<span class="kcForm" title="Keine Einzelspiele">–</span>';
    const games=bySlug(p.slug)?.game?.slice(-5)||[];
    return `<span class="kcForm" aria-label="Form bis Spieltag ${state().rounds}" title="Form bis ST ${state().rounds}, ${games.map(n=>n??'–').join(' / ')}">${games.map(n=>`<i class="${n==null?'none':n<0?'bad':n<50?'low':n<100?'ok':n<150?'good':'high'}"></i>`).join('')}</span>`;
  };
  function squad(){
    const {slots,players}=account();
    const roles=ClubPlan.positions(plan().formation);
    const chosen=selected!==null,role=roles[selected],count=slots.filter(Boolean).length;
    $('clubReset').hidden=JSON.stringify(plan())===JSON.stringify(ClubPlan.initial(league));
    $('clubSize').textContent=players.length+'/'+league.limit;
    const {profit}=ClubReview.squad(league);
    $('clubProfit').innerHTML=`<b class="${profit<0?'negative':'positive'}">${profit>0?'+':''}${euro(profit)}</b>`;
    $('clubCount').textContent=count+'/11';
    $('clubCount').classList.toggle('complete',count===11);
    $('clubFormation').value=plan().formation;
    $('clubUndo').disabled=!undo.get(league).length;
    $('clubSelection').hidden=!chosen;
    if(chosen)$('clubSelection').innerHTML=`<b>${role} wählen</b><button data-stop>Alle</button>`;
    const groups=Object.keys(positions).filter(pos=>!chosen||pos===role).map(pos=>{
      const options=players.filter(p=>p.position===pos);
      const empty=options.length===0;
      const available=league.market.some(p=>p.position===pos&&!plan().buys[p.slug]);
      if(empty&&!chosen&&!available)return '';
      return `<div class="kcGroup"><span>${pos}</span>${available&&(chosen||empty)?`<button data-shop="${pos}" aria-label="Transfers für ${pos}">Markt</button>`:''}</div>`+
        options.map(p=>{
          const index=slots.indexOf(p.slug),active=index>=0,swap=chosen&&index!==selected;
          const action=swap?'Einwechseln':active?'Auf die Bank':'Aufstellen';
          const profit=p.profit;
          return `<div class="kcMember${options.length===1?' kcSolo':''}">
            ${identity(p)}${bySlug(p.slug)?.rating?worth(bySlug(p.slug)):''}
            <span class="kcValue" title="Marktwert und Gewinn seit Kauf">${number(p.price,0)}<small class="${profit==null?'kcNew':profit<0?'negative':'positive'}">${profit==null?'Geplant':(profit>0?'+':'')+number(profit,0)}</small></span>
            <span class="kcStat" title="Punkte pro Spiel"><small>Ø Pkt.</small>${number(p.avg,0)}</span>
            <span class="kcStat quiet"><small>Pkt.</small>${number(p.points,0)}</span>
            <span class="kcStat" title="Prognose pro Spieltag"><small>xPts</small>${number(bySlug(p.slug)?.weighted,0)}</span>${form(p)}
            ${rival(p)}
            <button data-field="${p.slug}" class="kcAction ${active&&!swap?'remove':''}" title="${action}" aria-label="${safe(p.name)} – ${action}"><i class="ico ico-${active&&!swap?'minus':'plus'}"></i></button>
          </div>`;
        }).join('')+(chosen&&empty?'<p class="kcEmpty">Kein Spieler</p>':'');
    });
    $('clubRows').innerHTML=groups.join('');
    const changes=[...Object.keys(plan().buys),...Object.keys(plan().sales)];
    $('clubMoves').hidden=!changes.length;
    $('clubMoves').innerHTML=`<div class="kcGroup">Geplant</div>`+changes.map(slug=>{
      const buy=plan().buys[slug],p=(buy?league.market:league.squad).find(p=>p.slug===slug);
      return `<div class="kcChange"><span>${buy?'Zugang':'Abgang'} <b>${safe(p.name)}</b></span><span>${buy?'−':'+'}${euro(buy||plan().sales[slug])}</span><button data-revert="${slug}" aria-label="Transfer von ${safe(p.name)} zurücknehmen"><i class="ico ico-x" aria-hidden="true"></i></button></div>`;
    }).join('');
    $('clubSlots').innerHTML=Object.keys(positions).reverse().map(pos=>{
      const row=roles.map((p,i)=>p===pos?i:-1).filter(i=>i>=0);
      return `<div class="kcLine" style="--places:${row.length}">${row.map(i=>{
        const p=players.find(p=>p.slug===slots[i]);
        return `<button data-kcslot="${i}" aria-label="${p?safe(p.name)+' wechseln':pos+' besetzen'}" aria-pressed="${i===selected}">
          ${p?`<span class="kcFace">${portrait(p)}${badge(p)}</span><b>${shortName(p)}</b>`:`<span class="kcPlus"><i class="ico ico-plus" aria-hidden="true"></i></span><b>${positions[pos]}</b>`}</button>`;
      }).join('')}</div>`;
    }).join('');
    const xp=slots.filter(Boolean).map(id=>bySlug(id)?.weighted);
    $('clubPitchInfo').textContent=count&&xp.every(Number.isFinite)?number(xp.reduce((a,b)=>a+b,0),1)+' xPts':'';
    $('clubPitchInfo').title='Prognose pro Spieltag';
    $('clubAuto').disabled=!roles.some((pos,i)=>!slots[i]&&players.some(p=>p.position===pos&&!slots.includes(p.slug)&&p.status!=='spielt nicht'));
  }
  $('clubFormation').innerHTML=Strategy.formations.map(f=>`<option>${f}</option>`).join('');
  $('clubFormation').onchange=e=>change(s=>ClubPlan.formation(league,s,e.target.value));
  $('clubUndo').onclick=()=>{if(undo.get(league).length){plans.set(league,undo.get(league).pop());save()}};
  $('clubReset').onclick=()=>change(()=>plans.set(league,ClubPlan.initial(league)));
  $('clubAuto').onclick=()=>change(s=>{
    const {players}=account();
    for(const [i,pos] of ClubPlan.positions(s.formation).entries()){
      if(s.slots[i])continue;
      const options=players.filter(p=>p.position===pos&&!s.slots.includes(p.slug)&&p.status!=='spielt nicht');
      const score=p=>bySlug(p.slug)?.weighted??-Infinity;
      const best=options.sort((a,b)=>score(b)-score(a)||b.avg-a.avg)[0];
      if(best)s.slots[i]=best.slug;
    }
  });
  function onProfile(button){
    const slug=button.dataset.kprofile;
    const p=league.squad.concat(league.market).find(p=>p.slug===slug);
    button.focus({preventScroll:true});
    window.openLeagueProfile(slug,{...p,league:league.name,stamp:league.stamp,
      bid:bidFor(slug)?.amount,sale:saleFor(slug)});
  }
  $('clubReview').onclick=e=>{
    const b=e.target.closest('[data-kprofile]');
    if(b)onProfile(b);
  };
  $('clubSquad').onclick=e=>{
    const b=e.target.closest('button')||e.target.closest('.kcMember')?.querySelector('[data-kprofile]');
    if(!b)return;
    const d=b.dataset;
    if(d.kprofile)return onProfile(b);
    if(d.shop){
      dealView='buy';
      resetFilters();
      $('dealPosition').value=d.shop;
      show('dealsTab');
      syncLocation();
      window.scrollTo(0,0);
    }
    if(d.stop!==undefined){selected=null;squad()}
    if(d.kcslot!==undefined){
      selected=selected===+d.kcslot?null:+d.kcslot;
      squad();
      if(selected!==null){
        const target=$('clubRows').querySelector('[data-field]')||$('clubSelection').querySelector('button');
        target.focus({preventScroll:true});
        if(matchMedia('(max-width: 860px)').matches)$('clubSelection').scrollIntoView({block:'center'});
      }
    }
    if(d.revert)change(s=>ClubPlan.changeDeal(league,s,s.buys[d.revert]?'buys':'sales',d.revert,null));
    if(d.field){
      const returnSlot=selected;
      const p=account().players.find(p=>p.slug===d.field),s=plan(),index=s.slots.indexOf(p.slug);
      const roles=ClubPlan.positions(s.formation);
      const free=roles.findIndex((pos,i)=>pos===p.position&&!s.slots[i]);
      if(index!==-1&&(selected===null||index===selected))change(s=>{s.slots[index]=null});
      else if(selected!==null||free>=0)change(s=>ClubPlan.assign(league,s,p.slug,selected??free));
      else message('Wähle zuerst einen Platz auf dem Feld');
      if(returnSlot!==null&&selected===null){
        $('clubSlots').querySelector('[data-kcslot="'+returnSlot+'"]')?.focus({preventScroll:true});
        if(matchMedia('(max-width: 860px)').matches)$('clubPitch').scrollIntoView({block:'center'});
      }else $('clubRows').querySelector('[data-field="'+d.field+'"]')?.focus({preventScroll:true});
    }
  };
  function resetFilters(){
    visibleRows=pageSize;
    $('dealSearch').value=$('dealMax').value=$('dealPosition').value=$('dealMatch').value=$('dealClub').value='';
    $('dealAffordable').checked=false;
    sort='minutesLeft';
    ascending=true;
  }
  function restoreFilters(){
    const which=route()[2];
    dealView=['buy','bids','sell'].includes(which)?which:'buy';
    resetFilters();
    populateClubs();
    const params=new URLSearchParams(location.hash.split('?')[1]||'');
    for(const [key,field] of Object.entries(filterKeys)){
      const input=$(field),value=params.get(key)||'';
      if(input.tagName==='SELECT'&&![...input.options].some(o=>o.value===value))continue;
      input.value=value;
    }
    $('dealAffordable').checked=dealView!=='sell'&&params.get('budget')==='1';
    const order=params.get('sort')||'minutesLeft';
    if(/^-?(name|price|avg|points|xp|rank|minutesLeft)$/.test(order)){
      sort=order.replace(/^-/,'');
      ascending=!order.startsWith('-');
    }
    const limit=Number(params.get('anzahl'));
    if(Number.isSafeInteger(limit)&&limit>pageSize)visibleRows=Math.min(1000,limit);
    $('dealFilters').hidden=params.get('filter')!=='1';
    $('dealFilter').setAttribute('aria-expanded',String(!$('dealFilters').hidden));
  }
  function changeView(next){
    dealView=next;
    resetFilters();
    market();
    syncLocation();
    $('dealViews').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  function activeRows(){
    if(dealView==='sell')return league.squad;
    if(dealView==='bids')return league.market.filter(p=>bidFor(p.slug)||plan().buys[p.slug]);
    return league.market;
  }
  const timeLeft=m=>m==null?'–':m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+String(m%60).padStart(2,'0'):'');
  const rate=p=>Forecast.difficulty(bySlug(p.slug)?.rank);
  function populateClubs(){
    const club=$('dealClub'),prior=club.value;
    const teams=[...new Set(activeRows().map(p=>p.club))].sort((a,b)=>a.localeCompare(b,'de'));
    club.innerHTML='<option value="">Alle Vereine</option>'+teams.map(c=>`<option>${safe(c)}</option>`).join('');
    if(teams.includes(prior))club.value=prior;
  }
  function market(){
    $('dealViews').innerHTML=[['buy','Kaufen'],['bids','Gebote'],['sell','Verkaufen']]
      .map(([id,label])=>`<button data-deals="${id}" aria-pressed="${dealView===id}">${label}</button>`).join('');
    populateClubs();
    const sell=dealView==='sell';
    const stand=standText(league);
    $('dealInfo').hidden=stand.startsWith('Heute');
    $('dealInfo').textContent='Stand '+stand.replace('Gestern','gestern');
    $('dealAffordable').parentElement.hidden=sell;
    rows();
  }
  const fairText=p=>p.rating.max?'Fair bis '+fair(p)+' Mio. €':'Zu keinem Preis fair';
  // Ohne fairen Preis ist jedes Gebot zu hoch.
  const tooHigh=(slug,amount)=>{const r=bySlug(slug)?.rating;return !!r&&!r.open&&amount>(r.max||0)};
  function rows(){
    const sell=dealView==='sell',type=sell?'sales':'buys',deals=plan()[type];
    const query=normalize($('dealSearch').value),pos=$('dealPosition').value,club=$('dealClub').value;
    const cap=$('dealMax').value,match=$('dealMatch').value;
    const affordable=$('dealAffordable').checked&&!sell;
    const {cash}=account();
    const filtered=activeRows().filter(p=>{
      const rank=rate(p);
      const difficulty=!Number.isFinite(rank)?'':rank<=2?'easy':rank===3?'medium':'hard';
      const amount=deals[p.slug]??bidFor(p.slug)?.amount??p.price;
      return (!pos||p.position===pos)&&(!club||p.club===club)&&(!cap||p.price<=Number(cap)*1e6)&&
        (!match||match===difficulty)&&(!affordable||amount<=cash+(deals[p.slug]||0))&&normalize(p.name+' '+p.club).includes(query);
    });
    const sign=ascending?1:-1;
    const metric=p=>sort==='xp'?bySlug(p.slug)?.weighted:sort==='rank'?rate(p):sort==='worth'?bySlug(p.slug)?.rating?.score:p[sort];
    filtered.sort((a,b)=>{
      if(sell&&sort==='minutesLeft')return Number(b.listed)-Number(a.listed);
      const x=metric(a),y=metric(b);
      if(x==null||y==null)return Number(x==null)-Number(y==null);
      return sign*(typeof x==='string'?x.localeCompare(y,'de'):x-y);
    });
    const count=[club,match,cap,affordable].filter(Boolean).length;
    $('dealFilter').innerHTML='<i class="ico ico-filter" aria-hidden="true"></i>'+(count||'');
    $('dealFilter').setAttribute('aria-label',count?count+' Filter aktiv':'Filter');
    const head=(key,label,title='')=>`<button data-order="${key}" class="kcCol-${key}" ${title?`title="${title}"`:''} aria-label="${label} sortieren${sort===key?(ascending?', aufsteigend':', absteigend'):''}" ${sort===key?'data-sorted':''}>${label}${sort===key?(ascending?'<i class="ico ico-sort-up" aria-hidden="true"></i>':'<i class="ico ico-sort-down" aria-hidden="true"></i>'):''}</button>`;
    const labels=`<div class="kcDeal kcLabels">${head('name','Spieler')}${head('price','Marktwert')}${head('avg','Ø Pkt.','Punkte pro Spiel')}${head('points','Pkt.')}${head('xp','xPts','Prognose pro Spieltag')}${head('worth','Rating','Leistung für den Preis, 50 ist üblich')}${head('rank','Gegner','Nächste fünf Spiele, 1 leicht bis 5 schwer')}${sell?'<span>Gebot</span>':head('minutesLeft','Restzeit','Stand '+displayDate(league))}<span></span></div>`;
    $('dealMore').hidden=filtered.length<=visibleRows;
    $('dealRows').innerHTML=labels+(filtered.slice(0,visibleRows).map(p=>{
      const official=bidFor(p.slug),offer=saleFor(p.slug);
      const forecast=bySlug(p.slug),rating=rate(p);
      const detail=offer?'Gefordert '+money(offer.ask):official?'Gebot '+euro(official.amount):'';
      const applied=!!deals[p.slug];
      const time=sell?(offer?.offer!=null?money(offer.offer):'–'):timeLeft(p.minutesLeft);
      const action=applied?'Plan ändern':sell?'Verkauf planen':'Kauf planen';
      return `<div class="kcDeal kcOffer ${applied?'planned':''}" data-offer="${p.slug}">
        <div>${identity(p)}${detail?`<small class="kcBidNote" ${official&&!offer?'data-bid':''} ${tooHigh(p.slug,official?.amount)&&!offer?`data-over title="${fairText(forecast)}"`:''}>${detail}</small>`:''}
          ${!sell||offer?.offer!=null?`<small class="kcCompactTime" ${!sell&&p.minutesLeft<180?'data-soon':''}>${sell?'Gebot ':'Noch '}${time}</small>`:''}</div>
        <span class="kcDealPrice">${number(p.price,0)}<small>${positions[p.position]}</small></span>
        <span class="kcMetric">${number(p.avg,0)}</span>
        <span class="kcCol-points">${number(p.points,0)}</span>
        <span class="kcForecast">${number(forecast?.weighted,1)}</span>
        <span class="kcWorth">${worth(forecast)}${forecast?.rating?`<small title="${fairText(forecast)}">bis ${fair(forecast)}</small>`:''}</span>
        <span class="kcRank f${rating}" data-level="${rating}" title="Nächste fünf Spiele, 1 leicht bis 5 schwer">${Number.isFinite(rating)?rating+'/5':'–'}</span>
        <span class="kcTime" ${!sell&&p.minutesLeft<180?'data-soon':''}>${time}</span>
        <button data-edit="${p.slug}" title="${action}" aria-label="${sell?'Verkauf':'Kauf'} von ${safe(p.name)} ${applied?'ändern':'planen'}" aria-expanded="false">${applied?money(deals[p.slug]):`<i class="ico ico-${sell?'minus':'plus'}" aria-hidden="true"></i>`}</button></div>`;
    }).join('')||'<p class="kcEmpty">Keine Treffer</p>');
  }
  $('dealMore').onclick=()=>{
    const first=visibleRows;
    visibleRows+=pageSize;
    rows();
    syncLocation(true);
    $('dealRows').querySelectorAll('[data-kprofile]')[first]?.focus();
  };
  $('dealViews').onclick=e=>{
    const button=e.target.closest('[data-deals]');
    if(button)changeView(button.dataset.deals);
  };
  $('dealFilter').onclick=()=>{
    $('dealFilters').hidden=!$('dealFilters').hidden;
    $('dealFilter').setAttribute('aria-expanded',String(!$('dealFilters').hidden));
    rows();
    syncLocation(true);
  };
  $('dealClear').onclick=()=>{resetFilters();rows();syncLocation(true)};
  for(const name of [...Object.values(filterKeys),'dealAffordable'])$(name).oninput=()=>{
    visibleRows=pageSize;
    rows();
    syncLocation(true);
  };
  function parseAmount(value){
    const digits=value.trim();
    return /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(digits)?Number(digits.replaceAll('.','')):NaN;
  }
  function closeEditor(){
    const opener=$('dealRows').querySelector('[data-edit][aria-expanded=true]');
    $('dealEditor')?.remove();
    opener?.setAttribute('aria-expanded','false');
    opener?.focus({preventScroll:true});
  }
  function openEditor(opener){
    const wasOpen=opener.getAttribute('aria-expanded')==='true';
    closeEditor();
    if(wasOpen)return;
    const slug=opener.dataset.edit;
    const p=activeRows().find(p=>p.slug===slug);
    const sell=dealView==='sell',type=sell?'sales':'buys';
    const current=plan()[type][slug];
    const official=sell?saleFor(slug)?.offer:bidFor(slug)?.amount;
    const amount=current??official??p.price;
    const before=account().cash+(sell?-1:1)*(current||0);
    const form=document.createElement('form');
    form.id='dealEditor';
    form.innerHTML=`<label for="dealAmount">${sell?'Erlös':'Gebot'} in €
      <input id="dealAmount" data-amount="${slug}" inputmode="numeric" autocomplete="off" aria-describedby="dealError" value="${number(amount,0)}"></label>
      <div class="kcPreview"><span id="dealDifference"></span>${sell||!bySlug(slug)?.rating?'':`<span id="dealFair">${fairText(bySlug(slug))}</span>`}<strong id="dealPreview" aria-live="polite"></strong><span id="dealError" role="alert"></span></div>
      <div class="kcEditorActions">${current?'<button type="button" data-unplan>Entfernen</button>':''}
        <button type="button" data-cancel>Abbrechen</button><button type="submit" data-apply="${slug}">${current?'Ändern':'Planen'}</button></div>`;
    opener.closest('.kcOffer').after(form);
    opener.setAttribute('aria-expanded','true');
    const input=$('dealAmount');
    function preview(){
      const value=parseAmount(input.value),invalid=!(value>0&&value<=999999999);
      const projected=before+(sell?value:-value),diff=value-p.price;
      input.setAttribute('aria-invalid',String(invalid));
      form.querySelector('[data-apply]').disabled=invalid;
      $('dealError').textContent=invalid?'1 bis 999.999.999 €':'';
      $('dealDifference').textContent=invalid?'':diff?euro(Math.abs(diff))+(diff>0?' über':' unter')+' Marktwert':'Zum Marktwert';
      $('dealFair')?.classList.toggle('over',!invalid&&tooHigh(slug,value));
      $('dealPreview').dataset.euros=invalid?'':projected;
      $('dealPreview').textContent=invalid?'':projected<0?euro(-projected)+' über Budget':euro(projected)+' übrig';
      $('dealPreview').classList.toggle('negative',projected<0);
    }
    function commit(value){
      change(s=>ClubPlan.changeDeal(league,s,type,slug,value));
      const target=$('dealRows').querySelector('[data-edit="'+slug+'"]');
      (target||$('dealViews').querySelector('[aria-pressed=true]')).focus({preventScroll:true});
    }
    form.oninput=preview;
    form.onsubmit=e=>{e.preventDefault();if(!form.querySelector('[data-apply]').disabled)commit(parseAmount(input.value))};
    form.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();closeEditor()}};
    form.querySelector('[data-cancel]').onclick=closeEditor;
    if(current)form.querySelector('[data-unplan]').onclick=()=>commit(null);
    preview();
    input.focus({preventScroll:true});
    input.select();
    form.scrollIntoView({block:'nearest'});
  }
  $('dealRows').onclick=e=>{
    if(e.target.closest('form'))return;
    const b=e.target.closest('button')||e.target.closest('.kcOffer')?.querySelector('[data-kprofile]');
    if(!b)return;
    const {order,edit,kprofile}=b.dataset;
    if(kprofile)return onProfile(b);
    if(edit)return openEditor(b);
    if(order){
      ascending=sort===order?!ascending:['minutesLeft','rank','name'].includes(order);
      sort=order;
      rows();
      syncLocation(true);
      $('dealRows').querySelector('[data-order="'+order+'"]').focus({preventScroll:true});
    }
  };
  return {id,league:()=>league,view,start,syncLocation,configure:hooks=>navigation=hooks,restoring:()=>restoring};
}
