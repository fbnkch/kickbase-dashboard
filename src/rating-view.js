'use strict';
// Ansicht „Rating“: Rangliste mit Abweichung vom Üblichen und Diagramm Preis gegen Leistung.
function createRatings({$,number,safe,positions,portrait,crest,state,worth,fair,league,open,changed}){
  const pageSize=20,faces=30;
  const columns={price:'Mio. €',max:'Fair bis',season:'Saison',form:'Form',forecast:'Prognose',score:'Rating'};
  const hints={
    price:'Marktwert',
    max:'Bis zu diesem Preis in Mio. € ist seine Leistung noch fair bezahlt',
    season:'Punkte pro Spieltag, verglichen mit Spielern derselben Position zum gleichen Preis',
    form:'Punkte pro Spieltag in den letzten fünf, verpasste Spiele zählen null',
    forecast:'xPts pro Spieltag in den nächsten fünf',
    score:'1 bis 99, 50 ist üblich für den Preis'
  };
  const signed=n=>(Math.round(n)>0?'+':'')+number(Math.round(n),0);
  const tone=n=>Math.round(n)>0?'positive':Math.round(n)<0?'negative':'';
  let group='all',sort='score',descending=true,limit=pageSize,rows=[];
  function groups(){
    const l=league();
    return {all:null,market:l&&new Set(l.market.map(p=>p.slug)),squad:l&&new Set(l.squad.map(p=>p.slug))};
  }
  const read={
    price:p=>p.price,max:p=>p.rating?.max,score:p=>p.rating?.score,
    season:p=>p.rating?.parts.season?.diff,form:p=>p.rating?.parts.form?.diff,forecast:p=>p.rating?.parts.forecast?.diff
  };
  function part(p,key){
    const x=p.rating?.parts[key];
    return x?`<span title="${number(x.value,0)} Punkte pro Spieltag, üblich ${number(x.usual,0)}"><b class="${tone(x.diff)}">${signed(x.diff)}</b><small>${number(x.value,0)}<i> Pkt.</i></small></span>`:'<span>–</span>';
  }
  function list(){
    const head=Object.entries(columns).map(([key,label])=>`<button data-sort="${key}" title="${hints[key]}" aria-label="Nach ${label} sortieren${sort===key?(descending?', absteigend':', aufsteigend'):''}" ${sort===key?'data-sorted':''}>${label}${sort===key?` <i class="ico ico-sort-${descending?'down':'up'}" aria-hidden="true"></i>`:''}</button>`).join('');
    // Ohne Einzelspiele gibt es nur den Saisonwert.
    $('ratingList').classList.toggle('seasonOnly',!state().players.some(p=>p.rating?.parts.form||p.rating?.parts.forecast));
    $('ratingList').innerHTML=`<div class="ratingRow ratingHead"><span>Spieler</span>${head}</div>`+(rows.slice(0,limit).map(p=>{
      const out=p.games?.[0]?.out?p.games[0].reason:'';
      return `<button class="ratingRow" data-player="${p.slug}">
        <span class="identity"><span class="face">${portrait(p)}${crest(p.club)}</span><span class="identityText"><strong>${safe(p.name)}</strong><small><span class="pos">${positions[p.pos]}</span> ${safe(p.club)}</small>${out?`<small class="negative">${safe(out)}</small>`:''}</span></span>
        <span>${number(p.price/1e6,1)}</span><b class="${p.rating?.max>=p.price?'positive':p.rating?'negative':''}">${fair(p)}</b>${part(p,'season')}${part(p,'form')}${part(p,'forecast')}
        <span class="ratingScore">${worth(p)}<small>${p.rating?p.rating.label:''}</small></span></button>`;
    }).join('')||'<p class="empty">Keine Treffer</p>');
    $('ratingMore').hidden=rows.length<=limit;
  }
  function chart(){
    const rated=rows.filter(p=>p.rating),top=Math.max(20e6,...rated.map(p=>p.price)),range=Math.max(20,...rated.map(p=>Math.abs(p.rating.diff)))*1.12;
    const x=price=>7+86*Math.sqrt(price/top),y=diff=>50-46*diff/range;
    const ticks=[1,5,10,20,30,40,60,80].filter(n=>n*1e6<=top);
    const portraits=rated.length<=faces;
    $('ratingPlot').classList.toggle('hasFaces',portraits);
    $('ratingPlot').innerHTML=`<i class="ratingZero"></i><span class="ratingUp">Mehr als üblich</span><span class="ratingDown">Weniger als üblich</span>`+
      rated.map(p=>`<button tabindex="-1" class="ratingDot f${p.rating.level}" data-player="${p.slug}" style="left:${x(p.price).toFixed(1)}%;top:${y(p.rating.diff).toFixed(1)}%" title="${safe(p.name)}, ${number(p.price/1e6,1)} Mio. €
Rating ${p.rating.score}, ${p.rating.label}
Fair bis ${fair(p)} Mio. €
${signed(p.rating.diff)} Punkte pro Spieltag gegenüber üblich" aria-label="${safe(p.name)}, Rating ${p.rating.score}">${portraits?portrait(p):''}</button>`).join('');
    $('ratingTicks').innerHTML=ticks.map(n=>`<span style="left:${x(n*1e6).toFixed(1)}%">${n}</span>`).join('');
  }
  function render(){
    const sets=groups();
    for(const key of ['market','squad'])$('ratingGroups').querySelector(`[data-group=${key}]`).hidden=!sets[key]?.size;
    if(group!=='all'&&!sets[group]?.size)group='all';
    for(const button of $('ratingGroups').children)button.setAttribute('aria-pressed',String(button.dataset.group===group));
    const pos=$('ratingPos').value,cap=Number($('ratingMax').value)*1e6,own=sets[group];
    // In der ganzen Liga stehen nur bewertete Spieler, in Kader und Markt auch die übrigen.
    rows=state().players.filter(p=>(own?own.has(p.slug):p.rating)&&(!pos||p.pos===pos)&&(!cap||p.price<=cap));
    const sign=descending?-1:1,value=read[sort];
    rows.sort((a,b)=>{
      const x=value(a),y=value(b);
      if(x==null||y==null)return Number(x==null)-Number(y==null);
      return sign*(x-y)||b.price-a.price||a.name.localeCompare(b.name,'de');
    });
    $('ratingCount').textContent=rows.length+' Spieler';
    list();
    chart();
  }
  function mark(slug){
    for(const node of $('ratings').querySelectorAll('.marked'))node.classList.remove('marked');
    if(slug)for(const node of $('ratings').querySelectorAll(`[data-player="${slug}"]`))node.classList.add('marked');
  }
  $('ratings').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const {player,sort:key,group:next}=b.dataset;
    if(player)return open(state().players.find(p=>p.slug===player));
    if(next){group=next;limit=pageSize}
    else if(key){descending=sort===key?!descending:true;sort=key}
    else if(b.id==='ratingMore'){
      const first=limit;
      limit+=pageSize;
      render();
      $('ratingList').querySelectorAll('[data-player]')[first]?.focus();
      return changed();
    }
    render();
    if(key)$('ratingList').querySelector(`[data-sort=${key}]`).focus({preventScroll:true});
    changed();
  };
  $('ratings').onpointerover=e=>mark(e.target.closest('[data-player]')?.dataset.player);
  $('ratings').onpointerleave=()=>mark();
  for(const id of ['ratingPos','ratingMax'])$(id).onchange=()=>{limit=pageSize;render();changed()};
  function restore(params=new URLSearchParams()){
    group=['market','squad'].includes(params.get('auswahl'))?params.get('auswahl'):'all';
    const raw=params.get('sort')||'score',key=raw.replace(/^-/,'');
    sort=Object.hasOwn(columns,key)?key:'score';
    descending=!raw.startsWith('-');
    limit=Math.max(pageSize,Math.min(1000,parseInt(params.get('anzahl'),10)||0));
    for(const [id,name] of [['ratingPos','position'],['ratingMax','max']]){
      const value=params.get(name)||'';
      $(id).value=[...$(id).options].some(option=>option.value===value)?value:'';
    }
  }
  return {show:render,restore,reset:restore,
    read(){
      const params=new URLSearchParams();
      if(group!=='all')params.set('auswahl',group);
      if($('ratingPos').value)params.set('position',$('ratingPos').value);
      if($('ratingMax').value)params.set('max',$('ratingMax').value);
      if(sort!=='score'||!descending)params.set('sort',(descending?'':'-')+sort);
      if(limit>pageSize)params.set('anzahl',limit);
      return params;
    }};
}
