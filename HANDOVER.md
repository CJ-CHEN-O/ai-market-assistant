# AI Market Assistant 项目交接文档

> 基线：2026-12-30 Phase 2 收尾、本地快进合并完成，等待远端推送授权。本文区分公开生产、本地已合并成果、已测试行为和仍未解决的问题。实时数据状态必须先看分支最新提交及 JSON 内部时间。

## 1. 项目定位与原则

AI Market Assistant 是个人使用的金融资讯、行情、宏观日历和英语学习助手。当前优先保证数据可信、稳定、低成本、可回退；新增 AI、用户系统、社区、移动端和商业化必须另行确认。

- 个人使用的核心目标是可靠，不以页面已经画出代替数据真实、新鲜和可恢复。
- 只使用公开、免费或明确获准的接口，不擅自接入付费服务或模型。
- 密钥、个人缓存、学习记录、本地数据库和外部备份不进入公开仓库。
- 开发前读本文件、AGENTS、相关源码、ROADMAP、BACKLOG、CHANGELOG；状态以 Git、实测和正式验收为准。

## 2. 仓库、分支与版本命名

工作目录是当前克隆根目录，唯一远程是公开的 `origin`。本文中的路径均相对仓库或批准的仓库外备份目录书写。

2026-12-30 本地收尾后状态：

| 引用 | 提交 | 用途与规则 |
|---|---|---|
| `origin/main` | `f29ecfa` | 公开远程主线；没有推送，仍落后本地 |
| 本地 `main` | 收尾代码 `f9e24f6` 及其上的状态同步文档提交 | Phase 1 文档、Phase 2 迁移与收尾已通过本地 `--ff-only` 合并；未推送 |
| 本地 `refactor/unify-source` | `f9e24f6` | 保留的第二阶段开发分支，指向同一收尾代码提交；不删除 |
| `origin/gh-pages` | `5c39504` | 当前公开 Pages 基线；独立历史，不合并、不覆盖 |
| `origin/market-data` | `d7a5408` | 行情机器输出，保持独立 |
| `origin/news-data` | `060b58c` | 新闻/日历机器输出，保持独立 |
| `origin/v2-development` | `89aeb52` | 未验收旧 AI 原型，不直接合并 |

仅本地的保护标签 `backup/phase1-2026-12-29/<分支名>` 指向原始五个头；`backup/phase2-accepted-2026-12-29` 指向已验收的 `4e4f2ae`。标签不自动推送。旧页面 “V1.3” 是历史脚本标识，“V2.0” 是桌面原型；正式开发阶段使用 Phase N，未来经批准的生产网页标签使用 `release/web-YYYY.MM.DD.N`。

## 3. 当前生产入口（Phase 2 未改变）

| 公开入口 | 性质 |
|---|---|
| `https://cj-chen-o.github.io/ai-market-assistant/` | 默认「市场晨读」静态双语快照，页面标示生成于 2026-12-24 23:28；不是实时页 |
| `.../preview/` | 动态市场助手：A/美股、加密、外汇、图表、快讯、自选、时段、换汇 |
| `.../preview/news.html` | 较完整新闻、模板简报、人物言论、历史回看、阅读与学习中心 |
| `.../preview/calendar.html` | 宏观日历、实际值、倒计时和日历导出 |
| 公开 Raw 的 `market-data`、`news-data` | 页面运行时读取的数据；不把数据历史合入源码主线 |

生产仍由 `gh-pages` 提供。没有修改线上页面、Pages 设置或现有采集工作流。

## 4. 当前源码架构

```text
公开行情接口 -> market-feed/*.mjs -> GitHub Actions -> market-data --+
公开 RSS/官方日历 -> news/、economics/ -> GitHub Actions -> news-data --+--> 浏览器
                                                                                   |
gh-pages:5c39504 --原样迁入--> main候选的 web/ -> dist/web-site -> 本地预览/未来受控发布
桌面V2 / 根旧脚本 -> DeepSeek 可选历史原型（不在自动发布链）
```

### 4.1 后台采集（原样保留）

- `market-feed/`：Node ESM，公开 Yahoo 非官方 chart 接口为主，腾讯用于 A 股部分 K 线回退，OKX 用于部分加密/商品 K 线；输出 4 组报价、8 个 RSS 缓存、54 个 K 线文件及美元指数/美债/布油宏观序列。
- `news/`：Python 标准库，本地 SQLite 或公开 JSON，23 个 RSS/Google News 来源，发布者域名核对、限流退避、摘录清洗、30 天公开索引、Farside ETF 流量。
- `economics/`：BLS/BEA/Fed 官方日历和已发布实际值，遵守期次、单位和来源。
- `.github/workflows/market-feed.yml` 与 `news-feed.yml` 未修改；计划频率不等于实际成功 SLA。

### 4.2 统一后的网页源码

`refactor/unify-source:web/` 是 `gh-pages:5c39504` 的字节级副本：

- 52 个文件、15,502,495 字节；相对路径含 `.nojekyll`、根 `index.html` 及整个 `preview/`。
- 包含 13 个 preview JavaScript、样式、HTML、`lex/` 全字母与专名金融词典、公开备用 JSON/缓存、许可证，无遗漏或额外文件。
- `deployment/web-5c39504.sha256` 是逐文件 SHA-256 基线；规范化目录树摘要为 `8392109ba35fcc587554897f4612f999d3b19eb0e609c7630b8ab80b74b62520`。
- Git 索引中 52 个文件的 blob/模式与基线逐项一致。原 gh-pages 路径映射为 `web/<原路径>`。

模块职责与原基线一致：`sessions.js` 交易时段/休市；`fresh.js` 新闻镜像与本地缓存；`priority.js` 确定性评级去重；`brief.js` 北京时间 07:00/21:00 规则模板简报；`voices.js` 标题中的报道性言论；`review.js` 历史已完成 K 线回看；`indicators.js`/`calendar.html` 日历与实际值；`reading.js`、`language.js`、`study.js`、`library.js` 和 `lex/` 提供阅读、可选设备翻译、单词本、间隔复习、笔记和备份。

根旧 Python 脚本和桌面 V2 仍是历史原型；V2 的结构化分析、归组和限额代码未联调、未合并。线上仍无自动生成式 AI 新闻流水线。

## 5. 构建、检查、预览与发布准备

- `scripts/web/verify.mjs`：按当前开发基线验证 `web/`，同时核对历史迁移证据清单自身指纹；再验证受跟踪/候选 JSON、外部 JS `node --check`、HTML 内联经典脚本编译、本地静态引用、前端敏感模式/禁止缓存文件名。任何列出的失败均返回非零。
- `scripts/web/build.mjs`：确认源等于当前开发基线、历史证据未被改写，只在受保护的 `dist/web-site/` 重建，逐字节核对并输出无时间戳的 `dist/web-build-manifest.json`；不会改 `web/`。
- `scripts/web/update-baseline.mjs`：只在未来经批准修改网页源码时更新 `deployment/web-current.sha256`，永不改历史清单；正常开发无须让网页保持旧版字节。
- `scripts/web/serve.mjs`：仅 `127.0.0.1` 静态预览，默认读 `dist/web-site`，拒绝越界；`/preview/data/news.json` 虚拟映射到本地 Git 公开 `origin/news-data:news.json`，也支持 `--news-file` 公开导出文件。
- `.github/workflows/web-validate.yml`：只在 PR/手动触发，仅 `contents: read`，运行两套 Python 测试和网页检查/构建，不含部署。尚未推送到 GitHub 运行。
- `deployment/pages-release.workflow.yml.example`：未激活模板，不在 `.github/workflows/`。正式启用、配置保护环境、切换 Pages 来源都需另行批准。
- `deployment/README.md`：本地命令、未来发布/回退和管理员步骤。

基线职责已分离：`deployment/web-5c39504.sha256` 是迁移证据，文件 SHA-256 固定为 `48415965d1ba88138f9e8ff26121b10a0f8f22dc4c9b478a3c71b1a578e257e2`；`deployment/web-current.sha256` 是当前受评审开发基线，Phase 2 收尾时与历史的文件集合相同。临时克隆实测：有意修改源码后未同步当前清单会失败；只更新当前清单后 verify/build/artifact 均通过而历史未变；篡改历史证据会被 verify 与 update 同时拒绝。

本机实际结果（Phase 2 收尾复验）：

- 源与构建制品：52/52，15,502,495 字节，目录摘要相同；重复构建清单 SHA-256 一致。
- 既有 Python 测试 9 项全部通过：`news` 6、`economics` 3。
- 校验通过：33 个 JSON、21 个外部 JS（含新增工具）、6 个内联经典脚本、28 个 HTML/CSS 本地引用；52 个前端文件敏感扫描 0 项，历史证据指纹正确。
- 本地 Chrome 159 无界面实测见第 7 节；未安装 npm/pip 包，未调用真实 DeepSeek。

## 6. 数据与已知运行问题（未被 Phase 2 修复）

- 定时目标是行情每 5 分钟、新闻每 10 分钟；Phase 1 观察到实际成功发布间隔常达数小时，Actions 根因仍需运行日志确认。
- 2026-12-29 公开快照中 BLS RSS 403、华尔街见闻 429、Farside 三币 ETF 流量失败并保留旧值；BLS 日历停更且未覆盖下一年。
- 新闻有完全同名重复；公开数据分支历史可能长于 30 天窗口。
- 行情 JSON 顶层 `time` 是内容最后变化时间，不是每次检查时间；报价 `t` 是源时间；宏观/新闻 `checked` 更接近最近成功检查。页面必须分别标注源时间、延迟、备用、休市和本机检查。
- 默认根页是旧静态快照；`gh-pages` 与 main 的文档、测试、发布长期漂移，本阶段才在独立分支提供统一源和工具。
- 根首页本地加载会发现浏览器请求基线未提供的 `/favicon.ico` 返回 404；无脚本异常且不影响正文，这是已有基线小问题，本阶段为保持原样未新增图标。
- 现有测试只覆盖少量解析/退避/期次逻辑，不是全系统质量证明；设备翻译、音频朗读、全浏览器和手机手势未由本次冒烟覆盖。

## 7. Phase 2 本地浏览器冒烟实况

使用仓库原字节构建的制品、独立临时 Chrome 配置和回环服务器；不接触生产、个人浏览器资料或真实 API 密钥。

- **静态首页**：标题「市场晨读 · AI Market Assistant」，主标题「全球财经双语阅读」，识别 474 个可点词，单词本/收藏控件存在，页面内容和数据说明完整渲染。唯一资源告警为已有 favicon 404。
- **动态行情**：A 股三行及报价/休市标签加载，点击「查看 K 线」出现图表和周期/缩放控件；切「加密货币」显示 BTC/ETH/SOL 三行，实时源 Coinbase 在测试时为 3/3。未捕获 JS 运行时异常；一次未认证 GitHub Contents 镜像返回 403，页面继续用 Raw/实时报价，属于已存在的回退路径。
- **新闻中心**：本地公开快照 2784 条，页面标示来源状态 21/23、缓存可能过期和上次检查时间；初始中文 218 条可见 30，人物言论 15 组。点击「读英文」切到 en、184 条、首条英文标题正常显示。
- **英语学习**：打开首条英文报道，正文/标题分词 34 个按钮，阅读工具可见。点击 Bitcoin 后本地词典返回金融/语境释义，保存显示「已保存到本机」、单词本 1；打开单词本显示 bitcoin 及释义，进入练习后先隐藏答案、点显示释义可见，再点「记住了」写入 1 条复习计划。无运行时或本地资源错误。
- **财经日历**：周视图 2026-12-28 至 2027-01-03、下一项倒计时、1 个事件；切月视图显示 2026-12 的 15 项，下一页显示 2027-01 的 4 项，控件/网格正常。页面提示「部分日程使用缓存/更新延迟」，这是当前上游/快照状态，不是迁移丢文件。
- **边界**：这是桌面无界面 Chrome 的本地冒烟，不是正式上线、多浏览器、真实移动设备、音频输出或设备翻译包验收。页面未改设计，因此没有把外部数据当前正确性归功于本阶段。

## 8. 第一阶段备份与恢复

备份在仓库工作树外兄弟目录 `..\ai-market-assistant-backups\phase1-20261229-2253\`，不归 Git 管理，不得复制进仓库。

- `repository\ai-market-assistant-mirror.git`：独立裸镜像，五个分支头和五个保护标签。
- `repository\ai-market-assistant-full.bundle`：完整历史，17 个引用；SHA-256 `EAABABBA33048830998C32C2A4C02E98FE98FA0361AF1C9A0C3A855986BEC307`。
- `desktop-v2\AI-Market-Assistant-V2\`：原始桌面 12 文件、69,837 字节逐文件副本，含缓存。
- `manifests\`：Git 27 项和桌面 12 项校验全匹配；验证记录可解析。
- `restore-verification\`：从镜像、bundle 各恢复的副本，两者严格 fsck 通过，五个历史的对象与文档 blob 一致。

第二阶段合并前另建 `..\ai-market-assistant-backups\phase2-premerge-20261230-000139\`：独立裸镜像和 `--all` bundle 包含 `main:2db52fe`、`refactor/unify-source:4e4f2ae`、远程跟踪引用、五个 Phase 1 标签和新的 Phase 2 标签；bundle SHA-256 为 `79044703537EE994E15AF657711D8C7A844F53F7EF8F060A355EEE3D4E445289`。其 `verification\web-build-manifest.json` 是候选构建清单副本。镜像与 bundle 各恢复到新目录后严格 fsck、六个分支/提交和标签核对均通过，27 项校验清单无遗漏。该备份早于收尾提交 `11bc454`/`f9e24f6`，完整最终状态以本地 main 和后续备份为准。

恢复只在新目录演练；不要覆盖原始克隆、桌面或从备份强推远程。

## 9. Phase 2 已完成状态与未执行动作

Phase 2 的迁移、文档、测试和收尾已完成：负责人阶段性验收后批准仅本地快进；`main` 已从 `2db52fe` 以 `--ff-only` 到 `f9e24f6`，远端 `origin/main` 仍为 `f29ecfa`。原分支、保护标签、桌面副本和备份均保留。下列动作没有执行：没有推送任何分支或标签；没有触发远端 CI；没有启用/复制发布模板；没有部署、修改 Pages 来源或线上数据；没有进入 Phase 3 或新增功能。

## 10. 安全推送 GitHub 与远端 CI 验证方案（等待批准，尚未执行）

1. 获批后先确认工作树干净、本地 main 同步文档后的完整提交、origin/main 仍为 f29ecfa 且可快进；不推送 backup/* 本地标签，不使用 force。
2. 推荐先创建一个指向待推送最终 main 提交的临时验证分支，仅推送该分支，不先推送 main。三个活动工作流都没有普通 feature 分支 push 触发器，所以单推验证分支不会运行采集或部署。
3. 在 GitHub 向 main 发起草稿 PR，触发 `web-validate.yml` 的 pull_request。该作业只有 contents: read，固定官方 actions 提交，运行 news/economics 共 9 测试、当前基线/历史指纹、JSON、JS、引用、安全、构建和制品比对；不含 secrets、写权限或部署。注意 workflow 只在路径变更匹配时进入，本阶段 diff 包含匹配文件。
4. 若 PR CI 失败，停止，不推送 main；在可回退分支修正并重新验证。通过后，再普通快进推送本地 main 到 origin/main。
5. 预计 main push 触发集合：market-feed 无（未改 market-feed/** 或其工作流）；news-feed 无（未改 economics/**、news/*.py、news/sources.json 或其工作流）；web-validate 无 push 触发器；Pages 发布模板在目录外无触发器。合并后可在 GitHub 手动 Dispatch web-validate 作为只读远端复验。
6. 现有 market-feed/news-feed 的 schedule 与 workflow_dispatch 始终是独立事件，它们可能按自己的计划运行并更新数据分支，不受本次源码 push 开关控制；这不是源码 push 触发的新发布，也不能在 GitHub 设置外承诺确切时刻。
7. 推送后重新只读核对远程：main 到达批准提交；gh-pages、v2-development 不变；market-data/news-data 仅可能因既有自动任务正常前进。任何 Pages 切换、生产发布、标签推送或数据分支干预都需要后续单独授权。

## 11. 后续优先级

- P0：等待并审查远端推送授权；如获批，按上一节先验证后推送，保护 main/gh-pages/数据分支和备份。
- P1：Phase 3 暂未批准；后续优先诊断自动调度实际间隔，修 BLS/华尔街/ETF/跨年日历，使数据时间和错误可观测。
- P1/P2：在确定性规则上改善新闻重复/事件聚合和测试，固定样例人工验收。
- P2/P3：稳定性后再审批受预算约束的 AI 摘要/影响、个性化、账户和客户端；V2 不直接合并。

## 12. 文档维护

HANDOVER 记录事实和方案；AGENTS 是工程规则；BACKLOG 记录需求及真实状态，不自动授权开发；ROADMAP 管阶段；CHANGELOG 只写已验证交付并明确是否上线；README 面向使用者。文档不得夸大测试、完成或生产状态。
