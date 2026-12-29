const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch();
  try{
    for(const width of [1440,740,390]){
      const page=await browser.newPage({viewport:{width,height:900},offline:true}),errors=[];
      page.setDefaultTimeout(4000);
      page.on('pageerror',e=>errors.push(e.message));
      for(const [key,body] of [['daily','const dailyData=null;'],['leagues','window.LeagueData={leagues:[],actions:[]}']])
        await page.route('**/'+key+'.local.js',route=>route.fulfill({contentType:'text/javascript',body}));
      await page.goto(pathToFileURL(path.resolve('index.html')).href+'#planer/lokal');
      const get=s=>page.locator(s);
      assert.equal(await get('#ratingTab').getAttribute('aria-pressed'),'true','Alte Planer-Adresse führt zum Rating');
      const scores=(await get('#ratingList .worth').allInnerTexts()).map(Number);
      assert.equal(scores.length,20);
      assert.deepEqual(scores,scores.slice().sort((a,b)=>b-a));
      assert.equal(await get('#ratingGroups [data-group=squad]').isVisible(),false);
      await get('[data-sort=max]').click();
      const prices=(await get('#ratingList [data-player]>b').allInnerTexts()).map(s=>parseFloat(s.replace(',','.')));
      assert.deepEqual(prices,prices.slice().sort((a,b)=>b-a));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Breite '+width);
      await get('#ratingList [data-player]').first().click();
      assert.ok(await get('#ratingBox').isVisible());
      assert.ok(await get('#profile .shirt').isVisible(),'Ohne Foto steht ein Trikot');
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Rating mit Beispieldaten: Rangfolge, fairer Preis, Profil und Breiten geprüft.');
  }finally{await browser.close()}
})();
