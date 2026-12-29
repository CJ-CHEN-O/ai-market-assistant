# AI Market Assistant 项目交接文档

> 交接基线：2026-12-29 22:31（北京时间）。本文描述仓库事实、运行边界和已批准的后续方案。历史快照和当前状态必须区分；涉及实时数据时，先核对分支最新提交和 JSON 内的检查时间。

## 1. 项目定位与首要原则

AI Market Assistant 是个人使用的金融资讯、行情、宏观日历和英语学习助手。当前阶段优先保证数据可信、系统稳定、成本低、可回退；新增 AI、用户系统、社区、移动端和商业化功能必须另行确认，不得因为写入 BACKLOG 就自动开发。

- 个人使用的核心目标是可靠，不以“页面已经画出来”代替数据真实、新鲜和可恢复。
- 只使用公开、免费或明确获准的接口，不擅自接入付费服务。
- 密钥、个人缓存、学习记录、备份和本地数据库不进入公开仓库。
- 开发前先读本文件、`AGENTS.md`、相关源码、`ROADMAP.md`、`BACKLOG.md` 和 `CHANGELOG.md`。文档状态可能滞后，必须以代码、Git 和实测为准并同步纠正。

## 2. 仓库与分支总览

工作目录为 `C:\Users\C-H\Projects\ai-market-assistant`。唯一远程是公开仓库 `CJ-CHEN-O/ai-market-assistant` 的 `origin`。

下表是第一阶段文档提交前的受保护基线：

| 分支/引用 | 基线提交 | 用途 | 修改规则 |
|---|---|---|---|
| `main` / `origin/main` | `f29ecfa` | 主线源码、文档和后台工作流 | 后续日常开发的唯一源码主线；第一阶段只新增本地文档提交，未推送 |
| `origin/gh-pages` | `5c39504` | GitHub Pages 实际公开的静态前端 | 独立历史的孤儿分支；不得当作普通分支合并或覆盖 |
| `origin/market-data` | `d7a5408` | 行情工作流生成的 JSON | 机器输出；不手工修复或把运行历史合入 main |
| `origin/news-data` | `060b58c` | 新闻、ETF、日历和宏观值 JSON | 机器输出；公开历史可能长于 30 天页面窗口 |
| `origin/v2-development` | `89aeb52` | 早期 V2 AI 原型 | 仅作历史参考；真实 API、新来源和界面均未完成验收，不直接合并 |

`main` 与 `gh-pages` 没有共同祖先。`main` 当前只有较简单的本地新闻阅读器；`preview/` 下的大部分线上功能只存在于 `gh-pages`，不能在未备份时重置或覆盖该分支。

第一阶段已在本仓库建立五个仅本地的保护标签，名称形式为 `backup/phase1-2026-12-29/<分支名>`，分别指向上述原始提交。标签不随普通 `git push` 自动推送；未经明确授权不要推送标签。

## 3. 当前发布入口与可访问性

2026-12-29 对公开地址做了只读 HEAD 检查，下列入口返回 HTTP 200（Pages 文件最后修改时间为 2026-12-26 05:40 UTC 左右）：

| 入口 | 当前性质和注意点 |
|---|---|
| `https://cj-chen-o.github.io/ai-market-assistant/` | 默认首页是约 520 KB 的静态快照，页面标示数据生成于 2026-12-24 23:28；不要当作实时行情 |
| `https://cj-chen-o.github.io/ai-market-assistant/preview/` | 动态行情主页，运行时读取 `market-data` 等公开原始文件；这是主要的动态应用入口 |
| `https://cj-chen-o.github.io/ai-market-assistant/preview/news.html` | 较完整的线上新闻、早晚模板简报、阅读和学习入口 |
| `https://cj-chen-o.github.io/ai-market-assistant/preview/calendar.html` | 财经日历，读取 `news-data/schedule.json`、`values.json` 并带有公开备用快照 |
| GitHub Raw 的 `market-data`、`news-data` | 网页运行时直接读取的公开数据；GitHub API Contents 仅是部分场景的镜像回退 |

Pages 当前由 `gh-pages` 分支服务。仓库中没有从 `main` 自动部署 Pages 的工作流；发布依赖直接维护 `gh-pages`。在统一发布方案获批并切换前，不手工改动或强制推送该分支。

## 4. 技术架构和数据流

```text
公开行情接口 ──> market-feed/*.mjs ──> GitHub Actions ──> market-data ──┐
公开 RSS/Official Calendars ──> news/economics ──> GitHub Actions ──> news-data ──┤
                                                                                    v
用户浏览器 <── GitHub Pages（gh-pages 的 index.html / preview/）<── 原始 GitHub 文件
                                                                    └─ 内嵌备用快照

桌面旧 V2 / main 旧 Python 原型 ──> DeepSeek API（可选，历史原型，不在自动发布链路）
```

### 4.1 后台自动采集

- `market-feed/update.mjs` 调度 `api.mjs`、`macro.mjs`；`api.mjs` 读取 `market-feed/data.json`。
- Yahoo Finance 非官方 chart 接口用于指数、加密、外汇、宏观序列及大部分 K 线；A 股部分 K 线回退腾讯接口；OKX 公共接口用于商品和部分加密 K 线。
- 输出包括 4 组报价、8 个 RSS 缓存、9 个标的 × 6 周期的 K 线以及美元指数/美债 10 年/布油宏观序列。
- `news/collect.py` 从 `sources.json` 抓取公开 RSS；Google News 来源核对发布者域名；`news/update.py` 本地用 SQLite，公开模式导出 `news.json`。
- `news/flows.py` 从 Farside 投资者页面校验并提取 BTC/ETH/SOL ETF 日流量。
- `economics/releases.py` 更新 BLS/BEA/美联储日历；`economics/values.py` 只把已经发布的期次值关联到对应日程。
- `.github/workflows/market-feed.yml` 计划每 5 分钟执行；`.github/workflows/news-feed.yml` 计划每小时第 04、14……54 分钟执行，并由行情工作流在新闻超过 15 分钟未检查时补跑。

定时表达式是目标，不是成功保证。2026-12-29 检查时实际成功发布间隔常达数小时；免费 GitHub Actions 的调度、排队和运行日志仍需在后续阶段定位。数据文件里的时间字段不能混用：

- 行情顶层 `time` 表示文件内容最后一次变化，不是每次检查时间。
- 报价对象的 `t`/源时间表示上游报价产生时间。
- `macro.json` 的 `checked`、`news.json` 的 `checked` 表示较接近最近成功检查的时间。

### 4.2 线上前端模块

| 位置 | 作用 |
|---|---|
| `gh-pages:index.html` | 单文件静态快照，含行情、双语阅读、收藏、单词和词典解释；无完整动态服务链路 |
| `gh-pages:preview/index.html` | 主行情页，约 3.56 MB，内嵌大量备用数据并动态刷新报价、图表、快讯、交易时段、换汇 |
| `preview/sessions.js` | A 股/美股常规时段、周末和硬编码节假日；只覆盖代码声明年份，临时公告未自动采集 |
| `preview/fresh.js` | 新闻原始文件、GitHub API 与 localStorage 的选择；不以较旧结果覆盖较新结果 |
| `preview/news.html` | 新闻中心，整合筛选、收藏、来源状态、详情和阅读学习模块 |
| `preview/priority.js` | 不联网、不用模型的标题评分与有限去重规则 |
| `preview/brief.js` | 每天北京时间 07:00、21:00 的规则模板简报；不是生成式 AI 简报 |
| `preview/voices.js` | 从标题识别明确报道的人物言论；匹配不等于核实原话 |
| `preview/review.js` | 用事件当时已经完成的历史 K 线做跨资产回看；离线备用为 `review-cache.json` |
| `preview/indicators.js`、`calendar.html` | 官方日历和实际发布值关联、周/月视图和倒计时 |
| `preview/reading.js`、`language.js`、`study.js`、`library.js`、`lex/` | 分词解释、朗读、可选设备翻译、单词本、间隔复习、研究笔记、本地备份 |

学习进度保存在浏览器 `localStorage`，没有云同步。一般整句翻译依赖支持 `Translator` API 且装有语言包的浏览器，当前实现按桌面 Chrome 能力设计；不可用时必须显示降级提示，不能改用未声明的在线翻译。根 `index.html` 使用另一套较早的静态交互，不能与 `preview/news.html` 混为同一实现。

### 4.3 旧脚本和 V2 原型

当前 `main` 根目录的 `main.py`、`dashboard.py`、`ai_analyzer.py`、`market_price.py`、`market_alert.py`、`news_fetcher.py` 是早期脚本，不在两个自动工作流中。根 `main.py` 读取 `DEEPSEEK_API_KEY` 后调用 DeepSeek，只应视为需要另行评估成本的实验入口。

桌面 `C:\Users\C-H\Desktop\AI-Market-Assistant-V2` 不是 Git 工作树。其 `main.py`、`market.py`、`config.py` 与 `origin/v2-development` 相同；另含生成的 `dashboard.html`、`groups.json`、`news_cache.json` 和批处理文件。V2 提供结构化分析、事件归组、中文模板简报及每次运行尝试上限的代码原型，但未联机验证，不得直接上生产。

## 5. 数据来源、依赖与风险边界

- 运行依赖：后台以 Python 标准库、Node 内置模块为主；仓库尚无 `requirements.txt`、`package.json` 或锁文件，依赖 GitHub runner 预装版本。
- 免费网络来源：Yahoo、OKX、腾讯、Farside、Google News RSS、官方日历和 RSS；它们没有付费 SLA，可能限流、改版或延迟。
- AI 网络来源：仅旧脚本/V2 使用 `DEEPSEEK_API_KEY` 和 `api.deepseek.com`；线上 `gh-pages` 自动发布链路没有模型密钥。
- 2026-12-29 快照中，`news.json` 有 2784 条 30 天项目；BLS RSS 403、华尔街见闻 429，Farside 三种 ETF 流量仍处于错误状态并保留旧值；BLS 日历停更且未覆盖下一年。此类旧值必须标明最后成功时间。
- 同日检查时 `market-data` 最近成功检查约为 16:26（北京时间），`news-data` 新闻检查约为 19:00；实际新鲜度要在使用时重新核对，不能引用本文件的旧数字代替监控。
- 共同密钥与环境变量名：`DEEPSEEK_API_KEY`。值只允许放环境变量或受保护的秘密配置，不得出现在源码、文档、日志、截图或提交中。
- `news/data/`、`.env`、`news_cache.json`、`dashboard.html`、`groups.json`、SQLite 备份及本阶段外部备份均不得提交。清理浏览器站点数据会删除本地学习记录，用户应使用导出功能。

## 6. 已完成、未验收与尚未开发

**已有可运行代码和实际数据证据**：后台采集、公开 JSON、Pages 动态行情/日历/基础新闻页；规则评级、规则早晚模板简报、历史回看、学习/笔记/复习的原型实现。

**明确待修问题**：定时任务实际频率远低于目标；BLS、华尔街见闻和 ETF 来源异常；旧新闻重复、BLS 跨年日历缺失；默认首页为静态旧快照；文档/发布分支漂移；部分失败被 catch 或“流程成功”掩盖，缺少主动告警。

**未验证事项**：本项目旧的 9 个 Python 单元测试尚未由本次交接运行；没有完整的前端自动化和手机/桌面交互验收证据；V2 DeepSeek 输出质量、费用和新增来源未验证。

**尚未形成生产能力**：把生成式翻译、摘要、影响分析或 AI 简报稳定接入自动新闻流程；市场预期值、跨资产收益、个性化、云账户、社区、客户端均未形成已验收产品。以后实现 AI 输出时必须区分事实、推断、来源和不确定性，并有硬性费用上限及故障回退。

## 7. 第一阶段备份与恢复

完整副本位于仓库工作树之外：`C:\Users\C-H\Projects\ai-market-assistant-backups\phase1-20261229-2253`。该路径不归 Git 管理，不得改为仓库内部目录。

| 备份项 | 位置（相对备份根目录） | 用途 |
|---|---|---|
| Git 裸镜像 | `repository\ai-market-assistant-mirror.git` | 独立对象库；保留提交历史、原始远程引用、五个本地分支头和保护标签 |
| Git 全量 bundle | `repository\ai-market-assistant-full.bundle` | 单文件全历史可恢复副本，含 `--all` 引用 |
| 桌面旧 V2 | `desktop-v2\AI-Market-Assistant-V2\` | 原始目录逐文件复制，包括 `__pycache__`、AI 缓存、分组和生成网页 |
| 桌面校验清单 | `manifests\desktop-v2-SHA256SUMS.txt`、`desktop-v2-verification.json` | 逐文件大小、SHA-256 和一致性结果 |
| Git 校验记录 | `manifests\git-backup-verification.json` 等 | 引用、对象完整性、bundle、恢复演练结果 |

恢复操作应由负责人明确授权后在**新目录**进行；不要覆盖原始克隆或桌面目录。常用只读校验命令：

```text
git --git-dir=<备份路径>/repository/ai-market-assistant-mirror.git fsck --full
git --git-dir=<备份路径>/repository/ai-market-assistant-mirror.git for-each-ref
git -C <原始仓库> bundle verify <备份路径>/repository/ai-market-assistant-full.bundle
```

恢复镜像可在新目录执行 `git clone <mirror> <新目录>`，需要某个历史工作树时再检出对应分支；恢复 bundle 可从 bundle 克隆到新目录。恢复后先核对五个分支头和五个标签指向的提交，再决定是否用于开发。不要从备份直接强行推送公开远程。

## 8. 统一主分支源码与网页发布方案（仅提案，未执行）

目标是让 `main` 成为唯一受评审源码，线上页面从它可重复构建和回退，同时保持数据分支继续由机器生成。迁移需另获批准，不在第一阶段执行。

### 8.1 目标布局

1. 冻结 `gh-pages:5c39504` 作为只读基线，不尝试合并两个无关历史。
2. 在 `main` 增加 `web/`，原样导入 `gh-pages` 的根 `index.html`、`.nojekyll` 和整个 `preview/` 目录结构；保留许可证和所有词典/备用 JSON。导入提交记录来源提交哈希，便于逐文件核验。
3. 线上较完整的 `preview/news.html` 作为网页新闻源；`news/news.html` 继续服务本地 SQLite 读者或以后改为共享同一模板，停止“手工复制一份文件”作为发布方式。
4. `market-data`、`news-data` 仍由现有工作流独立发布。不要合并它们的历史到 main，也不要把公开数据副本写入 `web/`，避免仓库膨胀和真假数据混用。

### 8.2 发布流程

1. 开发者在功能分支修改 `main` 的 `web/`、后台或文档，提交本地可回滚记录并更新 `CHANGELOG.md`。
2. 合并请求先运行现有 Python 单元测试、Node 语法检查、静态文件引用/JSON 校验，并检查没有密钥或本地缓存；后续若获准可增加浏览器冒烟测试。
3. 测试通过后，发布工作流只从受信任的 `main` 提交或发布标签构建 `dist/`。构建仅组装已跟踪的静态文件，不运行在线脚本抓取用户数据。
4. 先部署到 GitHub Pages 的预览环境做入口、资源和控制台检查，再由人工批准晋升生产。使用 GitHub Pages 官方制品部署机制并固定第三方 action 的提交 SHA，权限只授予 `pages: write`、`id-token: write` 所需作业。
5. 生产地址保持 `/`、`/preview/` 不变。默认根首页是保留静态页还是改为跳转到动态入口，需要单独确认，不在迁移时顺带改功能。

### 8.3 切换、验收与回退

- 切换前保存 `gh-pages:5c39504` 的树清单和逐文件哈希，证明新构建制品覆盖全部公开资源且内容一致。
- 首次切换只改变来源和发布方式，不改页面功能或数据分支；检查根页、行情、新闻、日历及关键词典资源在桌面和手机可达。
- 新旧流程并存验证成功后，再把 Pages 来源从分支切换为工作流制品；旧 `gh-pages` 只归档不删除，不覆盖其历史。
- 回退方案是重新部署上一个已验证的发布标签，必要时由管理员把 Pages 来源切回冻结的 `gh-pages`。
- 验收包括：从干净克隆能重建同一制品；功能分支检查和发布检查确实运行；密钥扫描通过；任意一次发布可在明确标签上恢复；线上 URL 不中断；原 `gh-pages` 提交完全未变。

## 9. 文档维护责任

- `HANDOVER.md`：架构、入口、备份恢复、跨分支事实和迁移方案；发布或切换后同步更新。
- `AGENTS.md`：未来开发者/AI 必须遵守的工程、安全、测试和验收规则。
- `BACKLOG.md`：需求与批准状态，不是自动开发命令；代码实现后不能擅自把待讨论改成已验收。
- `ROADMAP.md`：阶段重点和版本目标；禁止新功能扩张的边界仍有效。
- `CHANGELOG.md`：只记录实际完成并验证的发布，必须含日期、范围、验证和回退点。
- README 面向使用者，应与真实入口和可用能力一致；历史原型说明要明确标记。
