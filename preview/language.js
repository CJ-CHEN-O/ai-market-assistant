'use strict'
const MarketLanguage=(()=>{
 const terms={
  coinbase:'Coinbase（美国加密货币交易平台，专名保留英文）',binance:'币安，加密货币交易平台。',okx:'欧易，加密货币交易平台。',bybit:'Bybit，加密货币交易平台。',
  sec:'美国证券交易委员会（SEC）',cftc:'美国商品期货交易委员会（CFTC）',ecb:'欧洲中央银行',fomc:'美国联邦公开市场委员会，负责制定货币政策。',
  eth:'以太币，Ethereum 网络的原生代币。',btc:'比特币的交易代码。',sol:'Solana 网络的原生代币。',usdt:'泰达币，目标是锚定美元的稳定币。',usdc:'由 Circle 发行的美元稳定币。',rwa:'现实世界资产，如债券、房地产等。',dex:'去中心化交易所。',defi:'去中心化金融。',stablecoins:'稳定币。',tokenized:'代币化的，指用链上代币表示资产或权益。',airdrop:'空投，项目方向用户分发代币。',staking:'质押，通常指锁定代币以参与网络验证并可能获得奖励。',memecoin:'模因币，主要由社区文化和市场情绪驱动的代币。',
  nvidia:'英伟达，股票代码 NVDA。',tesla:'特斯拉，股票代码 TSLA。',openai:'OpenAI，人工智能公司。',spacex:'SpaceX，美国太空探索技术公司。',nasdaq:'纳斯达克，可能指交易所或相关指数。',
  christmas:'圣诞节，12 月 25 日。',etfs:'交易型开放式基金（ETF）的复数形式。',yoy:'同比，与上年同期相比。',mom:'环比，与上个月相比。',bps:'基点。100 个基点等于 1 个百分点。'
 }
 const phrases=[
  ['deposit processing bug','充值处理漏洞'],['deposit processing','充值处理'],['user funds','用户资金'],['customer funds','客户资金'],['customer accounts','客户账户'],['corporate cash','公司自有现金'],['gain access to','获得对……的访问权限'],['did not gain access to','未能访问……'],['security breach','安全事件，系统防护被突破'],['smart contract','智能合约'],['data breach','数据泄露'],['private key','私钥'],['digital assets','数字资产'],['trading volume','交易量'],['market cap','市值'],['market capitalization','市值'],['interest rates','利率'],['interest rate','利率'],['rate cuts','降息'],['rate cut','降息'],['rate hike','加息'],['basis points','基点'],['treasury yields','美国国债收益率'],['short selling','卖空'],['open interest','未平仓合约量'],['net inflows','资金净流入'],['net outflows','资金净流出'],['spot bitcoin etf','比特币现货 ETF'],['federal reserve','美联储'],['nonfarm payrolls','非农就业人数'],['year-over-year','同比'],['month-over-month','环比'],['all-time high','历史新高'],['earnings per share','每股收益']
 ].sort((a,b)=>b[0].length-a[0].length)
 function sense(word,example){
  const s=example?.text||''
  const security=/\b(hack\w*|exploit\w*|breach|bug|attackers?|vulnerabilit\w*|theft|security|stolen)\b/i.test(s)
  const hint=security?({
   exploit:/\b(to|can|could|may|will) exploit\b/i.test(s)?'利用（漏洞），此处作动词。':'漏洞利用或攻击事件。作名词时指利用漏洞的手段或事件。',
   exploited:'利用了漏洞；也可表示遭到攻击。',bug:'程序缺陷、漏洞。',attackers:'攻击者。',theft:'盗窃，失窃。',funds:'资金、款项。此处不指投资基金。',safe:'安全的，未受损的。',deposit:'充值、存入资金。',accounts:'账户。'
  })[word]:''
  let note=(typeof hint==='string'?hint:'')|| (Object.hasOwn(terms,word)?terms[word]:'')
  for(const [p,cn] of phrases){
   const re=new RegExp('\\b'+p+'\\b','ig')
   for(const match of s.matchAll(re)){
    if(match.index<=example.start&&match.index+p.length>=example.end)return [note,p+' · '+cn].filter(Boolean).join('  ｜  ')
   }
  }
  return note
 }
 // Translate tightly constrained headline clauses only. Any unmatched clause
 // makes the entire sentence fall back to the device translator.
 function precise(text){
  const s=text.trim().replace(/[.。]$/,'')
  const match=s.match(/^([A-Z][\w.-]*(?: [A-Z][\w.-]*){0,2}) (confirms?|confirmed|says?|said|reports?|reported) (.+)$/)
  if(!match)return ''
  const [,company,verb,body]=match
  const incident=body.match(/^(?:an? )?(exploit|security breach|data breach|hack)( on Christmas(?: Day)?| on Christmas Eve)?(?:, (?:says|said) (user|customer|client) (funds|assets) (?:are |remain |were )?safe)?$/i)
  if(incident){
   const kind={'exploit':'漏洞遭利用','security breach':'安全防护遭突破','data breach':'发生数据泄露','hack':'遭到黑客攻击'}[incident[1].toLowerCase()]
   const when=incident[2]?(/Eve$/i.test(incident[2])?'平安夜':'圣诞节当天'):''
   return company+(/confirm/.test(verb)?' 确认，':' 表示，')+when+(kind==='漏洞遭利用'?'有漏洞遭利用':kind)+(incident[3]?'，并称'+(/^user/i.test(incident[3])?'用户':'客户')+(/^fund/i.test(incident[4])?'资金':'资产')+'安全':'')+'。'
  }
  const clauses=body.split(/,? but (?:said |says )?/i)
  const rendered=clauses.map(c=>{
   const loss=c.match(/^(?:a |the )?(deposit processing|withdrawal processing|payment processing|smart contract) (?:bug|vulnerability) (?:led to|resulted in) the theft of (corporate cash|company funds|customer funds|user funds)$/i)
   if(loss)return {'deposit processing':'充值处理','withdrawal processing':'提现处理','payment processing':'支付处理','smart contract':'智能合约'}[loss[1].toLowerCase()]+'环节的漏洞导致'+{'corporate cash':'公司自有现金','company funds':'公司资金','customer funds':'客户资金','user funds':'用户资金'}[loss[2].toLowerCase()]+'被盗'
   if(/^(?:the )?attackers did not gain access to (?:its|the company's) systems or customer accounts$/i.test(c))return '攻击者未能访问公司系统或客户账户'
   return ''
  })
  if(!rendered.every(Boolean))return ''
  return company+(/confirm/.test(verb)?' 确认，':' 表示，')+rendered.join('，但')+'。'
 }
 function prepare(s){
  // Expand headline shorthand without changing attribution, tense or direction.
  return s.replace(/\b(confirms?|confirmed|reports?|reported) (?:an )?exploit(?= on |,|[.!]|$)/ig,'$1 a security vulnerability was exploited')
    .replace(/\b(\d+(?:\.\d+)?) bps\b/ig,'$1 basis points')
    .replace(/\bYoY\b/g,'year over year').replace(/\bMoM\b/g,'month over month')
    .replace(/\bFed rate cuts?\b/g,m=>m.endsWith('s')?'Federal Reserve interest rate cuts':'Federal Reserve interest rate cut')
    .replace(/\bFed rate hikes?\b/g,m=>m.endsWith('s')?'Federal Reserve interest rate hikes':'Federal Reserve interest rate hike')
    .replace(/\bthe Fed\b/g,'the Federal Reserve')
    .replace(/\buser funds safe\b/ig,'user funds are safe').replace(/\bdeposit processing bug\b/ig,'software flaw in deposit processing')
 }
 function finish(src,result){
  let zh=result
  for(const [phrase,cn] of phrases)if(src.toLowerCase().includes(phrase))zh=zh.replace(new RegExp('\\b'+phrase+'\\b','ig'),cn)
  if(/\bdeposit processing\b/i.test(src)&&/coinbase|crypto|binance|token/i.test(src))zh=zh.replace(/存款处理/g,'充值处理')
  if(/\bbasis points?\b|\bbps\b/i.test(src))zh=zh.replace(/(\d)\s*(?:个)?(?:基础点|基本点|basis points?|bps)/gi,'$1 个基点')
  if(/\brate (cuts?|hikes?)\b/i.test(src))zh=zh.replace(/利率削减/g,'降息').replace(/利率远足/g,'加息')
  return zh.replace(/([A-Za-z])([一-鿿])/g,'$1 $2').trim()
 }
 return {sense,precise,prepare,finish}
})()
