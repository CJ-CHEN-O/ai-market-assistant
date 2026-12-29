function matchesTopic(row, topic) {
  if (topic === 'stocks' && /美股|纳斯达克|纳指|道琼斯|道指|标普\s*500|英伟达|特斯拉|美股期指|纽交所/.test(row.title)) return true
  if (topic === 'china' && /A股|上证指数|深证成指|创业板指|沪深300|沪指|沪深两市|\b(A-shares?|Shanghai Composite|Shenzhen Component)\b/i.test(row.title)) return true
  if (topic === 'forex') {
    return /汇率|外汇|人民币|日元|英镑|欧元|美元指数|美联储|央行|利率|降息|加息|\b(forex|fx|currency|currencies|dollar|dxy|yuan|yen|sterling|euro|central bank|fed|interest rates?)\b/i.test(row.title)
  }
  return topic === 'all' || row.topic === topic
}

function editionOf(row) {
  return /[一-鿿]/.test(row.title) ? 'zh' : 'en'
}

function publisher(name, english) {
  const names = english ? {
    '链捕手':'ChainCatcher','吴说区块链':'Wu Blockchain','律动 BlockBeats':'BlockBeats',
    '华尔街见闻':'Wallstreetcn','金十数据':'Jin10','财联社':'Cailian Press','金色财经':'Jinse'
  } : {
    'Federal Reserve':'美联储','Fed Speeches':'美联储讲话','BLS':'美国劳工统计局',
    'BEA':'美国经济分析局','SEC':'美国证券交易委员会','ECB':'欧洲央行',
    'Reuters':'路透社','Bloomberg':'彭博社','Yahoo Finance':'雅虎财经',
    'BBC Business':'英国广播公司财经频道','MarketWatch':'市场观察','律动 BlockBeats':'律动'
  }
  return Object.hasOwn(names,name) ? names[name] : name
}
