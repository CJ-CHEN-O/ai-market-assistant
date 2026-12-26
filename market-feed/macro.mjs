// Hourly opens only. Never use a later close for an earlier briefing.
export async function macro(symbol) {
 for (const host of ['query1','query2']) {
  try {
   const url='https://'+host+'.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(symbol)+'?interval=60m&range=1mo'
   const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(5500)})
   if(!r.ok)continue
   const chart=(await r.json()).chart.result[0]
   if(chart.meta.symbol!==symbol)continue
   const opens=chart.indicators.quote[0].open
   const points=chart.timestamp.flatMap((t,i)=>Number.isInteger(t)&&t%60===0&&t<=Date.now()/1000&&Number.isFinite(opens[i])&&opens[i]>0?[[t,opens[i]]]:[])
   if(points.length>2)return {checked:Date.now(),points}
  }catch{}
 }
 console.warn('Unavailable macro series',symbol)
}
