'use strict';
// Bereiche, Trading, Rücksprung aus Profilen und die Adresse in der Navigation.
function createViews({$,number,countLabel,difference,safe,positions,portrait,crest,money,state,openPlayer,codes,worth,fair,navigation,teams,news,changeLeague}){
  const watch=new Set();
  const panels={newsTab:'bundesligaNews',teamsTab:'teams',playersTab:'scout',ratingTab:'ratings',tradeTab:'trades',clubTab:'clubSquad',dealsTab:'clubMarket',reviewTab:'clubReview'};
  const byId=id=>state().players.find(p=>p.slug===id);
  const position=p=>`<span class="pos">${positions[p.pos]}</span> ${safe(p.club)}`;
  const name=(p,detail)=>`<span class="identity"><span class="face">${portrait(p)}${crest(p.club)}</span><span class="identityText"><strong>${safe(p.name)}</strong><small>${detail}</small></span></span>`;
  let profileState=null,openingProfile=false;
  const clubs=createClubView({$,state,safe,number,money,portrait,crest,positions,codes,worth,fair,show,reset,changeLeague});
  const ratings=createRatings({$,number,safe,positions,portrait,crest,state,worth,fair,league:clubs.league,open:p=>profile(p,'rating'),changed:()=>clubs.syncLocation(true)});
  function show(id){
    clubs.view(id);
    for(const [tab,panel] of Object.entries(panels)){
      $(tab).setAttribute('aria-pressed',String(tab===id));
      $(panel).hidden=tab!==id;
    }
    if(id==='ratingTab')ratings.show();
    if(id==='teamsTab')teams.show();
    if(id==='newsTab')news.show();
    if(id==='tradeTab')renderMarket();
  }
  for(const id of Object.keys(panels))$(id).onclick=()=>{profileState=null;show(id);clubs.syncLocation();window.scrollTo(0,0)};

  const tradingPage=20;
  let tradingLimit=tradingPage;
  function renderMarket(){
    const {players,original}=state();
    const filter=$('tradeFilter').value,sort=$('tradeSort').value,limit=Number($('tradeLimit').value)*1e6;
    const rows=players.filter(p=>(!limit||p.price<=limit)&&(filter==='watch'?watch.has(p.slug):Strategy.trade(p,filter)));
    const score=p=>sort==='price'?-p.price:p[sort]??-Infinity;
    rows.sort((a,b)=>score(b)-score(a)||(b.mean??-Infinity)-(a.mean??-Infinity)||a.name.localeCompare(b.name,'de'));
    $('marketDate').textContent=original&&Daily.marketDate===Daily.medicalDate?Daily.marketDate:
      (original?'Markt '+Daily.marketDate:'CSV')+', Personal '+Daily.medicalDate;
    $('tradeFilter').title=filter==='watch'?'Gilt bis zum Neuladen':'';
    $('watchCount').textContent=rows.length+' Spieler'+(watch.size?', '+watch.size+' gemerkt':'');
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
          <button class="watch" data-watch="${p.slug}" title="Merken" aria-label="${safe(p.name)} merken" aria-pressed="${watch.has(p.slug)}"><i class="ico ico-star" aria-hidden="true"></i></button></div>`;
      }).join('')||'<p class="planMessage">Keine Treffer</p>');
    $('tradeMore').hidden=rows.length<=tradingLimit;
  }
  $('tradeMore').onclick=()=>{
    const first=tradingLimit;
    tradingLimit+=tradingPage;
    renderMarket();
    clubs.syncLocation(true);
    $('market').querySelectorAll('[data-player]')[first]?.focus();
  };
  for(const id of ['tradeFilter','tradeSort','tradeLimit'])$(id).onchange=()=>{tradingLimit=tradingPage;renderMarket()};
  function profile(p,origin,returnHash){
    if(returnHash===undefined){clubs.syncLocation();returnHash=location.hash}
    const localRoute=/^#(kader|transfers|teams|news|spieler|rating|trading)\/([^/?#]+)(?:\/(?:buy|bids|sell))?(?:\?[^#]*)?$/.exec(returnHash);
    const publicRoute=localRoute?.[2]==='lokal'&&!clubs.id();
    if(!publicRoute&&(!localRoute||!window.LeagueData?.leagues.some(row=>row.id===localRoute[2])))returnHash='#spieler/'+(clubs.id()||'lokal');
    const names={lineup:['Aufstellung','zur Aufstellung'],market:['Trading','zum Trading'],club:['Kader','zum Kader'],rating:['Rating','zum Rating']};
    const [label,target]=names[origin]||names.club;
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
    back.innerHTML='<i class="ico ico-back" aria-hidden="true"></i>'+label;
    back.setAttribute('aria-label','Zurück '+target);
    back.onclick=()=>{
      if(history.state?.profileFrom===returnHash){history.back();return}
      history.replaceState(null,'',returnHash);
      window.dispatchEvent(new PopStateEvent('popstate'));
      const panel={lineup:'lineupPanel',market:'market',rating:'ratings'}[origin];
      if(panel)$(panel).querySelector('[data-player="'+p.slug+'"]')?.focus({preventScroll:true});
      window.scrollTo(0,scroll);
    };
  }
  $('market').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const {player,watch:id}=b.dataset;
    if(player)profile(byId(player),'market');
    if(id){
      if(watch.has(id))watch.delete(id);else watch.add(id);
      renderMarket();
      ($('market').querySelector('[data-watch="'+id+'"]')||$('tradeFilter')).focus({preventScroll:true});
    }
  };
  function reset(){
    watch.clear();
    ratings.reset();
    $('tradeFilter').value='rehab';
    $('tradeLimit').value='';
    $('tradeSort').value='dayRate';
    show('playersTab');
  }
  const defaults={tradeFilter:'rehab',tradeSort:'dayRate',tradeLimit:''};
  function readNavigation(tab){
    if(tab==='teamsTab')return teams.read();
    if(tab==='newsTab')return news.read();
    if(tab==='ratingTab')return ratings.read();
    const params=tab==='playersTab'?navigation.read():new URLSearchParams();
    if(tab==='tradeTab')for(const [id,value] of Object.entries(defaults))if($(id).value!==value)params.set(id,$(id).value);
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
    leagueParams(params){
      for(const id of ['spielerprofil','herkunft','zurueck','auswahl'])params.delete(id);
      return params;
    },
    restore(tab,params=new URLSearchParams()){
      profileState=null;
      if(tab==='teamsTab')teams.restore(params);
      if(tab==='newsTab')news.restore(params);
      if(tab==='ratingTab')ratings.restore(params);
      if(tab==='playersTab')navigation.restore(params);
      if(tab!=='tradeTab')return;
      tradingLimit=Math.max(tradingPage,Math.min(1000,parseInt(params.get('anzahl'),10)||0));
      for(const [id,fallback] of Object.entries(defaults)){
        const value=params.get(id)??fallback;
        if([...$(id).options].some(option=>option.value===value))$(id).value=value;
      }
    },
    afterRestore(params){
      const p=byId(params.get('spielerprofil'));
      if(p)profile(p,params.get('herkunft')||'club',params.get('zurueck')||'#spieler/'+clubs.id());
      navigation.afterRestore?.(params);
    }
  });
  for(const id of ['scout','trades']){
    for(const event of ['input','change'])$(id).addEventListener(event,e=>{
      if(!openingProfile&&e.target.matches('input,select')){profileState=null;clubs.syncLocation()}
    });
  }
  $('scout').addEventListener('click',e=>{
    if(!openingProfile&&e.target.closest('#filters,#clear,#review,#matchups,#list button')){profileState=null;clubs.syncLocation()}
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
  return {reset,show,navigate,start:clubs.start,profile,syncLocation:clubs.syncLocation};
}
