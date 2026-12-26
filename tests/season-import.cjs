const {chromium}=require('playwright');
const path=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({offline:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    const count=()=>page.evaluate(()=>snapshot.length);
    assert.equal(await count(),475);
    await page.locator('#openFile').click();
    await Promise.all([page.waitForEvent('load'),page.locator('#file').setInputFiles('daten/bundesliga-2026-27-st13.csv')]);
    assert.equal(await count(),17);
    assert.equal(await page.evaluate(()=>Object.keys(historyData).length),0);
    await page.reload();
    assert.equal(await count(),17);
    await page.locator('#openFile').click();
    await page.locator('#file').setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('bad')});
    await page.getByText('Bisherige Daten behalten.',{exact:false}).waitFor();
    await Promise.all([page.waitForEvent('load'),page.locator('#reset').click()]);
    assert.equal(await count(),475);
    assert.deepEqual(errors,[]);
    console.log('CSV importiert, neu geladen, nach Fehleingabe erhalten und zurückgesetzt.');
  }finally{await browser.close()}
})();
