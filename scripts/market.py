"""Refresh market data from a locally saved Kickbased market overview."""
import argparse
import datetime
import json
import re
import subprocess
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('html', type=Path)
parser.add_argument('--write',action='store_true')
args=parser.parse_args()
soup=BeautifulSoup(args.html.read_bytes(),'html.parser')
stamp=re.search(r'Stand (\d{2}\.\d{2}\.\d{4}), (\d\d:\d\d) Uhr',' '.join(soup.stripped_strings))
if not stamp:
    raise ValueError('Kein Marktwertstand gefunden')
day,time=stamp.groups()
def date(s):
    return datetime.datetime.strptime(s,'%d.%m.%Y').date()
players=json.loads(subprocess.check_output(['node','-p',"JSON.stringify(require('./src/snapshot'))"],cwd=ROOT).decode('utf8'))
entries=soup.select('tr[data-value]')
rows={r.a['href'].strip('/').split('/')[-1]:r for r in entries}
if len(rows)!=len(entries) or set(rows)!={p['slug'] for p in players}:
    raise ValueError('Spielerpool geändert. Zuordnung prüfen.')
for p in players:
    r=rows[p['slug']]
    if int(r['data-points'])!=p['points'] or r.select_one('[data-label="Verein"]').get_text(strip=True)!=p['club'] or r.select_one('[data-label="Position"]').get_text(strip=True)!=p['pos']:
        raise ValueError('Leistungsstand oder Kader geändert: '+p['slug'])
    gap=(date(day)-date(p.get('marketDate',p['date']))).days
    value=int(r['data-value'])
    change=int(r['data-day']) if r.get('data-day') else None
    if gap<0 or value<=0 or (gap==1 and change is not None and value-change!=p['price']):
        raise ValueError('Marktwert prüfen: '+p['slug'])
    p.update(price=value,change=change,week=int(r['data-week']) if r.get('data-week') else None,marketDate=day)
print(len(players),'Spieler geprüft',day,time)
if args.write:
    lines=',\n'.join(json.dumps(p,ensure_ascii=False,separators=(',',':')) for p in players)
    text=f'// Bundesliga 2026/27 · Marktwerte {day} {time} · https://kickbased.de/kickbase-marktwerte/\nconst snapshot = [\n'+lines+'\n];\nif(typeof module!=="undefined") module.exports=snapshot;\n'
    (ROOT/'src/snapshot.js').write_text(text,encoding='utf8')
