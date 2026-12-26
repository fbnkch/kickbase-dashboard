'use strict';
// A league supplies a current total, not a series of match results.
// Keep only identity fields from the sample once any real feed is available.
function accountSeason(index,leagues,market,marketDate){
  const valid=p=>Number.isSafeInteger(p?.price)&&p.price>0;
  const hasMarket=index.some(p=>valid(market?.rows[p.slug]));
  if(!hasMarket&&!leagues.some(l=>l.squad.length||l.market.length))return null;
  const identities=index.map(({slug,name,club,pos})=>({slug,name,club,pos}));
  const blanks=()=>Array(13).fill(null);
  function forLeague(id){
    const league=leagues.find(l=>l.id===id)||leagues[0];
    const account=new Map();
    if(league)for(const p of [...league.market,...league.squad])account.set(p.slug,p);
    const rows=[];
    for(const identity of identities){
      const p=account.get(identity.slug),quote=market?.rows[identity.slug];
      if(!valid(p)&&!valid(quote))continue;
      const own=valid(p);
      const date=own?league.stamp.split(' ')[0].split('-').reverse().join('.'):marketDate;
      rows.push({...identity,price:own?p.price:quote.price,marketDate:date,date,
        points:own?p.points:quote.total,accountAverage:own?p.avg:quote.average??null,
        change:quote?.change??null,week:quote?.week??null,summaryOnly:true,
        source:own?'Kickbase':'Marktübersicht',game:blanks(),played:blanks(),opponents:blanks(),
        minutes:null,apps:null,starts:null,raw:null,rawApps:null,photo:false});
    }
    return rows;
  }
  return {forLeague,hasMarket};
}
