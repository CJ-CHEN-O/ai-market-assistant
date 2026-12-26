"""Daily US ETF totals in millions of USD, with observation timestamps."""
import datetime as dt
import html
import re
import subprocess
from decimal import Decimal


def parse(page, coin):
    title = {'BTC': 'Bitcoin', 'ETH': 'Ethereum', 'SOL': 'Solana'}[coin]
    if title + ' ETF Flow (US$m)' not in page:
        raise ValueError('unexpected title or unit')
    result = {}
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', page, re.S | re.I):
        cells = [html.unescape(re.sub('<[^>]+>', '', x)).strip()
                 for x in re.findall(r'<td\b[^>]*>(.*?)</td>', row, re.S | re.I)]
        if len(cells) < 5 or not re.fullmatch(r'\d{1,2} [A-Za-z]{3} \d{4}', cells[0]):
            continue
        date = dt.datetime.strptime(cells[0], '%d %b %Y').date().isoformat()
        result[date] = None
        nums = []
        for s in cells[1:]:
            if not re.fullmatch(r'(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?', s[1:-1] if s.startswith('(') and s.endswith(')') else s):
                break
            nums.append(Decimal(s.replace(',', '').replace('(', '-').replace(')', '')))
        else:
            if abs(sum(nums[:-1])-nums[-1]) <= Decimal('0.1'):
                result[date] = float(nums[-1])
    if not result:
        raise ValueError('no dated rows')
    return result


def collect(previous, now):
    out = dict(previous)
    for coin in ('BTC', 'ETH', 'SOL'):
        old = out.get(coin, {})
        if now-old.get('checked', 0) < 3600 or now < old.get('retry', 0):
            continue
        try:
            url = 'https://farside.co.uk/' + coin.lower() + '/'
            page = subprocess.check_output(['curl','-fsSL','--max-time','8',url], timeout=10)
            values = parse(page.decode('utf-8', 'replace'), coin)
            out[coin] = dict(checked=now, values=values)
        except Exception as exc:
            print('ETF', coin, str(exc)[:120])
            out[coin] = dict(old, error=True, retry=now+3600)
    return out
