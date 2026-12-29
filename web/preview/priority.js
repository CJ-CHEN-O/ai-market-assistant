// Deterministic headline rules. No network requests or model inference.
const Priority=(()=>{
 const assets={
  BTC:/比特币|\b(?:bitcoin|btc)\b/i,ETH:/以太坊|以太币|\b(?:ethereum|eth|ether)\b/i,
  SOL:/索拉纳|\b(?:solana|sol)\b/i,NVDA:/英伟达|\b(?:nvidia|nvda)\b/i,
  CRCL:/\b(?:circle|crcl)\b/i,USDT:/泰达币|\b(?:usdt|tether)\b/i,USDC:/\busdc\b/i,
  GOLD:/黄金|金价|\b(?:gold|xau)\b/i,OIL:/原油|油价|\b(?:crude|brent|wti)\b/i,
  DXY:/美元指数|\b(?:dollar index|dxy)\b/i,
  SPX:/标普\s*500|S&P\s*500/i,IXIC:/纳斯达克|纳指|\bnasdaq\b/i
 }
 const official=new Set(['Federal Reserve','Fed Speeches','SEC','BLS','BEA','ECB'])
 const press=new Set(['Reuters','Bloomberg','BBC Business','CNBC','MarketWatch','财联社'])
 const macro=/央行|美联储|非农|利率决议|美国失业率|消费者价格指数|生产者价格指数|国债收益率|\b(fomc|fed|federal reserve|central bank|payrolls|cpi|ppi|pce|gdp|treasury yields?)\b/i
 const policy=/监管|禁令|关税|制裁|稳定币|现货ETF|美国证券交易委员会|\b(sec|cftc|regulat\w+|tariffs?|sanctions?|stablecoins?|etfs?)\b/i
 const security=/遭.{0,3}攻击|黑客|安全事件|遭盗|被盗|宕机|停摆|脱锚|\b(hack\w*|exploit\w*|outage|breach|depeg\w*)\b/i
 const change=/宣布|批准|发布|公布|正式|加息|降息|维持利率|启动|通过|暂停|恢复|完成|生效|签署|修复|净流[入出]|被盗|遭攻击|转走|损失|\b(approves?|approved|releases?|released|announces?|announced|launches|suspends?|halts?|cuts?|raises?|hikes?|inflows?|outflows?|exploited|hacked|imposes?|files|filed|confirms?)\b/i
 const uncertain=/或将|传言|传闻|据传|网传|考虑|可能|预计|有望|计划|预测|[？?]|\b(might|could|may|reportedly|rumou?rs?|expects?|plans?|predicts?|forecasts?)\b/i
 const noise=/喊单|暴富|百倍币|稳赚|空投教程|价格预测|推广链接|\b(price prediction|sponsored|presale|advertorial|buy now|to the moon)\b/i
 const emergency=/紧急降息|紧急加息|意外加息|意外降息|全国性停市|系统性银行危机|emergency rate (cut|hike)|surprise rate (cut|hike)/i
 function rate(r,now){
  const h=r.title, symbols=Object.keys(assets).filter(k=>assets[k].test(h))
  const age=Math.max(0,now-r.published)/3600,gov=official.has(r.source)
  const broad=macro.test(h)||gov,focus=policy.test(h)||security.test(h)
  const action=change.test(h)||/emergency rate (cut|hike)|surprise rate (cut|hike)/i.test(h)||gov&&/statement|employment situation|consumer price index/i.test(h)
  const doubt=uncertain.test(h),spam=noise.test(h)
  const points=[broad?30:focus?24:symbols.length?17:12,
    broad||symbols.length?25:focus?21:r.topic==='crypto'?14:9,
    gov?20:press.has(r.source)?17:13, action&&!doubt?15:0, age<6?10:age<24?8:age<168?4:0]
  const score=points.reduce((a,b)=>a+b,0)
  const level=spam||(!focus&&!broad&&!symbols.length&&!action&&/family member|social security|retirement advice|personal loan|每日星座|家庭理财|一周热榜/i.test(h))?'C':
    !doubt&&action&&score>=90&&emergency.test(h)&&(gov||press.has(r.source))?'S':
    !doubt&&action&&score>=75?'A':'B'
  return {symbols,points,level,doubt,spam}
 }
 function signature(title){
  return title.normalize('NFKC').toLowerCase().replace(/^\d\d:\d\d:\d\d/,'').replace(/[^\p{L}\p{N}.%+\-]/gu,'')
 }
 function fingerprint(h){
  // Match reports on the same named security incident only when loss amounts agree.
  const names=h.replace(/^[a-z0-9 ]{2,24}[:：]/i,'').match(/[a-z][a-z0-9]{2,}/ig)||[]
  const project=names.filter(x=>!/^(usd|eth|btc|usdt|usdc|web3|defi|alert)$/i.test(x))
  const loss=h.match(/(\d+(?:\.\d+)?)\s*(万|亿)美元/)
  if(project.length===1&&loss&&security.test(h)&&/损失|转走|被盗/.test(h)&&!uncertain.test(h)&&!/否认|辟谣|恢复|修复|追回|赔偿|澄清|不实|未遭|没有|并未/.test(h))
    return 'loss:'+project[0].toLowerCase()+loss[0].replace(/\s/g,'')
  return signature(h)
 }
 function group(rows,now){
  const out=[],groups=new Map(),byId=new Map()
  for(const r of rows){
   const key=fingerprint(r.title),rank=rate(r,now)
   let g=groups.get(key)
   if(!g||Math.abs(g.row.published-r.published)>43200||key.length<10){
    g={row:r,rank,items:[]};out.push(g);groups.set(key,g)
   }
   g.items.push(r);byId.set(r.id,g)
  }
  return {out,byId}
 }
 return {rate,group,assets:Object.keys(assets)}
})()
