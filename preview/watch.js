(()=>{
 const box=$('watch'),title=box.querySelector('summary'),choices=document.createElement('div'),items=document.createElement('div')
 const key='market.watch',assets=new Set(JSON.parse(localStorage.getItem(key)||'[]'))
 choices.className='flex'
 const note=document.createElement('small')
 note.textContent=L('选择关注资产，查看近 24 小时内当前语言的 S、A 级报道。仅在网页内提醒。','Select assets for in-page S/A news in your language from the last 24 hours.')
 const state=document.createElement('small')
 box.append(note,choices,state,items)
 function refreshWatch(){
  const now=Date.now()/1000
  const rows=(data?.items||[]).filter(r=>r.published<=now&&r.published>now-86400&&editionOf(r)===L('zh','en')).filter(r=>{
   const rank=Priority.rate(r,now)
   return ['S','A'].includes(rank.level)&&rank.symbols.some(s=>assets.has(s))
  })
  const groups=Priority.group(rows,now).out.sort((a,b)=>b.row.published-a.row.published)
  const unread=g=>g.items.every(x=>!read.has(x.id))
  title.textContent=L('我的关注','My watchlist')+(assets.size?' · '+groups.filter(unread).length+L(' 条未读',' unread'):'')
  items.replaceChildren()
  state.textContent=!assets.size?'':!data?L('等待数据','Loading'):(!groups.length?L('暂无匹配的重点报道','No matching highlights'):L('上次检查 ','Checked ')+bj(data.checked)+' UTC+8')
  if(assets.size&&data&&(offline||now-data.checked>1800))state.textContent+=L(' · 数据可能延迟',' · Possibly stale')
  for(const g of groups){
   const a=document.createElement('a')
   a.href='#'+g.row.id
   a.textContent=(unread(g)?'● ':'')+g.rank.level+' · '+bj(g.row.published).slice(5)+' · '+g.row.title
   items.append(a)
  }
  for(const b of choices.children)b.setAttribute('aria-pressed',String(assets.has(b.textContent)))
 }
 for(const asset of Priority.assets){
  const b=document.createElement('button');b.textContent=asset
  b.onclick=()=>{
   if(assets.has(asset))assets.delete(asset);else assets.add(asset)
   refreshWatch()
   try{localStorage.setItem(key,JSON.stringify([...assets]));Library.badge()}catch{state.textContent=L('存储空间不足，本次设置未保存','Could not save preferences')}
  }
  choices.append(b)
 }
 window.addEventListener('vocabmerged',()=>{
  for(const asset of JSON.parse(localStorage.getItem(key)||'[]'))assets.add(asset)
  refreshWatch()
 })
 window.addEventListener('newsloaded',refreshWatch)
 $('reader').addEventListener('close',refreshWatch)
 box.open=new URLSearchParams(location.search).has('watch')
 refreshWatch()
})()
