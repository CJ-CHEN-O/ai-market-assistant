# 个人新闻中心

Python 3.11+，只需要标准库。项目根目录运行：

1. `python3 news/update.py --watch` 首轮采集后每 600 秒再检查，限流时延后。单次采集省略 --watch。
2. 另开终端运行 `python3 news/serve.py`，浏览器打开 http://127.0.0.1:8765/ 。返回行情链接指向在线版。
3. Ctrl+C 停止。关机不影响 GitHub 的独立任务。测试用 `python3 -m unittest discover -s news`。

news/data/ 内含本地 SQLite、每日至多覆盖一次的备份和阅读索引，不提交。已读及收藏保存在当前浏览器，清除站点数据会删除。修改 sources.json 增加 HTTPS RSS 2.0 地址和主题 macro/crypto/policy/stocks/world，遵守来源许可和频率要求。分类目前按来源设置。

线上任务仅将标题、链接、时间、来源及运行状态导出至 news-data 分支，列表按 30 天滚动，Git 历史仍可能保留旧版本。线上阅读器需同步 news.html 到 gh-pages 的 preview/news.html。不要向公开分支提交本地数据库或个人记录。

支持使用 Google 新闻 RSS 的单站点 site: 查询，逐条校验 source 域名，保留 Google 新闻转跳链接。来源状态显示采集成功时间和最新稿件时间，两者可能相差多日。新闻中心可按标题文字筛选中文和英文。财经网站直达目录仅用于打开官网，不代表均已接入采集。离线缓存最多保留最新 1200 条。

点击新闻标题在站内打开详情，选择「有摘要」只看含 RSS 短摘录的条目。摘录按原语言展示，可能截断。外部原文按钮单独打开来源。
