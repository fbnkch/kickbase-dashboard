"""Read the public Bundesliga forecast, keeping source slots and possible replacements."""
import re
import time
from urllib.error import HTTPError

from bs4 import BeautifulSoup
from history import CLUBS

HOST = 'https://www.ligainsider.de'
NAMES = {**CLUBS, 'SV 07 Elversberg': 'Elversberg'}


def parse_lineup(html, club, url, players, fixtures, now):
    soup = BeautifulSoup(html, 'html.parser')

    def label(selector):
        item = soup.select_one(selector)
        return item.get_text(' ', strip=True) if item else ''

    def selection(key):
        return label('.stadium_container_bg .' + key + '_select option[selected]')

    if (label('.team_title_holder h1').casefold() != 'voraussichtliche aufstellung'
            or NAMES.get(label('.team_title_holder h2')) != club
            or selection('competition') != '1. Bundesliga' or selection('season') != '2026/27'):
        raise ValueError('Keine Vorschau für diesen Verein und diese Saison')
    day = int(selection('day').rstrip('.'))
    opponent = NAMES.get(label('.team_box_right strong'))
    if (day, club, opponent) not in fixtures and (day, opponent, club) not in fixtures:
        raise ValueError('Gegner oder Spieltag weicht ab')
    lines, starters = [], set()
    for row in soup.select('.stadium_container_bg .player_position_row'):
        line = []
        for slot in row.select('.player_position_column'):
            active, alternatives = [], []
            for link in slot.select('.player_name a[href]'):
                slug, team = players.get(link['href'], (None, None))
                child = link.find_parent(class_='sub_child')
                if child and re.search(r'display\s*:\s*none', child.get('style', ''), re.I):
                    if team == club:
                        alternatives.append(slug)
                elif team == club:
                    active.append((slug, link.get_text(strip=True)))
                else:
                    raise ValueError('Spieler nicht zugeordnet')
            if len(active) != 1 or active[0][0] in starters:
                raise ValueError('Startplatz nicht eindeutig')
            slug, name = active[0]
            starters.add(slug)
            classes = slot.get('class', [])
            offset = -1 if 'player_position_up_extra' in classes else 1 if 'player_position_down_extra' in classes else 0
            line.append(dict(slug=slug, name=name, alternatives=alternatives, offset=offset))
        # The source puts the keeper on top. Rotate the pitch by 180 degrees.
        lines.append(line[::-1])
    if len(starters) != 11 or len(lines[0]) != 1 or any(not 1 <= len(line) <= 5 for line in lines):
        raise ValueError('Keine vollständige Elf')
    stamp = re.search(r'Letzte Aktualisierung:[^|]{0,80}\|\s*(\d{2}\.\d{2}\.\d{4} \d{2}:\d{2})',
                      soup.get_text(' ', strip=True))
    absent = []
    for item in soup.select('.small_table_row'):
        link = item.select_one('.small_table_column1 a[href]')
        reason = item.select_one('.small_table_column2')
        if not link or not reason:
            continue
        slug, team = players.get(link['href'], (None, None))
        if slug in starters:
            continue
        status = item.select_one('.small_table_column1 img[alt]')
        label = reason.get_text(' ', strip=True) or (status['alt'] if status else '')
        absent.append(dict(slug=slug if team == club else None, name=link.get_text(strip=True),
                           reason=label or 'Nicht verfügbar'))
    return dict(round=day, opponent=opponent, lines=lines[::-1], url=url, absent=absent,
                updated=stamp[1] if stamp else None, checked=now.isoformat())


def fetch_lineups(now, clubs, players, fixtures, get, previous):
    rows, failed = {}, []
    deadline = time.monotonic() + 75
    blocked = False
    for club, url in clubs.items():
        try:
            if blocked or time.monotonic() >= deadline:
                raise ValueError('Abruf unterbrochen')
            html = get(url.removeprefix(HOST))
            row = parse_lineup(html, club, url, players, fixtures, now)
            if row['round'] < previous.get(club, {}).get('round', 0):
                raise ValueError('Ältere Vorschau')
            rows[club] = row
        except (ValueError, OSError) as exc:
            if isinstance(exc, HTTPError) and exc.code in (403, 429):
                blocked = True
            failed.append(club)
            if club in previous:
                rows[club] = previous[club]
    if len(failed) == len(clubs):
        raise ValueError('Keine aktuelle Aufstellung gefunden')
    return dict(asOf=now.isoformat(), rows=rows, failed=len(failed), stale=failed)
