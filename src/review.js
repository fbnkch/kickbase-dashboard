'use strict';
// Bilanz einer Liga: Punkte gegen den Ligaschnitt, Teamwert, Kader und abgeschlossene Transfers.
const ClubReview=(()=>{
  const sum=list=>list.reduce((a,b)=>a+b,0);
  // Neueste zuerst. Zugeteilte Spieler haben keinen Kaufpreis und bleiben außen vor.
  function trades(list=[]){
    const bought=new Map(),closed=[];
    let unpaid=0;
    for(const row of [...list].reverse()){
      if(row.type==='buy'){bought.set(row.id,row);continue}
      const buy=bought.get(row.id);
      bought.delete(row.id);
      if(buy)closed.push({name:row.name,buy:buy.amount,sell:row.amount,profit:row.amount-buy.amount,from:buy.date,to:row.date});
      else unpaid++;
    }
    return {closed,unpaid,profit:sum(closed.map(t=>t.profit)),won:closed.filter(t=>t.profit>0).length};
  }
  function points(rounds=[]){
    if(!rounds.length)return null;
    const mean=sum(rounds.map(r=>r.points))/rounds.length,league=sum(rounds.map(r=>r.avg))/rounds.length;
    return {mean,league,diff:Math.round(mean)-Math.round(league),above:rounds.filter(r=>r.points>r.avg).length};
  }
  const squad=league=>{
    const players=league.squad.filter(p=>Number.isFinite(p.profit));
    return {players:[...players].sort((a,b)=>b.profit-a.profit),profit:sum(players.map(p=>p.profit))};
  };
  function scale(max,steps=3){
    const raw=max/steps,unit=10**Math.floor(Math.log10(raw));
    const step=[1,2,2.5,5,10].map(n=>n*unit).find(n=>n>=raw);
    const ticks=[];
    for(let n=0;n<max+step*.999;n+=step)ticks.push(n);
    return ticks;
  }
  const dayAt=(curve,i)=>{
    const day=new Date(curve.end+'T00:00:00Z');
    day.setUTCDate(day.getUTCDate()-(curve.values.length-1-i));
    return day;
  };

  function render(root,league,{number,safe}){
    const mio=n=>number(n/1e6,1)+' Mio. €';
    const signed=(n,format)=>(n>0?'+':'')+format(n);
    const euro=n=>number(n,0)+' €';
    const tone=n=>n<0?'negative':n>0?'positive':'';
    const shortDate=iso=>iso.slice(8)+'.'+iso.slice(5,7)+'.';
    const day=date=>date.toLocaleDateString('de-DE',{day:'numeric',month:'long',timeZone:'UTC'});
    const axis=(ticks,format)=>ticks.map(n=>`<span style="bottom:${n/ticks.at(-1)*100}%"><i>${format(n)}</i></span>`).join('');
    const career=league.career||{};
    const table=(head,rows)=>`<details class="rvTable"><summary>Tabelle</summary><div><table><thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;

    const score=points(career.rounds);
    const roundText=r=>`<b>ST ${r.round}</b> ${number(r.points,0)} Punkte, Liga ${number(r.avg,0)}, Platz ${r.place}`;
    function pointsPanel(){
      if(!score)return `<section class="kcPanel rvPoints"><h1>Punkte</h1><p class="rvLead">${career.rounds?'Noch kein Spieltag':'Nach dem nächsten Abgleich'}</p></section>`;
      const ticks=scale(Math.max(...career.rounds.map(r=>Math.max(r.points,r.avg)))),top=ticks.at(-1);
      return `<section class="kcPanel rvPoints">
        <h1>Platz ${career.rank} von ${career.managers}</h1>
        <p class="rvLead" title="${number(career.points,0)} Punkte, an ${score.above} von ${career.rounds.length} Spieltagen über dem Ligaschnitt">Ø ${number(score.mean,0)} Punkte, <b class="${tone(score.diff)}">${signed(score.diff,n=>number(n,0))}</b> zur Liga</p>
        <div class="rvLegend"><span><i class="mean"></i>Ligaschnitt</span></div>
        <div class="rvPlot"><div class="rvAxis" aria-hidden="true">${axis(ticks,n=>number(n,0))}</div>
          <div class="rvBars">${career.rounds.map((r,i)=>`<button type="button" data-round="${i}" aria-label="Spieltag ${r.round}: ${number(r.points,0)} Punkte, Ligaschnitt ${number(r.avg,0)}, Platz ${r.place}"><span class="rvColumn"><i class="${r.points>r.avg?'over':'under'}" style="height:${Math.max(0,r.points)/top*100}%"></i><em style="bottom:${Math.max(0,r.avg)/top*100}%"></em></span><small>${r.round}</small></button>`).join('')}</div></div>
        <p class="rvReadout" id="rvRound">${roundText(career.rounds.at(-1))}</p>
        ${table(['Spieltag','Punkte','Ligaschnitt','Platz'],career.rounds.map(r=>[r.round,number(r.points,0),number(r.avg,0),r.place]))}
      </section>`;
    }

    const total=league.teamValue+league.budget,first=career.wealth?.[0];
    const change=first&&first.date<league.stamp.slice(0,10)?total-first.team-first.cash:null;
    const curve=career.curve?.values.length>1?career.curve:null;
    const curveTicks=curve&&scale(Math.max(...curve.values));
    const curveText=i=>`<b>${day(dayAt(curve,i))}</b> ${mio(curve.values[i])}`;
    function valuePanel(){
      let plot='';
      if(curve){
        const last=curve.values.length-1,top=curveTicks.at(-1);
        const at=curve.values.map((v,i)=>(i/last*600).toFixed(1)+','+(200-v/top*200).toFixed(1)).join(' L');
        const months=curve.values.map((_,i)=>[i,dayAt(curve,i)]).filter(([i,d])=>d.getUTCDate()===1&&i/last>.03&&i/last<.95);
        const labels=last>=45?months.map(([i,d])=>[i,d.toLocaleDateString('de-DE',{month:'short',timeZone:'UTC'})]):[[0,shortDate(dayAt(curve,0).toISOString().slice(0,10))],[last,shortDate(curve.end)]];
        plot=`<div class="rvPlot rvCurve"><div class="rvAxis" aria-hidden="true">${axis(curveTicks,n=>number(n/1e6,0))}</div>
          <div class="rvLine" id="rvCurve" tabindex="0" role="slider" aria-label="Teamwert im Verlauf" aria-valuemin="0" aria-valuemax="${last}" aria-valuenow="${last}">
            <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="M0,200 L${at} L600,200Z"/><path class="line" d="M${at}"/></svg><i class="rvCursor"></i><i class="rvDot"></i>
            <div class="rvMonths" aria-hidden="true">${labels.map(([i,text])=>`<span style="left:${i/last*100}%"${i===last?' class="end"':i===0?' class="start"':''}>${text}</span>`).join('')}</div></div></div>
          <p class="rvReadout" id="rvValue">${curveText(last)}</p>`;
      }
      return `<section class="kcPanel rvValue"><h2>Vermögen ${mio(total)}</h2>
        <p class="rvLead" title="Teamwert ${mio(league.teamValue)}, Konto ${mio(league.budget)}">${change===null?`Team ${mio(league.teamValue)}, Konto ${mio(league.budget)}`:`<b class="${tone(change)}">${signed(change,mio)}</b> seit ${shortDate(first.date)}`}</p>
        ${plot?`<h3 title="Verkäufe senken den Teamwert und füllen das Konto">Teamwert in Mio. €</h3>${plot}`:''}</section>`;
    }

    const own=squad(league);
    function squadPanel(){
      const most=Math.max(1,...own.players.map(p=>Math.abs(p.profit)));
      return `<section class="kcPanel"><h2 title="Marktwert gegenüber Kaufpreis">Kader <span class="${tone(own.profit)}">${signed(own.profit,mio)}</span></h2>
        <ul class="rvGains">${own.players.map(p=>`<li><button type="button" data-kprofile="${p.slug}" title="Profil öffnen">${safe(p.name)}</button><span class="rvGain" aria-hidden="true"><i class="${p.profit<0?'under':'over'}" style="width:${Math.abs(p.profit)/most*50}%"></i></span><b class="${tone(p.profit)}">${signed(p.profit,euro)}</b></li>`).join('')}</ul></section>`;
    }

    const deals=trades(career.transfers);
    function tradePanel(){
      if(!career.transfers)return '';
      if(!deals.closed.length)return `<section class="kcPanel rvTrades"><h2>Verkäufe</h2><p class="rvLead">Noch keine</p></section>`;
      const count=deals.closed.length,sorted=[...deals.closed].sort((a,b)=>b.profit-a.profit);
      const best=sorted.filter(t=>t.profit>0).slice(0,5),worst=sorted.filter(t=>t.profit<0).slice(-5).reverse();
      const list=(title,rows)=>rows.length?`<div><h3>${title}</h3><ul class="rvDeals">${rows.map(t=>`<li><span><b>${safe(t.name)}</b><small>${number(t.buy/1e6,1)} auf ${mio(t.sell)}, ${shortDate(t.to)}</small></span><b class="${tone(t.profit)}">${signed(t.profit,mio)}</b></li>`).join('')}</ul></div>`:'';
      return `<section class="kcPanel rvTrades"><h2>Verkäufe <span class="${tone(deals.profit)}">${signed(deals.profit,mio)}</span></h2>
        <p class="rvLead" ${deals.unpaid?`title="${deals.unpaid} ohne Kaufpreis nicht gezählt"`:''}>${deals.won} von ${number(count,0)} mit Gewinn</p>
        <div class="rvPair">${list('Beste',best)}${list('Schlechteste',worst)}</div></section>`;
    }

    root.innerHTML=pointsPanel()+valuePanel()+squadPanel()+tradePanel();
    const bars=root.querySelector('.rvBars');
    if(bars){
      const pick=e=>{
        const button=e.target.closest('[data-round]');
        if(!button)return;
        for(const b of bars.children)b.classList.toggle('active',b===button);
        root.querySelector('#rvRound').innerHTML=roundText(career.rounds[button.dataset.round]);
      };
      for(const event of ['pointerover','focusin','click'])bars.addEventListener(event,pick);
      bars.lastElementChild.classList.add('active');
    }
    const line=root.querySelector('#rvCurve');
    if(line){
      const last=curve.values.length-1;
      const select=i=>{
        i=Math.min(last,Math.max(0,i));
        line.setAttribute('aria-valuenow',i);
        line.setAttribute('aria-valuetext',day(dayAt(curve,i))+', '+mio(curve.values[i]));
        line.style.setProperty('--x',i/last*100+'%');
        line.style.setProperty('--n',curve.values[i]/curveTicks.at(-1));
        root.querySelector('#rvValue').innerHTML=curveText(i);
      };
      for(const event of ['pointermove','pointerdown'])line.addEventListener(event,e=>{
        const box=line.getBoundingClientRect();
        select(Math.round((e.clientX-box.left)/box.width*last));
      });
      line.addEventListener('pointerleave',()=>select(last));
      line.addEventListener('keydown',e=>{
        const now=Number(line.getAttribute('aria-valuenow'));
        const next={ArrowLeft:now-1,ArrowDown:now-1,ArrowRight:now+1,ArrowUp:now+1,PageDown:now-7,PageUp:now+7,Home:0,End:last}[e.key];
        if(next===undefined)return;
        e.preventDefault();
        select(next);
      });
      select(last);
    }
  }
  return {trades,points,squad,scale,render};
})();
if(typeof module!=='undefined')module.exports=ClubReview;
