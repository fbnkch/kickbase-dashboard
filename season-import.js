// Load a confirmed local season before team aggregates and forecasts are computed.
const SeasonImport=(()=>{
  const key='kadercheck.season.csv';
  function validate(text){
    const data=Scouting.readPlayers(text);
    if(data.players.some(p=>!Object.hasOwn(teamStyles,p.club)))
      throw new Error('Unbekannter Verein. Nutze die Vereinsnamen aus der Vorlage.');
    return data;
  }
  function save(text){
    validate(text);
    localStorage.setItem(key,text);
    location.reload();
  }
  function clear(){
    localStorage.removeItem(key);
    location.reload();
  }
  let rounds=null;
  try {
    const saved=localStorage.getItem(key);
    if(saved){
      const imported=validate(saved);
      const schedule=[...fixtures,...laterGames];
      const players=imported.players.map(p=>{
        const opponents=p.game.map((value,i)=>{
          const game=schedule.find(g=>g.round===i+1&&(g.home===p.club||g.away===p.club));
          return !game||value===null?null:game.home===p.club?'vs. '+game.away:'@ '+game.home;
        });
        return {...p,opponents,marketDate:p.date,photo:false,
          played:p.game.map(n=>n==null?null:Math.round(p.minutes/p.apps))};
      });
      for(const slug of Object.keys(historyData))delete historyData[slug];
      snapshot.splice(0,snapshot.length,...players);
      rounds=imported.rounds;
      document.getElementById('sampleNotice').textContent='Eigene CSV · Gegner nach Vereinszuordnung, Minuten je Einsatz geschätzt.';
    }
  } catch {
    document.getElementById('sampleNotice').textContent='CSV konnte nicht geladen werden. Die App zeigt simulierte Spielerleistungen.';
  }
  return {save,clear,rounds};
})();
