'use strict';
function createPointsRadar({$,number,safe,crest,portrait}){
  const dialog=$('pointsRadar'), table=$('radarTable'), plot=$('radarPlot');
  const picker=$('radarPeers');
  let player,pool,second,showValues,actions,period;
  function format(axis,raw=showValues){
    if(!raw)return number(axis.percentile);
    if(axis.value==null)return '–';
    return number(axis.value,actions||axis.key==='ppm'?2:1)+(axis.key.startsWith('over')?' %':'');
  }
  function chart(profiles,indices){
    const radius=114;
    const point=(i,r)=>{
      const angle=Math.PI*2*i/indices.length-Math.PI/2;
      return [Math.cos(angle)*r,Math.sin(angle)*r].map(n=>Number(n.toFixed(2)));
    };
    const grid=[100,75,50,25].map(level=>`<circle class="radarRing" r="${radius*level/100}" ${level===50?'stroke-dasharray="3 3"':''}/>`).join('');
    const rays=indices.map((_,i)=>{
      const [x,y]=point(i,radius);
      return `<line x2="${x}" y2="${y}"/>`;
    }).join('');
    const shapes=profiles.map(({axes,p},j)=>{
      const coords=indices.map((index,i)=>point(i,radius*axes[index].percentile/100));
      const dots=coords.map(([x,y],i)=>{
        const axis=axes[indices[i]];
        const tip=safe(p.name)+', '+axis.label+' '+format(axis,true)+(actions?' / 90 Min.':'')+', Perzentil '+format(axis,false)+' (n = '+axis.count+')';
        return `<rect class="radarDot" x="${x-3}" y="${y-3}" width="6" height="6"><title>${tip}</title></rect>`;
      }).join('');
      return `<g class="radarSeries s${j}"><polygon class="radarShape" points="${coords.map(q=>q.join(',')).join(' ')}"/>${dots}</g>`;
    }).join('');
    const labels=indices.map((index,i)=>{
      const [x,y]=point(i,radius+14);
      const labelY=y+(y<0?-7:4);
      const align=Math.abs(x)<20?'middle':x>0?'start':'end';
      const values=profiles.map(({axes},j)=>`<tspan class="s${j}">${format(axes[index])}</tspan>`).join(' / ');
      return `<text x="${x}" y="${labelY}" text-anchor="${align}" class="radarLabel">${profiles[0].axes[index].label}<tspan x="${x}" dy="16" class="radarNumbers">${values}</tspan></text>`;
    }).join('');
    return `<svg class="radarChart" viewBox="-226 -162 452 324" role="img" aria-label="Positionsperzentile von ${profiles.map(d=>safe(d.p.name)).join(' und ')}">
      <g class="radarGrid">${grid}${rays}</g>${shapes}${labels}</svg>`;
  }
  function identity(p){
    return `<div class="radarPlayer">${portrait(p)}<span>${safe(p.name)}<small>${safe(p.club)}, ${p.apps} Sp.${actions?', '+number(p.minutes,0)+' Min.':''}</small></span></div>`;
  }
  const remove='<button id="radarRemove" aria-label="Vergleich entfernen"><i class="ico ico-x" aria-hidden="true"></i></button>';
  function sources(profiles){
    const labels={total:'Ø Pkt.',raw:'Roh',goals:'Tore ≈',assists:'Vorlagen ≈',rest:'Rest ≈'};
    return profiles.map(({p},i)=>{
      const source=Scouting.pointSources(p);
      return `<div class="sourceRow s${i}">${identity(p)}${i?remove:''}
        <dl>${Object.entries(labels).map(([key,label])=>
          `<div><dt>${label}</dt><dd>${number(source?.[key])}</dd></div>`).join('')}</dl></div>`;
    }).join('');
  }
  function render(){
    const profile=actions?Scouting.actionProfile:Scouting.pointsProfile;
    const profiles=[player,second].filter(Boolean).map(p=>({p,...profile(p,pool)}));
    const {axes,size}=profiles[0];
    const indices=axes.map((a,i)=>i).filter(i=>profiles.every(d=>d.axes[i].percentile!=null));
    const available=indices.length>=3;
    if(!available)showValues=true;
    dialog.classList.toggle('actionView',actions);
    $('radarGroup').textContent=period+(actions?', Punkte je Einsatz':'');
    $('radarSubtitle').textContent=actions?'Aktionen pro 90 Min.':'Punkte je Einsatz';
    $('radarValues').textContent=actions?'Pro 90':'Werte';
    $('radarValues').parentElement.hidden=!available;
    $('radarSubtitle').parentElement.hidden=!player.apps;
    $('radarRanks').disabled=!available;
    $('radarRanks').setAttribute('aria-pressed',String(!showValues));
    $('radarValues').setAttribute('aria-pressed',String(showValues));
    table.innerHTML=actions?sources(profiles):`<table><thead><tr><th>Spieler</th>${axes.map(a=>`<th title="${a.count} Vergleichswerte">${a.label}</th>`).join('')}<th>Min.</th><th aria-label="Aktion"></th></tr></thead>
      <tbody>${profiles.map(({p,axes},i)=>`<tr class="s${i}">
        <th scope="row">${identity(p)}</th>
        ${axes.map(a=>`<td title="${a.label}, ${format(a,true)}, Perzentil ${format(a,false)}">${format(a)}</td>`).join('')}
        <td>${number(p.minutes,0)}</td><td>${i?remove:''}</td></tr>`).join('')}</tbody></table>`;
    const notes=[];
    if(!player.apps)notes.push('Noch kein Einsatz in dieser Saison.');
    else if(!available)notes.push('Für den Vergleich fehlen Spieler mit mindestens fünf Einsätzen.');
    else{
      if(profiles.some(d=>d.p.apps<5))notes.push('Weniger als fünf Einsätze – der Schnitt kann noch stark schwanken.');
      if(indices.length<axes.length)notes.push('Ohne '+axes.filter((a,i)=>!indices.includes(i)).map(a=>a.label).join(', ')+' wegen fehlender Vergleichswerte.');
    }
    const fallback=()=>`<div class="radarFallback" aria-hidden="true">${axes.map((a,i)=>
      `<div>${a.label}${profiles.map((d,j)=>`<span class="s${j}">${format(d.axes[i],true)}</span>`).join('')}</div>`).join('')}</div>`;
    plot.innerHTML=(available?chart(profiles,indices):player.apps?fallback():'')+notes.map(note=>`<p>${note}</p>`).join('');
    if(actions&&available){
      const text=profiles.map(({p,axes})=>p.name+', '+axes.map(a=>a.label+' '+format(a)).join(', ')).join('. ');
      plot.querySelector('svg').setAttribute('aria-label',(showValues?'Pro 90 Minuten':'Perzentile')+', '+text);
    }
    picker.hidden=!player.apps||size<2;
    $('radarCompare').value=second?.slug||'';
    for(const button of picker.querySelectorAll('[data-peer]')){
      button.setAttribute('aria-pressed',String(button.dataset.peer===second?.slug));
    }
  }
  function choose(slug){
    second=pool.find(p=>p.slug===slug);
    render();
  }
  table.onclick=e=>{
    if(!e.target.closest('#radarRemove'))return;
    choose('');
    $('radarCompare').focus({preventScroll:true});
  };
  picker.onchange=e=>choose(e.target.value);
  picker.onclick=e=>{
    const button=e.target.closest('[data-peer]');
    if(button)choose(second?.slug===button.dataset.peer?'':button.dataset.peer);
  };
  $('radarRanks').onclick=()=>{showValues=false;render()};
  $('radarValues').onclick=()=>{showValues=true;render()};
  $('closeRadar').onclick=()=>dialog.close();
  function changeMode(){
    actions=$('radarMode').value==='actions';
    showValues=false;
    const peers=(actions?Scouting.similarActions:Scouting.similar)(player,pool,5);
    const options=pool.filter(x=>x.slug!==player.slug).sort((a,b)=>a.name.localeCompare(b.name,'de'));
    picker.innerHTML=`<div class="radarSelection"><h3>${actions?'Ähnliche Spielweise':'Ähnliche Punkteausbeute'}</h3>
      <select id="radarCompare" aria-label="Vergleichsspieler gleicher Position"><option value="">Spieler vergleichen</option>
      ${options.map(x=>`<option value="${x.slug}">${safe(x.name)}, ${safe(x.club)}</option>`).join('')}</select></div>
      <div class="radarChoices">${peers.map(x=>`<button data-peer="${x.slug}" title="${safe(x.name)}, ${safe(x.club)}">
        ${crest(x.club)}<span>${safe(x.name)}<small>${number(x.match,0)} % ähnlich</small></span></button>`).join('')}</div>`;
    render();
  }
  $('radarMode').onchange=changeMode;
  function open(p,players,rounds){
    player=p;
    second=null;
    pool=players.filter(x=>x.pos===p.pos&&x.apps>=5);
    period=p.pos+', '+pool.length+' Spieler, ST 1–'+rounds;
    $('radarHelp').open=false;
    $('radarMode').value='actions';
    changeMode();
    dialog.showModal();
    dialog.scrollTop=0;
  }
  return {open};
}
