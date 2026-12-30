# 更新日志

本文件记录实际完成并验证的仓库变更；生产发布必须明确标注发布标签、范围、验证和回退点。未合并、未推送或未部署的候选不得写成“已上线”。

## 2026-12-30 — Phase 3 Cloudflare 外部调度器开发候选（未部署、未启用）

- 根据调度诊断，负责人仅批准 Cloudflare Worker 外部调度器开发；在本地独立分支 `feat/cloudflare-scheduler` 新增 `scheduler/`，不纳入本轮远端同步。
- 交付单文件 `scheduler/src/worker.mjs`、`wrangler.toml` 低频测试 Cron、Secret 占位说明、Cloudflare Dashboard/Wrangler 配置步骤和防重复/日志方案。
- 支持目标行情 `*/5 * * * *`、新闻 `4,14,24,34,44,54 * * * *`；实际配置文件只放低频测试 `*/30 * * * *`、`14,44 * * * *`，且未部署启用。
- Worker 只由 `scheduled` 事件调用 GitHub workflow dispatch；公开请求只能 GET/HEAD 健康信息，写方法返回 405，不存在公开采集入口。
- GitHub 令牌只从 `GITHUB_ACTIONS_TOKEN` Secret 读取；活动/近期运行查询、同 isolate in-flight、失败关闭和不自动重试 POST 共同降低重复及未知结果风险。
- 仅用 Node 标准库和模拟 GitHub API 完成测试：12 项全部通过；未注册/修改 Cloudflare 服务、未设置远程 Secret、未启用 Cron、未修改现有采集工作流、未推送或部署。
- 将调度器模拟测试加入只读 `web-validate.yml`，`scheduler/**` 变更进入 CI 验证；不注入 Secret，不触发采集或部署。

## 2026-12-30 — GitHub 远端同步、PR CI 与 main 复验

- 通过 Git Credential Manager 新授权完成认证；账号 `CJ-CHEN-O` 对仓库有 admin/push 权限。远程 main 为 `f29ecfa`，分支保护未启用、有效规则集为 0。
- 创建并推送独立验证分支 `verify/phase2-85e7f02-ci`，指向验收基线 `85e7f02`；单推该分支没有触发任何工作流，也没有推送任何 `backup/*` 标签。
- 创建草稿 PR #2：<https://github.com/CJ-CHEN-O/ai-market-assistant/pull/2>。触发 `Validate web source`（run 52564028331）：<https://github.com/CJ-CHEN-O/ai-market-assistant/actions/runs/52564028331>，全部步骤成功。
- PR 日志实际确认 news 6 项、economics 3 项测试通过；52/52 文件、15,502,495 字节；33 JSON、21 外部 JS、6 内联脚本、28 引用、0 安全发现；构建及制品逐字节一致，目录树摘要 `8392109ba35fcc587554897f4612f999d3b19eb0e609c7630b8ab80b74b62520`。
- PR 通过后以普通非强制推送将 `origin/main` 从 `f29ecfa` 快进至 `85e7f02`。随后检查运行记录，没有新增行情、新闻或 Pages 构建运行。
- 对远端 main 手动触发只读 `web-validate`（run 52564436877）：<https://github.com/CJ-CHEN-O/ai-market-assistant/actions/runs/52564436877>，全部步骤成功；日志记录源提交 `85e7f02c1e102e1334b63497a90a0ec55372e879`，测试、基线和构建摘要与 PR 验证一致。
- 同步后 `gh-pages:5c39504`、`market-data:d7a5408`、`news-data:060b58c`、`v2-development:89aeb52` 未变；Pages 仍为 legacy `gh-pages` 构建，未启用发布模板、未部署、未修改线上页面或数据。
- 同步 HANDOVER、ROADMAP、BACKLOG、README、AGENTS、部署手册和本日志，记录真实远端验证结果；这些文档经单独本地提交后同步到 main。

## 2026-12-30 — Phase 2 收尾与本地快进合并（未推送、未部署）

- 合并前在仓库外新增阶段二镜像、全历史 bundle、SHA-256 和恢复验证，保留验收提交 `4e4f2ae`；新增仅本地标签 `backup/phase2-accepted-2026-12-29`。
- 复核工作树干净、`main:2db52fe` 是 `refactor/unify-source` 祖先且只有快进路径。
- 审查三个活动工作流和未启用模板：候选变更不匹配既有行情/新闻 push 路径；`web-validate.yml` 仅 PR/手动、只读；发布模板不在工作流目录；不修改 Pages 设置。
- 分离基线职责：`deployment/web-5c39504.sha256` 是锁定指纹的不可变迁移证据；`deployment/web-current.sha256` 是当前开发基线，由新增 `update-baseline.mjs` 仅在授权源码变更时更新。修正验证脚本失败时可靠返回非零。临时克隆实测正常修改更新当前清单后可构建、历史清单保持不变、篡改历史证据会失败。
- 以 `--ff-only` 将本地 `main` 从 `2db52fe` 快进到 `f9e24f6`，保留 `refactor/unify-source`、所有旧分支、保护标签和备份；`origin/main` 仍为 `f29ecfa`。
- 合并后复验：现有 Python 测试 9 项通过；当前基线 52/52、15,502,495 字节、目录树摘要 `8392109ba35fcc587554897f4612f999d3b19eb0e609c7630b8ab80b74b62520`；JSON 33、外部 JS 21、内联脚本 6、本地引用 28、前端敏感扫描 0；两次构建清单哈希一致。
- 本阶段没有新增线上功能、推送 GitHub、触发远端采集、修改数据分支、切换 Pages 或正式部署。

## 2026-12-29 — Phase 2 统一源码候选（未合并、未部署）

开发分支：`refactor/unify-source`，从本地 `main:2db52fe` 创建。

### 新增

- 将 `gh-pages:5c39504` 完整前端原样迁入 `web/`：52 个文件、15,502,495 字节，覆盖默认首页、行情、新闻、日历、脚本、样式、词典和公开备用数据。
- 保存 `deployment/web-5c39504.sha256` 基线清单和构建/发布手册。
- 新增 Node.js 标准库工具：确定性构建、逐文件/JSON/JavaScript/静态引用/安全检查、回环本地预览。
- 新增只验证不部署的 `.github/workflows/web-validate.yml` 与未启用的 `deployment/pages-release.workflow.yml.example`。
- 统一 README、ROADMAP、BACKLOG、HANDOVER、AGENTS 的进度与版本命名。

### 保持

- 新闻、行情、宏观经济源码以及 `market-feed.yml`、`news-feed.yml` 未改动。
- `market-data`、`news-data`、`gh-pages`、`v2-development` 和第一阶段备份不删除、不覆盖。
- 公开网页地址、默认首页、页面功能和设计不变；未推送、未合并 main、未修改 Pages 设置、未正式部署。

### 验证

- 原有 Python 单元测试 9 项通过（news 6、economics 3）。
- 52/52 源文件与构建制品通过路径、SHA-256 和 Git blob 校验；两次构建清单哈希相同。
- 外部 JavaScript 语法、内联脚本编译、JSON 解析、本地静态引用和前端敏感内容扫描通过；具体数字见 HANDOVER。
- 本地 Chrome 159 对静态首页、行情切换与图表、新闻、英语查词/单词本/复习、日历周/月切换做冒烟验证；不把该结果扩大为全浏览器或生产验收。

## 2026-12-29 — Phase 1 本地备份与交接文档

- 建立仓库外完整 Git 裸镜像与全历史 bundle，保留原始五个分支头和本地保护标签。
- 桌面 V2 共 12 个文件逐文件复制并用 SHA-256 核对，包含运行缓存和字节码，不覆盖原目录。
- 镜像与 bundle 分别恢复到新目录，`fsck --full --strict`、17 个 bundle 引用、分支历史和文档对象核对通过。
- 新增 HANDOVER/AGENTS 并形成本地 `main:2db52fe`；未推送或部署。

## 当前生产基线

- 公开页面仍由 `gh-pages:5c39504` 提供，检查时未改变。
- 已知缓存、调度与来源异常仍属于现有运行问题；本候选只统一源码和验证工具，没有声称修复。
