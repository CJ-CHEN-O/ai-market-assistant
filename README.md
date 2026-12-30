# AI Market Assistant | AI 金融资讯助手

一个面向个人使用的开源金融资讯与学习助手，重点是稳定、低成本、数据可追溯和英语金融阅读。项目当前处于基础整合阶段，不把路线图中的计划功能当作已上线能力。

> 截至 2026-12-30 远端验证：Phase 2 已验收并通过草稿 PR #2 的只读 CI；`main` 已从 `f29ecfa` 非强制快进到 `85e7f02`，随后只读 CI 在远端 main 再次通过。公开发布仍是 `gh-pages:5c39504` 的 legacy Pages，未启用新发布模板、未部署或改变页面功能。

> Phase 3 当前仅批准了调度诊断和 Cloudflare 外部调度器开发。`scheduler/` 已在独立本地分支实现并通过模拟测试，等待验收；尚未部署 Worker、设置远程 Secret 或启用任何 Cron。

## 当前公开入口

| 入口 | 当前内容与边界 |
|---|---|
| `/` 默认首页 | 「市场晨读」静态双语快照，页面数据生成于 2026-12-24；适合展示和阅读，不是实时行情 |
| `/preview/` | 动态市场助手：A 股、美股、加密、外汇、走势图、快讯、自选、交易时段、货币换算 |
| `/preview/news.html` | 新闻中心：来源与主题筛选、收藏、规则评级、早晚模板简报、人物言论、英语阅读、单词复习、研究笔记 |
| `/preview/calendar.html` | 美国宏观财经日历、实际发布值、倒计时和 `.ics` 导出 |

线上地址和部署分支保持不变。页面若标为“缓存可能过期”“部分日程使用缓存”或“延迟”，应把它当作真实状态，而不是把旧值当成实时数据。已知采集和调度问题见 [HANDOVER.md](HANDOVER.md)。

## 已有能力

- **新闻采集**：23 个公开 RSS/Google News 来源，中文与英文筛选，本地 SQLite 归档或公开 30 天 JSON，短摘录清洗。
- **市场数据**：A 股、美股指数、BTC/ETH/SOL、主要外汇和 6 个周期 K 线；加密现价可直连 Coinbase/Kraken/Gemini 公共接口。
- **宏观追踪**：美元指数、美债 10 年收益率、布油序列，以及 BLS、BEA、美联储日历和部分官方实际发布值。
- **每日简报**：按规则从新闻、行情、宏观、ETF 和日历生成的 07:00/21:00 模板简报；当前线上不是生成式 AI 简报。
- **英语学习**：金融词典、点击查词、语境释义、朗读、单词本、间隔复习、研究笔记及本地备份。翻译依赖浏览器可选能力，不可用时降级。
- **旧 AI 原型**：根 Python 脚本和桌面 V2 能调用 DeepSeek，但属于未验收历史原型，不在自动发布链路，也没有合并到主线。

尚未形成生产能力的功能包括生成式 AI 新闻分析流水线、个性化推荐、主动推送、用户账户与云同步、社区、移动客户端和商业化。

## 仓库结构

```text
web/                    从 gh-pages:5c39504 原样迁入的 52 个网页文件
deployment/             SHA-256 基线、构建/发布手册、未启用的发布模板
scripts/web/            本地校验、确定性构建、静态预览服务器
.github/workflows/      现有行情/新闻采集，以及只验证不部署的 web-validate
market-feed/            Node.js 行情采集
news/                   Python 标准库新闻采集与本地读者
economics/              官方日历和发布值
scheduler/              Cloudflare Worker 外部调度器源码、低频测试配置与模拟测试（未部署）
HANDOVER.md             架构、数据、备份、迁移和回滚事实
AGENTS.md               后续开发者/AI 的统一规则
```

`market-data` 与 `news-data` 仍是独立机器输出分支。线上数据与网页源码分开，不把数据分支历史合入 `main`。

## 本地运行与验证

不需要安装第三方 npm 包。使用 Node.js、Python 标准库和本地 Git。

```text
node scripts/web/verify.mjs
node scripts/web/build.mjs
node scripts/web/verify.mjs --artifact dist/web-site
node scripts/web/serve.mjs --port 4173
```

本地预览入口为 `http://127.0.0.1:4173/`、`/preview/`、`/preview/news.html` 和 `/preview/calendar.html`。服务器只监听回环地址，只提供构建产物；新闻本地预览数据虚拟映射到本机 Git 中的公开 `origin/news-data:news.json`，不会把公开大文件或个人缓存写入仓库。详见 [deployment/README.md](deployment/README.md)。

已有后台测试：

```text
python3 -m unittest discover -s news
python3 -m unittest discover -s economics
```

`.github/workflows/web-validate.yml` 只做拉取请求/手动验证，没有部署步骤。`deployment/pages-release.workflow.yml.example` 是未启用模板，移到 `.github/workflows/` 前不会运行。

本地个人新闻中心可使用 `python3 news/update.py --watch` 和另一个终端里的 `python3 news/serve.py`，默认只监听 `127.0.0.1:8765`。本地数据库、阅读记录和缓存不提交。

## 版本命名与路线

- 旧页面出现的 “V1.3” 是历史根原型标识，桌面 “V2.0” 是未验收实验原型，不再代表正式产品版本。
- 当前真实生产参考是 `gh-pages:5c39504`，Phase 2 收尾源码已在本地 `main`，`refactor/unify-source` 保留在收尾代码提交供追溯；生产与本地源码分开记录。
- Phase 2 已通过验收、完成本地快进并同步到 GitHub；远端 main 的验收代码为 `85e7f02`，后续仅同步了验证记录文档。推送使用普通非强制快进，保护标签没有推送。
- 后续经批准的生产网页发布使用 `release/web-YYYY.MM.DD.N` 标签，例如 `release/web-2026.12.29.1`。开发阶段使用 Phase 1、Phase 2 等名称，见 [ROADMAP.md](ROADMAP.md)。

## 安全与免责声明

密钥只通过环境变量或受保护秘密配置提供，典型变量名为 `DEEPSEEK_API_KEY`。备份、个人单词本、研究笔记、SQLite 和导出文件不得进入公开仓库。项目仅供学习和信息参考，不构成投资建议。

MIT License，详见 [LICENSE](LICENSE)。
