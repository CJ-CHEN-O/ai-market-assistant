import argparse
import json
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from collect import fetch

BASE = Path(__file__).resolve().parent
DAY = 86400


def store(db, rows):
    db.executemany('''INSERT INTO articles VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET published=excluded.published, payload=excluded.payload
        WHERE excluded.published > articles.published OR
        (excluded.published = articles.published AND
         (json_extract(excluded.payload,'$.title') != json_extract(articles.payload,'$.title') OR
          (json_extract(excluded.payload,'$.excerpt') IS NOT NULL AND
           json_extract(excluded.payload,'$.excerpt') IS NOT json_extract(articles.payload,'$.excerpt'))))''',
        [(r['id'], r['published'], json.dumps(r, ensure_ascii=False)) for r in rows])


def update(public=None):
    now = int(time.time())
    directory = public or BASE/'data'
    directory.mkdir(exist_ok=True)
    path = directory/'news.json'
    old = json.loads(path.read_text(encoding='utf8')) if path.exists() else {}
    db = sqlite3.connect(':memory:' if public else directory/'market.db')
    db.executescript('''CREATE TABLE IF NOT EXISTS articles(id TEXT PRIMARY KEY,published INTEGER,payload TEXT);
        CREATE TABLE IF NOT EXISTS logs(checked INTEGER,source TEXT,status TEXT);''')
    if public:
        store(db, old.get('items', []))
    sources = json.loads((BASE/'sources.json').read_text())
    entries = [(n, cfg, now, old.get('sources', {}).get(n, {})) for n,cfg in sources.items()]
    if old.get('version') != 2:
        for *_, previous in entries:
            previous.pop('etag', None)
    # Stagger requests to the shared news aggregator, including concurrent workers.
    import threading
    gate = threading.Lock()
    next_request = 0
    def paced(entry):
        nonlocal next_request
        if entry[1][0].startswith('https://news.google.com/'):
            with gate:
                time.sleep(max(0, next_request - time.monotonic()))
                next_request = time.monotonic() + 5
        return fetch(entry)

    status = {}
    with ThreadPoolExecutor(4) as pool, db:
        for name, rows, info in pool.map(paced, entries):
            store(db, rows)
            info['via'] = 'Google News' if sources[name][0].startswith('https://news.google.com/') else 'RSS'
            info['latest'] = max((r['published'] for r in rows), default=old.get('sources', {}).get(name, {}).get('latest'))
            status[name] = info
            db.execute('INSERT INTO logs VALUES (?,?,?)', (now, name, json.dumps(info)))
        db.execute('DELETE FROM logs WHERE checked < ?', (now-90*DAY,))
    items = [json.loads(row[0]) for row in db.execute(
        'SELECT payload FROM articles WHERE published>=? ORDER BY published DESC,id',
        (now-30*DAY if public else 0,))]
    if not items and old.get('items'):
        items = old['items']
    data = dict(version=2, checked=now, sources=status, items=items)
    if public:
        from flows import collect as etf_totals
        data["flows"] = etf_totals(old.get("flows", {}), now)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    tmp.replace(path)
    if not public:
        backup = directory/'backup.db'
        if not backup.exists() or now-backup.stat().st_mtime >= DAY:
            with sqlite3.connect(backup) as dest:
                db.backup(dest)
    db.close()
    print(len(items), 'articles', sum('error' not in v for v in status.values()), 'healthy sources')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--public', type=Path)
    parser.add_argument('--watch', action='store_true')
    args = parser.parse_args()
    while True:
        update(args.public)
        if not args.watch:
            break
        time.sleep(600)
