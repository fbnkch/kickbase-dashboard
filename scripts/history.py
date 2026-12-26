"""Import public DFB match reports. Requires beautifulsoup4; no private API.

Run python scripts/history.py --check before --write. Cached HTML is kept in TEMP.
Only exact normalized player names (and explicit aliases) within the right club
are accepted; no start/substitute classification is inferred from minutes.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import subprocess
import unicodedata
from urllib.request import urlopen

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://datencenter.dfb.de/datencenter/bundesliga/2026-2027/"
CACHE = Path(os.environ.get("TEMP", "/tmp")) / "kb-history-dfb-20261217"
CLUBS = {
    "FC Bayern München": "Bayern", "VfB Stuttgart": "Stuttgart",
    "TSG Hoffenheim": "Hoffenheim", "Borussia Dortmund": "Dortmund",
    "FC Augsburg": "Augsburg", "Bayer Leverkusen": "Leverkusen",
    "Bayer 04 Leverkusen": "Leverkusen", "RB Leipzig": "Leipzig",
    "Eintracht Frankfurt": "Frankfurt", "SC Freiburg": "Freiburg",
    "Werder Bremen": "Bremen", "SV Werder Bremen": "Bremen",
    "Hamburger SV": "Hamburg", "FC Schalke 04": "Schalke",
    "1. FC Union Berlin": "Union Berlin", "1. FSV Mainz 05": "Mainz",
    "1. FC Köln": "Köln", "Borussia Mönchengladbach": "M'gladbach",
    "SC Paderborn 07": "Paderborn", "SV Elversberg": "Elversberg",
}
# See HISTORIE.md for sources on names and Rayan Philippe's transfer.
def club_at(p, day):
    return 'Hamburg' if p['slug']=='rayan-philippe' and day==1 else p['club']

ALIASES = {
    "castellolukeba": "lukeba-castello-jr",
    "davidntusu": "david-mokwa",
    "paularrhov": "love-arrhov",
    "minjaekim": "kim-minjae",
    "alexanderniklasmeyerschade": "alexander-meyer",
    "arthuraugustodematossoares": "arthur",
    "ayoubeamaimouniechghouyab": "ayoube-amaimouni",
    "equifernandez": "ezequiel-fernandez",
    "ericebimbe": "eric-dina-ebimbe",
    "forzanassanouedraogo": "assan-ouedraogo",
    "fritzhenrifleck": "fritz-fleck",
    "iaiamancodanfa": "iaia-danfa",
    "juliusfrederikschmahl": "frederik-schmahl",
    "kauapratesdealmeida": "kaua-prates",
    "kofijeremyamoako": "kofi-amoako",
    "lukaspetkov": "lukas-emanuel-petkov",
    "marcguiupaz": "marc-guiu",
    "nicolasgerritkuhn": "nicolas-kuehn",
    "pharrellnnamdicollins": "nnamdi-collins",
    "phillippmwene": "philipp-mwene",
    "romulodacruz": "romulo",
    "salimmusah": "salim-amani-musah",
    "samueleinaciopia": "samuele-inacio",
    "tomalexanderrothe": "tom-rothe",
    "yaniknoahspalt": "yanik-spalt",
    "yukhymkonoplya": "yukhym-konoplia",
}


def norm(name):
    name = re.sub(r"\s*\(T\)$", "", name).replace("ß", "ss")
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower())


def fetch(url):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / (re.sub(r"[^a-zA-Z0-9]", "_", url.removeprefix(BASE)) + ".html")
    if not path.exists():
        data = urlopen(url, timeout=20).read()
        path.write_bytes(data)
    return BeautifulSoup(path.read_bytes(), "html.parser")


def index(day):
    soup = fetch(BASE + str(day))
    urls = sorted({a["href"] for a in soup.select("a[href]") if re.search(r"/2026-2027/\d+(?:-spieltag)?/[^/]+-\d+$", a["href"])})
    if len(urls) != 9:
        raise ValueError(f"ST{day}: expected nine matches, got {len(urls)}")
    return [(day, url) for url in urls]


def parse_match(item):
    day, url = item
    soup = fetch(url)
    title = soup.title.get_text()
    names = title.split(",")[0].split(" - ")
    home, away = [CLUBS[name] for name in names]
    table = soup.select_one("table.m-MatchDetails-lineup-table")
    records = []
    for side, club in [("home", home), ("away", away)]:
        cells = table.select("td.m-MatchDetails-lineup-person--" + side)
        # Coach rows use the same class. The first eleven are the starting XI.
        starters = [cell.get_text(" ", strip=True) for cell in cells[:11]]
        if len(starters) != 11 or any(not name for name in starters):
            raise ValueError(f"Incomplete XI: {url}")
        records.extend((name, club, 1) for name in starters)
    # Green arrows identify actual substitutions. Bench lists alone do not.
    for icon in soup.select(".m-MatchDetails-icon-caret-right--green"):
        segment = icon.parent
        name = segment.get_text(" ", strip=True).removesuffix("für").strip()
        records.append((name, None, 0))
    return {"day": day, "url": url, "clubs": [home, away], "records": list(dict.fromkeys(records))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    snapshot = json.loads(subprocess.check_output(["node", "-e", "process.stdout.write(JSON.stringify(require('./src/snapshot')))"], cwd=ROOT, encoding="utf-8"))
    by_name = {}
    for player in snapshot:
        for key in {norm(player["name"]), norm(player["slug"])}:
            by_name.setdefault(key, []).append(player)
    by_slug = {p["slug"]: p for p in snapshot}
    with ThreadPoolExecutor(max_workers=6) as pool:
        items = [item for result in pool.map(index, range(1, 14)) for item in result]
        matches = list(pool.map(parse_match, items))
    history, unknown, conflicts = {}, [], []
    for match in matches:
        for name, club, role in match["records"]:
            key = norm(name)
            candidates = ([by_slug[ALIASES[key]]] if key in ALIASES else by_name.get(key, []))
            candidates = [p for p in candidates if club_at(p, day=match["day"]) in match["clubs"] and (club is None or club_at(p, match["day"]) == club)]
            if len(candidates) != 1:
                unknown.append({"day": match["day"], "name": name, "club": club, "role": role, "source": match["url"]})
                continue
            player = candidates[0]
            i = match["day"] - 1
            opponent = next(c for c in match["clubs"] if c != club_at(player, match["day"]))
            if not player["played"][i] or opponent not in (player["opponents"][i] or ""):
                conflicts.append(f"ST{i+1}: {player['slug']}: snapshot appearance/opponent mismatch")
                continue
            days = history.setdefault(player["slug"], [None] * 13)
            if days[i] is not None and days[i] != role:
                conflicts.append(f"ST{i+1}: conflicting role {player['slug']}")
                continue
            days[i] = role
    for slug, days in history.items():
        p = by_slug[slug]
        if days.count(1) > p["starts"] or days.count(0) > p["apps"] - p["starts"]:
            conflicts.append(f"Season totals mismatch: {slug}")
    report = {"matches": len(matches), "players": len(history), "starts": sum(v.count(1) for v in history.values()), "substitutions": sum(v.count(0) for v in history.values()), "unknown": unknown, "conflicts": conflicts, "sources": [m["url"] for m in matches]}
    (CACHE / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k not in ["sources", "unknown"]}, ensure_ascii=True))
    print("Unmatched source names:", json.dumps(sorted({p["name"] for p in unknown}), ensure_ascii=True))
    if conflicts:
        raise SystemExit("No output written: resolve source/snapshot conflicts first")
    if args.write:
        rows = [f"  {json.dumps(slug)}: {json.dumps(history[slug])}" for slug in sorted(history)]
        (ROOT / "src/history.js").write_text("// Verified Bundesliga 2026/27; index 0 = ST1. See HISTORIE.md.\n// 1 = start; 0 = played as substitute; null = unknown/no appearance.\nconst historyData = {\n" + ",\n".join(rows) + '\n};\nif (typeof module !== "undefined") module.exports = historyData;\n', encoding="utf-8")


if __name__ == "__main__":
    main()
