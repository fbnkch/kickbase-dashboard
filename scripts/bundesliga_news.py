"""Public league-wide headlines. Article texts stay on this computer, images are never retained.

kicker refuses article requests, so only the teaser from its own feed is used.

LigaInsider's overview covers all clubs and general league stories. Its relative
ages are unsuitable for ordering: retrieve only exact publication metadata for
new URLs. Pass the previous items to avoid fetching known article pages again.
"""
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
from email.utils import parsedate_to_datetime
import re
import threading
import time
from urllib.error import HTTPError
import urllib.request
from urllib.parse import urljoin, urlsplit, urlunsplit
import xml.etree.ElementTree as ET

from bs4 import BeautifulSoup
from history import CLUBS

LIGA = 'https://www.ligainsider.de/'
KICKER = 'https://newsfeed.kicker.de/news/bundesliga'
ARTICLE = re.compile(r'/[a-z0-9_-]+_\d+/[a-z0-9_-]+-\d+/')
MAX_ARTICLES = 16
CLUB_NAMES = {**CLUBS, **{name: name for name in CLUBS.values()},
              'Bayern München': 'Bayern', 'SV 07 Elversberg': 'Elversberg',
              'Union Berlin': 'Union Berlin', 'Mainz 05': 'Mainz',
              'Schalke 04': 'Schalke', 'Paderborn 07': 'Paderborn'}


def _get(url):
    request = urllib.request.Request(url, headers={
        'User-Agent': 'Kadercheck/1.0 (private local Bundesliga headline reader)'})
    with urllib.request.urlopen(request, timeout=10) as response:
        body = response.read(2_000_001)
        if len(body) > 2_000_000 or urlsplit(response.geturl()).hostname != urlsplit(url).hostname:
            raise ValueError('Unerwartete News-Antwort')
        return body


def _title(value):
    return ' '.join(value.replace('\xad', '').split())


def _club(names):
    clubs = {CLUB_NAMES[name.strip()] for name in names if name.strip() in CLUB_NAMES}
    return next(iter(clubs)) if len(clubs) == 1 else ''


def _published(value, now):
    published = dt.datetime.fromisoformat(value.replace('Z', '+00:00'))
    if published.utcoffset() is None or published > now + dt.timedelta(minutes=5):
        raise ValueError('Ungültiger Veröffentlichungszeitpunkt')
    return published.isoformat()


def _liga(now, previous):
    soup = BeautifulSoup(_get(LIGA), 'html.parser')
    candidates = {}
    for box in soup.select('.feature_column'):
        link = box.select_one('.newsboxlink[href]')
        if not link or not ARTICLE.fullmatch(link['href']):
            continue
        title = _title(link.get_text(' ', strip=True))
        if title:
            url = urljoin(LIGA, link['href'])
            candidates.setdefault(url, dict(title=title, url=url, source='LigaInsider',
                club=_club([img.get('alt', '') for img in box.select('.player_left_icon img')])))
    if not candidates:
        raise ValueError('LigaInsider-Übersicht enthält keine Meldungen')
    cached = {item.get('url'): item for item in previous if isinstance(item, dict)}
    blocked = threading.Event()

    def metadata(item):
        old = cached.get(item['url'], {})
        try:
            if old.get('source') == 'LigaInsider' and old.get('published'):
                return dict(item, published=_published(old['published'], now))
            if blocked.is_set():
                return None
            time.sleep(.25)
            if blocked.is_set():
                return None
            page = BeautifulSoup(_get(item['url']), 'html.parser')
            stamp = page.select_one('meta[property="article:published_time"][content]')
            if not stamp:
                raise ValueError('Veröffentlichungsdatum fehlt')
            return dict(item, published=_published(stamp['content'], now))
        except HTTPError as exc:
            if exc.code in (403, 429):
                blocked.set()
            return None
        except (OSError, ValueError, TypeError):
            return None

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(metadata, list(candidates.values())[:MAX_ARTICLES]))
    items = [item for item in results if item]
    if not items:
        raise ValueError('Keine LigaInsider-Datumsangaben verfügbar')
    return items, len(results) - len(items)


def _kicker(now):
    root = ET.fromstring(_get(KICKER))
    items = {}
    for entry in root.findall('./channel/item'):
        try:
            title = _title(entry.findtext('title') or '')
            url = urlsplit(entry.findtext('link') or '')
            if not title or url.scheme != 'https' or url.hostname != 'www.kicker.de' or not url.path:
                continue
            published = parsedate_to_datetime(entry.findtext('pubDate') or '')
            item = dict(title=title, url=urlunsplit((url.scheme, url.netloc, url.path, '', '')),
                        club=_club([c.text or '' for c in entry.findall('category')]),
                        published=_published(published.isoformat(), now), source='kicker')
            teaser = _title(BeautifulSoup(entry.findtext('description') or '', 'html.parser').get_text(' '))
            if teaser:
                item['teaser'] = teaser[:2000]
            items[item['url']] = item
        except (ValueError, TypeError, OverflowError):
            continue
    if not items:
        raise ValueError('kicker-Feed enthält keine gültigen Meldungen')
    return list(items.values()), 0


def article_text(html):
    """Paragraphs of a LigaInsider story. Headings start with '# '."""
    body = BeautifulSoup(html, 'html.parser').select_one('.news_content_holder')
    if not body:
        raise ValueError('Artikeltext fehlt')
    parts = []
    for node in body.find_all(['h2', 'h3', 'h4', 'p', 'li']):
        if node.find_parent(['p', 'li', 'script', 'style']) or node.find_parent(class_=['news_banner_info', 'quelle']):
            continue
        text = _title(node.get_text(''))
        if text:
            parts.append(('# ' if node.name.startswith('h') else '') + text)
    return parts


def fetch_news(now, previous=()):
    """Return headline metadata, newest first, reusing known publication times.

    ``failed`` counts failed sources and individual LigaInsider metadata lookups.
    All sources failing raises ValueError so the caller can retain its snapshot.
    ``now`` must be timezone aware; ``previous`` is a previous items sequence.
    """
    if now.utcoffset() is None:
        raise ValueError('now benötigt eine Zeitzone')
    items, failed = [], 0
    for get in (lambda: _liga(now, previous), lambda: _kicker(now)):
        try:
            news, errors = get()
            items.extend(news)
            failed += errors
        except (OSError, ValueError, ET.ParseError):
            failed += 1
    if not items:
        raise ValueError('Keine Bundesliga-Newsquelle verfügbar')
    unique = {item['url']: item for item in items}
    return dict(asOf=now.isoformat(),
                items=sorted(unique.values(), key=lambda item: dt.datetime.fromisoformat(item['published']), reverse=True),
                failed=failed)
