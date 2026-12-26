const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {buildFixtures, validateFixtureSnapshot} = require('../scripts/fixtures.cjs');

test('OpenLigaDB final score and UTC kickoff survive normalization, upcoming scores stay unknown', () => {
  const match = {matchID:1, leagueSeason:2026, group:{groupOrderID:1}, team1:{teamId:40}, team2:{teamId:16}, matchDateTimeUTC:'2026-08-28T18:30:00Z', matchIsFinished:true, matchResults:[{resultTypeID:1,pointsTeam1:1,pointsTeam2:0},{resultTypeID:2,pointsTeam1:5,pointsTeam2:1}]};
  assert.deepEqual(buildFixtures([match]), [{round:1,home:'Bayern',away:'Stuttgart',date:'2026-08-28T18:30:00Z',hg:5,ag:1}]);
  assert.deepEqual(buildFixtures([{...match,group:{groupOrderID:14},matchDateTimeUTC:'2026-12-18T19:30:00Z',matchIsFinished:false,matchResults:[]}])[0], {round:14,home:'Bayern',away:'Stuttgart',date:'2026-12-18T19:30:00Z',hg:null,ag:null});
});

test('The frozen season has 18 clubs, 117 final results and 45 upcoming fixtures without gaps', () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync('src/fixtures.js','utf8')+';this.snapshot = fixtures;', context);
  const snapshot = JSON.parse(JSON.stringify(context.snapshot));
  assert.deepEqual(validateFixtureSnapshot(snapshot), {teams:18,finished:117,upcoming:45});
  assert.deepEqual(snapshot.find(m=>m.round===1 && m.home==='Bayern'), {round:1,home:'Bayern',away:'Stuttgart',date:'2026-08-28T18:30:00Z',hg:5,ag:1});
  assert.equal(snapshot.find(m=>m.round===14 && m.home==='Bayern').date,'2026-12-18T19:30:00Z');
  assert.throws(()=>validateFixtureSnapshot(snapshot.slice(1)), /162/);
  const duplicate = structuredClone(snapshot);
  duplicate[1] = duplicate[0];
  assert.throws(()=>validateFixtureSnapshot(duplicate), /round|duplicate/i);
  const future = structuredClone(snapshot);
  Object.assign(future.find(m=>m.round===14), {hg:0,ag:0});
  assert.throws(()=>validateFixtureSnapshot(future), /future|upcoming/i);
  const incomplete = structuredClone(snapshot);
  incomplete[0].ag = null;
  assert.throws(()=>validateFixtureSnapshot(incomplete), /score/i);
});

test('Importer rejects finished future games, absent finals and offset-free dates', () => {
  const match = {matchID:1, leagueSeason:2026, group:{groupOrderID:14}, team1:{teamId:40}, team2:{teamId:16}, matchDateTimeUTC:'2026-12-18T19:30:00Z', matchIsFinished:true, matchResults:[{resultTypeID:2,pointsTeam1:0,pointsTeam2:0}]};
  assert.throws(()=>buildFixtures([match]), /Future result/);
  assert.throws(()=>buildFixtures([{...match,group:{groupOrderID:1},matchDateTimeUTC:'2026-08-28T18:30:00Z',matchResults:[]}]), /Missing final score/);
  assert.throws(()=>buildFixtures([{...match,matchIsFinished:false,matchDateTimeUTC:'2026-12-18T20:30:00'}]), /UTC kickoff/);
});

test('The checked-in artifact reproduces byte-for-byte from local OpenLigaDB JSON', () => {
  const {renderFixtures} = require('../scripts/fixtures.cjs');
  const raw = JSON.parse(fs.readFileSync('daten/spielplan-2026-27-openligadb.json','utf8').replace(/^\uFEFF/,''));
  assert.equal(raw.snapshotDate,'2026-12-16');
  assert.equal(renderFixtures(buildFixtures(raw.matches)),fs.readFileSync('src/fixtures.js','utf8'));
});
