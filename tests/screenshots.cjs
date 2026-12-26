// Produce the README from an offline browser with no user profile, network or league.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const roster=require('../snapshot');
const strategy=require('../strategy');
(async()=>{
  fs.mkdirSync('docs/screenshots',{recursive:true});
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1440,height:960},offline:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(4500);
    for(const [file,body] of [['leagues','window.LeagueData={leagues:[],actions:[]};'],['daily','const dailyData=null;']])
      await page.route('**/'+file+'.local.js',r=>r.fulfill({contentType:'text/javascript',body}));
    const formation='4-3-3', used=new Set();
    const slots=strategy.arrange(formation,[]).slots.map(({pos},i)=>{
      const matches=roster.filter(p=>p.pos===pos&&!used.has(p.slug));
      const target=i===5||i===8?28500000:6500000+i*240000;
      const best=matches.sort((a,b)=>Math.abs(a.price-target)-Math.abs(b.price-target))[0];
      used.add(best.slug);
      return best.slug;
    });
    await page.addInitScript(data=>localStorage.setItem('kadercheck.pitch.26-27.v1.offline',JSON.stringify(data)),
      {formation,slots,bench:[],active:8});
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    const shot=async name=>{
      await page.evaluate(async()=>{window.scrollTo(0,0);await document.fonts.ready});
      await page.screenshot({path:'docs/screenshots/'+name+'.png',animations:'disabled'});
    };
    await page.locator('#playersTab').click();
    await page.locator('#list button').first().waitFor();
    await shot('spieler');
    await page.locator('#teamsTab').click();
    await page.locator('#teamMatchups').click();
    await page.locator('#teamPosition').selectOption('Abwehr');
    await page.locator('[data-team="Mainz"]').first().click();
    await shot('matchups');
    await page.locator('#planTab').click();
    await page.locator('#fieldMode').click();
    assert.equal(await page.locator('#xiPitch [data-slug]').count(),11);
    await shot('planer');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})();
