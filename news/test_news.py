import sqlite3
import unittest
from collect import parse, fetch
from update import store

XML = b"""<rss><channel><item><title>Release</title><link>https://example.org/a?utm_source=test</link>
<pubDate>Fri, 25 Dec 2026 08:00:00 EST</pubDate></item></channel></rss>"""


class NewsTest(unittest.TestCase):
    def test_repeated(self):
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE articles(id TEXT PRIMARY KEY,published INTEGER,payload TEXT)')
        for t in range(3):
            rows = parse(XML, 'Example', 'macro', 1800000000+t)
            self.assertEqual(rows[0]['link'], 'https://example.org/a')
            store(db, rows)
        self.assertEqual(db.execute('select count(*) from articles').fetchone()[0], 1)

    def test_invalid(self):
        for xml in [XML.replace(b'https:', b'javascript:'), XML.replace(b'Release', b'Sponsored')]:
            with self.assertRaises(ValueError):
                parse(xml, 'Example', 'macro', 1800000000)
        with self.assertRaises(ValueError):
            parse(XML, 'Example', 'macro', 100)

    def test_backoff(self):
        prior = dict(error='429', retry=100)
        self.assertEqual(fetch(('x', ('', ''), 50, prior)), ('x', [], prior))

    def test_publisher(self):
        xml = XML.replace(b'example.org', b'news.google.com').replace(
            b'</item>', b'<source url="https://m.example.org">Example</source></item>')
        self.assertEqual(len(parse(xml, 'Example', 'crypto', 1800000000, 'example.org')), 1)
        for host in ('other.org', 'ample.org'):
            with self.assertRaises(ValueError):
                parse(xml, 'Example', 'crypto', 1800000000, host)

    def test_preview(self):
        xml = XML.replace(b'</item>', b'<description><![CDATA[<script>bad()</script><p>New details about the announcement.</p>]]></description></item>')
        rows = parse(xml, 'Example', 'macro', 1800000000)
        self.assertEqual(rows[0]['excerpt'], 'New details about the announcement.')
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE articles(id TEXT PRIMARY KEY,published INTEGER,payload TEXT)')
        store(db, parse(XML, 'Example', 'macro', 1800000000))
        store(db, rows)
        self.assertIn('New details', db.execute('select payload from articles').fetchone()[0])
