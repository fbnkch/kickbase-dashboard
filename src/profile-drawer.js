(function(){
  'use strict';
  const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const number=(value,places=0)=>Number.isFinite(value)?value.toLocaleString('de-DE',{maximumFractionDigits:places}):'–';
  const euro=value=>Number.isFinite(value)?number(value)+' €':'–';
  const signed=value=>(value>0?'+':'')+number(value);
  let dialog,player,context,helpers,returnFocus,selectedRound;
  const actions=()=>Array.isArray(window.LeagueData?.actions)?window.LeagueData.actions:[];
  function playerActions(){
    return actions().filter(row=>row.spieler===player.slug||row.spieler===player.name);
  }
  function ensure(){
    if(dialog)return;
    dialog=document.createElement('dialog');
    dialog.id='leagueProfileDrawer';
    dialog.className='profileDrawer';
    dialog.setAttribute('aria-labelledby','drawerPlayerName');
    dialog.innerHTML='<div class="drawerToolbar"><button type="button" class="iconButton" data-drawer-back aria-label="Zum Profil" title="Zum Profil" hidden><i class="ico ico-back" aria-hidden="true"></i></button><button type="button" class="iconButton" data-drawer-close aria-label="Spielerprofil schließen" title="Schließen"><i class="ico ico-x" aria-hidden="true"></i></button></div><div class="drawerContent"></div>';
    document.body.append(dialog);
    dialog.addEventListener('click',event=>{
      if(event.target===dialog){
        const bounds=dialog.getBoundingClientRect();
        if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();
      }
      if(event.target.closest('[data-drawer-close]'))dialog.close();
      if(event.target.closest('[data-analysis]')){
        returnFocus=null;
        dialog.close();
        helpers.full(player);
      }
      if(event.target.closest('[data-drawer-back]')){selectedRound=null;render();dialog.querySelector('[data-drawer-round="'+lastRound+'"]')?.focus();}
      const round=event.target.closest('[data-drawer-round]');
      if(round){selectedRound=Number(round.dataset.drawerRound);lastRound=selectedRound;render();dialog.querySelector('[data-drawer-back]').focus();}
    });
    dialog.addEventListener('cancel',event=>{
      if(selectedRound!=null){event.preventDefault();selectedRound=null;render();dialog.querySelector('[data-drawer-round="'+lastRound+'"]')?.focus();}
    });
    dialog.addEventListener('close',()=>{document.body.classList.remove('profileDrawerOpen');if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});});
  }
  let lastRound;
  function heading(){
    return `<div class="drawerHero"><div class="drawerPortrait">${helpers.portrait(player)}</div><div><div class="drawerClub">${helpers.crest(context.club||player.club)}<span>${escape(context.club||player.club||'Verein unbekannt')}</span><span>${escape(context.position||player.pos||'')}</span></div><h2 id="drawerPlayerName">${escape(context.name||player.name)}</h2><strong class="drawerPrice">${euro(context.price??player.price)}</strong>${context.status?`<p class="drawerStatus" data-state="${escape(context.status)}">${context.status==='spielt nicht'?'Spielt nicht':'Startelf '+escape(context.status)}</p>`:''}</div></div>`;
  }
  function history(){
    const game=player.game||[];
    const sourceRounds=playerActions().map(row=>Number(row.spieltag));
    const count=Math.max(game.length,...sourceRounds,0);
    if(!count)return '<p class="drawerNote">Keine Spieltagswerte</p>';
    const value=round=>{
      const rows=playerActions().filter(row=>Number(row.spieltag)===round);
      return rows.length?rows.reduce((sum,row)=>sum+Number(row.punkte||0),0):game[round-1];
    };
    const values=Array.from({length:count},(_,i)=>value(i+1));
    const scores=values.filter(Number.isFinite);
    if(!scores.length)return '<p class="drawerNote">Keine Spieltagswerte</p>';
    const best=Math.max(...scores),low=Math.min(0,...scores);
    const scale=90/Math.max(1,Math.max(0,best)-low);
    const summary=`Höchste Wertung bis Spieltag ${count}. ${number(best)} Punkte am ${values.indexOf(best)+1}. Spieltag.`;
    return `<div class="drawerChart" role="group" aria-label="${summary} Spieltag für Details auswählen." style="--zero:${-low*scale}px">${values.map((points,i)=>{
      const known=Number.isFinite(points);
      return `<button type="button" data-drawer-round="${i+1}" aria-label="Spieltag ${i+1}, ${known?number(points)+' Punkte':'kein Einzelwert'}"><span>${known?number(points):'–'}</span><span class="drawerBarTrack"><i class="${points<0?'negativeBar':''}" style="height:${known&&points?Math.max(1,Math.abs(points)*scale):0}px"></i></span><small>${i+1}</small></button>`;
    }).join('')}</div>`;
  }
  function overview(){
    const latest=['price','avg','points'].some(key=>context[key]!=null);
    const rows=playerActions();
    const stamp=context.stamp?.slice(0,10).split('-').reverse().join('.')||'23.12.2026';
    const fields=[
      ['Einstandswert',context.profit!=null?context.price-context.profit:null],
      ['Eigenes Gebot',context.bid],['Forderung',context.sale?.ask],['Bestes Angebot',context.sale?.offer]
    ].filter(([,v])=>Number.isFinite(v));
    return `${heading()}
      <section class="drawerStats" aria-label="Spielerwerte">
        <div><small>Punkte</small><strong>${number(context.points??player.points)}</strong></div>
        <div><small>Ø Punkte</small><strong>${number(context.avg??player.mean,1)}</strong></div>
        ${Number.isFinite(player.weighted)?`<div title="Prognose pro Spieltag"><small>xPts / ST</small><strong>${number(player.weighted,1)}</strong></div>`:''}
        ${player.rating?`<div><small>Rating</small><strong>${helpers.worth(player)}</strong></div><div><small>Fair bis</small><strong>${player.rating.max?helpers.fair(player)+' Mio. €':'–'}</strong></div>`:''}
        ${context.profit!=null?`<div><small>Gewinn</small><strong class="${context.profit<0?'negative':'positive'}">${signed(context.profit)} €</strong></div>`:''}
      </section>
      <p class="drawerNote">${latest?'Stand '+escape(stamp):'Bis ST '+helpers.rounds}</p>
      <section><h3>Punkte</h3>${history()}
        ${rows.length?`<button class="drawerShortcut" type="button" data-drawer-round="${rows[0].spieltag}">ST ${rows[0].spieltag} im Detail <i class="ico ico-right" aria-hidden="true"></i></button>`:''}
      </section>
      ${fields.length?`<section class="drawerModel"><h3>Transfers</h3><dl>${fields.map(([title,value])=>`<div><dt>${title}</dt><dd>${euro(value)}</dd></div>`).join('')}</dl></section>`:''}
      ${player.summaryOnly?`<section class="drawerModel"><p>xPts brauchen Einzelspiele</p><button class="drawerShortcut" data-analysis>Analyse <i class="ico ico-right" aria-hidden="true"></i></button></section>`:player.game?.length?`<section class="drawerModel"><h3>Saisonmodell bis ST ${helpers.rounds}</h3>
        ${Number.isFinite(player.mean)?`<dl><div><dt>Ø Punkte</dt><dd>${number(player.mean,1)}</dd></div>
        <div><dt>Ø xPts Saison</dt><dd>${number(player.adjusted,1)}</dd></div>
        <div><dt>xPts / ST</dt><dd>${number(player.weighted,1)}</dd></div></dl>`:''}
        ${helpers.full?'<button class="drawerShortcut" data-analysis>Analyse <i class="ico ico-right" aria-hidden="true"></i></button>':''}
      </section>`:''}`;
  }
  function roundView(){
    const rows=playerActions().filter(row=>Number(row.spieltag)===selectedRound);
    const sum=items=>items.reduce((acc,row)=>acc+Number(row.punkte),0);
    const points=rows.length?sum(rows):player.game?.[selectedRound-1];
    const detail=helpers.roundDetail?helpers.roundDetail(player,selectedRound-1):'';
    const source=helpers.daySource?helpers.daySource(player,selectedRound-1):'';
    const groups=[...new Set(rows.map(row=>row.gruppe))];
    const withdrawn=rows.reduce((n,r)=>n+Number(r.zurueckgenommen),0);
    return `${heading()}<section class="drawerRound">
      <h3>Spieltag ${selectedRound}</h3>
      <p class="drawerRoundTotal">${Number.isFinite(points)?number(points)+' Punkte':'Kein Einzelwert'}</p>
      ${detail?`<p>${escape(detail)} ${source}</p>`:''}
      ${rows.length?`<p class="drawerNote">${withdrawn} zurückgenommen</p>
        ${groups.map(group=>{
          const items=rows.filter(row=>row.gruppe===group);
          return `<div class="drawerActionGroup"><h4>${escape(group)} <span>${signed(sum(items))}</span></h4>
            <ul>${items.map(row=>`<li><div><strong>${escape(row.aktion)}</strong>
              <small>${number(row.gewertet)} × ${number(row.einzelpunkte)} Pkt.${row.zurueckgenommen?`, ${number(row.zurueckgenommen)} zurückgenommen`:''}</small></div>
              <b class="${row.punkte<0?'negative':''}">${signed(row.punkte)}</b></li>`).join('')}</ul></div>`;
        }).join('')}`:'<p class="drawerNote">Keine Einzelaktionen</p>'}
      </section>`;
  }
  function render(){
    dialog.querySelector('[data-drawer-back]').hidden=selectedRound==null;
    dialog.querySelector('.drawerContent').innerHTML=selectedRound==null?overview():roundView();
    dialog.scrollTop=0;
  }
  window.ProfileDrawer={
    open(p,local={},tools={}){
      ensure();
      if(!dialog.open)returnFocus=document.activeElement;
      player=p;context=local||{};helpers=tools;selectedRound=null;lastRound=null;
      render();
      if(!dialog.open)dialog.showModal();
      const chart=dialog.querySelector('.drawerChart');
      if(chart)chart.scrollLeft=chart.scrollWidth;
      document.body.classList.add('profileDrawerOpen');
      dialog.querySelector('[data-drawer-close]').focus({preventScroll:true});
    },
    close(){dialog?.close();}
  };
})();
