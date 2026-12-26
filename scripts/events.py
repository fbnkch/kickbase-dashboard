"""Read the DFB games cached by scripts/history.py. No network."""
from collections import Counter, defaultdict
from pathlib import Path
import json, re
import subprocess
from bs4 import BeautifulSoup
import history as h

players = json.loads(subprocess.check_output(['node','-p',"JSON.stringify(require('./src/snapshot'))"],cwd=h.ROOT).decode('utf8'))
by_name = {(h.norm(p['name']), p['club']): p['slug'] for p in players}
by_name.update({(h.norm(p['slug']), p['club']): p['slug'] for p in players})
by_slug = {p['slug']:p for p in players}
data = defaultdict(dict)
sources = defaultdict(dict)
unmatched = Counter()
for f in h.CACHE.glob('*_spieltag_*.html'):
    day = int(f.name.split('_')[0])
    if not 1 <= day <= 13:
        continue
    s = BeautifulSoup(f.read_bytes(), 'html.parser')
    clubs = [h.CLUBS[n] for n in s.title.get_text().split(',')[0].split(' - ')]
    for club in clubs:
        sources[club][day] = s.select_one('link[rel=canonical]')['href']
    for block in s.select_one('.m-MatchDetails-history').select('.m-MatchDetails-history-event:not(.is-empty)'):
        minute = block.parent.select_one('.m-MatchDetails-history-minute').get_text(strip=True).rstrip("'")
        club = clubs[int('m-MatchDetails-history-event--away' in block['class'])]
        own = 'Eigentor' in block.get_text()
        if own:
            club = next(c for c in clubs if c != club)
        for seg in block.select('.m-MatchDetails-history-event-text-segment'):
            name=seg.a.get_text(strip=True) if seg.a else seg.get_text(' ',strip=True)
            name=re.sub(r'\d+:\d+|Eigentor|Handelfmeter|Foulelfmeter|Elfmeter|\bfür$', '', name)
            key = h.norm(name)
            slug = h.ALIASES.get(key) or by_name.get((key,club))
            if key=='rayanphilippe' and day==1 and club=='Hamburg':
                slug='rayan-philippe'
            if not slug or h.club_at(by_slug[slug],day)!=club:
                unmatched[key]+=1
                continue
            e = data[slug].setdefault(day,{})
            if seg.select_one('.m-MatchDetails-icon-caret-right--green'):
                e['in']=minute
            elif seg.select_one('.m-MatchDetails-icon-caret-right--red'):
                e['out']=minute
            elif block.select_one('.m-MatchDetails-icon-card'):
                e['card']=block.select_one('.m-MatchDetails-icon-card')['class'][-1].split('--')[-1]
                e['cardMinute']=minute
            elif block.select_one('.m-MatchDetails-icon-goal'):
                kind='own' if own else 'goals'
                e[kind]=e.get(kind,0)+1
                e.setdefault('goalTimes',[]).append(minute)
assert len(sources)==18 and all(len(x)==13 for x in sources.values())
print('Unmatched',unmatched)
print('Events',Counter(key for days in data.values() for e in days.values() for key in e))
print('Cards',Counter(e['card'] for days in data.values() for e in days.values() if 'card' in e))
print('Yellow >= 4',[(slug,sum(e.get('card')=='yellow' for e in days.values())) for slug,days in data.items() if sum(e.get('card')=='yellow' for e in days.values())>=4])
print('Goal discrepancies',[(p['slug'],p['goals'],sum(e.get('goals',0) for e in data.get(p['slug'],{}).values())) for p in players if p['apps'] and p['goals']!=sum(e.get('goals',0) for e in data.get(p['slug'],{}).values())])
out = json.dumps(dict(events=data,sources=sources),ensure_ascii=False,sort_keys=True)
(h.ROOT/'src/events.js').write_text("// DFB Spielberichte · 2026/27 · ST 1–13\nconst matchEvents = "+out+";\nif(typeof module!=='undefined')module.exports=matchEvents;\n",encoding='utf8')
