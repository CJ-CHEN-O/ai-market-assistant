// Use exact scheduled timestamp and indicator. No inferred release values.
const releases={}
const metricNames={
 cpi:L('CPI 环比','CPI MoM'),coreCpi:L('核心 CPI 环比','Core CPI MoM'),
 ppi:L('最终需求 PPI 环比','Final demand PPI MoM'),
 payrolls:L('非农就业变化（千人）','Payroll change (thousands)'),
 unemployment:L('失业率','Unemployment rate'),
 pce:L('PCE 物价指数环比','PCE prices MoM'),corePce:L('核心 PCE 物价指数环比','Core PCE prices MoM'),
 gdp:L('实际 GDP 季环比年化','Real GDP QoQ annualized')
}
function recordFor(e){
 const code={'Employment Situation':'empsit','Consumer Price Index':'cpi','Producer Price Index':'ppi'}[e.original]||
 (e.original.startsWith('GDP (')?'gdp':e.original.startsWith('Personal Income and Outlays')?'pce':'')
 return e.ms&&e.ms<=Date.now()&&releases[e.at+'|'+code]
}
function attachMetrics(e,box){
 const result=recordFor(e)
 if(!result)return
 const table=document.createElement('table')
 const tr=table.createTHead().insertRow()
 for(const s of [result.period,L('前值','Prior'),L('公布值','Actual')]){
  const th=document.createElement('th');th.textContent=s;tr.append(th)
 }
 const tbody=table.createTBody()
 for(const [k,values] of Object.entries(result.metrics)){
  const row=tbody.insertRow()
  row.insertCell().textContent=metricNames[k]
  for(const v of values)row.insertCell().textContent=v+(k==='payrolls'?'':'%')
 }
 const ref=document.createElement('a')
 if(/^https:\/\/www\.(bls|bea)\.gov\//.test(result.link)){
  ref.href=result.link;ref.target='_blank';ref.rel='noopener noreferrer'
  ref.textContent=L('核对官方数据 ↗','Release tables ↗')
 }
 box.append(table,ref)
}
async function readValues(url){
 try{
  const r=await fetch(url,{signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error()
  const result=await r.json()
  Object.assign(releases,result.items)
  draw()
  return result.checked*1000>Date.now()-3600000
 }catch{return false}
}
async function refreshValues(){
 const ok=await readValues('https://raw.githubusercontent.com/CJ-CHEN-O/ai-market-assistant/news-data/values.json?v='+Math.floor(Date.now()/600000))
 $('dataNote').textContent=(ok?'':L('更新延迟或连接失败，显示已有数据。','Offline data. '))+L('前值取自同份报告的上月数据，可能含修订。GDP 对比上一季度。未核实的数值不展示。','Prior values are from the same release and may be revised. GDP compares with the prior quarter. Unverified values are omitted.')
}
function showRecent(){
 const rows=events.filter(recordFor)
 $('recent').disabled=!rows.length
 $('recent').textContent=L('最近公布','Latest data')+(rows.length?' · '+rows.at(-1).date.slice(5):'')
 $('recent').onclick=()=>{if(rows.length){$('high').checked=false;choose(rows.at(-1).date)}}
}
const lead=$('lead')
for(const n of [30,15,5,60,0])lead.add(new Option(n?L('提前 '+n+' 分钟',n+' min before'):L('不提醒','Off'),n))
lead.value=localStorage.getItem('calendar.lead')||'30'
lead.onchange=()=>{localStorage.setItem('calendar.lead',lead.value);alertUpcoming()}
$('leadLabel').textContent=L('站内提醒','On-page alerts')
$('hint').textContent=L('页面打开时提示。下载 .ics 后请导入系统日历，提醒以应用设置为准。','Keep this page open for alerts. Import .ics files into your calendar to use its notifications.')
function alertUpcoming(){
 const now=Date.now()
 const near=events.filter(e=>e.ms>now&&e.ms-now<=Number(lead.value)*60000)
 $('notice').hidden=!near.length
 $('notice').textContent=near.map(e=>e.at.slice(11)+' '+e.title+L(' · 还有 ',' · in ')+Math.ceil((e.ms-now)/60000)+L(' 分钟',' min')).join(' ｜ ')
}
function exportEvent(e){
 const fmt=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const title=e.title.replace(/[,;]/g,c=>'\\'+c)
 const id=e.source+'-'+e.ms+'-'+encodeURIComponent(e.original).slice(0,25)
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Market Assistant//US Releases//EN','BEGIN:VEVENT','UID:'+id+'@market.local','DTSTAMP:'+fmt(Date.now()),'DTSTART:'+fmt(e.ms),'DTEND:'+fmt(e.ms+900000),'SUMMARY:'+title,'URL:'+urls[e.source]]
 if(+lead.value)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+title,'TRIGGER:-PT'+lead.value+'M','END:VALARM')
 lines.push('END:VEVENT','END:VCALENDAR','')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
 a.download=e.date+'-'+e.source+'-'+e.original.split(' ')[0]+'.ics';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
