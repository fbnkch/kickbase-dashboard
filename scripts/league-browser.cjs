'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');
const {readPage,parseLeague,numberOnTab,load,publish}=require('./league-live.cjs');
const site='https://play.kickbase.com';
// On desktop, use the installed Edge if the matching Playwright browser is absent.
const browserOptions=process.env.KADERCHECK_DESKTOP==='1'&&!fs.existsSync(chromium.executablePath())
  ?{channel:'msedge'}:{};
const community=fs.existsSync(path.resolve(__dirname,'..','community.flag'));
const base=path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'Kadercheck');
const store=path.join(base,community?'Community':'','Liga-Browser');
const {createHash,randomUUID}=require('node:crypto');
const now=()=>new Date().toLocaleString('sv-SE',{timeZone:'Europe/Berlin'}).slice(0,16);

async function visit(page,pathname){
  await page.goto(site+pathname,{waitUntil:'domcontentloaded',timeout:25000});
  if(new URL(page.url()).origin!==site)throw Error('Anmeldung erforderlich');
}
async function collectLeague(page,league,players){
  const button=page.locator('aside button.league-item[title='+JSON.stringify(league.name)+']');
  await button.waitFor({state:'visible'});
  if(await button.getAttribute('aria-current')!=='true')await button.click();
  const selected=page.locator('aside button[aria-current="true"][title='+JSON.stringify(league.name)+']');
  await selected.waitFor({state:'visible'});
  // Reload after a league switch to avoid a previous team's still-visible balance.
  await visit(page,'/dashboard');
  await selected.waitFor({state:'visible'});
  await page.locator('main .stat-item').filter({hasText:/team value|teamwert/i}).locator('.value').waitFor();
  const home=await page.evaluate(readPage);
  await visit(page,'/squad');
  await selected.waitFor({state:'visible'});
  await page.locator('main .roster-count').waitFor();
  await page.locator('main .lineup-count').waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('main tbody tr .name').length===Number(document.querySelector('main .roster-count')?.innerText.split('/')[0]));
  const squad=await page.evaluate(readPage);
  await visit(page,'/transfers');
  await selected.waitFor({state:'visible'});
  await page.locator('.balance-item .value').first().waitFor();
  const tabs=page.locator('main button.option[aria-pressed]');
  await tabs.nth(2).waitFor();
  async function section(index){
    const button=tabs.nth(index);
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
    await page.waitForFunction(i=>{
      const active=document.querySelectorAll('main button.option[aria-pressed]')[i];
      const count=active?.innerText.match(/(\d+)\s*$/);
      return active?.getAttribute('aria-pressed')==='true'&&count&&Number(count[1])===document.querySelectorAll('main tbody tr .name').length;
    },index);
    const result=await page.evaluate(readPage);
    if(index===0&&!result.rows.length)throw Error('Kein eindeutiger Marktstand');
    return result;
  }
  const buy=await section(0);
  const bids=numberOnTab(buy.tabs[1])?await section(1):null;
  const sell=numberOnTab(buy.tabs[2])?await section(2):null;
  return parseLeague(league,{home,squad,buy,bids,sell},players,now());
}

async function discoverLeagues(page,failed){
  const names=await page.locator('aside button.league-item[title]:visible').evaluateAll(items=>items.map(item=>item.title));
  // Only a visible manager label is needed to separate local plan keys.
  const owner=await page.locator('aside button:not(.league-item):visible').evaluateAll(items=>{
    for(const button of items){
      if(!/member|mitglied|\bSP\b/i.test(button.innerText))continue;
      const label=button.querySelector('img[alt], [role="img"][aria-label]');
      const name=label?.getAttribute('alt')||label?.getAttribute('aria-label')||button.innerText.split('\n')[0];
      if(name?.trim())return name.trim();
    }
    return null;
  });
  const unique=[];
  for(const name of new Set(names)){
    if(!name.trim()||names.filter(n=>n===name).length!==1){
      failed.push('mehrdeutig');
      console.warn('Gleichnamige Ligen übersprungen. Bitte unterschiedliche Namen vergeben.');
      continue;
    }
    // Unknown owner: use a new namespace instead of reusing another plan.
    const id=owner?createHash('sha256').update(JSON.stringify([owner,name])).digest('hex').slice(0,24):randomUUID();
    unique.push({id,name,stamp:''});
  }
  return unique;
}

async function sync(page,{data,players},{discover=false}={}){
  if(discover){data.leagues=[];data.actions=[]}
  page.setDefaultTimeout(12000);
  await page.goto(site+'/dashboard',{waitUntil:'domcontentloaded',timeout:25000});
  console.log('Falls nötig, im Kickbase-Fenster anmelden. Schließen überspringt den Abgleich.');
  await page.locator('aside .league-item[title]').first().waitFor({state:'visible',timeout:150000});
  const failed=[];
  const targets=discover?await discoverLeagues(page,failed):data.leagues;
  for(const [i,league] of targets.entries()){
    if(page.isClosed()){failed.push(league.id);continue}
    try{
      console.log(league.name+' wird gelesen …');
      const next=await collectLeague(page,league,players);
      if(discover)data.leagues.push(next);
      else data.leagues[i]=next;
      console.log(league.name+': '+next.squad.length+' Spieler, '+next.market.length+' Angebote');
    }catch(error){
      failed.push(league.id);
      console.warn(league.name+(discover?' übersprungen. ':': Stand behalten. ')+(error.name==='TimeoutError'?'Ansicht unvollständig.':error.message.split('\n')[0].slice(0,100)));
    }
  }
  return failed;
}
async function main(){
  const local=load();
  if(process.argv.includes('--check')){
    if((!browserOptions.channel&&!fs.existsSync(chromium.executablePath()))||(!community&&!local.data.leagues.length))throw Error('Lokaler Browser oder Ligastand fehlt');
    if(process.argv.includes('--offline-test')){
      const browser=await chromium.launch({...browserOptions,headless:true});
      try{
        const page=await browser.newPage({offline:true});
        await page.setContent('<title>Kadercheck</title>');
        if(await page.title()!=='Kadercheck')throw Error('Browser-Test fehlgeschlagen');
      }finally{await browser.close()}
    }
    console.log('Liga-Browser bereit. '+local.data.leagues.length+' Ligen gespeichert.');
    return;
  }
  if(community){
    local.data={leagues:[],actions:[],sync:{at:now(),failed:['anmeldung']}};
    publish(local.data);
  }
  let context;
  try{
    // Dedicated profile owned by this user. The browser manages its session.
    context=await chromium.launchPersistentContext(store,{...browserOptions,headless:false,locale:'en-US',viewport:{width:1366,height:850}});
    const page=context.pages()[0]||await context.newPage();
    const failed=await sync(page,local,{discover:community});
    local.data.sync={at:now(),failed};
    if(failed.length)process.exitCode=1;
  }catch(error){
    if(!context)throw Error('Liga-Browser konnte nicht starten. Läuft der Abgleich bereits?');
    console.warn(community?'Ohne Anmeldung sind nur öffentliche Daten verfügbar.':'Anmeldung oder Verbindung fehlt. Die letzten Ligastände bleiben erhalten.');
    local.data.sync={at:now(),failed:community?['anmeldung']:local.data.leagues.map(l=>l.id)};
    process.exitCode=1;
  }finally{if(context)await context.close().catch(()=>{})}
  publish(local.data);
}
if(require.main===module)main().catch(e=>{console.error(e.message.split('\n')[0]);process.exitCode=1});
module.exports={sync,collectLeague};
