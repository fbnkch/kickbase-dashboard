// Manual, offline import: node scripts/league-snapshot.cjs
// Private CSVs and output are deliberately excluded from Git.
const fs = require('node:fs');
const path = require('node:path');
const FILES = {
  standings: 'ligastand-2026-12-23.local.csv',
  squad: 'kader-2026-12-23.local.csv',
  market: 'transfermarkt-2026-12-23.local.csv',
  actions: 'nmecha-punkteprofil-st13-2026-12-23.local.csv',
  players: 'marktwerte-st13-2026-27.csv',
};
// Reviewed against the local market-value catalogue; no fuzzy surname matching.
const OFFER_SLUGS = {
  'Kübler': 'lukas-kuebler', 'Füllkrug': 'niclas-fuellkrug', 'Kramarić': 'andrej-kramaric',
  Grifo: 'vincenzo-grifo', Quansah: 'jarell-quansah', Moore: 'mikey-moore', Laimer: 'konrad-laimer',
  Itakura: 'ko-itakura', Leszczynski: 'jan-leszczynski', 'Gutiérrez': 'miguel-gutierrez',
  Vozar: 'luca-vozar', Nguefack: 'mathieu-nguefack', Wisbereit: 'tom-wisbereit',
  'Ljubičić': 'dejan-ljubicic', Boniface: 'victor-boniface', Kofane: 'christian-kofane',
  Stiller: 'angelo-stiller', 'Stöger': 'kevin-stoeger', Spalt: 'yanik-spalt', Sander: 'philipp-sander',
  Leopold: 'enzo-leopold', 'Latte Lath': 'emmanuel-latte-lath', Maina: 'linton-maina', Rots: 'mats-rots',
  Guiu: 'marc-guiu', Amiri: 'nadiem-amiri', 'Røssing-Lelesiit': 'alexander-rossing-lelesiit',
  Schubert: 'markus-schubert', Massengo: 'han-noah-massengo', Scheller: 'tjark-scheller',
  Klaus: 'carl-klaus', Hwang: 'hee-chan-hwang', Boey: 'sacha-boey', Konstantelias: 'giannis-konstantelias',
  Pieper: 'amos-pieper', Medina: 'facundo-medina', Maloney: 'lennard-maloney', Sabitzer: 'marcel-sabitzer',
  Olise: 'michael-olise', Jatta: 'bakery-jatta',
};
const POSITIONS = { GK: 'Torwart', DEF: 'Abwehr', MID: 'Mittelfeld', FWD: 'Sturm' };
const LEAGUES = { 'Beispielliga A': 'liga-a', 'Beispielliga B': 'liga-b' };
function check(condition, message) { if (!condition) throw new Error(message); }
function numeric(value, field) {
  check(typeof value === 'string' && /^-?\d+$/.test(value), `Invalid number ${field}: ${value}`);
  const result = Number(value);
  check(Number.isSafeInteger(result), `Unsafe number ${field}`);
  return result;
}
function csv(text, source) {
  const lines = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  const headers = lines.shift().split(';');
  check(new Set(headers).size === headers.length, `Duplicate columns in ${source}`);
  return lines.map((line, index) => {
    const values = line.split(';');
    check(values.length === headers.length, `Invalid column count in ${source}:${index + 2}`);
    return Object.fromEntries(headers.map((key, i) => [key, values[i]]));
  });
}
function readSources(root = path.resolve(__dirname, '..')) {
  return Object.fromEntries(Object.entries(FILES).map(([key, file]) => [key, fs.readFileSync(path.join(root, 'daten', file), 'utf8')]));
}
function buildSnapshot(sources) {
  const rows = Object.fromEntries(Object.keys(FILES).map(key => [key, csv(sources[key], key)]));
  // These are fixed, dated snapshots: reject truncated exports as well as dropped rows.
  for (const [key, count] of Object.entries({ standings: 2, squad: 16, market: 42, actions: 26 })) {
    check(rows[key].length === count, `Snapshot row count mismatch in ${key}: expected ${count}, got ${rows[key].length}`);
  }
  const players = new Map();
  for (const p of rows.players) {
    check(p.slug && p.name && p.verein && !players.has(p.slug), `Invalid/duplicate base player: ${p.slug}`);
    players.set(p.slug, p);
  }
  const player = slug => { check(players.has(slug), `Unknown player slug: ${slug}`); return players.get(slug); };
  const n = (row, field) => numeric(row[field], field);
  const flag = (row, field) => { const v = n(row, field); check(v === 0 || v === 1, `Invalid flag ${field}`); return Boolean(v); };
  const seen = new Set();
  const leagues = rows.standings.map(row => {
    check(Object.hasOwn(LEAGUES, row.liga) && !seen.has(row.liga), `Unknown/duplicate league: ${row.liga}`);
    seen.add(row.liga);
    check(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(row.stand_berlin), `Invalid timestamp: ${row.liga}`);
    check(/^\d-\d-\d$/.test(row.formation), `Invalid formation: ${row.liga}`);
    const squad = rows.squad.filter(p => p.liga === row.liga).map(p => {
      const base = player(p.spieler);
      check(Object.values(POSITIONS).includes(p.position), `Invalid squad position: ${p.spieler}`);
      check(p.gegner_st15 && p.startprognose_kickbase, `Missing squad status: ${p.spieler}`);
      return { slug: base.slug, name: base.name, position: p.position, price: n(p, 'marktwert'),
        profit: n(p, 'gewinn_verlust'), avg: n(p, 'durchschnitt'), points: n(p, 'punkte'), next: p.gegner_st15,
        status: p.startprognose_kickbase, starter: flag(p, 'aufgestellt'), listed: flag(p, 'angeboten'), club: base.verein };
    });
    const market = rows.market.filter(p => p.liga === row.liga).map(p => {
      check(Object.hasOwn(OFFER_SLUGS, p.spieler), `Unmapped offer name: ${p.spieler}`);
      const base = player(OFFER_SLUGS[p.spieler]);
      check(base.verein === p.verein, `Club mismatch for ${base.slug}: ${p.verein} / ${base.verein}`);
      check(Object.hasOwn(POSITIONS, p.position), `Invalid market position: ${p.spieler}`);
      check(p.stand_berlin === row.stand_berlin, `Timestamp mismatch: ${p.spieler}`);
      const minutesLeft = n(p, 'restzeit_min_ca');
      check(minutesLeft >= 0, `Negative remaining time: ${p.spieler}`);
      return { slug: base.slug, name: base.name, club: base.verein, position: POSITIONS[p.position],
        price: n(p, 'marktwert'), avg: n(p, 'durchschnitt'), points: n(p, 'punkte'), minutesLeft };
    });
    for (const [label, list] of [['squad', squad], ['market', market]]) {
      check(new Set(list.map(p => p.slug)).size === list.length, `Duplicate ${label} player: ${row.liga}`);
      check(list.every(p => p.price >= 0), `Negative ${label} price: ${row.liga}`);
    }
    const teamValue = n(row, 'teamwert'), budget = n(row, 'budget'), limit = n(row, 'kaderlimit');
    check(squad.length === n(row, 'kader') && squad.length <= limit, `Squad count mismatch: ${row.liga}`);
    check(squad.filter(p => p.starter).length === n(row, 'aufgestellt'), `Starter count mismatch: ${row.liga}`);
    check(squad.reduce((total, p) => total + p.price, 0) === teamValue, `Team value mismatch: ${row.liga}`);
    const bid = { slug: player(row.offenes_gebot_spieler).slug, amount: n(row, 'gebot') };
    check(market.some(p => p.slug === bid.slug), `Bid absent from market: ${row.liga}`);
    check(budget - bid.amount === n(row, 'budget_nur_kauf'), `Purchase budget mismatch: ${row.liga}`);
    let sale = null;
    if (row.verkauf_spieler) {
      sale = { slug: player(row.verkauf_spieler).slug, ask: n(row, 'forderung'), offer: n(row, 'hoechstes_angebot') };
      check(squad.some(p => p.slug === sale.slug && p.listed), `Sale absent from listed squad: ${row.liga}`);
      check(budget + sale.offer === n(row, 'budget_nur_verkauf'), `Sale budget mismatch: ${row.liga}`);
      check(budget + sale.offer - bid.amount === n(row, 'budget_kauf_und_verkauf'), `Combined budget mismatch: ${row.liga}`);
    } else {
      check(['forderung', 'hoechstes_angebot', 'budget_nur_verkauf', 'budget_kauf_und_verkauf'].every(k => row[k] === ''), `Incomplete sale: ${row.liga}`);
    }
    return { id: LEAGUES[row.liga], name: row.liga, stamp: row.stand_berlin, formation: row.formation,
      limit, teamValue, budget, points: n(row, 'punkte'), managers: n(row, 'manager'), bid, sale, squad, market };
  });
  check(seen.size === Object.keys(LEAGUES).length, 'Missing league');
  for (const key of ['squad', 'market']) check(rows[key].every(p => seen.has(p.liga)), `Unknown league in ${key}`);
  const actions = rows.actions.map(row => {
    player(row.spieler);
    const result = { spieler: row.spieler, spieltag: n(row, 'spieltag'), gruppe: row.gruppe, aktion: row.aktion };
    for (const field of ['angezeigt', 'zurueckgenommen', 'gewertet', 'einzelpunkte', 'punkte']) result[field] = n(row, field);
    check(result.angezeigt >= 0 && result.zurueckgenommen >= 0 && result.gewertet >= 0 && result.gewertet === result.angezeigt - result.zurueckgenommen, `Action count mismatch: ${row.aktion}`);
    check(result.punkte === result.gewertet * result.einzelpunkte, `Action points mismatch: ${row.aktion}`);
    return result;
  });
  check(actions.every(row => row.spieler === 'felix-nmecha' && row.spieltag === 13) &&
    actions.reduce((sum, row) => sum + row.punkte, 0) === 254, 'Scoring actions do not reconcile with matchday 13');
  return { leagues, actions };
}
const {serializeSnapshot}=require('./league-live.cjs');
if (require.main === module) {
  try {
    const root = path.resolve(__dirname, '..');
    const data = buildSnapshot(readSources(root));
    fs.writeFileSync(path.join(root, 'leagues.local.js'), serializeSnapshot(data));
    console.log(`Wrote leagues.local.js: ${data.leagues.length} leagues, ${data.leagues.reduce((n, l) => n + l.squad.length, 0)} squad rows, ${data.leagues.reduce((n, l) => n + l.market.length, 0)} offers, ${data.actions.length} scoring actions.`);
  } catch (error) { console.error(`League snapshot failed: ${error.message}`); process.exitCode = 1; }
}
module.exports = { readSources, buildSnapshot, serializeSnapshot };
