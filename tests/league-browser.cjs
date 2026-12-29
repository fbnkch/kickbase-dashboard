'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {sync}=require('../scripts/league-browser.cjs');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    const local={data:{leagues:['Alfa','Beta'].map(name=>({name,id:name,stamp:'2026-01-01 10:00'}))},
      players:[{slug:'test',name:'Ada Test',club:'Bremen'},{slug:'gast',name:'Ben Gast',club:'Mainz'}]};
    let loading=true,current='Alfa',broken=false,owner='Max',names=['Alfa','Beta'];
    const visits=[];
    await page.exposeFunction('switchTestLeague',name=>{current=name});
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      assert.equal(url.origin,'https://play.kickbase.com');
      assert.equal(route.request().method(),'GET');
      const sidebar=names.map(name=>'<button class="league-item" title="'+name+'" aria-current="'+(current===name)+'" onclick="switchTestLeague(this.title);document.querySelectorAll(\'aside button\').forEach(b=>b.setAttribute(\'aria-current\',b===this))">'+name+'</button>').join('');
      const views={
        '/dashboard':'<div class="stat-item">Team value <span class="value">$2,500,000</span></div>',
        '/squad':'<span class="roster-count">1/18</span><span class="lineup-count">1/11</span><select><option>3-4-3</option></select><table><tr><td>FWD</td></tr><tr><td><span class="name">Test</span><span class="club-name">Bremen</span></td><td>$2,500,000<br>+$100</td><td>25</td><td>450</td><td></td><td>HSV</td><td><button aria-label="Remove from lineup"></button></td></tr></table>',
        '/transfers':'<div class="balance-item">CURRENT<br><span class="value">'+(current==='Alfa'?'$45,000,000':'$32,000,000')+'</span></div><button class="option" aria-pressed="true">BUY 1</button><button class="option" aria-pressed="false">MY BIDS 0</button><button class="option" aria-pressed="false">SELL 0</button><table><tr><td><span class="name">'+(broken&&current==='Beta'?'Fremd':'Gast')+'</span><span class="club-name">Mainz</span></td><td>MID</td><td>$1,200,000</td><td>40</td><td>250</td><td></td><td></td><td></td><td>2h 19m</td><td></td></tr></table>'
      };
      const cells=list=>list.map(n=>'<div class="matchday-cell"><button class="bar-track"></button><p class="points-value">'+n+'</p></div>').join('');
      const row=(name,points,me)=>'<a class="row'+(me?' is-me':'')+'" href="/managers/'+name+'?uid=1"><span class="points">'+points+'</span></a>';
      const transfer=(id,text,amount,date)=>'<div class="transfer-body"><p class="transfer-text"><a class="player-name" href="/players/'+id+'">Test</a> — '+text+' <span class="kb-text-badge">'+amount+'</span></p><p class="transfer-date">'+date+'</p></div>';
      const profileView=scores=>'<button class="profile-tab"></button><button class="profile-tab"></button><button class="profile-tab" onclick="document.querySelector(\'#deals\').hidden=false"></button>'+cells(scores)+
        '<svg class="graph" aria-label="Team value: $1,000,000 on Jan 1 to $3,000,000 on Jan 3"><path d="M0,100 L1,50 L2,0"></path></svg><div id="deals" hidden>'+transfer(7,'sold to Kickbase','$3,000,000','Jan 2')+transfer(7,'bought from Kickbase','$2,000,000','Dec 30')+'</div>';
      visits.push(url.pathname);
      views['/ranking']=row('Gast','1,200')+row('Ich','1,000',true);
      views['/managers/Ich']=profileView(['400','600','–']);
      // Strafpunkte: Die Summe der Spieltage liegt über dem Ranglistenwert.
      views['/managers/Gast']=profileView(['500','800','–']);
      assert.ok(views[url.pathname]);
      if(loading&&url.pathname==='/transfers'){
        const ready=JSON.stringify(views[url.pathname]);
        views[url.pathname]=views[url.pathname].split('<table>')[0].replace('BUY 1','BUY 0')+
          '<script>setTimeout(()=>document.querySelector("main").innerHTML='+ready+',140)</script>';
      }
      await route.fulfill({contentType:'text/html',body:'<aside>'+sidebar+'<button><img alt="'+owner+'">'+owner+'<span>Member</span></button></aside><main>'+views[url.pathname]+'</main>'});
    });
    assert.deepEqual(await sync(page,local),[]);
    assert.deepEqual(local.data.leagues.map(l=>[l.budget,l.market[0].minutesLeft]),[[45000000,139],[32000000,139]]);
    loading=false;
    const {career}=local.data.leagues[0];
    assert.equal(career.incomplete,undefined);
    assert.deepEqual([career.rank,career.managers,career.points],[2,2,1000]);
    assert.deepEqual(career.rounds,[{round:1,points:400,avg:450,best:500,place:2},{round:2,points:600,avg:700,best:800,place:2}]);
    assert.deepEqual(career.curve.values,[1000000,2000000,3000000]);
    assert.deepEqual(career.transfers.map(t=>[t.id,t.type,t.amount]),[['7','sell',3000000],['7','buy',2000000]]);
    assert.deepEqual(career.wealth.map(w=>[w.team,w.cash]),[[2500000,45000000]]);
    assert.doesNotMatch(JSON.stringify(career),/Gast/,'Keine Namen anderer Manager speichern');
    visits.length=0;
    const previous=local.data.leagues[1];
    broken=true;
    const issues={};
    assert.deepEqual(await sync(page,local,{issues}),['Beta']);
    assert.deepEqual(issues,{Beta:'Spieler oder Verein nicht eindeutig zugeordnet'});
    assert.equal(local.data.leagues[1],previous);
    assert.ok(!visits.includes('/managers/Gast'),'Fremde Profile nur bei neuen Punkten lesen');
    const shared={players:local.players,data:{leagues:[],actions:[]}};
    broken=false;
    assert.deepEqual(await sync(page,shared,{discover:true}),[]);
    assert.deepEqual(shared.data.leagues.map(l=>l.name),['Alfa','Beta']);
    const ids=shared.data.leagues.map(l=>l.id);
    assert.equal(new Set(ids).size,2);
    names=['Beta'];
    await sync(page,shared,{discover:true});
    assert.deepEqual(shared.data.leagues.map(l=>l.id),[ids[1]]);
    owner='Lea';
    await sync(page,shared,{discover:true});
    assert.equal(shared.data.leagues.length,1);
    assert.notEqual(shared.data.leagues[0].id,ids[1],'Kein Plan eines anderen Nutzers bei gleichem Liganamen');
    names=['Beta','Beta'];
    assert.ok((await sync(page,shared,{discover:true})).length);
    assert.deepEqual(shared.data.leagues,[],'Keine Vermischung bei identischen Liganamen');
    console.log('Beide Ligen getrennt gelesen, Teilfehler behält letzten Stand.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
