// Real browser boundary, isolated test accounts, no credentials or network.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const player={slug:'michael-olise',name:'Michael Olise',club:'Bayern',position:'Mittelfeld',
  price:27000000,avg:137,points:1781,profit:300000,starter:true,listed:false,status:'sicher'};
const league=(id,avg)=>({id,name:'Liga '+id,stamp:'2026-12-24 13:15',formation:'4-3-3',limit:18,
  teamValue:player.price,budget:55000000,squad:[{...player,avg}],market:[],bids:[],sales:[]});
const publicData={market:{data:{asOf:'2026-12-24T12:15:00Z',rows:{
  'michael-olise':{price:29000000,total:1700,average:123.9,week:0,change:0},
  'joshua-kimmich':{price:21250000,total:1456,week:0,change:0}
}},checked:'2026-12-24T12:16:00Z'}};
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4000);
    let account={leagues:[league('a',137),league('b',119)],actions:[]},daily=null;
    for(const key of ['daily','leagues'])await page.route('**/'+key+'.local.js',route=>route.fulfill({
      contentType:'text/javascript',body:key==='daily'?'const dailyData='+JSON.stringify(daily):'window.LeagueData='+JSON.stringify(account)
    }));
    const get=s=>page.locator(s);
    async function show(){
      await page.goto(pathToFileURL(path.resolve('index.html')).href);
      await get('#playersTab').click();
      await get('#q').fill('Olise');
      await get('#list [data-id="michael-olise"]').click();
      return get('#profile').innerText();
    }
    const first=await show();
    assert.match(first,/1\.781/);
    assert.match(first,/Ø Pkt\. 137/);
    assert.match(first,/27\.000\.000/);
    assert.match(first,/Saison-xPts\s+–/);
    assert.doesNotMatch(first,/null|NaN|undefined/);
    assert.equal(await get('#counter').innerText(),'1');
    await get('[data-club="b"]').click();
    assert.match(await get('#profile').innerText(),/Ø Pkt\. 119/);
    daily=publicData;
    assert.match(await show(),/1\.781/);
    account={leagues:[],actions:[]};
    const loggedOut=await show();
    assert.match(loggedOut,/1\.700/);
    assert.match(loggedOut,/Ø Pkt\. 123,9/);
    assert.doesNotMatch(loggedOut,/1\.781|Ø Pkt\. 137/);
    assert.equal(await get('#clubRail').isVisible(),false);
    assert.match(await get('#sampleNotice').innerText(),/Markt/);
    daily=null;
    await show();
    assert.match(await get('#sampleNotice').innerText(),/Beispiel/);
    assert.deepEqual(errors,[]);
    console.log('Erststart, Ligawechsel, Marktwerte, Abmeldung und Offline-Vorschau geprüft.');
  }finally{await browser.close()}
})();
