"""Refresh public Bundesliga snapshots for the offline Kadercheck."""
import datetime as dt
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup
from history import ALIASES, CLUBS, norm
from bundesliga_news import article_text, fetch_news
from lineups import fetch_lineups

ROOT = Path(__file__).resolve().parents[1]
# Local opt-in. The file is never part of a package or the repository.
FULL_TEXTS = (ROOT/'volltexte.local.txt').exists()
SOURCES = {
    'market': 'https://kickbased.de/kickbase-marktwerte/',
    'medical': 'https://www.ligainsider.de/bundesliga/verletzte-und-gesperrte-spieler/',
    'schedule': 'https://api.openligadb.de/getmatchdata/bl1/2026',
    'news': 'https://www.ligainsider.de',
    'headlines': 'https://newsfeed.kicker.de/news/bundesliga',
    'lineups': 'https://www.ligainsider.de',
}


def fetch(key, path=''):
    req = Request(SOURCES[key]+path, headers={'User-Agent': 'Kadercheck/1.0 (private local Bundesliga market data reader; daily)'})
    with urlopen(req, timeout=10 if key=='news' else 25) as response:
        body = response.read(8_000_001)
        if len(body) > 8_000_000 or response.geturl().split('/')[2] != SOURCES[key].split('/')[2]:
            raise ValueError('Unerwartete Antwort')
        return body.decode('utf-8-sig')


def market(html, players, now):
    soup = BeautifulSoup(html, 'html.parser')
    stamp = re.search(r'Stand (\d\d\.\d\d\.\d{4}), (\d\d:\d\d) Uhr', ' '.join(soup.stripped_strings))
    if not stamp:
        raise ValueError('Marktwertstand fehlt')
    # The source and this Windows installation both use Berlin local time.
    at = dt.datetime.strptime(' '.join(stamp.groups()), '%d.%m.%Y %H:%M').astimezone()
    if not -dt.timedelta(minutes=10) <= now-at <= dt.timedelta(hours=36):
        raise ValueError('Marktwertstand außerhalb des Zeitfensters')
    known = {p['slug']: p for p in players}
    rows, seen = {}, set()
    for tr in soup.select('tr[data-value]'):
        slug = tr.select_one('a[href]')['href'].rstrip('/').split('/')[-1]
        if slug in seen:
            raise ValueError('Doppelter Spieler')
        seen.add(slug)
        p = known.get(slug)
        if not p or any(tr.select_one('[data-label="'+label+'"]').get_text(strip=True) != p[key]
                        for label,key in [('Verein','club'),('Position','pos')]):
            continue
        def delta(field):
            return int(tr[field]) if tr.get(field) else None
        row = dict(price=int(tr['data-value']), change=delta('data-day'),
                   week=delta('data-week'), total=int(tr['data-points']))
        if not 0 < row['price'] < 1_000_000_000 or any(
                n is not None and not 0 < row['price']-n < 1_000_000_000 for n in [row['change'],row['week']]):
            raise ValueError('Unplausibler Marktwert')
        average = tr.get('data-average')
        if average:
            if not re.fullmatch(r'-?[0-9]{1,5}(?:[.][0-9]{1,3})?', average):
                raise ValueError('Unplausibler Punkteschnitt')
            row['average'] = float(average)
        rows[slug] = row
    if len(rows) < .95 * len(players) or len(seen) < len(players)*.95:
        raise ValueError('Spielerpool prüfen')
    return dict(asOf=at.isoformat(), rows=rows, unmapped=len(seen)-len(rows), missing=len(players)-len(rows))


def setup(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS snapshots(
        source TEXT, day TEXT, checked TEXT, payload TEXT NOT NULL, PRIMARY KEY(source,day));
      CREATE TABLE IF NOT EXISTS player_news(
        profile TEXT PRIMARY KEY, checked TEXT NOT NULL, items TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS news_texts(
        path TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS runs(
        checked TEXT, source TEXT, error TEXT, PRIMARY KEY(checked,source));
    ''')


def collect(db, key, get, now):
    prev = db.execute('SELECT checked,payload FROM snapshots WHERE source=? ORDER BY day DESC LIMIT 1', (key,)).fetchone()
    checked, data = (prev[0],json.loads(prev[1])) if prev else (None,None)
    error = None
    try:
        update = get()
        at = dt.datetime.fromisoformat(update['asOf'])
        if data and at < dt.datetime.fromisoformat(data['asOf']):
            raise ValueError('Älterer Datenstand')
        if key=='schedule' and data:
            completed={(g['round'],g['home']) for g in data['games'] if g['hg'] is not None}
            current={(g['round'],g['home']) for g in update['games'] if g['hg'] is not None}
            if not completed.issubset(current):
                raise ValueError('Vorheriges Endergebnis fehlt')
        day = at.date().isoformat()
        with db:
            db.execute('INSERT OR REPLACE INTO snapshots VALUES(?,?,?,?)',
                       (key,day,now.isoformat(),json.dumps(update, ensure_ascii=False)))
        checked, data = now.isoformat(), update
        if key in ('headlines', 'lineups') and update.get('failed'):
            error = f"{update['failed']} Abrufe fehlgeschlagen"
        if key=='news' and update.get('failed'):
            error = f"{update['failed']} Profile konnten nicht aktualisiert werden"
    except Exception as exc:
        error = type(exc).__name__ + ': ' + str(exc)[:160]
    with db:
        db.execute('INSERT OR REPLACE INTO runs VALUES(?,?,?)', (now.isoformat(), key, error))
    return dict(checked=checked,data=data,error=error)


TEAMS = {**CLUBS, 'SV 07 Elversberg':'Elversberg'}


MEDICAL_NAMES = {**ALIASES, 'julianchabot':'jeff-chabot', 'juniordinaebimbe':'eric-dina-ebimbe'}


PROFILE = re.compile(r'/[a-z0-9_-]+_\d+/')
ARTICLE = re.compile(r'(/[a-z0-9_-]+_\d+/)[a-z0-9_-]+-\d+/')
NEWS_AGE = dt.timedelta(days=60)


def news_profiles(html, club, players):
    known = {}
    for p in players:
        if p['club'] == club:
            known.setdefault(norm(p['name']), []).append(p['slug'])
    candidates = {}
    for link in BeautifulSoup(html, 'html.parser').select('.player_img a[href]'):
        image = link.select_one('img[alt]')
        if not image or not PROFILE.fullmatch(link['href']):
            continue
        name = norm(image['alt'])
        ids = known.get(name, [])
        if not ids and name in MEDICAL_NAMES:
            ids = [p['slug'] for p in players if p['club']==club and p['slug']==MEDICAL_NAMES[name]]
        if len(ids) == 1:
            candidates.setdefault(ids[0], set()).add(link['href'])
    return {slug:next(iter(paths)) for slug, paths in candidates.items() if len(paths)==1}


def news_items(html, profile, now):
    items = {}
    for row in BeautifulSoup(html, 'html.parser').select('.news_row'):
        a = row.select_one('.news_column_left h3 a[href]')
        stamp = row.select_one('.news_column_mid span')
        match = ARTICLE.fullmatch(a['href']) if a else None
        if not match or match[1] != profile or not stamp:
            continue
        published = dt.datetime.strptime(stamp.get_text(strip=True), '%d.%m.%Y - %H:%M').astimezone()
        title = ' '.join(a.get_text(' ',strip=True).replace('\xad','').split())
        icon = row.select_one('.news_icon img[alt]')
        if title and now-NEWS_AGE <= published <= now:
            items[a['href']] = dict(path=a['href'], title=title, published=published.isoformat(),
                                    category=icon['alt'].strip() if icon else '')
    return sorted(items.values(), key=lambda item:item['published'], reverse=True)[:3]


def news_page(path):
    time.sleep(.45)
    return fetch('news', path)


def league_profiles(players):
    profiles = {}
    for club, data in array_file('team-news.js','teamNews')['clubs'].items():
        path = data['url'].removeprefix(SOURCES['news']+'/bundesliga/team/')
        mapped = news_profiles(news_page('/'+path+'kader/'), club, players)
        if len(mapped) < 10:
            raise ValueError('Kader prüfen: '+club)
        profiles.update(mapped)
    if len(set(profiles.values())) != len(profiles) or len(profiles)<.90*len(players):
        raise ValueError('Spielerprofile prüfen')
    return profiles


def refresh_profile(db, profile, now, expected=None):
    if not PROFILE.fullmatch(profile):
        raise ValueError('Ungültiges Spielerprofil')
    html = news_page(profile)
    if 'news_row' not in html and 'Spielerprofil' not in html:
        raise ValueError('Spielerprofil fehlt')
    items = news_items(html, profile, now)
    if expected and not any(item['path']==expected for item in items):
        raise ValueError('Neue Meldung im Profil noch nicht verfügbar')
    if not items:
        old = db.execute('SELECT items FROM player_news WHERE profile=?',(profile,)).fetchone()
        if old and any(dt.datetime.fromisoformat(i['published'])>=now-NEWS_AGE for i in json.loads(old[0])):
            raise ValueError('Bisherige Meldungen fehlen')
    with db:
        db.execute('INSERT OR REPLACE INTO player_news VALUES(?,?,?)',
                   (profile, now.isoformat(), json.dumps(items, ensure_ascii=False)))
    return dict(checked=now.isoformat(), items=items)


def profile_index():
    profiles = json.loads((ROOT/'daten'/'liga-profile.json').read_text(encoding='utf-8'))
    if len(set(profiles.values())) != len(profiles) or not all(PROFILE.fullmatch(x) for x in profiles.values()):
        raise ValueError('Ungültige LigaInsider-Zuordnung')
    return profiles


def recent_stories(profiles, cache):
    # Only the player page has the exact publication time. Check it once per
    # changed player, even when today's headlines span several overview pages.
    seen, changes = set(), {}
    for page in range(1,7):
        path = '/' if page==1 else f'/startpage/uebersicht/{page}/'
        soup = BeautifulSoup(news_page(path),'html.parser')
        links = soup.select('.feature_column .newsboxlink[href]')
        if not links:
            raise ValueError('LigaInsider-Übersicht fehlt')
        changed = False
        for link in links:
            match = ARTICLE.fullmatch(link['href'])
            if not match or match[1] not in profiles or match[1] in seen:
                continue
            profile = match[1]
            seen.add(profile)
            if profile not in cache or not any(i['path']==link['href'] for i in cache[profile]['items']):
                changes[profile] = link['href']
                changed = True
        if not changed or len(links)<15:
            break
    if not seen:
        raise ValueError('Keine bekannten Spieler im Newsticker')
    return changes


def news(db, players, profiles, now):
    cache = {path:dict(checked=checked, items=json.loads(items))
             for path,checked,items in db.execute('SELECT profile,checked,items FROM player_news')}
    available = {profiles[p['slug']] for p in players if p['slug'] in profiles}
    deadline = time.monotonic()+180
    changes = recent_stories(available, cache)
    # Backfill a fresh installation gradually. Revisit quiet profiles in case
    # a post was edited or the PC was off for several days.
    oldest = sorted(available-set(changes), key=lambda path:(cache.get(path,{}).get('checked',''),path))
    catchup = [path for path in oldest if path not in cache or
               now-dt.datetime.fromisoformat(cache[path]['checked'])>=dt.timedelta(days=14)]
    failures = set()
    consecutive = 0
    queue = list(changes)+catchup[:20]
    for index,path in enumerate(queue):
        if time.monotonic()>=deadline:
            failures.update(queue[index:len(changes)])
            break
        try:
            cache[path] = refresh_profile(db,path,now,changes.get(path))
            consecutive = 0
        except (OSError,ValueError) as exc:
            consecutive += 1
            if consecutive>=3 or (isinstance(exc,HTTPError) and exc.code in (403,429)):
                raise
            failures.add(path)
    rows = {}
    for p in players:
        path = profiles.get(p['slug'])
        if not path:
            continue
        entry = cache.get(path, {})
        current = [item for item in entry.get('items',[]) if now-NEWS_AGE <= dt.datetime.fromisoformat(item['published']) <= now]
        rows[p['slug']] = dict(club=p['club'], profile=path, checked=entry.get('checked'),
                               items=current, failed=path in failures)
    return dict(asOf=now.isoformat(), rows=rows, pending=len(available-cache.keys()),
                failed=len(failures), unmapped=len(players)-len(rows))


def opening(parts, size=300):
    """First paragraph only, cut at a word boundary."""
    text = next((part for part in parts if not part.startswith('# ')), '')
    if len(text) > size:
        text = text[:size].rsplit(' ', 1)[0].rstrip(' ,;:–') + ' …'
    return [text] if text else []


def story_texts(db, state, limit=30, full=False):
    """Opening of listed LigaInsider stories; newest first, each story fetched once.

    Complete texts are never stored unless this computer opted in locally.
    """
    stories = {}
    for item in (state['headlines']['data'] or {}).get('items', []):
        if item['source'] == 'LigaInsider':
            stories[item['url'].removeprefix(SOURCES['news'])] = item['published']
    for row in (state['news']['data'] or {}).get('rows', {}).values():
        for item in row['items']:
            stories.setdefault(item['path'], item['published'])
    texts = {path: json.loads(body) for path, body in db.execute('SELECT path,body FROM news_texts')}
    newest = sorted((path for path in stories if ARTICLE.fullmatch(path)),
                    key=lambda path: dt.datetime.fromisoformat(stories[path]), reverse=True)
    deadline, errors = time.monotonic()+45, 0
    for path in [path for path in newest if path not in texts][:limit]:
        if time.monotonic() >= deadline or errors >= 3:
            break
        try:
            parts = article_text(news_page(path))
            texts[path] = parts if full else opening(parts)
        except (OSError, ValueError) as exc:
            errors = 3 if isinstance(exc, HTTPError) and exc.code in (403, 429) else errors+1
            continue
        with db:
            db.execute('INSERT OR REPLACE INTO news_texts VALUES(?,?)', (path, json.dumps(texts[path], ensure_ascii=False)))
    if state['headlines']['data'] and state['news']['data']:
        with db:
            db.executemany('DELETE FROM news_texts WHERE path=?', [(path,) for path in texts if path not in stories])
    return {path: texts[path] for path in newest if texts.get(path)}


def medical(html, players, now):
    soup = BeautifulSoup(html, 'html.parser')
    known = {}
    for p in players:
        known.setdefault((p['club'],norm(p['name'])), []).append(p['slug'])
    rows, clubs, unknown = {}, set(), []
    for table in soup.select('.personal_table'):
        club = TEAMS[table.select_one('h2').get_text(strip=True)]
        clubs.add(club)
        for row in table.select('.small_table_row'):
            if row.select_one('.small_table_column_noentry'):
                continue
            name = row.select_one('.left_title').get_text(strip=True)
            status = row.select_one('.left_icon img')['alt'].strip()
            if status not in ('Verletzung','Aufbautraining','Schwerer angeschlagen','Nicht im Kader',
                              '5. Gelbe Karte','Gelb-Rote Karte','Rote Karte'):
                raise ValueError('Unbekannter Personalstatus')
            ids = known.get((club,norm(name)), [])
            if not ids and norm(name) in MEDICAL_NAMES:
                ids = [p['slug'] for p in players if p['club']==club and p['slug']==MEDICAL_NAMES[norm(name)]]
            if len(ids)!=1:
                unknown.append(name)
                continue
            if ids[0] in rows:
                raise ValueError('Doppelte Statusmeldung')
            link = row.select_one('.small_table_column3 a[href]')
            path = link['href'] if link else ''
            rows[ids[0]] = {'status':status}
            if re.fullmatch(r'/[a-z0-9_-]+/[a-z0-9_-]+/',path):
                rows[ids[0]]['news'] = 'https://www.ligainsider.de'+path
    if len(clubs)!=18 or len(rows)<10 or len(unknown)>len(rows)/3:
        raise ValueError('Personalübersicht unvollständig')
    return dict(asOf=now.isoformat(), rows=rows, unmapped=len(unknown))


def array_file(filename, name):
    text=(ROOT/'src'/filename).read_text(encoding='utf-8')
    return json.JSONDecoder().raw_decode(text.split('const '+name+' = ',1)[1])[0]


def calendar_pairs():
    matches=array_file('fixtures.js','fixtures')+array_file('schedule.js','laterGames')
    return {(m['round'],m['home'],m['away']) for m in matches}


def schedule(matches, expected, now):
    seen, games = set(), []
    for m in matches:
        week=m['group']['groupOrderID']
        pair=(week,TEAMS[m['team1']['teamName']],TEAMS[m['team2']['teamName']])
        if m['leagueSeason']!=2026 or pair not in expected or pair in seen:
            raise ValueError('Abweichender Spielplan')
        seen.add(pair)
        raw=m['matchDateTimeUTC']
        kickoff=dt.datetime.strptime(raw,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=dt.timezone.utc)
        if not (dt.date(2026,8,1) <= kickoff.date() <= dt.date(2027,6,30)):
            raise ValueError('Termin außerhalb der Saison')
        game=dict(round=week,home=pair[1],away=pair[2],date=raw,hg=None,ag=None)
        if m['matchIsFinished']:
            result=next((r for r in m['matchResults'] if r['resultTypeID']==2),None)
            if kickoff>now or not result or any(type(result[k])!=int or result[k]<0 for k in ('pointsTeam1','pointsTeam2')):
                raise ValueError('Endstand prüfen')
            game.update(hg=result['pointsTeam1'],ag=result['pointsTeam2'])
        elif week<=13:
            raise ValueError('Fehlendes Ergebnis')
        games.append(game)
    if len(games)!=306 or seen!=expected:
        raise ValueError('Spielplan unvollständig')
    for week in range(19,35):
        block=[g for g in games if g['round']==week]
        if len({g['date'] for g in block})==1:
            for g in block:
                if g['hg'] is None:
                    g['date']=None
    return dict(asOf=now.isoformat(), games=games, finished=sum(g['hg'] is not None for g in games))


def publish(path, state):
    text='const dailyData = '+json.dumps(state,ensure_ascii=True,separators=(',',':'))+';\n'
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=path.parent,delete=False) as out:
        out.write(text)
    try:
        os.replace(out.name,path)
    finally:
        Path(out.name).unlink(missing_ok=True)


def last_slot(now):
    slots=[now.replace(hour=h,minute=m,second=0,microsecond=0) for h,m in [(7,15),(22,30)]]
    return max([t for t in slots if t<=now]+[slots[-1]-dt.timedelta(days=1)])


def recent_success(state, now):
    """Avoid a second fetch after a double click or a recent scheduled run."""
    try:
        age = now - dt.datetime.fromisoformat(state['at'])
        return dt.timedelta(0) <= age < dt.timedelta(minutes=5) and all(
            state[key]['error'] is None and bool(state[key]['data']) for key in SOURCES)
    except (KeyError, TypeError, ValueError):
        return False


def published_state():
    try:
        raw=(ROOT/'daily.local.js').read_text(encoding='utf-8')
        return json.loads(raw.removeprefix('const dailyData = ').strip().rstrip(';'))
    except (OSError,ValueError):
        return None


def public_headlines(now, previous):
    # Preserve recent links across partial failures and front page changes.
    cutoff = now - dt.timedelta(days=14)
    cached = {item['url']: item for item in previous
              if cutoff <= dt.datetime.fromisoformat(item['published']) <= now}
    update = fetch_news(now, list(cached.values()))
    cached.update((item['url'], item) for item in update['items'])
    update['items'] = sorted(cached.values(), key=lambda item: dt.datetime.fromisoformat(item['published']),
                             reverse=True)[:500]
    return update


def public_lineups(now, players, profiles, previous):
    by_profile = {profiles[p['slug']]:(p['slug'], p['club']) for p in players if p['slug'] in profiles}
    clubs = {club:data['url'].replace('/bundesliga/team/', '/')
             for club,data in array_file('team-news.js','teamNews')['clubs'].items()}
    return fetch_lineups(now, clubs, by_profile, calendar_pairs(), news_page, previous)


def refresh():
    now=dt.datetime.now().astimezone().replace(microsecond=0)
    if '--launch' in sys.argv and recent_success(published_state(), now):
        print('Tagesdaten vor weniger als fünf Minuten geprüft.')
        return 0
    players=array_file('snapshot.js','snapshot')
    if '--check-news-profiles' in sys.argv:
        saved = profile_index()
        current = league_profiles(players)
        different = [p['slug'] for p in players if current.get(p['slug']) != saved.get(p['slug'])]
        print(len(current),'automatisch zugeordnet. Manuell prüfen:', ', '.join(different))
        return 0
    previous = published_state() or {}
    profiles = profile_index()
    def saved(key, field):
        return (previous.get(key, {}).get('data') or {}).get(field, {})
    readers={'market':lambda:market(fetch('market'),players,now),
             'medical':lambda:medical(fetch('medical'),players,now),
             'schedule':lambda:schedule(json.loads(fetch('schedule')),calendar_pairs(),now),
             'headlines':lambda:public_headlines(now, saved('headlines', 'items')),
             'lineups':lambda:public_lineups(now, players, profiles, saved('lineups', 'rows')),
             'news':lambda:news(db,players,profiles,now)}
    db=sqlite3.connect(ROOT/'daten'/'daily.local.sqlite',timeout=15)
    try:
        setup(db)
        last=db.execute('SELECT max(checked) FROM runs').fetchone()[0]
        if '--if-due' in sys.argv and last:
            when=dt.datetime.fromisoformat(last).astimezone()
            due=last_slot(now)
            successful={row[0] for row in db.execute('SELECT source FROM runs WHERE checked=? AND error IS NULL',(last,))}
            if when>=due and successful==set(readers):
                previous=published_state()
                if isinstance(previous,dict) and previous.get('at')==last:
                    return 0
        state={}
        for key,reader in readers.items():
            state[key]=collect(db,key,reader,now)
            if key=='market' and '--launch' in sys.argv and state[key]['data'] and not previous:
                # A first launch can use prices and points while the news readers finish.
                publish(ROOT/'daily.local.js',dict(at=now.isoformat(),**state))
        publish(ROOT/'daily.local.js',dict(at=now.isoformat(),fullTexts=FULL_TEXTS,texts=story_texts(db,state,full=FULL_TEXTS),**state))
        for key,item in state.items():
            data=item['data'] or {}
            print(key,item['error'] or 'OK',data.get('asOf','–'),len(data.get('rows',data.get('games',data.get('items',[])))),
                  'unmapped',data.get('unmapped',0),'missing',data.get('missing',0))
        return int(any(s['error'] for s in state.values()))
    finally:
        db.close()


def main():
    if os.name != 'nt':
        return refresh()
    import msvcrt
    with (ROOT/'daten'/'daily.local.lock').open('a+b') as lock:
        deadline = time.monotonic() + 75
        while True:
            try:
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                break
            except OSError:
                if time.monotonic() >= deadline:
                    print('Eine Aktualisierung läuft bereits. Der bisherige Stand bleibt verfügbar.')
                    return 1
                time.sleep(1)
        return refresh()


if __name__=='__main__':
    sys.exit(main())
