import fs from 'node:fs'
import api from './api.mjs'
const groups=JSON.parse(fs.readFileSync(new URL('data.json',import.meta.url)))
const jobs=[]
function schedule(key,file){
 jobs.push(async()=>{
  const dest='output/'+file+'.json'
  const old=fs.existsSync(dest)?JSON.parse(fs.readFileSync(dest)):{}
  if(key.includes('bars')&&old.time&&Date.now()-old.time<900000&&/k=[345]$/.test(key))return
  const r=await api.fetch(new Request('https://local'+key))
  if(!r.ok)return console.warn('Unavailable',key)
  let data=await r.text()
  if(key.includes('quotes')){
   const values=JSON.parse(data)
   if(!values.some(Boolean))return console.warn('Missing',key)
   data=JSON.stringify(values)
  }
  if(key.includes('news')){
   const items=data.match(/<item>[\s\S]*?<\/item>/g)
   if(!items?.length)return
   data='<rss><channel>'+items.slice(0,15).join('')+'</channel></rss>'
  }
  if(data!==old.data)fs.writeFileSync(dest,JSON.stringify({time:Date.now(),data}))
 })
}
for(let m=0;m<4;m++){
 schedule('/quotes?m='+m,'q'+m)
 for(let en=0;en<2;en++)schedule('/news?m='+m+'&en='+en,'n'+m+en)
}
groups.slice(0,3).flat().forEach((row,i)=>{
 for(let k=0;k<6;k++)schedule('/bars?s='+row.split(' ')[0]+'&k='+k,'b'+i+'-'+k)
})
await Promise.all(Array.from({length:3},async()=>{while(jobs.length)await jobs.shift()()}))
if(!fs.readdirSync('output').some(x=>x.endsWith('.json')))throw Error('No sources')
const {macro}=await import('./macro.mjs')
const path='output/macro.json'
const history=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):{}
await Promise.all(['DX-Y.NYB','^TNX','BZ=F'].map(async symbol=>{
 const series=await macro(symbol)
 if(series&&series.points.at(-1)[0]>=(history[symbol]?.points.at(-1)[0]||0))history[symbol]=series
}))
fs.writeFileSync(path,JSON.stringify(history))
