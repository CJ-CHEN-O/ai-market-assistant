import fs from 'node:fs'
const groups=JSON.parse(fs.readFileSync(new URL('data.json',import.meta.url)))
const cache=new Map()
async function read(url,ttl){
 const hit=cache.get(url)
 if(hit && Date.now()-hit.time<ttl)return hit.data
 for(const host of ['query1','query2']){
 try{
 const r=await fetch(url.replace('query1',host),{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(4500)})
 if(!r.ok)continue
 const data=await r.text()
 if(!data.includes('<item>')&&!data.includes('"timestamp"'))continue
 if(cache.size>=100)cache.delete(cache.keys().next().value)
 cache.set(url,{time:Date.now(),data})
 return data
 }catch{}
 if(!url.includes('query1'))break
 }
 throw Error()
}
async function quote(s,m){
 const url='https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(s)+'?interval=15m&range='+(m===2?'5d':'1d')
 const a=JSON.parse(await read(url,55000)).chart.result[0],v=a.meta,q=a.indicators.quote[0]
 const start=m===2?a.timestamp.findIndex(t=>t>=v.regularMarketTime-86400):0
 const points=q.close.slice(start).filter(Number.isFinite)
 const p=v.regularMarketPrice,base=m===2?points[0]:v.chartPreviousClose
 if(!points.length||!p||!base)throw Error()
 points.push(p)
 return {p,c:100*(p/base-1),t:v.regularMarketTime,points,lo:Math.min(p,...q.low.slice(start).filter(Number.isFinite)),hi:Math.max(p,...q.high.slice(start).filter(Number.isFinite))}
}
export default {async fetch(req){
 const u=new URL(req.url),m=Number(u.searchParams.get('m'))
 if(!groups[m])return new Response('',{status:400})
 if(u.pathname==='/bars'){
  const s=u.searchParams.get('s'),k=Number(u.searchParams.get('k'))
  if(['CL-USDT-SWAP','BZ-USDT-SWAP','XAU-USDT-SWAP','PAXG-USDT','XAUT-USDT'].includes(s)&&Number.isInteger(k)&&k>=0&&k<=5){
   try{
    const bar=['1m','15m','1H','1D','1W','1M'][k]
    const r=await fetch('https://www.okx.com/api/v5/market/candles?instId='+s+'&bar='+bar+'&limit=100',{signal:AbortSignal.timeout(8000)})
    const bars=(await r.json()).data.map(([t,o,h,l,c])=>[t/1000,+o,+h,+l,+c]).filter(b=>b.every(Number.isFinite)).reverse()
    if(bars.length<2)throw Error()
    return Response.json(bars)
   }catch{return new Response('',{status:503})}
  }
  if(!groups.slice(0,3).flat().some(row=>row.startsWith(s+" "))||!Number.isInteger(k)||k<0||k>5)return new Response('',{status:400})
  try{
   const query=['1m&range=1d','15m&range=5d','60m&range=1mo','1d&range=6mo','1wk&range=2y','1mo&range=5y'][k]
   const a=JSON.parse(await read('https://query1.finance.yahoo.com/v8/finance/chart/'+s+'?interval='+query,55000)).chart.result[0]
   const q=a.indicators.quote[0],bars=[]
   for(const [i,t] of a.timestamp.entries()){
    const b=[t,q.open[i],q.high[i],q.low[i],q.close[i]]
    if(!b.every(x=>Number.isFinite(x)&&x>0))continue
    const date=new Date(t*1000+28800000)
    if(k>=3){
     if(k===4)date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7)
     const key=date.toISOString().slice(0,k===5?7:10)
     if(bars.at(-1)?.key===key)continue
     b.key=key
    }
    bars.push(b)
   }
   if(bars.length<2&&k>=3&&/\.(SS|SZ)$/.test(s)){
    const code=(s.endsWith('.SS')?'sh':'sz')+s.slice(0,6),unit=['day','week','month'][k-3]
    const res=await fetch('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+code+','+unit+',,,130,qfq',{signal:AbortSignal.timeout(6000)})
    const data=(await res.json()).data[code]
    const values=(data[unit]||data['qfq'+unit]).map(([date,o,c,h,l])=>[Date.parse(date+'T15:00:00+08:00')/1000,+o,+h,+l,+c]).filter(b=>b.every(Number.isFinite))
    if(values.length>1)return Response.json(values)
   }
   if(!bars.length)throw Error()
   return Response.json(bars)
  }catch{return new Response('',{status:503})}
 }
 if(u.pathname==='/quotes')return Response.json(await Promise.all(groups[m].map(x=>quote(x.split(' ')[0],m).catch(()=>null))))
 if(u.pathname==='/news'){
 const en=u.searchParams.get('en')==='1'
 const term=(en?['China A shares','US stock market','cryptocurrency','forex market']:['A股','美股','加密货币','外汇市场'])[m]
 try{return new Response(await read('https://news.google.com/rss/search?q='+encodeURIComponent(term)+(en?'&hl=en-US&gl=US&ceid=US:en':'&hl=zh-CN&gl=CN&ceid=CN:zh-Hans'),300000),{headers:{'Content-Type':'application/xml;charset=utf-8'}})}catch{return new Response('',{status:503})}
 }
 return new Response('',{status:404})
}}
