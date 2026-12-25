// Regular equity sessions. Dates are the Beijing day on which each session opens.
// SSE https://www.sse.com.cn/disclosure/dealinstruc/closed/
// NYSE https://www.nyse.com/markets/hours-calendars
const Sessions=(()=>{
 const day=86400000, bj=8*3600000, iso=t=>new Date(t+bj).toISOString().slice(0,10)
 const holidays=[new Map(),new Map()]
 function add(m,zh,en,dates){
  for(const range of dates.split(' ')){
   const [start,end=start]=range.split('/')
   for(let t=Date.parse(start);t<=Date.parse(end);t+=day)holidays[m].set(iso(t),[zh,en])
  }
 }
 add(0,'元旦','New Year','2026-01-01/2026-01-03 2027-01-01/2027-01-03')
 add(0,'春节','Spring Festival','2026-02-15/2026-02-23 2027-02-05/2027-02-13')
 add(0,'清明节','Qingming','2026-04-04/2026-04-06 2027-04-03/2027-04-05')
 add(0,'劳动节','Labor Day','2026-05-01/2026-05-05 2027-05-01/2027-05-05')
 add(0,'端午节','Dragon Boat Festival','2026-06-19/2026-06-21 2027-06-09')
 add(0,'中秋节','Mid-Autumn Festival','2026-09-25/2026-09-27 2027-09-15')
 add(0,'国庆节','National Day','2026-10-01/2026-10-07 2027-10-01/2027-10-07')
 add(1,'元旦','New Year','2026-01-01 2027-01-01')
 add(1,'马丁·路德·金纪念日','MLK Day','2026-01-19 2027-01-18 2028-01-17')
 add(1,'总统日','Presidents’ Day','2026-02-16 2027-02-15 2028-02-21')
 add(1,'耶稣受难日','Good Friday','2026-04-03 2027-03-26 2028-04-14')
 add(1,'阵亡将士纪念日','Memorial Day','2026-05-25 2027-05-31 2028-05-29')
 add(1,'六月节','Juneteenth','2026-06-19 2027-06-18 2028-06-19')
 add(1,'独立日','Independence Day','2026-07-03 2027-07-05 2028-07-04')
 add(1,'劳动节','Labor Day','2026-09-07 2027-09-06 2028-09-04')
 add(1,'感恩节','Thanksgiving','2026-11-26 2027-11-25 2028-11-23')
 add(1,'圣诞节','Christmas','2026-12-25 2027-12-24 2028-12-25')
 const early=new Set(['2026-11-27','2026-12-24','2027-11-26','2028-07-03','2028-11-24'])
 const ny=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'})
 function session(m,date,english){
  const base=Date.parse(date),weekday=new Date(base).getUTCDay()
  const closed=holidays[m].get(date)?.[+english]||([0,6].includes(weekday)?(english?'Weekend':'周末'):'')
  if(closed)return {closed}
  if(+date.slice(0,4)<2026||+date.slice(0,4)>(m?2028:2027))return {unknown:true}
  const short=m&&early.has(date)
  const open=base+3600000*(m?21.5-Number(ny.format(base+16*3600000)):1.5)
  return {open,close:open+3600000*(m?(short?3.5:6.5):5.5),short}
 }
 function update(english,now=Date.now()){
  const L=(zh,en)=>english?en:zh,clock=t=>new Date(t+bj).toISOString().slice(11,16)
  const name=[L('A股','A-shares'),L('美股','US stocks')]
  const date=i=>iso(now+i*day),label=i=>date(i).slice(5)+' '+L('周','')+L('日一二三四五六',['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])[new Date(date(i)).getUTCDay()]
  const get=(m,i)=>session(m,date(i),english)
  const text=(s,m,brief=false)=>s.closed?s.closed+L('休市',' · closed'):s.unknown?L('待确认','Unconfirmed'):
    brief?clock(s.open)+L(' 开盘',' open')+(s.short?L('，次日 ',' · next day ')+clock(s.close)+L(' 提前收盘',' early close'):''):
    m?clock(s.open)+L(' – 次日 ',' – next day ')+clock(s.close)+(s.short?L(' 提前收盘',' early close'):''):'09:30–11:30 / 13:00–15:00'
  const messages=name.map((n,m)=>{
   const s=get(m,0),prev=get(m,-1)
   let state=text(s,m,true)
   if(m&&now<prev.close)state=L('交易中至 ','Open until ')+clock(prev.close)+L('，今晚',' · tonight ')+state
   else if(now>=s.close)state=L('已收盘','Closed')
   else if(now>=s.open)state=!m&&now>=s.open+7200000&&now<s.open+12600000?L('午休，13:00 复盘','Lunch · resumes 13:00'):
    L('交易中，','Open · ')+(m?L('次日 ','next day '):'')+clock(s.close)+(s.short?L(' 提前收盘',' early close'):L(' 收盘',' close'))
   const next=get(m,1)
   let note=L('明天','Tomorrow ')+text(next,m,true)
   if(next.closed){
    for(let i=2;i<=16;i++){
     const future=get(m,i)
     if(future.closed)continue
     if(future.open)note+=L('，',' · ')+label(i)+' '+clock(future.open)+L(' 开盘',' open')
     break
    }
   }
   return n+' '+state+' · '+note
  })
  const el=id=>document.getElementById(id)
  el('sessionLabel').textContent=L('交易提醒 · 北京时间','Trading hours · UTC+8')
  el('sessionCN').textContent=messages[0]
  el('sessionUS').textContent=messages[1]
  el('sessionToggle').textContent=L('7 天安排','7 days')
  const rows=el('sessionList')
  rows.replaceChildren()
  for(let i=0;i<7;i++){
   const row=document.createElement('div')
   for(const t of [label(i),...name.map((n,m)=>n+' '+text(get(m,i),m))]){
    const span=document.createElement('span');span.textContent=t;row.append(span)
   }
   rows.append(row)
  }
  el('sessionNote').textContent=L('按常规交易时段列示，不含盘前盘后。A股日历覆盖至 2027 年，美股至 2028 年。临时调整以交易所公告为准。','Regular sessions only. A-share calendar through 2027, US through 2028. Check exchange notices for changes.')
 }
 return {session,update}
})()
