import datetime as dt
import io
from urllib.error import HTTPError
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bundesliga_news

NOW = dt.datetime.fromisoformat('2026-12-25T22:00:00+01:00')
OVERVIEW = '''<div class="feature_column"><div class="player_left_icon"><img alt="FC Bayern München"></div><a class="newsboxlink" href="/test_12/wieder-im-training-123/">Wieder im Trai&shy;ning</a></div>
<div class="feature_column"><a class="newsboxlink" href="/ligainsider_1381/stats-xi-124/">Stats XI</a></div>'''
RSS = '''<rss><channel><item><title>Mainz mit neuer Energie</title><link>https://www.kicker.de/mainz-123/artikel#omrss</link><category>1. FSV Mainz 05</category><pubDate>Fri, 25 Dec 2026 20:00:00 GMT</pubDate></item></channel></rss>'''

def response_bytes(body, url):
    result = io.BytesIO(body)
    result.geturl = lambda: url
    return result


class BundesligaNewsTest(unittest.TestCase):
    def response(self, request, timeout):
        url = request.full_url
        if url == 'https://www.ligainsider.de/':
            value = OVERVIEW
        elif url == 'https://newsfeed.kicker.de/news/bundesliga':
            value = RSS
        elif url.endswith('training-123/'):
            value = '<meta property="article:published_time" content="2026-12-25T18:00:00+01:00">'
        elif url.endswith('stats-xi-124/'):
            value = '<meta property="article:published_time" content="2026-12-25T19:00:00+01:00">'
        else:
            raise AssertionError(url)
        result = io.BytesIO(value.encode('utf-8'))
        result.geturl = lambda: url
        return result

    def test_article_text_keeps_story_and_headings_only(self):
        html = '''<p>Menü</p><div class="news_content_holder"><div class="news_banner_info"><p>Gemeldet von</p></div>
          <div><p>Nach <a>BILD</a>-Informationen fit.</p></div><div></div><h3>Aus&shy;blick</h3><ul><li><p>Bereit</p></li></ul>
          <div class="quelle"><p>Quelle</p></div></div><p>Werbung</p>'''
        self.assertEqual(bundesliga_news.article_text(html), ['Nach BILD-Informationen fit.', '# Ausblick', 'Bereit'])
        with self.assertRaises(ValueError):
            bundesliga_news.article_text('<html>Fehler</html>')

    @patch('urllib.request.urlopen')
    def test_combines_all_clubs_and_league_news_with_exact_dates(self, get):
        get.side_effect = self.response
        data = bundesliga_news.fetch_news(NOW)
        self.assertEqual(data, {'asOf': NOW.isoformat(), 'failed': 0, 'items': [
            {'title': 'Mainz mit neuer Energie', 'url': 'https://www.kicker.de/mainz-123/artikel', 'club': 'Mainz', 'published': '2026-12-25T20:00:00+00:00', 'source': 'kicker'},
            {'title': 'Stats XI', 'url': 'https://www.ligainsider.de/ligainsider_1381/stats-xi-124/', 'club': '', 'published': '2026-12-25T19:00:00+01:00', 'source': 'LigaInsider'},
            {'title': 'Wieder im Training', 'url': 'https://www.ligainsider.de/test_12/wieder-im-training-123/', 'club': 'Bayern', 'published': '2026-12-25T18:00:00+01:00', 'source': 'LigaInsider'},
        ]})

    @patch('urllib.request.urlopen')
    def test_partial_outage_keeps_other_source_and_reports_failure(self, get):
        def response(request, timeout):
            if request.full_url == 'https://www.ligainsider.de/':
                raise TimeoutError('offline')
            return self.response(request, timeout)
        get.side_effect = response
        result = bundesliga_news.fetch_news(NOW)
        self.assertEqual(result['failed'], 1)
        self.assertEqual([x['source'] for x in result['items']], ['kicker'])

    @patch('urllib.request.urlopen', side_effect=TimeoutError('offline'))
    def test_all_sources_failing_raises_for_caller_to_keep_snapshot(self, get):
        with self.assertRaises(ValueError):
            bundesliga_news.fetch_news(NOW)

    @patch('urllib.request.urlopen')
    def test_previous_items_avoid_repeated_article_requests(self, get):
        get.side_effect = self.response
        previous = bundesliga_news.fetch_news(NOW)['items']
        get.reset_mock()
        bundesliga_news.fetch_news(NOW, previous)
        self.assertEqual({call.args[0].full_url for call in get.call_args_list}, {
            'https://www.ligainsider.de/', 'https://newsfeed.kicker.de/news/bundesliga'})

    @patch('urllib.request.urlopen')
    def test_invalid_or_missing_dates_do_not_gain_fabricated_timestamps(self, get):
        def response(request, timeout):
            if request.full_url.endswith('stats-xi-124/'):
                return response_bytes(b'<meta property="article:published_time" content="2026-12-25T19:00:00">', request.full_url)
            return self.response(request, timeout)
        get.side_effect = response
        result = bundesliga_news.fetch_news(NOW)
        self.assertEqual(result['failed'], 1)
        self.assertEqual([x['title'] for x in result['items']], ['Mainz mit neuer Energie', 'Wieder im Training'])

    @patch('urllib.request.urlopen')
    def test_unsafe_duplicate_and_future_items_are_excluded(self, get):
        def response(request, timeout):
            if request.full_url == 'https://newsfeed.kicker.de/news/bundesliga':
                extra = '<item><title>Unsafe</title><link>https://evil.example/x</link><pubDate>Fri, 25 Dec 2026 20:00:00 GMT</pubDate></item>'
                extra += '<item><title>Future</title><link>https://www.kicker.de/future</link><pubDate>Fri, 25 Dec 2026 23:00:00 GMT</pubDate></item>'
                duplicate = RSS.split('<channel>')[1].split('</channel>')[0]
                return response_bytes(RSS.replace('</channel>', extra + duplicate + '</channel>').encode(), request.full_url)
            return self.response(request, timeout)
        get.side_effect = response
        result = bundesliga_news.fetch_news(NOW)
        self.assertEqual(len(result['items']), 3)
        self.assertFalse(any(x['title'] in ['Unsafe', 'Future'] for x in result['items']))

    @patch('urllib.request.urlopen')
    def test_access_denial_stops_further_ligainsider_article_requests(self, get):
        def response(request, timeout):
            if request.full_url == 'https://www.ligainsider.de/':
                overview = ''.join(OVERVIEW.replace('training-123', f'training-{n}') for n in range(10))
                return response_bytes(overview.encode(), request.full_url)
            if request.full_url.startswith('https://www.ligainsider.de/'):
                raise HTTPError(request.full_url, 429, 'rate limit', {}, None)
            return self.response(request, timeout)
        get.side_effect = response
        result = bundesliga_news.fetch_news(NOW)
        article_requests = [c for c in get.call_args_list if c.args[0].full_url.startswith('https://www.ligainsider.de/') and c.args[0].full_url != 'https://www.ligainsider.de/']
        self.assertLessEqual(len(article_requests), 2)
        self.assertEqual(result['failed'], 1)
        self.assertEqual([x['source'] for x in result['items']], ['kicker'])

if __name__ == '__main__':
    unittest.main()
