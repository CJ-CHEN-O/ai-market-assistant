'use strict'
const Library=(()=>{
 const key='news.research.v1'
 let previous=localStorage.getItem(key)
 const notes=new Map(JSON.parse(previous||'[]'))
 const dlg=$('library')
 let current=null
 const texts={
  launchLibrary:['知识库','Library'],libTitle:['个人知识库','Research library'],libEnd:['关闭','Close'],
  libTip:['备份包括笔记、收藏、单词、例句、复习进度和关注资产。文件未加密，请妥善保存。导入只新增，保留本机已有内容。','Unencrypted backup of notes, bookmarks, vocabulary, examples, progress and watched assets. Keep it private. Imports preserve local entries.'],
  backup:['导出备份','Export'],restoreLib:['导入备份','Import'],libReset:['重置','Reset'],
  removeNote:['删除笔记','Delete note'],noteLabelText:['我的笔记','My notes'],
  tagLabel:['标签（逗号分隔）','Tags (comma separated)'],notesTip:['自动保存在本机，取消收藏不会删除笔记。','Saved locally. Removing a bookmark keeps your notes.']
 }
 for(const [id,labels] of Object.entries(texts))$(id).textContent=L(...labels)
 $('noteBody').placeholder=L('发生了什么？我怎么看？接下来关注什么？','What happened? What is my take? What should I follow?')
 $('noteTags').placeholder=L('美联储，BTC，待复盘','Fed, BTC, Follow up')
 $('libQuery').placeholder=L('搜索标题、摘录、来源、笔记或标签','Search headlines, excerpts, sources, notes or tags')
 for(const [v,zh,eng] of [['all','全部记录','All entries'],['review','行情复盘','Price reviews'],['note','有笔记','With notes'],['star','已收藏','Saved'],['both','收藏且有笔记','Saved with notes']])$('libKind').add(new Option(L(zh,eng),v))
 $('libAsset').add(new Option(L('全部资产','All assets'),''))
 ;[...Priority.assets,'SSE','SZSE','ChiNext','DJI'].forEach(asset=>$('libAsset').add(new Option(asset,asset)))
 function tags(value){return [...new Set(value.split(/[,，、\n]+/).map(x=>x.trim().replace(/^#+/,'')).filter(Boolean))]}
 function entries(){return new Map([...stars,...Array.from(notes,([id,n])=>[id,n.article])])}
 function vocab(k){return new Map(JSON.parse(localStorage.getItem('market.'+k)||'[]'))}
 function badge(){
  $('launchLibrary').textContent=L('知识库','Library')+' · '+entries().size
  $('backup').disabled=!entries().size&&!vocab('words').size&&!JSON.parse(localStorage.getItem('market.watch')||'[]').length
 }
 function write(next){
  try{
   if(localStorage.getItem(key)!==previous)return false
   const serialized=JSON.stringify([...next])
   localStorage.setItem(key,serialized)
   previous=serialized
  }catch{return false}
  notes.clear()
  for(const [id,n] of next)notes.set(id,n)
  badge()
  return true
 }
 function edit(r){
  current=r
  const n=notes.get(r.id)
  $('noteBody').value=n?.body||''
  $('noteTags').value=n?.tags.join(', ')||''
  $('noteBox').open=false
  $('noteState').textContent=n?L('上次编辑 ','Edited ')+bj(n.updated/1000):''
  $('removeNote').hidden=!n
  $('noteHead').textContent=n?L('查看或编辑笔记','Edit note'):L('＋ 写笔记','+ Add note')
 }
 function store(){
  if(!current)return
  const body=$('noteBody').value,labels=tags($('noteTags').value),id=current.id
  const next=new Map(notes),keep=Boolean(body.trim()||labels.length)
  if(keep)next.set(id,{article:current,body,tags:labels,updated:Date.now()})
  else next.delete(id)
  if(!write(next)){
   $('noteState').textContent=L('未保存，可能有其他标签页修改或空间不足。请先复制笔记再刷新。','Not saved. Check other tabs or storage. Copy this note before reloading.')
   return
  }
  $('removeNote').hidden=!keep
  $('noteHead').textContent=keep?L('查看或编辑笔记','Edit note'):L('＋ 写笔记','+ Add note')
  $('noteState').textContent=keep?L('已保存至本机','Saved locally'):L('笔记已清空','Note cleared')
 }
 $('noteTags').oninput=$('noteBody').oninput=store
 $('removeNote').onclick=()=>{
  if(!confirm(L('删除这条笔记及标签？原有收藏不受影响。','Delete note and tags? Bookmark will be kept.')))return
  $('noteBody').value=$('noteTags').value=''
  store()
 }
 function drawLibrary(){
  badge()
  const query=$('libQuery').value.toLowerCase().trim(),kind=$('libKind').value,tag=$('libTag').value,asset=$('libAsset').value
  const box=$('libList');box.replaceChildren()
  const all=[...entries().values()].sort((a,b)=>(notes.get(b.id)?.updated||b.published*1000)-(notes.get(a.id)?.updated||a.published*1000))
  for(const r of all){
   const n=notes.get(r.id),star=stars.has(r.id),symbols=Priority.rate(r,Date.now()/1000).symbols
   if((kind==='note'&&!n)||(kind==='star'&&!star)||(kind==='both'&&(!n||!star)))continue
   if(kind==='review'&&!n?.body.includes('UTC+8 · Yahoo Finance'))continue
   if(tag&&!n?.tags.includes(tag))continue
   if(asset&&!n?.body.includes('['+asset+']')&&!symbols.includes(asset)&&!n?.tags.some(t=>t.toUpperCase()===asset))continue
   const hay=[r.title,r.source,publisher(r.source,en),r.excerpt,n?.body,...(n?.tags||[]),...symbols].join(' ').toLowerCase()
   if(!query.split(/\s+/).every(word=>hay.includes(word)))continue
   const card=document.createElement('button'),meta=document.createElement('small'),preview=document.createElement('span')
   card.className='libCard'
   meta.textContent=(star?'★  ':'')+bj(r.published)+' · '+publisher(r.source,en)+(n?.tags.length?'  ·  #'+n.tags.join('  #'):'')
   card.append(meta,r.title)
   if(n?.body){preview.textContent=n.body;card.append(preview)}
   card.onclick=()=>{
    history.pushState({reader:true},'','#'+r.id)
    showStory()
    if(n)$('noteBox').open=true
   }
   box.append(card)
  }
  $('libTotal').textContent=box.childElementCount+' / '+all.length+L(' 条 · 按最近编辑或发布时间排序',' entries · Last edit or publication')
  if(!box.childElementCount)box.textContent=all.length?L('未找到匹配记录','No matches'):L('收藏新闻或在详情中写笔记，即可在这里查看。','Bookmark an article or write a note to start.')
 }
 function update(){
  const selected=$('libTag').value
  const labels=new Set([...notes.values()].flatMap(n=>n.tags))
  $('libTag').replaceChildren(new Option(L('全部标签','All tags'),''))
  for(const t of [...labels].sort())$('libTag').add(new Option(t,t))
  if(labels.has(selected))$('libTag').value=selected
  drawLibrary()
 }
 for(const id of ['libQuery','libTag','libKind','libAsset'])$(id).oninput=drawLibrary
 $('libReset').onclick=()=>{
  $('libQuery').value=''
  for(const id of ['libTag','libKind','libAsset'])$(id).selectedIndex=0
  drawLibrary()
 }
 $('launchLibrary').onclick=()=>{update();dlg.showModal()}
 $('libEnd').onclick=()=>dlg.close()
 $('reader').addEventListener('close',()=>{current=null;if(dlg.open)update()})
 $('backup').onclick=()=>{
  const examples=vocab('examples'),plan=vocab('reviewPlan')
  const words=[...vocab('words')].map(([word,meaning])=>({word,meaning,example:examples.get(word),review:plan.get(word)}))
  const file={format:'market-library-2',words,watch:JSON.parse(localStorage.getItem('market.watch')||'[]'),articles:[...entries().values()].map(article=>({
   article,saved:stars.has(article.id),body:notes.get(article.id)?.body||'',tags:notes.get(article.id)?.tags||[],updated:notes.get(article.id)?.updated||0
  }))}
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}))
  a.download='market-library-'+bj(Date.now()/1000).slice(0,10)+'.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 function validate(x){
  const a=x.article
  if(!a||!/^([a-f0-9]{24})$/.test(a.id)||typeof a.id!=='string'||typeof a.link!=='string'||!a.link.startsWith('https://')||!new URL(a.link).hostname||!Object.hasOwn(topics,a.topic)||typeof a.topic!=='string')throw Error()
  if(![a.source,a.title,a.excerpt??'',x.body].every(t=>typeof t==='string'&&t.length<=20000)||!a.title||typeof x.saved!=='boolean'||!Array.isArray(x.tags)||!x.tags.every(t=>typeof t==='string'&&t.trim())||x.tags.join(',').length>2000)throw Error()
  if(![a.published,a.collected,x.updated].every(v=>Number.isSafeInteger(v)&&v>=0&&v<1e13))throw Error()
  if(a.published>1e11||a.collected>1e11)throw Error()
  const {id,title,link,source,topic,published,collected,excerpt}=a
  return {id,title,link,source,topic,published,collected,excerpt}
 }
 $('restoreLib').onclick=()=>$('libFile').click()
 $('libFile').onchange=async()=>{
  const input=$('libFile'),file=input.files[0]
  if(!file)return
  input.value=''
  const msg=$('libMessage')
  try{
   if(file.size>12000000)throw Error()
   const payload=JSON.parse(await file.text())
   if(!['market-library-1','market-library-2'].includes(payload.format)||!Array.isArray(payload.articles))throw Error()
   const words=vocab('words'),examples=vocab('examples'),before=words.size,plan=vocab('reviewPlan')
   const incoming=payload.format==='market-library-2'?payload.words:[]
   if(!Array.isArray(incoming))throw Error()
   for(const {word,meaning,example:e,review} of incoming){
    if(typeof word!=='string'||!/^[a-z]+(?:[-'][a-z]+)*$/.test(word)||typeof meaning!=='string'||!meaning.trim()||meaning.length>20000)throw Error()
    if(e!=null&&(typeof e.text!=='string'||e.text.length>50000||!Number.isInteger(e.start)||!Number.isInteger(e.end)||e.start<0||e.end<=e.start||e.end>e.text.length||typeof e.source!=='string'||typeof e.id!=='string'))throw Error()
    if(words.has(word))continue
    if(review){
     if(!Number.isInteger(review.stage)||review.stage<0||review.stage>6||!Number.isInteger(review.day)||review.day<0||review.day>100000)throw Error()
     plan.set(word,{day:review.day,stage:review.stage})
    }
    words.set(word,meaning)
    if(e)examples.set(word,{text:e.text,start:e.start,end:e.end,id:e.id,source:e.source})
   }
   const merged=new Map(notes),added=new Map(stars)
   let skipped=0
   for(const x of payload.articles){
    const article=validate(x),id=article.id
    if(x.saved&&!added.has(id))added.set(id,article)
    if(!x.body.trim()&&!x.tags.length)continue
    if(merged.has(id)){skipped++;continue}
    merged.set(id,{article,body:x.body,tags:x.tags,updated:x.updated})
   }
   const counts=L('新增收藏 ','New bookmarks ')+(added.size-stars.size)+L('，新增笔记 ',' · New notes ')+(merged.size-notes.size)+L('，保留本地笔记 ',' · Kept local notes ')+skipped
   const watch=new Set(JSON.parse(localStorage.getItem('market.watch')||'[]')),size=watch.size
   if(payload.watch!==undefined){
    if(!Array.isArray(payload.watch)||payload.watch.some(x=>!Priority.assets.includes(x)))throw Error()
    for(const x of payload.watch)watch.add(x)
   }
   const totals=counts+L('，新增关注 ',' · New assets ')+(watch.size-size)+L('，新增单词 ',' · New words ')+(words.size-before)
   if(!confirm(totals+L('。确认合并？',' · Merge?')))return
   const changes=[['news.stars',added]]
   if(watch.size>size)changes.push(['market.watch',watch])
   if(words.size>before)changes.push(['market.words',words],['market.examples',examples],['market.reviewPlan',plan])
   const undo=[]
   try{
    for(const [k,v] of changes){
     const old=localStorage.getItem(k)
     localStorage.setItem(k,JSON.stringify([...v]))
     undo.push([k,old])
    }
    if(!write(merged))throw Error()
   }catch(err){
    for(const [k,v] of undo.reverse())if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)
    throw err
   }
   window.dispatchEvent(new Event('vocabmerged'))
   for(const [id,a] of added)stars.set(id,a)
   msg.textContent=totals
   update();render()
  }catch{msg.textContent=L('导入失败，请检查备份格式或本机存储空间。','Import failed. Check backup format or storage space.')}
 }
 badge()
 return {edit,badge,get:id=>notes.get(id)?.article}
})()
