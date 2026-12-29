const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch();
  try{
    const url=pathToFileURL(path.resolve('index.html')).href;
    const from=await browser.newPage();
    from.setDefaultTimeout(2500);
    await from.goto(url);
    const key='kadercheck.rail',saved='small',retired='kadercheck.pitch.26-27.v1';
    await from.evaluate(([k,v])=>{
      localStorage.setItem(k,v);
      localStorage.setItem('other-app','unrelated');
      localStorage.setItem('kadercheck.not-a-plan','private');
    },[key,saved]);
    await from.locator('#updates summary').click();
    const [download]=await Promise.all([from.waitForEvent('download'),from.locator('#planExport').click()]);
    const file=await download.path();
    const data=JSON.parse(await fs.readFile(file,'utf8'));
    assert.equal(data.entries[key],saved);
    assert.ok(!JSON.stringify(data).includes('unrelated')&&!JSON.stringify(data).includes('private'));
    const to=await browser.newPage();
    to.setDefaultTimeout(3000);
    await to.goto(url);
    await to.locator('#updates summary').click();
    await to.locator('#planImport').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...data,entries:{...data.entries,anything:'bad'}}))});
    await to.getByText('Keine gültige Sicherung').waitFor();
    assert.equal(await to.evaluate(()=>localStorage.getItem('anything')),null);
    // Sicherungen bis 1.6 enthalten Pläne des entfernten Planers, die übergangen werden.
    await to.locator('#planImport').setInputFiles({name:'alt.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...data,entries:{...data.entries,[retired]:'{}'}}))});
    await to.locator('#planApply').waitFor();
    await Promise.all([to.waitForEvent('load'),to.locator('#planApply').click()]);
    assert.equal(await to.evaluate(k=>localStorage.getItem(k),key),saved);
    assert.equal(await to.evaluate(k=>localStorage.getItem(k),retired),null);
    console.log('Nur Planungsdaten exportiert, Fremddaten abgewiesen, Sicherung in zweitem Profil geladen.');
  }finally{await browser.close()}
})();
