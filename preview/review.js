// Timestamps in milliseconds. Only completed bars known at fetch time may be used.
const Review=(()=>{
 const H=3600000,D=24*H,stamp=t=>new Date(t+8*H).toISOString().slice(0,16).replace('T',' ')
 const assets=[
  ['000001.SS','上证指数','Shanghai'],['399001.SZ','深证成指','Shenzhen'],['399006.SZ','创业板指','ChiNext'],
  ['^DJI','道琼斯','Dow Jones'],['^IXIC','纳斯达克','Nasdaq'],['^GSPC','标普500','S&P 500'],
  ['BTC-USD','BTC','BTC'],['ETH-USD','ETH','ETH'],['SOL-USD','SOL','SOL']
 ]
 const cache=new Map()
 async function fetchPrice(i){
  const old=cache.get(i)
  if(old&&Date.now()-old.loaded<300000)return old.promise
  const period=i<6?3:2
  const url='https://raw.githubusercontent.com/CJ-CHEN-O/ai-market-assistant/market-data/b'+i+'-'+period+'.json'
  const promise=(async()=>{
   for(const path of [url+'?v='+Math.floor(Date.now()/300000),url]){
    try{
     const res=await fetch(path,{signal:AbortSignal.timeout(4500)})
     if(!res.ok)continue
     const data=await res.json(),bars=JSON.parse(data.data)
     if(bars.length&&Number.isFinite(data.time))return [data.time,bars.map(b=>[b[0],b[i<6?4:1]]),false]
    }catch{}
   }
   const local=await fetch('review-cache.json')
   return [...(await local.json())[i],true]
  })()
  cache.set(i,{promise,loaded:Date.now()})
  return promise
 }
 function evaluate(i,when,record,now=Date.now()){
  const [asof,rows]=record,prices=new Map(),crypto=i>=6
  const session=t=>Sessions.session(i>=3?1:0,stamp(t).slice(0,10),true)
  for(const [seconds,value] of rows){
   const t=seconds*1000
   if(!(Number.isFinite(value)&&value>0&&Number.isFinite(t)))continue
   if(crypto&&t%H)continue
   const moment=crypto?t:session(t).close
   if(moment&&moment<=Math.min(now,asof))prices.set(moment,value)
  }
  const times=[]
  if(crypto){
   const anchor=Math.floor(when/H)*H
   for(let j=-24;j<=168;j++)times.push(anchor+j*H)
  }else{
   for(let j=-25;j<=25;j++){
    const s=session(when+j*D)
    if(s.close)times.push(s.close)
   }
  }
  const pos=times.findLastIndex(t=>t<=when)
  if(pos<0)return null
  const base=prices.get(times[pos])
  const series=times.slice(Math.max(0,pos-(crypto?24:5)),pos+(crypto?169:6)).map(t=>{
   const price=prices.get(t)
   return {t,price,change:price&&base?(price/base-1)*100:null}
  })
  const points=(crypto?[0,1,4,24,168]:[0,1,3,5]).map(n=>series.find(v=>v.t===times[pos+n]))
  return {base,series,points,crypto}
 }
 const node=(tag,text,cls)=>{
  const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n
 }
 const pct=v=>(v>0?'+':'')+v.toFixed(2)+'%'
 function chart(series,when){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 540 155')
  const values=series.map(v=>v.change).filter(Number.isFinite)
  const lo=Math.min(-0.01,...values),hi=Math.max(.01,...values)
  const x=t=>50+470*(t-series[0].t)/(series.at(-1).t-series[0].t)
  const y=c=>13+110*(hi-c)/(hi-lo)
  let path='',join=false
  for(const v of series){
   if(v.change==null){join=false;continue}
   path+=(join?'L':'M')+x(v.t)+' '+y(v.change)
   join=true
  }
  const mark=when>series.at(-1).t?-10:x(when)
  svg.innerHTML='<path d="M50 '+y(0)+'H520" stroke="#55606a" stroke-dasharray="4 4"/><path d="M'+mark+' 9V127" stroke="#ffc268" stroke-dasharray="3 3"/><path d="'+path+'" stroke="#6ceac3" stroke-width="2.3" fill="none"/><g font-size="13" fill="#a9b8c7"><text y="18">'+pct(hi)+'</text><text y="125">'+pct(lo)+'</text><text x="50" y="148">'+stamp(series[0].t).slice(5)+'</text><text x="520" y="148" text-anchor="end">'+stamp(series.at(-1).t).slice(5)+'</text></g>'
  return svg
 }
 const codes=['SSE','SZSE','ChiNext','DJI','IXIC','SPX','BTC','ETH','SOL']
 function compare(when,selected,pick){
  const box=node('details',null,'peerReview')
  box.append(node('summary',L('同类资产对比','Compare peers')))
  const table=node('table'),crypto=selected>=6,start=Math.floor(selected/3)*3
  const labels=crypto?L(['资产','1小时','4小时','24小时','7天'],['Asset','1h','4h','24h','7d']):L(['指数','第1次','第3次','第5次'],['Index','1st','3rd','5th'])
  const header=table.insertRow()
  for(const title of labels)header.append(node('th',title))
  box.append(table,node('small',L('同一基准规则 · 点名称切换图表。未到或缺失显示 —，* 表示使用备用快照。','Same baseline rule. Select an asset to switch. — unavailable or pending. * snapshot.')))
  let ran=false
  box.ontoggle=()=>{
   if(!box.open||ran)return
   ran=true
   for(let i=start;i<start+3;i++){
    const tr=table.insertRow(),button=node('button',assets[i][en?2:1])
    tr.insertCell().append(button)
    button.onclick=()=>pick(i)
    const cells=labels.slice(1).map(()=>tr.insertCell())
    for(const cell of cells)cell.textContent='…'
    fetchPrice(i).then(rec=>{
     if(rec[2])button.append('*')
     const result=evaluate(i,when,rec)
     cells.forEach((cell,j)=>{
      const p=result?.points[j+1]
      cell.textContent=p?.change==null?'—':pct(p.change)
      if(p)cell.title=stamp(p.t)+' UTC+8'
     })
    }).catch(()=>{for(const cell of cells)cell.textContent='—'})
   }
  }
  return box
 }
 function download(name,when,series,asof){
  const rows=['asset,event_utc8,price_time_utc8,price,change_percent,feed_utc8']
  for(const p of series)if(p.price)rows.push([name,stamp(when),stamp(p.t),p.price,p.change.toFixed(5),stamp(asof)].join(','))
  const a=node('a')
  a.href=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  a.download=name+'-'+stamp(when).slice(0,10)+'.csv'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 function panel(when,initial=6,note=false){
  const detail=node('details',null,'review'),head=node('summary',L('行情复盘','Price review'))
  const bar=node('div',null,'reviewBar'),select=node('select'),out=node('section'),link=node('a',L('查看 K 线 →','Candles →'))
  select.setAttribute('aria-label',L('复盘资产','Review asset'))
  for(const i of [6,7,8,4,5,3,0,1,2])select.add(new Option(assets[i][en?2:1],i))
  select.value=initial
  bar.append(select,link);detail.append(head,bar,out)
  let version=0
  async function load(){
   const seq=++version,i=Number(select.value),name=assets[i][en?2:1]
   link.href='./?market='+['china','us','crypto'][Math.floor(i/3)]+'&index='+encodeURIComponent(assets[i][0])
   link.target='_blank';link.rel='noopener noreferrer'
   out.textContent=L('读取历史行情…','Loading bars…')
   try{
    const rec=await fetchPrice(i)
    if(seq!==version||!detail.isConnected)return
    const result=evaluate(i,when,rec),now=Date.now()
    out.replaceChildren()
    out.append(node('small',(note?L('报道发布','Publication'):L('计划发布','Scheduled'))+' · '+stamp(when)+' UTC+8'))
    if(!result?.base){
     out.append(node('p',L('缺少对应基准行情，无法计算涨跌幅。','No matching baseline price.')))
    }else{
     const {points,series,crypto}=result
     const labels=crypto?L(['基准','1小时','4小时','24小时','7天'],['Base','1h','4h','24h','7d']):L(['基准','第1次','第3次','第5次'],['Base','1st','3rd','5th'])
     const format=v=>(crypto?'$':'')+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
     const portion=series.filter(v=>v.t<=now)
     const last=portion.findLastIndex(v=>v.price)
     if(last>0&&portion.slice(0,last+1).some((v,k)=>v.price&&portion[k-1]?.price)){
      out.append(chart(portion.slice(0,last+1),when))
      if(portion[last].t<when)out.append(node('small',L('目前仅有发布前的行情。','Only pre-event prices available.')))
      else out.append(node('small',L('黄线标记发布时刻 · 纵轴为相对基准的涨跌幅','Gold marker: event time · Change vs baseline')))
     }
     out.append(node('small',crypto?L('按发布时刻所在整点的开盘价计算，比较其后各整点。','Measured from the opening price of the hour containing the event.'):L('以发布时或之前最近收盘为基准，比较随后各次收盘。','Measured from the last close at or before the event to subsequent closes.')))
     const table=node('table'),lines=[]
     const top=table.insertRow()
     for(const title of L(['间隔','北京时间','价格 / 点位','涨跌幅'],['Step','UTC+8','Price','Change']))top.append(node('th',title))
     points.forEach((v,n)=>{
      const tr=table.insertRow()
      const change=!n?'—':!v?'—':v.t>now?L('未到','Due'):v.change==null?L('缺失','N/A'):pct(v.change)
      for(const val of [labels[n],v?stamp(v.t).slice(5):'—',v?.price?format(v.price):'—',change])tr.insertCell().textContent=val
      if(v?.price)lines.push(labels[n]+' '+stamp(v.t)+' '+format(v.price)+(n?' ('+change+')':''))
     })
     out.append(table)
     const actions=node('div',null,'reviewBar'),csv=node('button',L('导出 CSV','Export CSV'))
     csv.onclick=()=>download(codes[i],when,portion,rec[0])
     actions.append(csv)
     out.append(actions)
     if(note){
      const add=node('button',L('追加到笔记','Append to notes'))
      add.onclick=()=>{
       const input=document.getElementById('noteBody'),box=document.getElementById('noteBox')
       const report='['+codes[i]+'] '+name+' · '+stamp(when)+' UTC+8 · Yahoo Finance\n'+lines.join('\n')
       box.open=true
       if(!input.value.includes(report)){
        const value=[input.value,report].filter(Boolean).join('\n\n')
        if(value.length>input.maxLength){add.textContent=L('笔记长度超限','Note too long');return}
        input.value=value;input.dispatchEvent(new Event('input'))
       }
       box.scrollIntoView({block:'center'})
      }
      actions.append(add)
     }
    }
    out.append(compare(when,i,j=>{select.value=j;load()}))
    out.append(node('small',(rec[2]?L('备用快照 · ','Snapshot · '):'')+'Yahoo Finance · '+stamp(rec[0])+' UTC+8 · '+L('仅作时间对照，不代表因果。','Timing alone does not imply causation.')))
   }catch{cache.delete(i);if(seq===version)out.textContent=L('暂时无法加载，请重新展开重试。','Unavailable. Reopen to retry.')}
  }
  detail.ontoggle=()=>{if(detail.open)load()}
  select.onchange=load
  return detail
 }
 function article(r){
  const symbols=Priority.rate(r,Date.now()/1000).symbols
  const selected=Object.entries({BTC:6,ETH:7,SOL:8,IXIC:4,SPX:5}).find(([k])=>symbols.includes(k))
  document.getElementById('reviewSlot').replaceChildren(panel(r.published*1000,selected?.[1]??(r.topic==='china'?0:r.topic==='stocks'?4:6),true))
 }
 return {article,panel,evaluate,fetchPrice}
})()
