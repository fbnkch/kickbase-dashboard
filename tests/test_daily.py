import datetime as dt
import json
import sqlite3
import sys
import unittest
from unittest.mock import patch
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import daily

NOW = dt.datetime.fromisoformat('2026-12-17T14:00:00+01:00')
PLAYER = dict(slug="test", name="Test", club="Bayern", pos="Sturm")
TABLE = """Stand 17.12.2026, 12:35 Uhr<table><tr data-value="2200000" data-points="301" data-day="200000" data-week="-5000">
<th><a href="/kickbase-marktwerte/test/">Test</a></th>
<td data-label="Verein">Bayern</td><td data-label="Position">Sturm</td></tr></table>"""

class DailyTest(unittest.TestCase):
    def test_market_preserves_real_averages_and_absent_values(self):
        for value, expected in [('103.7',103.7),('0',0),('-2.5',-2.5),('',None)]:
            html = TABLE.replace('data-points=', f'data-average="{value}" data-points=')
            self.assertEqual(daily.market(html,[PLAYER],NOW)['rows']['test'].get('average'),expected)
        with self.assertRaises(ValueError):
            daily.market(TABLE.replace('data-points=', 'data-average="nan" data-points='),[PLAYER],NOW)

    def test_launch_reuses_only_recent_complete_public_data(self):
        state = {key: {'data': {'asOf': NOW.isoformat()}, 'error': None} for key in daily.SOURCES}
        state['at'] = NOW.isoformat()
        self.assertTrue(daily.recent_success(state, NOW + dt.timedelta(minutes=1)))
        self.assertFalse(daily.recent_success(state, NOW + dt.timedelta(minutes=6)))
        self.assertFalse(daily.recent_success(state, NOW - dt.timedelta(minutes=1)))
        state['news']['error'] = 'Timeout'
        self.assertFalse(daily.recent_success(state, NOW))
        del state['news']
        self.assertFalse(daily.recent_success(state, NOW))

    def test_news_profiles_require_unique_name_in_same_club(self):
        html = '<div class="player_img"><a href="/test_123/"><img alt="Test"></a></div>'
        other = dict(PLAYER, club='Mainz', slug='other')
        self.assertEqual(daily.news_profiles(html, 'Bayern', [PLAYER, other]), {'test':'/test_123/'})
        duplicate = dict(PLAYER, slug='another')
        self.assertEqual(daily.news_profiles(html, 'Bayern', [PLAYER, duplicate]), {})
        self.assertEqual(daily.news_profiles(html+html.replace('123','124'), 'Bayern', [PLAYER]), {})

    def test_news_filter_sort_and_deduplicate_by_player(self):
        def row(day, link):
            return f"""<div class="news_row"><div class="news_column_left">
              <div class="news_icon"><img alt="Verletzung"></div>
              <h3><a href="{link}">Zurück im Trai&shy;ning</a></h3></div>
              <div class="news_column_mid"><span>{day}.2026 - 12:00</span></div></div>"""
        html = row('09.12','/test_123/fit-22/')*2 + row('16.12','/test_123/test-23/')
        html += row('17.12','/other_456/test-24/') + row('19.12','/test_123/future-25/')
        html += row('01.02','/test_123/old-26/') + row('16.12','//example.org/bad-27/')
        items = daily.news_items(html,'/test_123/',NOW)
        self.assertEqual([x['path'] for x in items], ['/test_123/test-23/','/test_123/fit-22/'])
        self.assertEqual(items[0]['title'], 'Zurück im Training')
        self.assertEqual(items[0]['category'], 'Verletzung')
        self.assertTrue(items[0]['published'].startswith('2026-12-16'))

    def test_news_feed_fetches_new_profiles_once_and_preserves_cache_on_error(self):
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        daily.setup(db)
        profiles={'test':'/test_123/'}
        def feed(num):
            return '<div class="feature_column"><a class="newsboxlink" href="/test_123/fit-'+str(num)+'/">Fit</a></div>'
        page = """<div class="news_row"><div class="news_column_left">
          <h3><a href="/test_123/fit-22/">Test fit</a></h3></div>
          <div class="news_column_mid"><span>16.12.2026 - 12:00</span></div></div>"""
        with patch.object(daily,'news_page',side_effect=[feed(22),page]) as call:
            data=daily.news(db,[PLAYER],profiles,NOW)
            self.assertEqual(call.call_count,2)
            self.assertEqual(data['rows']['test']['items'][0]['title'],'Test fit')
        with patch.object(daily,'news_page',return_value=feed(22)) as call:
            self.assertEqual(daily.news(db,[PLAYER],profiles,NOW), data)
            self.assertEqual(call.call_count,1)
        for response in [TimeoutError('offline'), '<html>Fehler</html>', page.replace('news_column_mid','unknown'),page]:
            with patch.object(daily,'news_page',side_effect=[feed(23),response]):
                stale=daily.news(db,[PLAYER],profiles,NOW)
                self.assertEqual(stale['failed'],1)
                self.assertTrue(stale['rows']['test']['failed'])
                self.assertEqual(stale['rows']['test']['items'], data['rows']['test']['items'])
        with patch.object(daily,'news_page',return_value='<html>Fehler</html>'):
            with self.assertRaises(ValueError):
                daily.news(db,[PLAYER],profiles,NOW)

    def test_story_texts_load_once_newest_first_and_stop_when_blocked(self):
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        daily.setup(db)
        def item(n):
            return dict(path=f'/test_123/fit-{n}/',published=f'2026-12-{n}T12:00:00+01:00')
        state=dict(headlines=dict(data=dict(items=[dict(item(16),source='LigaInsider',url='https://www.ligainsider.de/test_123/fit-16/'),
                                                   dict(source='kicker',url='https://www.kicker.de/a',published=NOW.isoformat())])),
                   news=dict(data=dict(rows=dict(test=dict(items=[item(14),item(15)])))))
        page='<div class="news_content_holder"><p>Text</p></div>'
        with patch.object(daily,'news_page',return_value=page) as call:
            self.assertEqual(list(daily.story_texts(db,state,2)),['/test_123/fit-16/','/test_123/fit-15/'])
            self.assertEqual(call.call_count,2)
        long='<div class="news_content_holder"><h3>Titel</h3><p>'+'Wort '*100+'</p><p>Mehr</p></div>'
        parts=daily.article_text(long)
        self.assertEqual(len(daily.opening(parts)),1)
        self.assertLess(len(daily.opening(parts)[0]),303)
        self.assertNotIn('Mehr',daily.opening(parts)[0])
        denied=daily.HTTPError('u',403,'x',{},None)
        with patch.object(daily,'news_page',side_effect=denied) as call:
            self.assertEqual(len(daily.story_texts(db,state)),2)
            self.assertEqual(call.call_count,1)
        state['headlines']['data']['items']=[]
        with patch.object(daily,'news_page',return_value=page):
            self.assertEqual(list(daily.story_texts(db,state)),['/test_123/fit-15/','/test_123/fit-14/'])
        self.assertEqual(db.execute('SELECT count(*) FROM news_texts').fetchone()[0],2)

    def test_partial_news_failure_publishes_cache_but_requests_a_retry(self):
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        daily.setup(db)
        partial=dict(asOf=NOW.isoformat(),failed=1,rows={'test':{'failed':True,'items':[]}})
        result=daily.collect(db,'news',lambda:partial,NOW)
        self.assertEqual(result['data'],partial)
        self.assertTrue(result['error'])
        self.assertTrue(db.execute("SELECT error FROM runs WHERE source='news'").fetchone()[0])

    def test_news_rechecks_latest_link_and_expires_old_articles(self):
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        daily.setup(db)
        profiles={'test':'/test_123/'}
        old_article=dict(path='/test_123/alt-11/',published='2026-09-10T12:09:00+02:00',title='Alt')
        db.execute('INSERT INTO player_news VALUES (?,?,?)',('/test_123/',NOW.isoformat(),json.dumps([old_article])))
        overview='<div class="feature_column"><a class="newsboxlink" href="/test_123/alt-11/">Alt</a></div>'
        with patch.object(daily,'news_page',return_value=overview):
            self.assertEqual(daily.news(db,[PLAYER],profiles,NOW)['rows']['test']['items'],[])

    def test_news_index_matches_all_bundled_players(self):
        profiles = daily.profile_index()
        self.assertEqual(set(profiles),{p['slug'] for p in daily.array_file('snapshot.js','snapshot')})
        self.assertEqual(len(profiles),len(set(profiles.values())))
        self.assertEqual(profiles['nadiem-amiri'],'/nadiem-amiri_5815/')

    def test_price_can_change_without_overwriting_final_points(self):
        data = daily.market(TABLE, [PLAYER], NOW)
        self.assertEqual(data['rows']['test'],dict(price=2200000,change=200000,week=-5000,total=301))
        self.assertNotIn('price', PLAYER)
        for bad in [TABLE.replace('2200000','0'),TABLE.replace('Bayern','Mainz'),
                    TABLE.replace('17.12','09.12'),TABLE.replace('17.12','19.12'),TABLE+TABLE]:
            with self.assertRaises(ValueError):
                daily.market(bad,[PLAYER],NOW)

    def test_failed_or_older_fetch_keeps_last_good_day(self):
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        daily.setup(db)
        good=daily.market(TABLE,[PLAYER],NOW)
        daily.collect(db,'market',lambda:good,NOW)
        daily.collect(db,'market',lambda:good,NOW)
        self.assertEqual(db.execute('SELECT count(*) FROM snapshots').fetchone()[0],1)
        for get in [lambda:dict(good,asOf='2026-12-16T22:30:00+01:00'),lambda:1/0]:
            state=daily.collect(db,'market',get,NOW)
            self.assertTrue(state['error'])
            self.assertEqual(state['data'],good)

    def test_schedule_rejects_missing_or_future_results(self):
        raw=json.loads((daily.ROOT/'daten/spielplan-2026-27-openligadb.json').read_text(encoding='utf-8-sig'))['matches']
        expected=daily.calendar_pairs()
        with self.assertRaises(ValueError):
            daily.schedule(raw,expected,NOW)
        raw[-1]['matchIsFinished']=True
        with self.assertRaisesRegex(ValueError,'Endstand'):
            daily.schedule(raw,expected,NOW)

    def test_morning_does_not_suppress_evening_and_login_catches_up(self):
        def at(hour, minute):
            return NOW.replace(hour=hour,minute=minute)
        self.assertEqual(daily.last_slot(at(22,29)),at(7,15))
        self.assertEqual(daily.last_slot(at(22,30)),at(22,30))
        self.assertEqual(daily.last_slot(at(6,0)),at(22,30)-dt.timedelta(days=1))
        self.assertEqual(daily.last_slot(at(7,15)),at(7,15))

    def test_incomplete_medical_list_does_not_clear_injuries(self):
        with self.assertRaises(ValueError):
            daily.medical('<html></html>',[PLAYER],NOW)


if __name__=='__main__':
    unittest.main()
