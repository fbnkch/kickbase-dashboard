const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(2500);
    await page.addInitScript(()=>{
      window.commands=[];
      const bridge=new EventTarget();
      bridge.postMessage=command=>commands.push(command);
      window.chrome??={};
      window.chrome.webview=bridge;
    });
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    assert.ok(await page.locator('#desktopDock').isVisible());
    const state=options=>page.evaluate(data=>chrome.webview.dispatchEvent(new MessageEvent('message',{data})),options);
    await state({version:'1.2.1',status:'Kader geladen',canBack:true});
    await page.locator('#updateLeagues').click();
    await page.keyboard.press('F11');
    await state({version:'1.2.1',busy:true,full:true,status:'Bitte zuerst die Eingabe abschließen'});
    assert.ok(await page.locator('#updateLeagues').isDisabled());
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(()=>commands),['leagues','fullscreen','exit']);
    for(const width of [390,620,740,800,819,900,1024,1101,1280,1920]){
      await page.setViewportSize({width,height:640});
      assert.ok(await page.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        return rect('#updates summary').right<=rect('#desktopActions').left&&
          rect('#desktopActions').right<=innerWidth&&rect('#desktopActions').bottom<=rect('#desktopDock').bottom;
      }),'Datenleiste bei '+width);
    }
    await page.locator('#updates summary').click();
    await page.reload();
    assert.ok(await page.locator('#updates[open]').isVisible());
    await state({version:'1.2.1',pending:true,status:'Neue Daten verfügbar'});
    await page.locator('#updateLeagues').click();
    assert.deepEqual(await page.evaluate(()=>commands),['apply']);
    const notice=page.locator('#appUpdate');
    assert.ok(await notice.isHidden());
    await state({version:'v9.0.0 installieren',update:'9.0.0'});
    assert.match(await notice.innerText(),/Version 9\.0\.0 ist verfügbar/);
    await page.locator('#laterUpdate').click();
    await page.reload();
    await state({version:'v9.0.0 installieren',update:'9.0.0'});
    assert.ok(await notice.isHidden(),'Später gilt bis zum nächsten Start');
    await state({version:'v9.0.1 installieren',update:'9.0.1',updateFailed:true});
    assert.match(await notice.innerText(),/fehlgeschlagen/);
    await page.locator('#installUpdate').click();
    assert.deepEqual(await page.evaluate(()=>commands),['install']);
    await state({version:'v9.0.1 installieren',update:'9.0.1',installing:true,busy:true});
    assert.match(await notice.innerText(),/nach dem Abgleich/);
    assert.ok(await page.locator('#installUpdate').isDisabled());
    console.log('Datencheck, Tastatur, Abgleich und Fensterbreiten geprüft.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
