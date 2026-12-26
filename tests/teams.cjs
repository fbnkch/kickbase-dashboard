const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1366,height:840}});
    page.setDefaultTimeout(3500);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    const get=s=>page.locator(s);
    await get('#teamsTab').click();
    assert.equal(await get('#teamRows button').count(),18);
    await get('#teamVenue').selectOption('away');
    await get('#teamRows [data-team="Mainz"]').press('Enter');
    await get('#teamMatchups').click();
    await get('#teamPosition').selectOption('Abwehr');
    await page.reload();
    assert.equal(await get('#teamPosition').inputValue(),'Abwehr');
    assert.match(await get('#teamDetail h2').innerText(),/Mainz/);
    assert.equal(await get('#teamDetail [data-round]').count(),5);
    await get('#teamPlayers').click();
    assert.equal(await get('#club').inputValue(),'Mainz');
    assert.equal(await get('#pos').inputValue(),'Abwehr');
    assert.equal(await get('#order').inputValue(),'rank');
    assert.match(await get('#list .metric').first().innerText(),/^[1-5]$/);
    await get('#order').selectOption('five');
    assert.equal(await get('#matchups').getAttribute('aria-pressed'),'true');
    assert.ok(await get('#poolMatchups').isVisible());
    await get('#matchups').click();
    const chosen=()=>get('#list [aria-pressed=true]').getAttribute('data-id');
    const slug=await chosen();
    await get('#review').click();
    assert.equal(await chosen(),slug);
    await get('#matchups').click();
    assert.equal(await chosen(),slug);
    await get('#poolMatchups .matchRound').selectOption({index:2});
    assert.equal(await get('.fixture[aria-pressed=true]').getAttribute('data-index'),'1');
    await get('#profileTeam').click();
    assert.match(await get('#teamDetail h2').innerText(),/Mainz/);
    await page.goBack();
    await get('#playersTab[aria-pressed=true]').waitFor();
    assert.equal(await chosen(),slug);
    await get('#teamsTab').click();
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:780});
      for(const tab of ['#teamStats','#teamMatchups']){
        await get(tab).click();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'Breite '+width);
        assert.equal(await get('#teamRows').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Zeilen '+width);
      }
    }
    await get('#teamStats').click();
    assert.equal(await get('#teamVenue').inputValue(),'away');
    assert.deepEqual(errors,[]);
    console.log('Teams und Spieler, Tabellen, Rücksprung, Positionsfilter und mobile Breiten OK');
  }finally{await browser.close()}
})();
