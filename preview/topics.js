function matchesTopic(row, topic) {
  if (topic === 'forex') {
    return /汇率|外汇|人民币|日元|英镑|欧元|美元指数|美联储|央行|利率|降息|加息|\b(forex|fx|currency|currencies|dollar|dxy|yuan|yen|sterling|euro|central bank|fed|interest rates?)\b/i.test(row.title)
  }
  return topic === 'all' || row.topic === topic
}
