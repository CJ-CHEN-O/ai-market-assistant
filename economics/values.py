"""Read release vintages, never assign a current series value to an old release."""
import html
import json
import re
import sys
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

BJ = ZoneInfo('Asia/Shanghai')
CODES = {'Employment Situation':'empsit', 'Consumer Price Index':'cpi', 'Producer Price Index':'ppi'}


def get(url):
    with urlopen(Request(url, headers={'User-Agent':'MarketAssistant/1.0 (+https://github.com/CJ-CHEN-O/ai-market-assistant)'}), timeout=10) as r:
        return r.read().decode('utf-8', 'replace')


def rows(text):
    for tr in re.findall(r'<tr\b[^>]*>(.*?)</tr>', text, re.I|re.S):
        raw = html.unescape(re.sub('<[^>]*>', ' ', tr))
        yield ' '.join(raw.replace('−','-').split())


def numbers(text, count):
    parts = text.split()
    if len(parts)!=count or not all(re.fullmatch(r'[+-]?\d+(?:\.\d+)?', p) for p in parts):
        raise ValueError('Unexpected numeric columns')
    return parts


def pair(table, label, count, pos):
    line = next(t for t in table if t.startswith(label+' '))
    return numbers(line[len(label):],count)[pos:pos+2]


def bls(code, dt, fetch=get):
    link = f'https://www.bls.gov/news.release/archives/{code}_{dt:%m%d%Y}.htm'
    text = fetch(link)
    intro = ' '.join(re.search(r'<pre.*?>(.*?)</pre>', text, re.I|re.S)[1].split())
    if f'{dt:%B} {dt.day}, {dt.year}' not in intro[:220]:
        raise ValueError('Wrong BLS date')
    match = re.search(r'\b([A-Z]{3,9} 20\d\d)\b',intro[200:600])
    period = datetime.strptime(match[1],'%B %Y')
    table = list(rows(text))[:65]
    if code=='cpi':
        if not table[1].endswith(period.strftime('%b. %Y')) and not table[1].endswith(period.strftime('%B %Y')):
            if not re.search(period.strftime('%b')+r'[a-z.]* '+str(period.year)+'$',table[1]):
                raise ValueError('CPI columns')
        metrics = {'cpi':pair(table,'All items',8,5),'coreCpi':pair(table,'All items less food and energy',8,5)}
    elif code=='ppi':
        if not table[0].startswith('Month Total final demand'):
            raise ValueError('PPI headings')
        block=table[2:next(i for i,v in enumerate(table) if v.startswith('Footnotes'))]
        monthly=[r for r in block if not r.isdigit()]
        values=[]
        for line,month in zip(monthly[-2:],[(period-timedelta(days=1)),period]):
            if not line.startswith(month.strftime('%b')):
                raise ValueError('PPI date')
            values.append(numbers(re.sub(r'^\w+\.? (?:\( \d+ \) )?', '',line),12)[0])
        if len(values)!=2:
            raise ValueError('Missing previous month')
        metrics={'ppi':values}
    else:
        if not any('Over-the-month change, in thousands' in v for v in table):
            raise ValueError('Payroll units')
        metrics={'unemployment':pair(table,'Unemployment rate',5,2),'payrolls':pair(table,'Total nonfarm',4,2)}
    return dict(link=link,period=period.strftime('%Y-%m'),metrics=metrics)


def bea(item,fetch=get):
    link=item.findtext('link')
    title=item.findtext('title')
    if not link.startswith('https://www.bea.gov/news/'):
        return
    if title.startswith('Personal Income and Outlays,'):
        period=datetime.strptime(title.split(', ')[1],'%B %Y')
        table=list(rows(fetch(link)))
        if table[1]!=(period-timedelta(days=1)).strftime('%B ')+period.strftime('%B'):
            raise ValueError('PCE columns')
        metrics={'pce':pair(table,'PCE price index',2,0),'corePce':pair(table,'PCE price index excluding food and energy',2,0)}
        return dict(link=link,period=period.strftime('%Y-%m'),metrics=metrics)
    if title.startswith('GDP') and 'Estimate' in title:
        data=item.find('data/main')
        current=data.findtext('current/infoDate')
        prior=data.findtext('previous/infoDate')
        q,y=current.split()
        if prior!=f'Q{(int(q[1])-2)%4+1} {int(y)-(q=="Q1")}':
            raise ValueError('GDP previous quarter missing')
        vals=numbers(' '.join(data.findtext(k+'/percentChange') for k in ['previous','current']),2)
        return dict(link=link,period=current,metrics={'gdp':vals})


def update(dest, schedule):
    file=Path(dest)
    result=json.loads(file.read_text()) if file.exists() else {}
    now=datetime.now(BJ)
    if now.timestamp()-result.get('checked',0)<900:
        return
    items=result.setdefault('items',{})
    for at,_,name,_ in schedule.get('BLS',{}).get('events',[]):
        dt=datetime.fromisoformat(at).replace(tzinfo=BJ)
        code=CODES.get(name)
        key=at+'|'+str(code)
        if code and key not in items and timedelta(0)<=now-dt<timedelta(days=32):
            try:
                items[key]=bls(code,dt)
            except Exception as err:
                print(key,repr(err))
    try:
        root=ET.fromstring(get('https://apps.bea.gov/rss/rss.xml'))
        for entry in root.findall('./channel/item'):
            try:
                dt=parsedate_to_datetime(entry.findtext('pubDate')).astimezone(BJ)
                code='gdp' if entry.findtext('title').startswith('GDP') else 'pce'
                key=dt.strftime('%Y-%m-%d %H:%M')+'|'+code
                if key not in items and timedelta(0)<=now-dt<timedelta(days=95):
                    record=bea(entry)
                    if record:
                        items[key]=record
            except Exception as err:
                print('BEA item',repr(err))
    except Exception as err:
        print('BEA unavailable',repr(err))
    result['checked']=int(time.time())
    file.write_text(json.dumps(result,ensure_ascii=False,sort_keys=True))


if __name__=='__main__':
    update(sys.argv[1],json.loads(Path(sys.argv[2]).read_text()))
