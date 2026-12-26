'use strict'
const Study=(()=>{
 const finance={
  liquidity:'流动性。指资产能否以较小价格冲击迅速成交，也可指市场中可用的资金。',
  yield:'收益率。债券价格与到期收益率通常反向变动。',rate:'利率或比率。interest rate 指利率，exchange rate 指汇率。',
  hike:'上调。rate hike 指加息。',cut:'下调。rate cut 指降息。',basis:'基准。一个基点（basis point）等于 0.01 个百分点。',
  stock:'股票。也可指库存，需结合上下文。',share:'股份，也可指市场份额。',market:'市场，或行情。',inflation:'通货膨胀。物价总水平持续上涨。',bond:'债券。发行人按约定向持有人偿付本息。',
  fed:'美联储，美国中央银行体系。',treasury:'财政部。美国市场中 Treasuries 通常指美国国债。',futures:'期货。约定未来交易标的资产的标准化合约。',spot:'现货。按当前价格交易并按约定短期交割。',
  etf:'交易型开放式基金，可在交易所买卖。',inflow:'资金流入。net inflow 指净流入。',outflow:'资金流出。net outflow 指净流出。',
  rally:'市场反弹或一段持续上涨的行情。',volatility:'波动率，衡量收益率的波动程度。',equity:'股权，或企业资产扣除负债后的权益。',leverage:'杠杆。使用借款等方式放大风险敞口。',
  bitcoin:'比特币（BTC）',ethereum:'以太坊（Ethereum），原生代币为 ETH。',solana:'索拉纳区块链，原生代币为 SOL。',stablecoin:'稳定币，目标是跟踪某种资产的价值，也存在脱锚风险。',crypto:'加密货币或加密资产。',bitcoiners:'比特币支持者。',blockchain:'区块链，按区块顺序记录数据的分布式账本。',
  cpi:'消费者价格指数，用于衡量消费品及服务价格的变化。',ppi:'生产者价格指数。',pce:'个人消费支出。PCE price index 是个人消费支出价格指数。',gdp:'国内生产总值。',payroll:'工资单。nonfarm payrolls 指非农就业人数。'
 }
 const el=id=>document.getElementById(id)
 const words=el('words'),lookup=el('lookup'),cache=new Map()
 const text=(id,s)=>el(id).textContent=s
 function load(key){try{return new Map(JSON.parse(localStorage.getItem('market.'+key)||'[]'))}catch{return new Map()}}
 let book=load('words'),examples=load('examples'),current='',context=null,serial=0
 function count(){text('openBook',L('单词本','Vocabulary')+' · '+book.size)}
 function persist(){
  try{
   localStorage.setItem('market.words',JSON.stringify([...book]))
   localStorage.setItem('market.examples',JSON.stringify([...examples]))
   count();if(typeof Library!=='undefined')Library.badge();return true
  }catch{text('feedback',L('保存失败，请检查浏览器存储空间。','Save failed. Check browser storage.'));return false}
 }
 const say=(word,lang)=>{
  const fail=()=>text('feedback',L('此设备暂时无法发音，请检查系统英语语音包。','Speech unavailable. Check installed English voices.'))
  if(!window.speechSynthesis)return fail()
  speechSynthesis.cancel()
  const u=new SpeechSynthesisUtterance(word)
  u.lang=lang;u.rate=0.85
  const voices=speechSynthesis.getVoices()
  u.voice=voices.find(v=>v.localService&&v.lang===lang)||voices.find(v=>v.lang===lang)||null
  u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))fail()}
  text('feedback','');speechSynthesis.speak(u)
 }
 async function find(raw,example){
  const key=raw.toLowerCase().replace(/’/g,"'").replace(/'s$/,'')
  if(!/^[a-z]+(?:[-'][a-z]+)*$/.test(key))return
  const request=++serial
  current=key;context=example||examples.get(key)
  text('term',key);text('ipa','…');text('sentence',context?.text||'')
  text('special','');text('general',L('查词中…','Looking up…'));text('feedback','')
  el('meaning').value=book.get(key)||''
  el('keep').disabled=true
  el('forget').hidden=!book.has(key)
  text('keep',book.has(key)?L('更新释义','Update'):L('☆ 加入单词本','☆ Save word'))
  if(!lookup.open)lookup.showModal()
  lookup.scrollTop=0
  let entry=[],failed=false
  el('tryWord').hidden=true
  try{
   if(!cache.has(key[0])){
    const response=await fetch('lex/'+key[0]+'.json',{signal:AbortSignal.timeout(8000)})
    if(!response.ok)throw Error()
    cache.set(key[0],await response.json())
   }
   const dict=cache.get(key[0])
   if(Object.hasOwn(dict,key))entry=dict[key]
   else{
    if(!cache.has('names')){
     const names=await fetch('lex/names.json',{signal:AbortSignal.timeout(8000)})
     if(!names.ok)throw Error()
     cache.set('names',await names.json())
    }
    if(Object.hasOwn(cache.get('names'),key))entry=cache.get('names')[key]
   }
  }catch{failed=true}
  if(request!==serial)return
  const [meaning,ipa,root,baseMeaning,baseIPA]=entry
  const special=[key,root].find(k=>Object.hasOwn(finance,k))
  const contextual=MarketLanguage.sense(key,context)
  const gloss=contextual||finance[special]
  text('ipa',(ipa?'/'+ipa+'/ ':'')+(root?L('原形 ','Base ')+root+(baseIPA?' /'+baseIPA+'/':''):!ipa?L('暂无音标','No phonetics'):''))
  text('special',gloss?L('语境参考 · ','Context · ')+gloss:'')
  text('general',meaning||baseMeaning||(failed?L('词库加载失败，请重新点词。','Dictionary unavailable. Retry.'):gloss?'':L('暂无词条，可输入自己的释义。','No entry. Add your own meaning.')))
  if(!el('meaning').value)el('meaning').value=gloss||meaning||baseMeaning||''
  el('keep').disabled=false
  const tryWord=el('tryWord')
  tryWord.hidden=!!(meaning||baseMeaning||gloss)
  tryWord.textContent=L('尝试本地翻译','Try local translation')
  tryWord.disabled=false
  tryWord.onclick=async()=>{
   tryWord.disabled=true
   let model
   try{
    if(!window.Translator)throw Error()
    model=await Translator.create({sourceLanguage:'en',targetLanguage:'zh-Hans'})
    const value=(await model.translate(raw)).trim()
    if(request!==serial)return
    if(!/[一-鿿]/.test(value))throw Error()
    text('general',L('机器翻译参考 · ','Machine suggestion · ')+value)
    if(!el('meaning').value)el('meaning').value=value
    tryWord.hidden=true
   }catch{
    if(request===serial)text('feedback',L('未获得可靠译文，专名可能保留原文。','No translation available. Proper names may remain unchanged.'))
   }finally{
    model?.destroy()
    if(request===serial)tryWord.disabled=false
   }
  }
 }
 function tokens(node,s,r){
   let i=0
   for(const m of s.matchAll(/[A-Za-z]+(?:[-’'][A-Za-z]+)*/g)){

    node.append(s.slice(i,m.index))
    const b=document.createElement('button')
    b.className='term';b.textContent=m[0];b.lang='en'
    i=m.index+m[0].length
    const from=Math.max(0,m.index-140)
    const example={text:s.slice(from,i+140),start:m.index-from,end:i-from,id:r.id,source:r.source}
    b.onclick=()=>{window.Reading?.stop();find(m[0],example)}
    node.append(b)
   }
   node.append(s.slice(i))
 }
 function decorate(r){
  let found=false
  for(const [id,s] of [['headline',r.title],['bodyText',r.excerpt]]){
   if(!s)continue
   const node=el(id);node.replaceChildren()
   tokens(node,s,r)
   found=found||!!node.querySelector('.term')
  }
  el('learnHint').hidden=!found
 }
 function list(){
  const box=el('wordList'),q=el('wordSearch').value.trim().toLowerCase()
  box.replaceChildren()
  for(const [key,value] of [...book].reverse()){
   if(!(key+' '+value).toLowerCase().includes(q))continue
   const row=document.createElement('button'),gloss=document.createElement('span')
   row.textContent=key;gloss.textContent=value
   row.append(gloss);row.onclick=()=>find(key);box.append(row)
  }
  if(!box.childElementCount)box.textContent=book.size?L('没有匹配的单词','No matches'):L('打开英文新闻，点击标题或摘录中的单词即可收藏。','Open an English article and select a word to save it.')
  el('review').disabled=el('exportWords').disabled=!book.size
 }
 el('keep').onclick=()=>{
  const value=el('meaning').value.trim()
  if(!value){text('feedback',L('请先写下释义。','Enter a meaning first.'));return}
  book.set(current,value)
  if(context)examples.set(current,context)
  if(persist()){text('feedback',L('已保存到本机','Saved locally'));el('forget').hidden=false;text('keep',L('更新释义','Update'));list()}
 }
 el('forget').onclick=()=>{
  if(!confirm(L('从单词本移除 ','Remove ')+current+'?'))return
  book.delete(current);examples.delete(current);if(persist()){grade(current,false);lookup.close();list()}
 }
 el('us').onclick=()=>say(current,'en-US')
 el('uk').onclick=()=>say(current,'en-GB')
 lookup.onclose=()=>{serial++;window.speechSynthesis?.cancel()}
 let queue=[]
 function showCard(){
  if(!queue.length){
   el('finish').click()
   return
  }
  const key=queue[0]
  text('progress',L('待复习 ','Remaining ')+queue.length)
  text('question',key)
  text('sample',examples.get(key)?.text||'')
  text('answer',book.get(key))
  el('answer').hidden=el('known').hidden=el('again').hidden=true
  el('reveal').hidden=false
 }
 const intervals=[1,3,7,14,30,60]
 let plan=load('reviewPlan')
 const today=()=>Math.floor((Date.now()+28800000)/86400000)
 const due=()=>[...book.keys()].filter(k=>(plan.get(k)?.day||0)<=today())
 const scheduled=document.createElement('button'),hint=document.createElement('p')
 scheduled.id='scheduled'
 el('review').before(scheduled)
 el('localHint').after(hint)
 function status(){
  scheduled.disabled=!due().length
  scheduled.textContent=L('今日复习 ','Due today ')+due().length
  const next=Math.min(...[...book.keys()].map(k=>plan.get(k)?.day).filter(d=>d>today()))
  hint.textContent=L('北京时间 · 复习间隔 1、3、7、14、30、60 天。','UTC+8 · Review after 1, 3, 7, 14, 30 and 60 days.')+(Number.isFinite(next)?L(' 下次 ',' Next ')+new Date(next*86400000).toISOString().slice(0,10):'')
 }
 function grade(k,known){
  const old=plan.get(k)
  if(known&&old?.day>today())return
  const stage=known?Math.min((old?.stage||0)+1,intervals.length):0
  if(book.has(k))plan.set(k,{stage,day:today()+(stage?intervals[stage-1]:0)})
  else plan.delete(k)
  status()
  try{localStorage.setItem('market.reviewPlan',JSON.stringify([...plan]))}catch{hint.textContent=L('进度未保存，检查存储空间','Review progress not saved. Check storage.')}
 }
 scheduled.onclick=()=>start(due())
 el('review').onclick=()=>start([...book.keys()].reverse())
 function start(keys){
  queue=keys

  el('wordList').hidden=el('wordSearch').hidden=true
  el('wordSearch').style.display='none'
  el('card').hidden=false
  showCard()
 }
 el('reveal').onclick=()=>{
  el('answer').hidden=el('known').hidden=el('again').hidden=false
  el('reveal').hidden=true
 }
 el('known').onclick=()=>{grade(queue[0],true);queue.shift();showCard()}
 el('again').onclick=()=>{grade(queue[0],false);queue.push(queue.shift());showCard()}
 el('finish').onclick=()=>{
  el('card').hidden=true
  el('wordList').hidden=el('wordSearch').hidden=false
  el('wordSearch').style.display=''
 }
 words.onclose=()=>el('finish').click()
 el('openBook').onclick=()=>{el('wordSearch').value='';list();status();words.showModal()}
 el('wordSearch').oninput=list
 el('exportWords').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify([...book].map(([word,meaning])=>({word,meaning,example:examples.get(word)?.text||''})),null,2)],{type:'application/json'}))
  a.download='market-vocabulary.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 function english(){
  if(words.open)words.close()
  el('clear').click();el('edition').value='en';reset()
 }
 el('studyEnglish').onclick=el('readEnglish').onclick=english
 el('wordSearch').placeholder=L('搜索单词或释义','Search your vocabulary')
 for(const [id,cn,eng] of [['review','全部练习','Practice all'],['reveal','显示释义','Reveal'],['known','记住了','Got it'],['again','稍后再练','Again'],['finish','返回单词本','Back to list'],['studyEnglish','读英文','Read English'],['readEnglish','去读英文','Read English'],['learnHint','点击英文单词查释义、听发音','Select a word for meaning and audio'],['bookTitle','我的单词本','My vocabulary'],['exportWords','导出','Export'],['localHint','仅保存在此浏览器，清除网站数据前请导出。','Saved in this browser only. Export before clearing site data.'],['us','▶ 美音','▶ US'],['uk','▶ 英音','▶ UK'],['forget','移除','Remove'],['noteLabel','我的释义','My meaning'],['dismiss','关闭','Close'],['doneWords','关闭','Close']])text(id,L(cn,eng))
 count()
 window.addEventListener('vocabmerged',()=>{book=load('words');examples=load('examples');plan=load('reviewPlan');count()})
 return {decorate,tokens}
})()
