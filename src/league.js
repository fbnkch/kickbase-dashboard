'use strict';
function createLeague({$,state,byId,held,pitch,prices,selection,applySelection,syncSlots,amount,decimal,money,name,position,profile,storageKey}){
  const key='kadercheck.league.26-27.v1';
  const wishes=new Set();
  const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  let proceeds=null;
  const budget=()=>Strategy.startBudget(held,proceeds);
  function save(){
    if(!state().original)return;
    const config=selection();
    if(!Number.isFinite(config.reserve))return;
    try{
      localStorage.setItem(storageKey(key),JSON.stringify({held:[...held],proceeds,queue:[...wishes],config}));
    }catch{$('leagueNote').textContent='Speichern im Browser fehlgeschlagen.'}
  }
  function reset(){
    held.clear();
    wishes.clear();
    proceeds=null;
    $('keepSearch').value=$('bankSearch').value=$('leagueNote').textContent='';
    let data={};
    if(state().original){
      try{data=JSON.parse(localStorage.getItem(storageKey(key))??localStorage.getItem(storageKey('kadercheck.room.26-27.v1')))||{}}
      catch{$('leagueNote').textContent='Gespeicherter Kader nicht lesbar.'}
    }
    for(const id of data.queue||[])if(byId(id))wishes.add(id);
    for(const [id,value] of data.held||[]){
      if(byId(id)&&Number.isSafeInteger(value)&&value>=0&&value+budget().basis<=100e6&&held.size<Strategy.keepLimit)held.set(id,value);
    }
    if(held.size===data.held?.length&&Number.isSafeInteger(data.proceeds)&&data.proceeds>=0)proceeds=data.proceeds;
    const config=data.config||{};
    const stars=(config.stars||[]).filter(s=>byId(s.slug)).slice(0,3);
    applySelection({...config,stars,budget:budget().capital,reserve:Number.isSafeInteger(config.reserve)?config.reserve:0});
    const active=byId($('profileQueue')?.dataset.slug);
    if(active)favorite(active);
  }
  function favorite(p){
    const button=$('profileQueue'),saved=wishes.has(p.slug);
    button.dataset.slug=p.slug;
    button.textContent=saved?'Gemerkt':'Merken';
    button.setAttribute('aria-pressed',String(saved));
    button.onclick=()=>{
      if(saved)wishes.delete(p.slug);else wishes.add(p.slug);
      save();
      favorite(p);
    };
  }
  const compact=n=>money(n).replace(' Mio.',' M');
  function row(p,cost,action,label,disabled=false){
    const detail=position(p)+(held.has(p.slug)?', Startkader':'');
    return `<div class="leagueRow"><button data-profile="${p.slug}">${name(p,detail)}</button>
      <b>${compact(cost)}</b><button class="leagueAction" data-${action}="${p.slug}" ${disabled?'disabled':''}>${label}</button></div>`;
  }
  function search(keep){
    const input=$(keep?'keepSearch':'bankSearch'),list=$(keep?'keepResults':'bankResults');
    list.replaceChildren();
    const query=normalize(input.value);
    if(!query||input.disabled)return;
    const {team,bench}=pitch.roster(),members=team.concat(bench),quotes=prices();
    const results=state().players.filter(p=>!held.has(p.slug)&&(keep||!members.includes(p))&&
      normalize(p.name+' '+p.club).includes(query)).slice(0,6);
    list.innerHTML=results.map(p=>{
      const over=keep&&budget().basis+p.price>100e6;
      const full=members.length>=Strategy.squadLimit&&!members.includes(p);
      return row(p,keep?p.price:quotes.get(p.slug).price,keep?'keep':'reserve',
        over?'Über 100 M':full?'Voll':keep?'Behalten':'+ Bank',over||full);
    }).join('')||'<p>Kein passender Spieler.</p>';
  }
  function show(){
    const {team,bench}=pitch.roster(),all=team.concat(bench);
    const quotes=prices(),price=p=>quotes.get(p.slug).price;
    const sum=players=>players.reduce((total,p)=>total+price(p),0);
    const {basis,sales,cash,capital}=budget();
    const reserve=selection().reserve,purchases=sum(all)-basis,free=capital-sum(all)-reserve;
    $('keepCount').textContent=held.size+' / '+Strategy.keepLimit;
    $('keepSearch').disabled=held.size>=Strategy.keepLimit;
    $('keepSearch').placeholder=$('keepSearch').disabled?'Drei Spieler ausgewählt':'Spieler zum Behalten suchen';
    $('keptPlayers').innerHTML=[...held].map(([id,value])=>row(byId(id),value,'sell','Verkaufen')).join('');
    $('keepCost').textContent=money(basis);
    $('proceeds').value=decimal(proceeds);
    $('proceeds').placeholder=decimal(sales);
    $('salesType').textContent=proceeds==null?'Geschätzt':'Für Schätzung leeren';
    $('afterSales').textContent=money(cash)+' €';
    $('squadCount').textContent=all.length+' / '+Strategy.squadLimit;
    $('squadBudget').innerHTML=`<div><small>${free<0?'Über Budget':'Verfügbar'}</small><strong id="leagueFree" data-euros="${free}" class="${free<0?'negative':'positive'}">${Number.isFinite(free)?money(Math.abs(free))+' €':'–'}</strong></div>
      <div><small>Geplante Käufe</small><b>${money(purchases)}</b></div>
      <div><small>Trading</small><b>${money(reserve)}</b></div>`;
    const member=p=>row(p,price(p),held.has(p.slug)?'sell':'remove',held.has(p.slug)?'Verkaufen':'Entfernen');
    $('starters').innerHTML=team.map(member).join('');
    $('benchCost').textContent=bench.length+' Spieler für '+money(sum(bench));
    $('bankSearch').disabled=all.length>=Strategy.squadLimit;
    $('bankSearch').placeholder=$('bankSearch').disabled?'Kader voll':'Spieler für die Bank suchen';
    $('reserves').innerHTML=bench.map(member).join('');
    $('wishes').hidden=!wishes.size;
    $('wishCount').textContent=wishes.size+' gemerkt';
    $('wishList').innerHTML=[...wishes].map(byId).map(p=>row(p,price(p),'forget','Streichen')).join('');
    search(true);
    search(false);
  }
  function refresh(){
    $('capital').value=decimal(budget().capital);
    syncSlots();
    save();
    show();
  }
  $('proceeds').oninput=()=>{
    const input=$('proceeds');
    const value=input.value.trim()?amount(input.id):null;
    const invalid=Number.isNaN(value);
    input.setCustomValidity(invalid?'Bitte einen positiven Betrag oder 0 eingeben.':'');
    if(invalid){$('salesType').textContent='Ungültiger Wert, gerechnet mit '+money(budget().sales);return}
    const raw=input.value;
    proceeds=value;
    $('leagueNote').textContent='';
    refresh();
    input.value=raw;
  };
  $('proceeds').onblur=()=>{
    const input=$('proceeds');
    input.setCustomValidity('');
    input.value=decimal(proceeds);
    $('salesType').textContent=proceeds==null?'Geschätzt':'Für Schätzung leeren';
  };
  $('keepSearch').oninput=()=>search(true);
  $('bankSearch').oninput=()=>search(false);
  $('toPitch').onclick=()=>$('fieldMode').click();
  $('league').onclick=e=>{
    const action=e.target.closest('button')?.dataset;
    if(!action)return;
    if(action.profile)return profile(byId(action.profile),'league');
    if(action.forget){wishes.delete(action.forget);save();show();return}
    const p=byId(action.keep||action.sell||action.remove||action.reserve);
    if(!p)return;
    const {team,bench}=pitch.roster();
    const present=team.includes(p)||bench.includes(p);
    if(!present&&team.length+bench.length>=Strategy.squadLimit)return;
    if(action.keep||action.sell){
      if(action.keep){
        if(held.size>=Strategy.keepLimit||budget().basis+p.price>100e6)return;
        held.set(p.slug,p.price);
      }else held.delete(p.slug);
      if(proceeds!==null)$('leagueNote').textContent='Startkader geändert. Bitte den Verkaufserlös neu prüfen.';
      proceeds=null;
      $('proceeds').setCustomValidity('');
      $('keepSearch').value='';
    }
    if(action.reserve)$('bankSearch').value='';
    pitch.editRoster(p,action.keep?'keep':action.reserve?'reserve':'remove');
    refresh();
  };
  return {show,reset,save,favorite};
}
