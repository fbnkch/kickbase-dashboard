"""Start the shipped daily reader with the selected data folder as its working directory."""
from pathlib import Path
import runpy
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path.cwd() / 'scripts'))
if '--check' in sys.argv:
    import daily
    import bs4
    import ssl
    import sqlite3
    assert len(daily.calendar_pairs()) == 306 and len(daily.profile_index()) > 400
else:
    runpy.run_path(str(Path.cwd() / 'scripts/daily.py'), run_name='__main__')
