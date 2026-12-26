'use strict';
const fs = require('node:fs');
const path = require('node:path');
const SOURCE = 'https://api.openligadb.de/getmatchdata/bl1/2026';
const SNAPSHOT_DATE = '2026-12-16';
const CUTOFF = Date.parse('2026-12-17T00:00:00+01:00');
// Names used by kickbased.de/kickbase-marktwerte and the player CSV.
const TEAMS = {6:'Leverkusen',7:'Dortmund',9:'Schalke',16:'Stuttgart',31:'Paderborn',40:'Bayern',65:'Köln',80:'Union Berlin',81:'Mainz',87:"M'gladbach",91:'Frankfurt',95:'Augsburg',100:'Hamburg',112:'Freiburg',134:'Bremen',175:'Hoffenheim',198:'Elversberg',1635:'Leipzig'};
function buildFixtures(matches) {
  if (!Array.isArray(matches)) throw new Error('OpenLigaDB must return an array.');
  return matches.filter(m => m.group?.groupOrderID >= 1 && m.group.groupOrderID <= 18).map(m => {
    const round = m.group.groupOrderID;
    const home = TEAMS[m.team1?.teamId], away = TEAMS[m.team2?.teamId];
    const date = m.matchDateTimeUTC;
    if (m.leagueSeason !== 2026 || !home || !away || home === away) throw new Error('Invalid season or team in match '+m.matchID);
    // Never interpret OpenLigaDB's offset-free local matchDateTime in the host timezone.
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,19)+'Z' !== date) throw new Error('Invalid UTC kickoff in match '+m.matchID);
    const result = m.matchResults?.find(r => r.resultTypeID === 2);
    if (m.matchIsFinished && (Date.parse(date) >= CUTOFF || round > 13)) throw new Error('Future result in match '+m.matchID);
    if (m.matchIsFinished && (!result || ![result.pointsTeam1,result.pointsTeam2].every(n => Number.isInteger(n) && n >= 0))) throw new Error('Missing final score in match '+m.matchID);
    return {round,home,away,date,hg:m.matchIsFinished ? result.pointsTeam1 : null,ag:m.matchIsFinished ? result.pointsTeam2 : null};
  }).sort((a,b) => a.round-b.round || Date.parse(a.date)-Date.parse(b.date) || a.home.localeCompare(b.home,'de'));
}
function validateFixtureSnapshot(fixtures) {
  if (!Array.isArray(fixtures) || fixtures.length !== 162) throw new Error('Expected 162 fixtures for rounds 1–18.');
  const known = new Set(Object.values(TEAMS));
  const allTeams = new Set();
  let finished = 0, upcoming = 0;
  for (let round=1; round<=18; round++) {
    const games = fixtures.filter(m=>m.round===round);
    const roundTeams = new Set();
    if (games.length!==9) throw new Error('Expected nine games in round '+round);
    for (const m of games) {
      if (!known.has(m.home) || !known.has(m.away) || roundTeams.has(m.home) || roundTeams.has(m.away) || m.home===m.away) throw new Error('Invalid team or duplicate in round '+round);
      roundTeams.add(m.home); roundTeams.add(m.away); allTeams.add(m.home); allTeams.add(m.away);
      const kickoff = Date.parse(m.date);
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(m.date) || !Number.isFinite(kickoff) || new Date(kickoff).toISOString().slice(0,19)+'Z' !== m.date || kickoff < Date.parse('2026-08-01T00:00:00Z') || kickoff > Date.parse('2027-02-01T00:00:00Z')) throw new Error('Invalid kickoff date in round '+round);
      if (round<=13) {
        if (![m.hg,m.ag].every(n=>Number.isInteger(n) && n>=0)) throw new Error('Missing final score in round '+round);
        if (kickoff>=CUTOFF) throw new Error('Future result in round '+round);
        finished++;
      } else {
        if (m.hg!==null || m.ag!==null || kickoff<CUTOFF) throw new Error('Invalid upcoming fixture or future result in round '+round);
        upcoming++;
      }
    }
  }
  if (allTeams.size!==18 || finished!==117 || upcoming!==45) throw new Error('Incomplete season snapshot.');
  return {teams:allTeams.size,finished,upcoming};
}
function renderFixtures(fixtures) {
  validateFixtureSnapshot(fixtures);
  return '// Bundesliga 2026/27 · ST 1–18 · Snapshot 16.12.2026\n'+
    '// Source: OpenLigaDB — '+SOURCE+'\n'+
    '// Open Data Commons Open Database License (ODbL) 1.0: https://openligadb.de/lizenz\n'+
    '// https://opendatacommons.org/licenses/odbl/1-0/ · Attribution: OpenLigaDB contributors.\n'+
    '// UTC kickoff; null goals mean upcoming. Offline generation: node scripts/fixtures.cjs\n'+
    'const fixtures = [\n'+fixtures.map(m=>'  '+JSON.stringify(m)).join(',\n')+'\n];\n'+
    'if (typeof module !== "undefined" && module.exports) module.exports = fixtures;\n';
}
module.exports = {buildFixtures,validateFixtureSnapshot,renderFixtures};
if (require.main === module) {
  const root = path.resolve(__dirname,'..');
  const input = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root,'daten/spielplan-2026-27-openligadb.json');
  const raw = JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''));
  const fixtures = buildFixtures(Array.isArray(raw) ? raw : raw.matches);
  const counts = validateFixtureSnapshot(fixtures);
  fs.writeFileSync(path.join(root,'src/fixtures.js'),renderFixtures(fixtures));
  console.log(JSON.stringify({snapshotDate:SNAPSHOT_DATE,...counts}));
}
