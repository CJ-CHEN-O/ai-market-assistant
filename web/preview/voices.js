// Attribute only explicit speech patterns. A match describes a report, not verification.
const Voices=(()=>{
 const people=[
  ['trump','特朗普','Donald Trump','特朗普|川普|\\b(?:Donald )?Trump\\b'],
  ['musk','马斯克','Elon Musk','马斯克|\\b(?:Elon )?Musk\\b'],
  ['powell','鲍威尔','Jerome Powell','鲍威尔|\\b(?:Jerome )?Powell\\b'],
  ['huang','黄仁勋','Jensen Huang','黄仁勋|\\bJensen Huang\\b'],
  ['saylor','迈克尔·塞勒','Michael Saylor','迈克尔[· ]?塞勒|\\b(?:Michael )?Saylor\\b']
 ].map(([id,zh,eng,pattern])=>({id,name:L(zh,eng),mention:new RegExp(pattern,'i'),
  speech:new RegExp('(?:'+pattern+')(?:[ ，,]*(?:(?:今日|昨日|周[一二三四五六日]|公开|正式|高调|再次|曾|在采访中|在社交媒体上|在X上) *)?(?:表示|称|说|宣布|警告|强调|指出|发文|回应|呼吁|透露|预计|重申|承诺|否认|支持|反对|谈及|[：:])|\\s+(?:says?|said|announces?|announced|warns?|warned|urges?|pledges?|tells?|told|reiterates?|denies|backs|downplays|posts?|posted|predicts?)\\b)|\\b(?:says|said|warned)\\s+(?:'+pattern+')','i')}))
 const topics=[
  [/关税|出口管制|制裁|贸易战|tariffs?|export controls?|sanctions|trade war/i,'贸易政策','Trade'],
  [/利率|降息|加息|通胀|美联储|美债|美元|货币政策|就业|\b(fed|rates?|inflation|treasuries|dollar|jobs|fomc)\b/i,'利率与宏观','Macro'],
  [/比特币|加密|稳定币|以太坊|狗狗币|数字货币|\b(bitcoin|btc|eth|sol|crypto|ethereum|dogecoin|doge|stablecoins?)\b/i,'加密资产','Crypto'],
  [/英伟达|芯片|算力|人工智能|半导体|数据中心|\b(x?ai|nvidia|chips?|gpu|semiconductors?)\b/i,'AI 与芯片','AI & chips'],
  [/特斯拉|自动驾驶|电动车|机器人|\b(tesla|fsd|robotaxi|spacex|tsla|optimus)\b/i,'汽车与科技','Tech & autos'],
  [/石油|原油|天然气|霍尔木兹|油价|能源|\b(oil|opec|energy|hormuz)\b/i,'能源','Energy']
 ]
 function classify(r){
  const text=r.title
  if(/有记者提问|记者问|被问及|asked about|asked whether/i.test(text)||/^(?:What|Did|Has)\b/i.test(text))return
  if(!r.link||/传闻|网传|据传|据悉|消息人士|匿名人士|或将|拟于|将于|假冒|谣言|rumou?r|anonymous|reportedly|sources say|fake|will speak|Trump Jr|小特朗普|埃罗尔·马斯克/i.test(text))return
  const tags=topics.filter(([re])=>re.test(text)).map(t=>t[en?2:1])
  if(!tags.length)return
  const person=people.find(p=>p.speech.test(text)||(/^Fed Speeches$/.test(r.source)&&p.mention.test(text)))
  if(!person)return
  const kind=/^(Federal Reserve|Fed Speeches)$/.test(r.source)&&/^(speech|remarks)/i.test(text)?L('机构发布','Agency release'):
   /评论|解读|社论|分析师|opinion|analysis|explainer/i.test(text)?L('评论提及','Commentary'):L('媒体转述','Media report')
  return {person,tags,kind}
 }
 function collect(start,end,id='',lang='',skip=[]){
  const rows=(data?.items||[]).filter(r=>r.published>=start&&r.published<end&&(!lang||editionOf(r)===lang)&&!skip.includes(r.id))
   .sort((a,b)=>b.published-a.published).filter(r=>{
    const match=classify(r)
    return match&&(!id||match.person.id===id)&&Priority.rate(r,end).level!=='C'
   })
  return Priority.group(rows,end).out.map(g=>({...classify(g.row),...g}))
 }
 const hours=[0,1,4,24],coins=['BTC','ETH','SOL']
 const anchor=r=>Math.ceil(r.published/3600)*3600
 async function prices(){
  return Promise.all(coins.map(async (_,i)=>{
   try{
    const [asof,bars,backup]=await Review.fetchPrice(6+i)
    const series=new Map(bars.filter(([t,v])=>Number.isFinite(v)&&v>0&&t*1000<=Math.min(Date.now(),asof)))
    return {series,backup,asof}
   }catch{return {series:new Map()}}
  }))
 }
 function sample(row,feed){
  const t=anchor(row),base=feed.series.get(t)
  return hours.map(h=>{
   const at=t+h*3600,price=feed.series.get(at)
   const pct=price&&base?(price/base-1)*100:null
   const status=at*1000>Date.now()?L('未到','Pending'):!price?L('缺失','Missing'):!base?L('缺基准','No base'):''
   return {at,price,pct,status}
  })
 }
 function statistics(entries){
  const box=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div')
  box.className='stats'
  summary.textContent=L('历史统计 · 1h / 4h / 24h','Historical stats · 1h / 4h / 24h')
  box.append(summary,body)
  box.ontoggle=async()=>{
   if(!box.open)return
   body.textContent=L('读取行情…','Loading…')
   const feeds=await prices()
   const unique=[...new Map(entries.map(({row})=>[anchor(row),row])).values()]
   body.replaceChildren()
   const tip=document.createElement('small')
   tip.textContent=L('按筛选结果统计。相同基准整点只计一次，排除未到和缺失报价。展示有效样本数、上涨次数和涨跌幅中位数。时间重叠，不能推断因果或预测走势。','One observation per distinct baseline hour. Pending and missing quotes excluded. Count, gains and median change. Windows may overlap. No causal or predictive inference.')
   body.append(tip)
   for(const [i,feed] of feeds.entries()){
    const title=document.createElement('strong')
    title.textContent=coins[i]+(feed.backup?L(' · 备用快照',' · Snapshot'):'')
    body.append(title)
    const series=unique.map(row=>sample(row,feed))
    for(let j=1;j<hours.length;j++){
     const vals=series.map(s=>s[j]).filter(v=>!v.status&&Number.isFinite(v.pct)).map(v=>v.pct).sort((a,b)=>a-b)
     const n=vals.length,median=n?(vals[Math.floor(n/2)]+vals[Math.floor((n-1)/2)])/2:null
     const line=document.createElement('div')
     line.textContent=hours[j]+'h · '+(n?n+L(' 次 · 上涨 ',' samples · Up ')+vals.filter(v=>v>0).length+L(' 次 · 中位数 ',' · Median ')+(median>0?'+':'')+median.toFixed(2)+'%':L('暂无有效样本','No valid data'))
     body.append(line)
    }
   }
  }
  return box
 }
 function movement(row){
  const box=document.createElement('details'),title=document.createElement('summary'),body=document.createElement('div')
  box.className='movement';box.dataset.event=row.id
  title.textContent=L('报道后三币表现','Crypto after publication')+' · 1h / 4h / 24h'
  box.append(title,body)
  box.ontoggle=async()=>{
   if(!box.open)return
   body.textContent=L('读取行情…','Loading…')
   const feeds=await prices()
   body.replaceChildren()
   const note=document.createElement('small')
   note.textContent=L('基准为报道发布时或之后的首个整点开盘价，可能相差近一小时。详情页复盘则从报道所在小时起算。时间为北京时间，不代表实际发言时间或因果关系。','Baseline is the first hourly open at or after publication, up to an hour later. Article reviews start at the publication hour instead. UTC+8. Speech time and causality are not established.')
   body.append(note)
   const table=document.createElement('table'),head=table.insertRow()
   for(const label of [L('时点','Time'),...coins]){
    const th=document.createElement('th');th.textContent=label;head.append(th)
   }
   const series=feeds.map(f=>sample(row,f))
   hours.forEach((h,j)=>{
    const tr=table.insertRow()
    const cell=tr.insertCell()
    cell.textContent=h?'+'+h+'h':L('基准','Base')
    const time=document.createElement('small')
    time.textContent=bj(series[0][j].at).slice(5);cell.append(time)
    for(const points of series){
     const {price,pct,status}=points[j],td=tr.insertCell()
     td.textContent=status||(!h?'$'+price.toFixed(2):(pct>0?'+':'')+pct.toFixed(2)+'%')
     if(h&&price){
      const sub=document.createElement('small');sub.textContent='$'+price.toFixed(2);td.append(sub)
     }
    }
   })
   body.append(table)
   const credit=document.createElement('small')
   credit.textContent='Yahoo Finance · '+L('数据更新时间 ','Feed updates ')+feeds.map((f,i)=>coins[i]+' '+(f.asof?bj(f.asof/1000).slice(5):'—')+(f.backup?L(' 备用快照',' snapshot'):'')).join(' / ')
   body.append(credit)
  }
  return box
 }
 async function exportMoves(entries,btn){
  const previous=btn.textContent
  btn.disabled=true;btn.textContent=L('整理行情…','Loading…')
  try{
   const feeds=await prices()
   const rows=[['speaker','headline','source','url','published_UTC+8','asset','baseline_UTC+8','hours','quote_UTC+8','USD','change_pct','status','feed','asof_UTC+8']]
   for(const {row,person} of entries)feeds.forEach((feed,i)=>{
    sample(row,feed).forEach(({at,price,pct,status},j)=>rows.push([person.name,row.title,row.source,row.link,bj(row.published),coins[i],bj(anchor(row)),hours[j],bj(at),price??'',pct??'',status,feed.backup?'Yahoo snapshot':'Yahoo Finance',feed.asof?bj(feed.asof/1000):'']))
   })
   const field=x=>'"'+(typeof x==='string'&&/^\s*[=+@-]/.test(x)?"'":'')+String(x).replaceAll('"','""')+'"'
   const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(field).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
   const a=document.createElement('a');a.href=url;a.download='market-voices-'+bj(Date.now()/1000).slice(0,10)+'.csv';a.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
  }finally{btn.disabled=false;btn.textContent=previous}
 }
 function show(parent,list){
  for(const {row,person,tags,kind,items} of list){
   const entry=document.createElement('div'),meta=document.createElement('small'),a=document.createElement('a')
   entry.className='voiceEntry'
   meta.textContent=[person.name,tags.join(' / '),kind].join(' · ')
   a.href='#'+row.id;a.textContent=row.title
   const by=document.createElement('small')
   by.textContent=[...new Set(items.map(x=>publisher(x.source,en)))].join(' / ')+L(' · 报道于 ',' · Published ')+bj(row.published)+' UTC+8'
   entry.append(meta,a,by,movement(row));parent.append(entry)
  }
 }
 const box=$('voices'),[who,lang]=box.querySelectorAll('select'),list=$('voiceList')
 who.add(new Option(L('全部人物','All speakers'),''))
 for(const p of people)who.add(new Option(p.name,p.id))
 lang.add(new Option(L('中文报道','Chinese'),'zh'));lang.add(new Option(L('英文报道','English'),'en'));lang.add(new Option(L('中英文','Both'),''))
 lang.value=L('zh','en')
 const period=document.createElement('select')
 period.setAttribute('aria-label',L('回看时段','History'))
 for(const n of [1,7,30])period.add(new Option(L('近 '+n+' 天',n+' days'),n))
 period.value='7'
 list.before(' ',period)
 const query=new URLSearchParams(location.search)
 if(people.some(p=>p.id===query.get('voices')))who.value=query.get('voices')
 function refreshVoices(){
  const now=Math.floor(Date.now()/1000)
  const entries=collect(now-Number(period.value)*86400,now+1,who.value,lang.value)
  box.querySelector('summary').textContent=L('人物言论 · 近 '+period.value+' 天','Market voices · '+period.value+' days')+'  ('+entries.length+')'
  const opened=new Set([...list.querySelectorAll('.movement[open]')].map(x=>x.dataset.event))
  list.replaceChildren()
  const tip=document.createElement('small')
  tip.textContent=L('按标题识别，未独立核实原话。时间为报道发布时间。','Headline matches, not verified quotations. Times refer to publication.')
  list.append(tip)
  const refs=document.createElement('div')
  refs.style.margin='12px 0'
  for(const [id,name,url] of [['trump','Trump · Truth Social','https://truthsocial.com/@realDonaldTrump'],['musk','Musk · X','https://x.com/elonmusk'],['powell',L('美联储演讲','Fed speeches'),'https://www.federalreserve.gov/newsevents/speeches.htm']]){
   if(who.value&&who.value!==id)continue
   const a=document.createElement('a')
   a.href=url;a.textContent=name+' ↗';a.target='_blank';a.rel='noopener noreferrer'
   refs.append(a,'  ')
  }
  list.append(refs)
  if(entries.length){
   const btn=document.createElement('button')
   btn.textContent=L('导出筛选结果与行情 CSV','Export filtered events & prices')
   btn.onclick=()=>exportMoves(entries,btn)
   list.append(btn,statistics(entries))
   show(list,entries)
   for(const detail of list.querySelectorAll('.movement'))if(opened.has(detail.dataset.event))detail.open=true
  }
  else list.append(!data?L('等待新闻数据','Waiting for news'):L('暂无匹配报道，可切换人物或语言。','No matches. Try another speaker or language.'))
 }
 period.onchange=who.onchange=lang.onchange=refreshVoices
 window.addEventListener('newsloaded',refreshVoices)
 box.open=query.has('voices')
 refreshVoices()
 return {collect,show,classify}
})()
