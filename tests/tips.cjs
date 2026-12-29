const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    const tip=page.locator('#tip'),how=page.locator('#how');
    await how.hover();
    await tip.waitFor();
    assert.equal(await tip.innerText(),'Modell');
    const box=await tip.boundingBox();
    assert.ok(box.x>=0&&box.x+box.width<=1280);
    await page.mouse.move(600,790);
    await tip.waitFor({state:'hidden'});
    assert.equal(await how.getAttribute('title'),'Modell');
    // Tastatur: Fokus zeigt den Hinweis, Escape schließt ihn.
    await page.locator('#newsTab').focus();
    await page.keyboard.press('Tab');
    await tip.waitFor();
    await page.keyboard.press('Escape');
    await tip.waitFor({state:'hidden'});
    // Jeder Knopf ohne sichtbaren Text hat einen Namen und einen Hinweis.
    const stumm=await page.evaluate(()=>[...document.querySelectorAll('.iconButton')].filter(b=>!b.getAttribute('aria-label')||!b.title).map(b=>b.id||b.outerHTML));
    assert.deepEqual(stumm,[]);
    console.log('Hinweise: Zeigen, Verlassen, Tastatur, Rand und Namen OK');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
