'use strict';
// Rating von 1 bis 99: Wie viel holt ein Spieler, verglichen mit Spielern seiner Position zum selben Preis?
// 50 ist üblich. Die übliche Leistung wächst ungefähr mit der Wurzel des Marktwerts.
const Rating=(()=>{
  const weights={season:.4,form:.2,forecast:.4};
  const bands=[[80,'Lohnt sich'],[60,'Günstig'],[40,'Fair'],[20,'Teuer'],[0,'Überteuert']];
  const minimum={apps:3,minutes:180,peers:12,root:Math.sqrt(.5)};
  const root=p=>Math.sqrt(p.price/1e6);
  function measure(p,rounds){
    const games=p.game||[],known=games.some(Number.isFinite);
    // Aus einer Liga kommen nur Summe und Schnitt, daraus folgt die Zahl der Einsätze.
    const apps=p.apps??(p.mean?Math.round(p.points/p.mean):0);
    if(!(p.price>0)||p.stalePrice||!Number.isFinite(p.points)||apps<minimum.apps||p.minutes!=null&&p.minutes<minimum.minutes)return null;
    const values={season:p.points/(known?games.length:rounds)};
    if(known)values.form=games.slice(-5).reduce((sum,n)=>sum+(n??0),0)/Math.min(5,games.length);
    if(Number.isFinite(p.weighted))values.forecast=p.weighted;
    const keys=Object.keys(values),weight=keys.reduce((sum,key)=>sum+weights[key],0);
    values.total=keys.reduce((sum,key)=>sum+values[key]*weights[key],0)/weight;
    return values;
  }
  function line(points){
    const n=points.length,mx=points.reduce((s,p)=>s+p[0],0)/n,my=points.reduce((s,p)=>s+p[1],0)/n;
    const spread=points.reduce((s,p)=>s+(p[0]-mx)**2,0);
    const slope=spread?points.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/spread:0;
    return x=>my+slope*(x-mx);
  }
  // Näherung der Normalverteilung nach Abramowitz und Stegun 26.2.17
  function share(z){
    const t=1/(1+.2316419*Math.abs(z));
    const tail=.3989423*Math.exp(-z*z/2)*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));
    return z>0?1-tail:tail;
  }
  // Höchster Preis, bei dem das Rating noch „Fair“ ergibt. Über dem teuersten Vergleichsspieler bleibt er offen.
  const fairLimit=-.2533;
  function ceiling(gapAt,top){
    if(gapAt(minimum.root)<0)return {max:null,open:false};
    if(gapAt(top)>=0)return {max:Math.round(top*top*10)*1e5,open:true};
    let low=minimum.root,high=top;
    for(let i=0;i<40;i++){const mid=(low+high)/2;if(gapAt(mid)>=0)low=mid;else high=mid}
    return {max:Math.floor(low*low*10)*1e5,open:false};
  }
  function rate(players,rounds){
    const rows=players.map(p=>({p,x:root(p),values:measure(p,rounds)})).filter(row=>row.values);
    const result=new Map();
    if(rows.length<minimum.peers)return result;
    for(const pos of new Set(rows.map(row=>row.p.pos))){
      const own=rows.filter(row=>row.p.pos===pos),peers=own.length>=minimum.peers?own:rows;
      const usual={};
      for(const key of ['season','form','forecast','total']){
        const known=peers.filter(row=>Number.isFinite(row.values[key]));
        if(known.length>=minimum.peers)usual[key]=line(known.map(row=>[row.x,row.values[key]]));
      }
      // Teure Spieler streuen stärker, deshalb wächst auch die übliche Abweichung mit dem Preis.
      const gap=line(peers.map(row=>[row.x,Math.abs(row.values.total-usual.total(row.x))]));
      const floor=peers.reduce((sum,row)=>sum+Math.abs(row.values.total-usual.total(row.x)),0)/peers.length/2;
      const top=Math.max(...peers.map(row=>row.x)),deviation=x=>Math.max(gap(x),floor)*1.2533;
      for(const {p,x,values} of own){
        const parts={};
        for(const key of Object.keys(weights))if(usual[key]&&Number.isFinite(values[key]))
          parts[key]={value:values[key],usual:Math.max(0,usual[key](x)),diff:values[key]-Math.max(0,usual[key](x))};
        const diff=values.total-usual.total(x),spread=deviation(x);
        const score=Math.max(1,Math.min(99,Math.round(100*share(spread?diff/spread:0))));
        const level=1+bands.findIndex(([from])=>score>=from);
        const {max,open}=ceiling(at=>values.total-usual.total(at)-fairLimit*deviation(at),top);
        result.set(p.slug,{score,level,label:bands[level-1][1],diff,parts,max,open});
      }
    }
    return result;
  }
  return {rate,weights,bands};
})();
if(typeof module!=='undefined')module.exports=Rating;
