import hashlib
import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit, urlunsplit
from urllib.request import Request, urlopen


def parse(payload, source, topic, now):
    root = ET.fromstring(payload)
    articles = {}
    for item in root.findall('.//{*}item'):
        title = ' '.join((item.findtext('{*}title') or '').split())
        try:
            url = urlsplit((item.findtext('{*}link') or '').strip())
            if not title or url.scheme != 'https' or not url.hostname or url.username:
                continue
            query = '&'.join(q for q in url.query.split('&')
                             if not q.lower().startswith(('utm_', 'at_', 'fbclid=')))
            link = urlunsplit(('https', url.netloc.lower(), url.path, query, ''))
            date = parsedate_to_datetime(item.findtext('{*}pubDate') or '')
            if not date.tzinfo or date.timestamp() > now:
                continue
        except (ValueError, TypeError, OverflowError):
            continue
        if re.search(r'\b(sponsored|advertorial|price prediction|presale|paid post)\b', title, re.I):
            continue
        key = hashlib.sha256(link.encode()).hexdigest()[:24]
        row = dict(id=key, title=title, link=link, source=source, topic=topic,
                   published=int(date.timestamp()), collected=now)
        if key not in articles or row['published'] > articles[key]['published']:
            articles[key] = row
    if not articles:
        raise ValueError('No usable RSS items')
    return list(articles.values())


def fetch(entry):
    name, (url, topic), now, previous = entry
    if now < previous.get('retry', 0):
        return name, [], previous
    headers = {'User-Agent': 'MarketAssistant/1.0 (+https://github.com/CJ-CHEN-O/ai-market-assistant)'}
    if previous.get('etag'):
        headers['If-None-Match'] = previous['etag']
    try:
        with urlopen(Request(url, headers=headers), timeout=15) as response:
            rows = parse(response.read(5000000), name, topic, now)
            return name, rows, dict(success=now, etag=response.headers.get('ETag'))
    except Exception as exc:
        if getattr(exc, 'code', None) == 304:
            return name, [], dict(success=now, etag=previous.get('etag'))
        delay = 600
        if getattr(exc, 'code', None) in (403,429,503):
            retry = exc.headers.get('Retry-After', '')
            delay = 3600
            try:
                delay = max(delay, int(retry) if retry.isdigit() else int(parsedate_to_datetime(retry).timestamp())-now)
            except (ValueError, TypeError, OverflowError):
                pass
        print(name, str(exc)[:130])
        return name, [], dict(success=previous.get('success'), error=str(exc)[:100], retry=now+delay)
