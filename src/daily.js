'use strict';
// A separate overlay keeps the historical season and the CSV importer reproducible.
const Daily=(()=>{
  const feed=typeof dailyData==='undefined'?null:dailyData;
  const market=feed?.market?.data, medical=feed?.medical?.data;
  const date=(iso,time=false)=>new Date(iso).toLocaleString('de-DE',{
    timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',year:'numeric',
    ...(time?{hour:'2-digit',minute:'2-digit'}:{})
  });
  const missingPrices=market?.missing?snapshot.filter(p=>!market.rows[p.slug]).map(p=>p.name):[];
  const marketDate=market?date(market.asOf):snapshot[0].marketDate;
  const medicalDate=medical?date(medical.asOf):teamNews.asOf;
  const games=feed?.schedule?.data?.games||[...fixtures,...laterGames];
  let closed=0;
  while(closed<34 && games.filter(g=>g.round===closed+1 && g.hg!=null).length===9)closed++;
  const live=SeasonImport.rounds?null:accountSeason(snapshot,window.LeagueData?.leagues||[],market,marketDate);
  const initialLeague=location.hash.slice(1).split('/')[1]?.split('?')[0];
  if(live){
    // Forecast, availability and team analysis must never see demo performances.
    snapshot.splice(0,snapshot.length,...live.forLeague(initialLeague));
    for(const slug of Object.keys(historyData))delete historyData[slug];
  }
  const roster=live?snapshot:market?snapshot.map(p=>{
    const current=market.rows[p.slug];
    if(!current)return {...p,stalePrice:true,change:null,week:null};
    const {price,week,change,total}=current;
    return {...p,price,week,change,marketDate,reportedPoints:total};
  }):snapshot;
  const signals={...teamNews.signals};
  if(medical){
    for(const p of snapshot){
      const old=signals[p.slug]||{};
      const current=medical.rows[p.slug];
      const next={...old};
      if(!current){
        for(const key of ['status','news','note','through','report'])delete next[key];
      }else{
        next.status=current.status;
        next.news=current.news;
        if(!['Verletzung','Aufbautraining'].includes(current.status)){
          for(const key of ['note','through','report'])delete next[key];
        }
      }
      // The original lineup flags and DFB bans refer to matchday 14 only.
      if(closed>=14){
        for(const key of ['flag','ban','yellow','li','bt'])delete next[key];
      }
      signals[p.slug]=next;
    }
  }
  const articles=feed?.news?.data?.rows;
  function newsFor(player){
    if(!articles)return null;
    const entry=articles[player.slug];
    if(!entry||entry.club!==player.club||!snapshot.some(p=>p.slug===player.slug&&p.name===player.name&&p.club===player.club))return null;
    return entry;
  }
  function status(){
    const box=document.getElementById('updates');
    const summary=box.querySelector('summary');
    const list=box.querySelector('dl');
    const failures=[];
    for(const [key,title] of [['market','Marktwerte'],['medical','Personal'],['schedule','Spielplan'],['news','Spielernews'],['headlines','Bundesliga-News'],['lineups','Aufstellungen']]){
      const source=feed?.[key], data=source?.data;
      const label=document.createElement('dt'), value=document.createElement('dd');
      label.textContent=title;
      if(data){
        const note=key==='headlines'?data.items.length+' Meldungen':key==='lineups'?Object.keys(data.rows).length+' Vereine':key==='news'?Object.values(data.rows).filter(row=>row.items.length).length+' Spieler mit News':
          key==='schedule'?data.finished+' Endstände':Object.keys(data.rows).length+' Spieler';
        const extra=data.unmapped?', '+data.unmapped+' ohne Zuordnung':'';
        value.textContent=date(data.asOf,true)+', '+note+extra;
        if(data.missing){
          value.textContent+=', '+data.missing+(data.missing===1?' Preis fehlt':' Preise fehlen');
          if(key==='market'&&missingPrices.length>0&&missingPrices.length<=3)value.textContent+=' ('+missingPrices.join(', ')+')';
        }
        if(key==='market')value.textContent+=', geprüft '+date(source.checked,true);
        if(data.pending)value.textContent+=', '+data.pending+' Profile offen';
        if(data.failed)value.textContent+=', '+data.failed+' Abruffehler';
      }else value.textContent=key==='schedule'?'Spielplan vom 16.12.2026':'Noch nicht geladen';
      if(!data||source.error||data.failed||Date.now()-Date.parse(data.asOf)>36*3600000){
        failures.push(title);
        value.className='warn';
        if(source?.error&&!data?.failed)value.textContent+=', Fehler beim Abruf';
        else if(data&&!data.failed)value.textContent+=', älter als 36 Stunden';
      }
      else if(data.missing){
        failures.push(title);
        value.className='partial';
      }
      list.append(label,value);
    }
    const privateData=window.LeagueData;
    for(const league of privateData?.leagues||[]){
      const label=document.createElement('dt'),value=document.createElement('dd');
      label.textContent=league.name;
      const [day,clock]=league.stamp.split(' ');
      value.textContent=day.split('-').reverse().join('.')+', '+clock+' Uhr, '+league.squad.length+' Spieler, '+league.market.length+' Angebote';
      const failed=privateData.sync?.failed?.includes(league.id);
      if(failed||Date.now()-Date.parse(league.stamp.replace(' ','T'))>24*3600000){
        failures.push(league.name);
        value.className='warn';
        const issue=privateData.sync?.issues?.[league.id];
        value.textContent+=failed?', '+(issue||'Abgleich fehlgeschlagen'):', älter als 24 Stunden';
      }
      list.append(label,value);
    }
    if(window.communityEdition&&privateData?.sync?.failed?.length){
      failures.push('Liga-Abgleich');
      const label=document.createElement('dt'),value=document.createElement('dd');
      label.textContent='Kickbase';
      value.className='warn';
      value.textContent=privateData.sync.failed.includes('anmeldung')?'Melde dich beim nächsten Abgleich im Kickbase-Fenster an.':
        [...new Set(Object.values(privateData.sync.issues||{}))].join(', ')||'Liga nicht eindeutig zugeordnet oder unvollständig geladen.';
      list.append(label,value);
    }
    summary.textContent='Datencheck';
    if(failures.length){
      summary.textContent+=', '+failures.length+(failures.length===1?' Hinweis':' Hinweise');
      summary.title=failures.join(', ');
      summary.classList.add(list.querySelector('.warn')?'warn':'partial');
    }
    const last=Math.max(...games.filter(g=>g.hg!=null).map(g=>g.round));
    const scores=games.filter(g=>g.round===last&&g.hg!=null);
    document.getElementById('finals').textContent='ST '+last+', '+scores.map(g=>g.home+' '+g.hg+'∶'+g.ag+' '+g.away).join(', ');
  }
  status();
  return {roster,live,newsFor,headlines:feed?.headlines,lineups:feed?.lineups,articles,texts:feed?.texts||{},fullTexts:!!feed?.fullTexts,articlesLoaded:!!articles,newsError:!!feed?.news?.error&&feed.news.checked!==feed.at,news:{...teamNews,signals},marketDate,medicalDate,games,closed};
})();
