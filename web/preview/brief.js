(()=>{
 const box=$('brief'),pick=box.querySelector('select'),root=$('digest'),H=3600,D=24*H
 const remote='https://raw.githubusercontent.com/CJ-CHEN-O/ai-market-assistant/news-data/'
 const morning=t=>bj(t).endsWith('07:00')
 const prev=t=>t-(morning(t)?10:14)*H
 const next=t=>t+(morning(t)?14:10)*H
 function latest(){
  const t=Date.now()/1000,day=Math.floor((t+8*H)/D)*D-8*H
  return t>=day+21*H?day+21*H:t>=day+7*H?day+7*H:day-3*H
 }
 function node(parent,tag,text,cls){
  const n=document.createElement(tag)
  if(text!=null)n.textContent=text
  if(cls)n.className=cls
  parent.append(n);return n
 }
 function link(parent,text,path){
  const a=node(parent,'a',text);a.href=path
  if(path.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer'}
 }
 function table(parent,headers){
  const t=node(parent,'table'),head=t.insertRow()
  headers.forEach(h=>node(head,'th',h))
  return values=>{const r=t.insertRow();values.forEach(v=>node(r,'td',v))}
 }
 const dates=t=>bj(t).slice(5)
 const events=async(parent,end)=>{
  const db={}
  await Promise.allSettled(['schedule.json',remote+'schedule.json?v='+Math.floor(Date.now()/600000)].map(async url=>{
   const res=await fetch(url,{signal:AbortSignal.timeout(6000)})
   if(!res.ok)return
   for(const [k,v] of Object.entries(await res.json()))if(v.events&&(!db[k]||db[k].updated<v.updated))db[k]=v
  }))
  parent.replaceChildren()
  const list=[]
  for(const [source,v] of Object.entries(db))for(const [at,zh,eng,key] of v.events){
   const t=Date.parse(at.replace(' ','T')+'+08:00')/1000
   if(key&&t>=end&&t<end+2*D)list.push(at.slice(5)+' · '+L(zh,eng)+' · '+source)
  }
  for(let i=-1;i<=2;i++){
   const s=Sessions.session(1,bj(end+i*D).slice(0,10),en)
   if(s.open/1000>=end&&s.open/1000<end+2*D)list.push(dates(s.open/1000)+L(' · 美股常规开盘',' · US market opens'))
  }
  for(const item of new Set(list.sort()))node(parent,'p',item)
  if(!list.length)node(parent,'p',L('暂无已收录的重点定时事件或美股开盘。','No scheduled highlights or US opens on file.'))
  node(parent,'small',L('按现有日历列出，可能有遗漏或调整。','Current schedule, subject to change and gaps.'))
  link(parent,L('财经日历','Calendar'),'calendar.html')
 }
 async function quotes(parent,end,lead){
  const ids=[6,7,8,4,5,3],names=L(['BTC','ETH','SOL','纳指','标普500','道指'],['BTC','ETH','SOL','Nasdaq','S&P 500','Dow'])
  const results=await Promise.allSettled(ids.map(async i=>{
   const rec=await Review.fetchPrice(i)
   const s=Review.evaluate(i,end*1000,rec)
   const last=s.series.filter(x=>x.t<=end*1000&&x.price).at(-1)
   if(!last||(i>=6?last.t!==end*1000:end-last.t/1000>5*D))return null
   const ref=i>=6?prev(end)*1000:s.series[s.series.indexOf(last)-1]?.t
   const base=s.series.find(x=>x.t===ref)?.price
   return {last,change:base?(last.price/base-1)*100:null,cached:rec[2]}
  }))
  parent.replaceChildren()
  const add=table(parent,L(['资产','参考价','涨跌','取价时间'],['Asset','Price','Change','UTC+8']))
  const moves=[]
  results.forEach(({value:v},i)=>{
   if(!v)return add([names[i],'—','—','—'])
   const c=v.change
   if(i<3&&c!=null)moves.push([names[i],c])
   add([names[i],(i<3?'$':'')+v.last.price.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),c==null?'—':(c>0?'+':'')+c.toFixed(2)+'%',dates(v.last.t/1000)+(v.cached?' *':'')])
  })
  node(parent,'small',L('Yahoo Finance · 币价以整点开盘价相对期初计算，美股以最近收盘相对前次收盘计算。* 为备用快照，— 为缺失。','Yahoo Finance · Hourly crypto opens vs period start. US closes vs previous close. * snapshot, — missing.'))
  if(moves.length===3){
   const up=moves.filter(([,c])=>c>0).length,down=moves.filter(([,c])=>c<0).length
   const largest=Math.max(...moves.map(([,c])=>Math.abs(c)))
   lead.textContent=L('本期参考行情 · 三币中 '+up+' 涨、'+down+' 跌。','Period snapshot · '+up+' up, '+down+' down. ')+moves.map(([a,c])=>a+' '+(c>0?'+':'')+c.toFixed(2)+'%').join('  ')
   if(largest>=5)node(lead,'small',L('波动提醒 · 至少一项涨跌幅绝对值达到 5%。','Volatility alert · At least one move reached 5% in magnitude.'),'warn')
   node(lead,'small',L('按下表各自取价时间计算，可能有延迟。','Based on individual quote times below. May be delayed.'))

   const [name,c]=moves.sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))[0]
   node(parent,'p',L('三币中涨跌幅绝对值最大的是 ','Largest absolute move among the three: ')+name+' '+(c>0?'+':'')+c.toFixed(2)+'%','lead')
  }
 }
 async function macro(parent,end){
  const path=remote.replace('news-data/','market-data/')+'macro.json'
  const db={}
  for(const url of [path+'?v='+Math.floor(Date.now()/300000),path,'macro-cache.json']){
   try{
    const res=await fetch(url,{signal:AbortSignal.timeout(4000)})
    if(!res.ok)continue
    for(const [key,v] of Object.entries(await res.json())){
     if(v.points?.length&&(!db[key]||db[key].checked<v.checked))db[key]={...v,backup:url==='macro-cache.json'}
    }
    if(['DX-Y.NYB','^TNX','BZ=F'].every(k=>db[k]?.checked>Date.now()-1800000))break
   }catch{}
  }
  parent.replaceChildren()
  const add=table(parent,L(['指标','参考值','期内变化','取价时间'],['Indicator','Value','Change','UTC+8']))
  for(const [key,name] of [['DX-Y.NYB',L('美元指数','DXY')],['^TNX',L('美债10年','US 10Y')],['BZ=F',L('布油期货','Brent')]]){
   const series=db[key],points=series?.points.filter(([t,p])=>t<=end&&p>0)||[]
   const last=points.at(-1),start=points.filter(([t])=>t<=prev(end)).at(-1)
   if(!last||end-last[0]>5*D){add([name,'—','—','—']);continue}
   const yieldRate=key==='^TNX'
   let delta='—'
   if(start&&last[0]>start[0]&&prev(end)-start[0]<=H&&end-last[0]<=H){
    const value=yieldRate?(last[1]-start[1])*100:(last[1]/start[1]-1)*100
    delta=(value>0?'+':'')+value.toFixed(yieldRate?1:2)+(yieldRate?L('基点','bp'):'%')
   }
   add([name,(key==='BZ=F'?'$':'')+last[1].toFixed(yieldRate?3:2)+(yieldRate?'%':''),delta,dates(last[0])+(series.backup?' *':'')])
  }
  node(parent,'small',L('Yahoo Finance · 截稿前最近小时线开盘价，布油单位为美元/桶。任一端报价相距超过 1 小时则不计算变化。— 为缺失，* 为备用快照。','Yahoo Finance · Latest hourly opens by cutoff. Brent in USD/bbl. Changes require both quotes within one hour of targets. — unavailable, * snapshot.'))
 }
 function flows(end){
  const days=[]
  for(let i=0;i<14&&days.length<5;i++){
   const day=bj(end-i*D).slice(0,10)
   if(Sessions.session(1,day,true).close<=end*1000)days.push(day)
  }
  const coins=['BTC','ETH','SOL'],db=data?.flows||{}
  node(root,'small',L('美国交易日 · 百万美元 · 正数流入，负数流出。显示最新修订值，可能晚于本期截稿。','US sessions · USD millions · Positive inflow, negative outflow. Latest revisions may postdate the brief.'))
  const add=table(root,[L('交易日','Session'),...coins])
  for(const day of days)add([day.slice(5),...coins.map(c=>{
   const v=db[c]?.values?.[day]
   return Number.isFinite(v)?(v>0?'+':'')+v.toFixed(1):'—'
  })])
  const times=coins.map(c=>db[c]?.checked).filter(Boolean)
  node(root,'small',L('— 表示缺失或待核实。','— missing or unverified. ')+(times.length?L('最早检查时间 ','Oldest check ')+bj(Math.min(...times))+' UTC+8':''))
  if(!days.length||times.length<3||coins.some(c=>db[c]?.error||Date.now()/1000-db[c]?.checked>7200))node(root,'small',L('部分来源延迟或不可用，请核对原表。','Some feeds delayed or unavailable. Check original tables.'),'warn')
  root.append('Farside Investors · ')
  for(const coin of coins)link(root,coin+' ↗  ','https://farside.co.uk/'+coin.toLowerCase()+'/')
 }
 function renderBrief(){
  if(!box.open)return
  const end=+pick.value,start=prev(end)
  root.replaceChildren()
  const put=(tag,text,cls)=>node(root,tag,text,cls)
  put('h2',morning(end)?L('加密市场早间简报','Crypto morning brief'):L('加密市场晚间简报','Crypto evening brief'))
  put('small',bj(end).slice(0,10)+' · '+new Date(end*1000).toLocaleDateString(en?'en-US':'zh-CN',{weekday:'long',timeZone:'Asia/Shanghai'})+' · '+L('北京时间','UTC+8'))
  put('small',dates(start)+' — '+dates(end)+' · BTC / ETH / SOL')
  if(!data||offline||data.checked<end)put('p',L('资讯未覆盖至截稿时间，内容可能不全。','News coverage may be incomplete.'),'warn')
  if(data)put('small',L('新闻源检查时间 ','Feeds checked ')+bj(data.checked))
  const groups=Priority.group((data?.items||[]).filter(r=>r.published>=start&&r.published<end&&editionOf(r)===L('zh','en')&&
   (r.topic==='crypto'||/美联储|利率|非农|通胀|美债|纳指|纳斯达克|加密|比特币|以太坊|原油|美元指数|\b(fed|inflation|yield|nasdaq|bitcoin|crypto|oil|fomc|cpi|etf)\b/i.test(r.title))),end).out
   .filter(g=>g.rank.level!=='C'&&!g.rank.doubt)
  const score=g=>({S:300,A:200,B:100}[g.rank.level]+g.rank.points.reduce((a,b)=>a+b,0)+(g.rank.symbols.some(s=>['BTC','ETH','SOL'].includes(s))?20:0))
  groups.sort((a,b)=>score(b)-score(a)||b.row.published-a.row.published)
  const selected=groups.slice(0,3)
  const cross=groups.find(g=>g.row.topic!=='crypto')
  if(cross&&selected.length===3&&selected.every(g=>g.row.topic==='crypto')&&cross.rank.level===selected[2].rank.level)selected[2]=cross
  const lead=put('div',L('本期行情 · 等待完整报价','Snapshot · Awaiting complete quotes'),'lead')
  const follow=new Set()
  for(const {row:r} of selected){
   const t=r.title
   if(/被盗|入侵|安全事件|攻击|漏洞|hack|breach|exploit/i.test(t))follow.add(L('安全事件 · 核对官方通报、受影响范围和服务恢复情况。','Security · Check official updates, scope and service restoration.'))
   if(/ETF/i.test(t))follow.add(L('ETF · 核对交易日期、统计单位及全部产品是否已披露。','ETF · Check trading date, units and fund coverage.'))
   if(/加息|降息|美联储|fomc|fed\b/i.test(t))follow.add(L('利率 · 区分官员个人表态与正式决议。','Rates · Distinguish individual comments from policy decisions.'))
   if(/法案|监管|regulat|bill\b/i.test(t))follow.add(L('政策 · 核实立法阶段、生效日期与适用范围。','Policy · Verify legislative status, effective date and scope.'))
  }
  if(selected.length){
   put('small',L('按所选语言、发布时间与重要性筛选。以下为媒体报道，评级表示新闻重要性，不代表涨跌方向。','Filtered by language, publication time and importance. Grades indicate news priority, not market direction.'))
   selected.forEach(({row:r,rank,items},i)=>{
    const h=put('h3',(i+1)+'  ')
    link(h,r.title,'#'+r.id)
    put('small',rank.level+' · '+publisher(r.source,en)+' · '+dates(r.published))
    if(r.excerpt&&r.excerpt!==r.title)put('p',r.excerpt)
    for(const x of items.slice(0,3))if(/^https?:\/\//i.test(x.link)){
     link(root,publisher(x.source,en)+' ↗',x.link);root.append('  ')
    }
   })
  }else put('p',L('本期暂无符合条件的中文报道，可切换英文查看。','No matching English reports for this edition.'),'lead')
  if(typeof Voices!=='undefined'){
   const entries=Voices.collect(start,end,'',L('zh','en'))
   if(entries.length){
    put('h3',L('人物言论 · 关注政策与产业','Market voices'))
    put('small',L('按标题识别，原话及政策落实情况需核对。','Headline matches. Check original statements and implementation.'))
    const picked=[]
    for(const g of entries){
     if(picked.some(x=>x.person.id===g.person.id))continue
     picked.push(g)
     const idx=selected.findIndex(x=>g.items.some(i=>i.id===x.row.id))
     if(idx>=0)link(put('p'),g.person.name+' · '+g.tags.join(' / ')+L(' · 见要闻 ',' · See story ')+(idx+1),'#'+selected[idx].row.id)
     else Voices.show(root,[g])
     if(picked.length===3)break
    }
    follow.add(L('人物言论 · 核对完整发言、正式文件和执行时间，区分个人观点与已生效决定。','Check full remarks, official documents and effective dates.'))
   }
   link(put('p'),L('查看近 7 天人物言论 →','All market voices →'),'?voices=1')
  }
  put('h3',L('加密资产与美股收盘','Crypto & US closes'))
  quotes(put('div',L('行情加载中…','Loading prices…')),end,lead)
  put('h3',L('美元、利率与能源','Dollar, rates & energy'))
  macro(put('div',L('读取宏观行情…','Loading macro quotes…'),'macroQuotes'),end)
  put('h3',L('现货 ETF 资金','Spot ETF flows'))
  flows(end)
  put('h3',L('未来 48 小时','Next 48 hours')+' · '+dates(end+2*D)+L(' 前',' cutoff'))
  events(put('div',L('读取日历中…','Loading calendar…')),end)
  put('h3',L('杠杆风险试算','Leverage scenarios'))
  const add=table(root,L(['反向波动','5 倍亏损','10 倍亏损'],['Adverse move','5× loss','10× loss']))
  for(const n of [3,5,8])add([n+'%',50*n+' USDT',100*n+' USDT'])
  put('small',L('按 1,000 USDT 初始保证金、线性合约计算。未计费用和维持保证金，实际可能提前强平。','Linear contract with 1,000 USDT margin, excluding fees and maintenance. Liquidation may occur sooner.'))
  if(follow.size){
   put('h3',L('下一期核对清单','Follow-up checklist'))
   for(const line of follow)put('p',line)
  }
  put('p',L('下一期 · ','Next edition · ')+bj(next(end))+' UTC+8','lead')
 }
 function update(){
  const end=latest(),follow=!pick.value||pick.selectedIndex===0,old=pick.value
  if(+pick.options[0]?.value!==end){
   pick.replaceChildren()
   for(let t=end,i=0;i<14;i++,t=prev(t))pick.add(new Option(bj(t)+(morning(t)?L(' 早报',' AM'):L(' 晚报',' PM')),t))
   if(!follow&&+old>=+pick.lastChild.value)pick.value=old
   box.querySelector('summary').textContent=L('早晚简报','Daily briefs')+' · '+dates(end)+(morning(end)?L(' 早报',' AM'):L(' 晚报',' PM'))
  }
  renderBrief()
 }
 pick.onchange=renderBrief
 box.ontoggle=update
 window.addEventListener('newsloaded',update)
 update()
 if(new URLSearchParams(location.search).has('brief'))box.open=true
 setInterval(()=>{if(+pick.options[0].value!==latest())update()},15000)
})()
