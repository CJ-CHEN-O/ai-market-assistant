// Public read-only mirrors. Never replace a newer successful check with an older one.
window.Fresh=(()=>{
 const repo='CJ-CHEN-O/ai-market-assistant'
 const raw='https://raw.githubusercontent.com/'+repo+'/news-data/news.json'
 let running
 async function json(url,api=false){
  const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(4800),headers:api?{Accept:'application/vnd.github.raw+json'}:{}})
  if(!r.ok)throw Error('HTTP '+r.status)
  const d=await r.json()
  if(!d.sources||!Array.isArray(d.items)||!Number.isFinite(d.checked)||d.checked>Date.now()/1000+120)throw Error('Bad news feed')
  return d
 }
 async function load(){
  const local=['localhost','127.0.0.1'].includes(location.hostname)
  const url=local?'data/news.json':raw
  let best
  try{best=await json(url+'?v='+Math.floor(Date.now()/60000))}catch{}
  if(!local&&(!best||Date.now()/1000-best.checked>900)){
   const results=await Promise.allSettled([json(raw),json('https://api.github.com/repos/'+repo+'/contents/news.json?ref=news-data',true)])
   for(const r of results)if(r.value?.checked>(best?.checked||0))best=r.value
  }
  if(!best)throw Error('News unavailable')
  try{
   const old=JSON.parse(localStorage.getItem('news.cache'))
   if(old?.checked>best.checked&&old.checked<=Date.now()/1000+120)return {...old,fromCache:true}
   localStorage.setItem('news.cache',JSON.stringify({...best,items:best.items.slice(0,1200)}))
  }catch{}
  return best
 }
 function news(){return running??=load().finally(()=>{running=null})}
 function resume(fn){
  let last=0
  function check(){
   if(document.hidden||Date.now()-last<1000)return
   last=Date.now();fn()
  }
  document.addEventListener('visibilitychange',check)
  window.addEventListener('pageshow',e=>{if(e.persisted)check()})
  window.addEventListener('online',check)
 }
 return {news,resume}
})()
