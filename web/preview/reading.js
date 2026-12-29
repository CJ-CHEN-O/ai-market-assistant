'use strict'
window.Reading=(()=>{
 const get=id=>document.getElementById(id)
 const label=(id,zh,english)=>get(id).textContent=L(zh,english)
 const synth=window.speechSynthesis
 let current,parts=[],playing=false,paused=false,position=0,speechVersion=0,version=0,controller,engine
 const rate=get('voiceRate'),accent=get('voiceAccent')
 for(const x of [0.65,0.8,0.9,1,1.15,1.3,1.5])rate.add(new Option(x+'×',x))
 rate.value=localStorage.getItem('reader.speed')||'1'
 accent.add(new Option(L('美音','US'),'en-US'));accent.add(new Option(L('英音','UK'),'en-GB'))
 accent.value=localStorage.getItem('reader.accent')||'en-US'
 for(const row of [
  ['stopVoice','停止','Stop'],['insertLabel','粘贴英文全文','Paste full article'],
  ['applyFull','开始阅读','Read text'],['restore','恢复新闻摘录','Restore excerpt'],
  ['inputHelp','粘贴你有权使用的英文正文（不含标题）。关闭详情后清除，收藏单词时仅保存例句。','Paste permitted English text without the headline. Cleared on close. Saved words retain example sentences.'],
  ['modelHelp','本机英译中 · 首次使用可能需下载语言包，译文仅供参考。','On-device English to Chinese. A language pack may be required. Check translations against the original.']
 ])label(...row)
 function sentences(text){
  if(Intl.Segmenter)return Array.from(new Intl.Segmenter('en',{granularity:'sentence'}).segment(text),x=>x.segment.trim()).filter(Boolean)
  return text.split(/(?<=[.!?])\s+/).filter(Boolean)
 }
 function chunks(text,max){
  const out=[]
  for(let s of sentences(text)){
   while(s.length>max){
    const cut=s.lastIndexOf(' ',max)
    const end=cut>max/3?cut:max
    out.push(s.slice(0,end));s=s.slice(end).trimStart()
   }
   if(s)out.push(s)
  }
  return out
 }
 let marked=[]
 function highlight(words=[]){
  if(words.length===1&&marked.length===1&&marked[0]===words[0])return
  for(const el of marked)el.classList.remove('voiceWord','voicePhrase')
  marked=words
  for(const el of words)el.classList.add(words.length===1?'voiceWord':'voicePhrase')
  if(!words.length)return
  const reader=get('reader'),box=reader.getBoundingClientRect(),rect=words[0].getBoundingClientRect()
  if(rect.top<box.top+32||rect.bottom>box.bottom-48)
   reader.scrollTop+=rect.top-box.top-box.height*.4
 }
 function indexSpeech(node,value){
  // Retain dictionary buttons. Wrap numbers and plain text if the dictionary failed.
  for(const child of [...node.childNodes]){
   if(child.nodeType!==Node.TEXT_NODE)continue
   const text=child.data,frag=document.createDocumentFragment()
   let cursor=0
   for(const m of text.matchAll(/[A-Za-z]+(?:[-’'][A-Za-z]+)*|[$€£¥]?\d+(?:[.,]\d+)*%?/g)){
    const span=document.createElement('span')
    span.textContent=m[0]
    frag.append(text.slice(cursor,m.index),span)
    cursor=m.index+m[0].length
   }
   if(cursor){frag.append(text.slice(cursor));child.replaceWith(frag)}
  }
  const words=[]
  let offset=0
  for(const el of node.childNodes){
   const end=offset+el.textContent.length
   if(el.nodeType===Node.ELEMENT_NODE)words.push({el,start:offset,end})
   offset=end
  }
  let cursor=0,i=0
  for(const text of chunks(value,155)){
   const start=value.indexOf(text,cursor)
   cursor=start+text.length
   const tokens=[]
   while(i<words.length&&words[i].start<cursor){
    tokens.push(words[i])
    if(words[i].end>cursor)break
    i++
   }
   parts.push({text,start,tokens})
  }
 }
 function controls(){
  if(!playing)label('readVoice','▶ 全文朗读','▶ Read aloud')
  else if(paused)label('readVoice','▶ 继续','▶ Resume')
  else label('readVoice','Ⅱ 暂停','Ⅱ Pause')
  get('stopVoice').disabled=!playing
 }
 function stop(){
  speechVersion++
  highlight()
  if(playing){synth.cancel();if(synth.paused)synth.resume()}
  playing=paused=false
  get('voiceStatus').textContent=''
  controls()
 }
 function speak(){
  if(position>=parts.length){stop();label('voiceStatus','朗读完毕','Finished');return}
  const token=++speechVersion
  const {text,start,tokens}=parts[position]
  const utter=new SpeechSynthesisUtterance(text)
  let precise=false
  utter.onstart=()=>{
   if(token===speechVersion&&!precise)highlight(tokens.map(w=>w.el))
  }
  utter.onboundary=e=>{
   if(token!==speechVersion||paused||e.name==='sentence'||!Number.isInteger(e.charIndex))return
   const offset=start+e.charIndex
   const word=tokens.find(w=>w.end>offset)
   if(word){precise=true;highlight([word.el])}
  }
  utter.lang=accent.value;utter.rate=Number(rate.value)
  const voices=synth.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith('en'))
  utter.voice=voices.find(v=>v.lang===accent.value)||voices[0]||null
  if(!utter.voice){
   stop();label('voiceStatus','请安装本地英语语音包。','Install a local English voice.');return
  }
  get('voiceStatus').textContent=(position+1)+' / '+parts.length
  utter.onend=()=>{if(token===speechVersion){position++;if(!paused)speak()}}
  utter.onerror=()=>{if(token===speechVersion){stop();label('voiceStatus','朗读不可用，请检查设备英语语音包。','Check the English voice on this device.')}}
  synth.speak(utter)
 }
 get('readVoice').onclick=()=>{
  if(!synth||!window.SpeechSynthesisUtterance){label('voiceStatus','当前浏览器不支持朗读。','Speech unavailable.');return}
  if(!playing){position=0;playing=true;paused=false;synth.cancel();synth.resume();speak()}
  else if(paused){paused=false;synth.resume();if(!synth.speaking&&!synth.pending)speak()}
  else{paused=true;synth.pause()}
  controls()
 }
 get('stopVoice').onclick=stop
 rate.onchange=accent.onchange=()=>{
  localStorage.setItem('reader.speed',rate.value);localStorage.setItem('reader.accent',accent.value)
  if(playing){speechVersion++;synth.cancel();synth.resume();paused=false;speak();controls()}
 }
 function cancelTranslation(){
  version++;controller?.abort();engine?.destroy();engine=null
  get('translationStatus').textContent=''
  get('translateAll').disabled=false
  label('translateAll','全文翻译','Translate to Chinese')
 }
 function translations(){return [...get('reader').querySelectorAll('.parallel')]}
 get('translateAll').onclick=async()=>{
  const fields=translations()
  if(fields.every(f=>f.textContent)){
   const hide=!fields[0].hidden
   fields.forEach(f=>f.hidden=hide)
   if(hide)label('translateAll','显示译文','Show Chinese')
   else label('translateAll','隐藏译文','Hide Chinese')
   return
  }
  const token=++version
  controller=new AbortController()
  const signal=controller.signal
  const button=get('translateAll')
  button.disabled=true
  const unavailable=()=>label('translationStatus','当前设备不支持本地英译中。请使用支持 Translator 的桌面版 Chrome，并确认语言包可用。未调用在线翻译。','On-device translation unavailable. Use desktop Chrome with Translator and the English–Chinese pack. No online translation used.')
  try{
   for(const field of fields){
    const exact=MarketLanguage.precise(field.previousElementSibling.textContent)
    if(exact){field.textContent=exact;field.hidden=false}
   }
   if(fields.every(f=>f.textContent)){
    label('translateAll','隐藏译文','Hide Chinese')
    label('translationStatus','已按财经语境翻译，专有名称保留原文。','Finance terminology applied. Names preserved.')
    return
   }
   if(!window.Translator)return unavailable()
   const pair={sourceLanguage:'en',targetLanguage:'zh-Hans'}
   let state=await Translator.availability(pair)
   if(state==='unavailable'){
    pair.targetLanguage='zh'
    state=await Translator.availability(pair)
   }
   if(token!==version)return
   if(state==='unavailable')return unavailable()
   label('translationStatus','正在准备本地语言包…','Preparing language pack…')
   const model=await Translator.create({...pair,signal,monitor(m){
    m.addEventListener('downloadprogress',e=>{if(token===version)get('translationStatus').textContent=L('下载语言包 ','Downloading ')+Math.round(e.loaded*100)+'%'})
   }})
   if(token!==version){model.destroy();return}
   engine=model
   for(const [i,field] of fields.entries()){
    if(field.textContent)continue
    get('translationStatus').textContent=L('正在翻译 ','Translating ')+(i+1)+' / '+fields.length
    const converted=[]
    for(const piece of chunks(field.previousElementSibling.textContent,800)){
     const result=MarketLanguage.precise(piece)||MarketLanguage.finish(piece,await model.translate(MarketLanguage.prepare(piece),{signal}))
     if(token!==version)return
     if(!result.trim())throw Error('Empty')
     converted.push(result)
    }
    field.textContent=converted.join('');field.hidden=false
   }
   if(fields.some(f=>/[a-z]{3,} [a-z]{3,} [a-z]{3,}/i.test(f.textContent)||!/[一-鿿]/.test(f.textContent)))
    label('translationStatus','部分内容可能未译，可点击原文单词查义。','Some terms may be untranslated. Select a word to check it.')
   else get('translationStatus').textContent=''
   label('translateAll','隐藏译文','Hide Chinese')
  }catch(e){
   if(token===version){
    label('translationStatus','本地翻译未完成。请检查浏览器语言包、网络或可用空间后重试。','Local translation incomplete. Check the language pack, connection or disk space, then retry.')
    label('translateAll','重试翻译','Retry')
   }
  }finally{
   if(token===version){engine?.destroy();engine=null;button.disabled=false}
  }
 }
 function paint(r,pasted=false){
  stop();cancelTranslation()
  const enabled=editionOf(r)==='en'
  get('readingTools').hidden=!enabled
  get('reader').querySelectorAll('.parallel').forEach(x=>x.remove())
  if(!enabled){if(typeof Study!=='undefined')Study.decorate(r);return}
  if(pasted)label('label','个人粘贴的英文正文','Your pasted text')
  else if(r.excerpt)label('label','来源摘录 · RSS','RSS excerpt')
  else label('label','仅标题','Headline only')
  const paragraphs=(r.excerpt||'').split(/\r?\n+/).map(t=>t.trim()).filter(Boolean)
  parts=[]
  get('scope').textContent=pasted?L('朗读和翻译范围：标题与粘贴正文','Headline and pasted article'):r.excerpt?L('当前范围：标题与站内摘录','Headline and excerpt only'):L('当前范围：仅标题','Headline only')
  function pair(node,value){
   node.lang='en';node.replaceChildren()
   if(typeof Study==='undefined')node.textContent=value
   else Study.tokens(node,value,r)
   indexSpeech(node,value)
   const zh=document.createElement('span');zh.className='parallel';zh.hidden=true;zh.lang='zh-CN';node.after(zh)
  }
  pair(get('headline'),r.title)
  if(paragraphs.length){
   const box=get('bodyText');box.replaceChildren()
   for(const para of paragraphs){
    const node=document.createElement('span');node.className='para';box.append(node);pair(node,para)
   }
  }else get('bodyText').textContent=L('该来源仅收录标题。可粘贴英文正文继续阅读。','Headline only. Paste an article to read more.')
  get('learnHint').hidden=false
 }
 function open(r){
  label('inputHelp','粘贴你有权使用的英文正文（不含标题）。关闭详情后清除，收藏单词时仅保存附近原文。','Paste English text without the headline. Cleared on close. Saved words retain nearby text.')
  current=r
  get('insert').open=false;get('customText').value=''
  paint(r)
 }
 get('applyFull').onclick=()=>{
  const s=get('customText').value.trim()
  if(!/[a-z]{2}/i.test(s)||s.length>50000){label('inputHelp','请输入英文正文，最多 50,000 字符。','Enter English text up to 50,000 characters.');return}
  get('insert').open=false
  paint({...current,excerpt:s},true)
 }
 get('restore').onclick=()=>open(current)
 get('reader').addEventListener('close',()=>{
  stop();cancelTranslation();get('customText').value='';get('bodyText').replaceChildren();translations().forEach(node=>node.remove());parts=[];current=null
 })
 window.addEventListener('pagehide',stop)
 return {open,stop}
})()
