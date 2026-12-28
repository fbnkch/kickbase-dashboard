const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const league={id:'bars',name:'Meine Bundesliga mit Freunden',stamp:'2026-12-24 13:15',formation:'4-3-3',limit:18,
  teamValue:27000000,budget:135704996,squad:[{slug:'michael-olise',name:'Michael Olise',club:'Bayern',position:'Mittelfeld',price:27000000,avg:137,points:1781,profit:300000,starter:true,status:'sicher'}],market:[],bids:[{slug:'test-bid',amount:15000000}],sales:[]};
(async()=>{
  const browser=await chromium.launch();
  const failures=[];
  try{
    for(const edition of process.argv.includes('--local-project')?['public','root']:['public']){
      const base=edition==='public'?path.resolve(__dirname,'..'):path.resolve(__dirname,'../..');
      const page=await browser.newPage({offline:true});
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.addInitScript(({key,plan})=>{
        localStorage.clear();
        localStorage.setItem(key,JSON.stringify(plan));
      },{key:'kadercheck.club.'+league.id+'.'+league.stamp,plan:{formation:'4-3-3',slots:Array(11).fill(null),buys:{},sales:{'michael-olise':30000000}}});
      await page.route('**/leagues.local.js',route=>route.fulfill({contentType:'text/javascript',body:'window.LeagueData='+JSON.stringify({leagues:[league,{...league,id:'other',name:'Zweite Bundesliga'}],actions:[]})}));
      await page.route('**/daily.local.js',route=>route.fulfill({contentType:'text/javascript',body:'const dailyData=null;'}));
      await page.goto(pathToFileURL(path.join(base,'index.html')).href+'#kader/bars');
      await page.locator('#clubFunds:visible').waitFor();
      assert.match(await page.locator('#clubList').innerText(),/Meine Bundesliga mit Freunden/);
      assert.match(await page.locator('#clubFunds').innerText(),/Bei Zuschlag/);
      assert.equal(await page.locator('#clubReset').isVisible(),true);
      assert.equal(await page.locator('#kcCash').getAttribute('data-euros'),'165704996');
      // 819 × 448 CSS px models a 1024 × 560 client area at Windows 125% scaling.
      const sizes=[...[390,740,900,1024,1280,1536,1920].map(width=>({width,height:820})),{width:740,height:540},{width:1024,height:560},{width:819,height:448}];
      for(const {width,height} of sizes){
        await page.setViewportSize({width,height});
        await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
        const issues=await page.evaluate(()=>{
          const issues=[];
          for(const el of document.querySelectorAll('.top,.top .sections,#clubRail,.railBrand,.kcHeading,#clubFunds,#clubList button')){
            if(!el.getClientRects().length)continue;
            const r=el.getBoundingClientRect();
            if(el.scrollWidth>el.clientWidth+1)issues.push((el.id||el.className)+': content overflow '+el.scrollWidth+'/'+el.clientWidth);
            for(const child of el.children){
              if(!child.getClientRects().length)continue;
              const c=child.getBoundingClientRect();
              if(c.left<r.left-1||c.right>r.right+1||c.top<r.top-1||c.bottom>r.bottom+1)issues.push((el.id||el.className)+': clipped '+(child.id||child.tagName));
            }
          }
          const funds=document.querySelector('#clubFunds').getBoundingClientRect();
          if(funds.left<0||funds.right>innerWidth+1||funds.top<0||funds.bottom>innerHeight+1)issues.push('Budgetleiste außerhalb des Fensters');
          const top=document.querySelector('.top').getBoundingClientRect();
          if(top.top<0||top.bottom>innerHeight+1)issues.push('Navigation außerhalb des Fensters');
          return issues;
        });
        if(issues.length)failures.push({edition,width,height,issues});
      }
      assert.deepEqual(errors,[],edition+' browser errors');
      await page.close();
    }
    assert.deepEqual(failures,[],'Leisten müssen ihre sichtbaren Inhalte vollständig enthalten: '+JSON.stringify(failures));
    console.log('Navigation, Rail, Überschriften und Budgetleiste: bei 390–1920 px, kurzen Fenstern und 125%-Layout mit Gebot und geplantem Verkauf OK');
  }finally{await browser.close()}
})();
