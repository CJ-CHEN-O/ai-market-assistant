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
 function show(parent,list){
  for(const {row,person,tags,kind,items} of list){
   const entry=document.createElement('div'),meta=document.createElement('small'),a=document.createElement('a')
   entry.className='voiceEntry'
   meta.textContent=[person.name,tags.join(' / '),kind].join(' · ')
   a.href='#'+row.id;a.textContent=row.title
   const by=document.createElement('small')
   by.textContent=[...new Set(items.map(x=>publisher(x.source,en)))].join(' / ')+L(' · 报道于 ',' · Published ')+bj(row.published)+' UTC+8'
   entry.append(meta,a,by);parent.append(entry)
  }
 }
 const box=$('voices'),[who,lang]=box.querySelectorAll('select'),list=$('voiceList')
 who.add(new Option(L('全部人物','All speakers'),''))
 for(const p of people)who.add(new Option(p.name,p.id))
 lang.add(new Option(L('中文报道','Chinese'),'zh'));lang.add(new Option(L('英文报道','English'),'en'));lang.add(new Option(L('中英文','Both'),''))
 lang.value=L('zh','en')
 const query=new URLSearchParams(location.search)
 if(people.some(p=>p.id===query.get('voices')))who.value=query.get('voices')
 function refreshVoices(){
  const now=Math.floor(Date.now()/1000)
  const entries=collect(now-604800,now+1,who.value,lang.value)
  box.querySelector('summary').textContent=L('人物言论 · 近 7 天','Market voices · 7 days')+'  ('+entries.length+')'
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
  if(entries.length)show(list,entries)
  else list.append(!data?L('等待新闻数据','Waiting for news'):L('暂无匹配报道，可切换人物或语言。','No matches. Try another speaker or language.'))
 }
 who.onchange=lang.onchange=refreshVoices
 window.addEventListener('newsloaded',refreshVoices)
 box.open=query.has('voices')
 refreshVoices()
 return {collect,show,classify}
})()
