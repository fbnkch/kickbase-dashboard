import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from lineups import parse_lineup, fetch_lineups

NOW = dt.datetime.fromisoformat('2026-12-25T18:00:00+01:00')
PLAYERS = {f'/name_{i}/': (f'p{i}', 'Augsburg') for i in range(12)}
MATCHES = {(15, 'Stuttgart', 'Augsburg')}
URL = 'https://www.ligainsider.de/fc-augsburg/21/'


def example():
    def player(i):
        return f'<div class="player_name"><a href="/name_{i}/">Nr. {i}</a></div>'
    def slot(i):
        body = player(i)
        if i == 9:
            body = ('<div class="sub_child" style="display: none;">'+player(11)+'</div>'
                    '<div class="sub_child" style="display: block;">'+body+'</div>')
        return '<div class="player_position_column">'+body+'</div>'
    return """<div class="team_title_holder"><h1>Voraussichtliche Aufstellung</h1><h2>FC Augsburg</h2>
      <div class="team_box_right"><strong>VfB Stuttgart</strong></div></div>
      <div class="stadium_container_bg">
      <select class="competition_select"><option selected>1. Bundesliga</option></select>
      <select class="season_select"><option selected>2026/27</option></select>
      <select class="day_select"><option selected>15.</option></select>""" + ''.join(
        '<div class="player_position_row">'+''.join(slot(i) for i in row)+'</div>'
        for row in [[0], [1,2,3], [4,5,6,7], [8,9,10]])+'</div>'


class Lineups(unittest.TestCase):
    def parse(self, html):
        return parse_lineup(html, 'Augsburg', URL, PLAYERS, MATCHES, NOW)

    def test_only_visible_eleven_in_field_orientation(self):
        squad = self.parse(example())
        self.assertEqual(squad['round'], 15)
        self.assertEqual(squad['opponent'], 'Stuttgart')
        self.assertEqual([len(r) for r in squad['lines']], [3,4,3,1])
        self.assertEqual([s['slug'] for s in squad['lines'][0]], ['p10','p9','p8'])
        self.assertEqual(squad['lines'][0][1]['alternatives'], ['p11'])

    def test_absence_is_separate_from_starting_eleven_even_without_player_id(self):
        html = example()+"""<div class="small_table_row"><div class="small_table_column1">
            <a href="/anderer_14/">Testname</a></div>
            <div class="small_table_column2">Sperre</div></div>"""
        self.assertEqual(self.parse(html)['absent'], [dict(slug=None,name='Testname',reason='Sperre')])

    def test_bad_match_or_incomplete_lineup_rejected(self):
        for old,new in [('2026/27','2025/26'),('15.', '14.'),('VfB Stuttgart','FC Bayern München'),
                        ('/name_8/', '/name_3/'), ('/name_8/', '/name_77/'), ('Voraussichtliche Aufstellung','Ergebnis')]:
            with self.subTest(old=old), self.assertRaises(ValueError):
                self.parse(example().replace(old,new))

    def test_keep_only_previously_verified_clubs_when_a_page_fails(self):
        cache = {'Mainz': {'round':15, 'checked':'old'}}
        clubs = {'Augsburg': URL, 'Mainz': 'https://www.ligainsider.de/1-fsv-mainz-05/17/'}
        data = fetch_lineups(NOW, clubs, PLAYERS, MATCHES, lambda path:example(), cache)
        self.assertEqual(data['rows']['Mainz']['checked'], 'old')
        self.assertEqual(data['failed'], 1)
        self.assertEqual(data['rows']['Augsburg']['round'],15)


if __name__ == '__main__':
    unittest.main()
