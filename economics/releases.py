"""Normalize selected official US releases. FOMC meeting dates stay US-local."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
from urllib.request import Request, urlopen
import json, re, time, sys

URLS = {
    'BLS':'https://www.bls.gov/schedule/news_release/bls.ics',
    'BEA':'https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics',
    'Fed':'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'
}
LABELS = {
    'Employment Situation':'非农就业与失业率',
    'Consumer Price Index':'消费者价格指数 CPI',
    'Producer Price Index':'生产者价格指数 PPI',
    'Personal Income and Outlays':'个人收入与支出（含 PCE 物价指数）',
    'GDP (Advance Estimate)':'GDP 初值',
    'GDP (Second Estimate)':'GDP 第二次估计',
    'GDP (Third Estimate)':'GDP 第三次估计',
    'Job Openings and Labor Turnover Survey':'职位空缺与劳动力流动 JOLTS',
    'Employment Cost Index':'就业成本指数',
    'U.S. International Trade in Goods and Services':'商品与服务贸易',
    'U.S. International Transactions':'国际收支',
    'U.S. Import and Export Price Indexes':'进出口价格指数',
    'Productivity and Costs':'生产率与成本',
    'Real Earnings':'实际收入',
    'Metropolitan Area Employment and Unemployment':'都市区就业与失业',
    'State Employment and Unemployment':'各州就业与失业',
}
def releases(text):
    for block in re.sub(r'\r?\n[ \t]', '', text).split('BEGIN:VEVENT')[1:]:
        if 'STATUS:CANCELLED' in block:
            continue
        summary = re.search(r'^SUMMARY:(.+)', block, re.M)
        start = re.search(r'^DTSTART([^:]*):([0-9]{8}T[0-9]{6}Z?)', block, re.M)
        if not summary or not start:
            continue
        name = summary[1].replace('\\,',',').strip()
        for i,(prefix,cn) in enumerate(LABELS.items()):
            if not name.startswith(prefix):
                continue
            ts = datetime.fromisoformat(start[2])
            if ts.tzinfo is None:
                if 'Eastern' not in start[1] and 'New_York' not in start[1]:
                    continue
                ts = ts.replace(tzinfo=ZoneInfo('America/New_York'))
            yield [ts.astimezone(ZoneInfo('Asia/Shanghai')).strftime('%Y-%m-%d %H:%M'),cn,name,i<7]
            break

def meetings(text):
    sections = re.split(r'(20\d\d) FOMC Meetings</a>', text)
    for year,body in zip(sections[1::2],sections[2::2]):
        for month,first,last in re.findall(r'fomc-meeting__month[^>]*><strong>([A-Za-z/]+)</strong>.*?fomc-meeting__date[^>]*>(\d+)-(\d+)',body,re.S):
            end = datetime.strptime(f'{year} {month.split("/")[-1][:3]} {last}', '%Y %b %d')
            if (end-timedelta(days=1)).day == int(first):
                yield [end.strftime('%Y-%m-%d'),'美联储议息会议结束日','FOMC meeting ends',True]

def update(path):
    data=json.loads(path.read_text()) if path.exists() else {}
    now=int(time.time())
    for name,url in URLS.items():
        old=data.get(name,{})
        if now-old.get('attempt',0)<(21600 if not old.get('failed') else 3600):
            continue
        try:
            with urlopen(Request(url,headers={'User-Agent':'MarketAssistant/1.0 (+https://github.com/CJ-CHEN-O/ai-market-assistant)'}),timeout=15) as response:
                text=response.read().decode('utf-8')
            events=list((meetings if name=='Fed' else releases)(text))
            if not events:
                raise ValueError('Empty schedule')
            data[name]=dict(updated=now,attempt=now,events=events)
        except Exception as exc:
            print(name,exc)
            data[name]=dict(old,attempt=now,failed=True)
    path.write_text(json.dumps(data,ensure_ascii=False))

if __name__=='__main__':
    update(Path(sys.argv[1]))
