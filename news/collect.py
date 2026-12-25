from excerpt import excerpt
import hashlib
import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit, urlunsplit, parse_qs
from urllib.request import Request, urlopen


FINANCE = re.compile(
    r'股|券|融资|债|银行|央行|财政|利率|通胀|关税|贸易|黄金|原油|油价|汇率|外汇|美元|人民币|美联储|降息|加息|指数|能源|芯片|半导体|AI|上市|监管|期货|基金|经济|投资|并购|收购|业绩|营收|利润|比特币|加密|以太坊|中东|制裁|就业|非农|'
    r'\b(markets?|stocks?|shares?|banks?|bonds?|yields?|tariffs?|trade|inflation|fed|central bank|rates?|crypto|bitcoin|SEC|oil|gold|gas|dollar|yen|yuan|forex|currency|commodities|earnings|profits?|revenue|economy|economic|jobs|GDP|CPI|PCE|ETF|tech|AI|chips?|Nvidia|Tesla|Apple|Microsoft|Google|Nasdaq|S&P|Wall Street|China|Iran|sanctions|exports?|OPEC|IPO)\b', re.I)


def parse(payload, source, topic, now, domain=None):
    root = ET.fromstring(payload)
    articles = {}
    for item in root.findall('.//{*}item'):
        title = ' '.join((item.findtext('{*}title') or '').split())
        try:
            url = urlsplit((item.findtext('{*}link') or '').strip())
            if not title or url.scheme != 'https' or not url.hostname or url.username:
                continue
            if domain:
                publisher = item.find('source')
                host = urlsplit(publisher.get('url', '')).hostname if publisher is not None else ''
                if not host or not (host == domain or host.endswith('.'+domain)):
                    continue
                if url.hostname != 'news.google.com':
                    continue
                title = title.removesuffix(' - '+(publisher.text or '')).strip()
                if topic != 'crypto' and not FINANCE.search(title):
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
        if not domain:
            preview = excerpt(item, title)
            if preview:
                row['excerpt'] = preview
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
            parts = urlsplit(url)
            domain = None
            if parts.hostname == 'news.google.com':
                domain = parse_qs(parts.query)['q'][0].split()[0].removeprefix('site:')
            rows = parse(response.read(5000000), name, topic, now, domain)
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
