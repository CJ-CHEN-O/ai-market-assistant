# ai-market-scheduler — Cloudflare 外部调度器

本目录管理用于调用现有 GitHub Actions 的 Cloudflare Worker。它只负责定时发送 `workflow_dispatch`，行情、新闻、测试和公开数据发布仍由原工作流完成。

> 当前状态：本地源码与测试已完成，**尚未部署、尚未设置远程 Secret、尚未启用任何远程 Cron**。`wrangler.toml` 中的测试计划只有在明确批准的部署或 Dashboard 配置后才生效。

## 文件

- `src/worker.mjs`：完整单文件 Worker，可直接全选复制到 Cloudflare 编辑器。
- `wrangler.toml`：名称、入口、非敏感变量和低频测试 Cron。
- `test/worker.test.mjs`：仅使用 Node 标准库和模拟 GitHub 响应，不访问 Cloudflare、不触发真实采集。
- `.dev.vars.example`：本地 Wrangler 调试变量名示例；真实 `.dev.vars` 已被忽略。

## 调度配置

| 任务 | 目标生产频率 | 当前配置的低频测试 | 调用的工作流 |
|---|---|---|---|
| 行情 | `*/5 * * * *` 每 5 分钟 | `*/30 * * * *` 每 30 分钟 | `market-feed.yml` |
| 新闻 | `4,14,24,34,44,54 * * * *` 每 10 分钟 | `14,44 * * * *` 每 30 分钟 | `news-feed.yml` |

代码 `CRON_BINDINGS` 同时识别目标生产和低频测试表达式；`wrangler.toml` 的生效 `[triggers].crons` **只包含两条低频测试表达式**。两者均未在远端启用。

- 测试配置：96 次 Worker 调度/日；每次先查询近期运行，再视情况发送一次 dispatch，最多约 192 次 GitHub API 调用/日。
- 目标配置：行情 288 + 新闻 144 = 432 次 Worker 调度/日；最多约 864 次 GitHub API 调用/日。
- Cloudflare Free 为 100,000 次 Worker 请求/日和每账户 5 个 Cron Trigger；上述调用远低于额度。公开仓库标准 GitHub Actions 不增加托管费用。

## 防重复与异常策略

处理顺序：

1. 严格按 `event.cron` 映射到行情或新闻；未知表达式只记录并忽略。
2. 同一 Worker isolate 内用 `inFlight` 阻止同任务并发执行；这不是跨节点持久锁。
3. 校验 Secret 和仓库/分支配置；缺失时失败关闭，不发送请求。
4. 使用 GET 查询该工作流最近运行，仅限目标分支：
   - 有 `queued/in_progress/waiting/pending/requested` 运行时跳过；
   - 最近 90 秒（行情）或 3 分钟（新闻）内已有运行，即使已完成也跳过；
   - 上一条正常运行在 5/10 分钟前，不在窗口内，不会误拦截下一槽位。
5. GET 失败、返回非 2xx 或结构错误时失败关闭，不尝试 POST。
6. 只有确认没有活动/近期运行才 POST `actions/workflows/<workflow>/dispatches`，body 固定 `{"ref":"main"}`。
7. POST 不自动重试。明确 2xx 记录 `dispatched`；明确非 2xx 记录 `dispatch-rejected`；网络中断记录可识别的 `dispatch-outcome-unknown`，由下一个计划周期的运行检查判断是否已触发。

这能避免绝大多数重试、同节点并发及与已有手动/计划运行的重复，但不是数学意义上的跨节点 exactly-once。GitHub 目标工作流自身的 `concurrency` 是第二层保护。未来启用外部调度时，应另行批准停用或降低 GitHub 内置高频 `schedule`，避免两套定时源长期并行。

## 日志

每次 Cron 调用输出一行 JSON 到 Workers Logs，不记录请求头、Secret、令牌或响应正文。字段包括：

- `timestamp`、`service`、`cron`、`profile`、`job`、`workflow`、`scheduledAt`、`durationMs`
- `outcome`：`dispatched`、`skipped`、`ignored`、`error`
- 正常触发：`githubStatus: 204`
- 跳过：`reason` 为 `workflow-run-active`、`recent-workflow-run` 或 `duplicate-in-flight`，并带可见的运行编号/状态/时间
- 错误：`reason` 如 `missing-github-secret`、`github-network-error`、`github-http-error`、`dispatch-rejected`、`dispatch-outcome-unknown`、`invalid-github-response`

Worker 公开 HTTP 路由仅提供只读信息：GET/HEAD 返回 `{"service":"ai-market-scheduler","status":"ok","scheduling":"cron-only"}`；POST/PUT/PATCH/DELETE 返回 405。没有公开的执行/采集路由。

## 凭据安全

需要且只需要一个 Worker Secret：

```text
GITHUB_ACTIONS_TOKEN
```

建议由 GitHub 创建只授权本仓库的 fine-grained PAT，仓库权限只给 **Actions: write**；不授予 Contents、Workflows 文件修改、Pages 或部署权限。Worker 用该令牌读取目标工作流运行列表并发起 `workflow_dispatch`；之后的数据分支提交仍由现有工作流自己的 `GITHUB_TOKEN` 完成。

- 值只放 Cloudflare Encrypted Secret 或本机被忽略的 `.dev.vars`。
- 不写入 `wrangler.toml` 的 `[vars]`、源码、README、命令历史、截图或日志。
- 设置到期轮换；怀疑泄露立即撤销并替换。
- Cloudflare 账号开启多因素认证，限制成员和 API Token 权限。

## Cloudflare Dashboard 配置（留待明确批准后执行）

已有 Worker `ai-market-scheduler` 当前是 Hello World 时，可按以下步骤准备；**本轮不要执行**：

1. 打开 Workers & Pages → `ai-market-scheduler` → Edit code。
2. 删除默认 Hello World 内容，把 `scheduler/src/worker.mjs` 的全部内容原样粘贴并保存。此时没有 Cron 就不会自动采集。
3. 进入 Settings → Variables and Secrets，添加类型为 **Secret** 的 `GITHUB_ACTIONS_TOKEN`，值使用上述最小权限 GitHub 令牌；不要把仓库、分支等普通配置改为 Secret。
4. 确认普通变量：`GITHUB_REPOSITORY=CJ-CHEN-O/ai-market-assistant`、`GITHUB_REF=main`（代码也内置相同默认值）。
5. 经批准做低频测试时，在 Settings → Triggers → Cron Triggers **只添加最初批准的低频测试表达式**：`*/30 * * * *` 和 `14,44 * * * *`。时区为 UTC。
6. 保存/Deploy 后观察 Workers Logs 或 `npx wrangler tail ai-market-scheduler`。第一次应看到 `outcome=dispatched` 或明确的跳过原因，随后在 GitHub Actions 核对一次对应运行。
7. 只有测试验收并另行批准后，才把 Cron Triggers 换成目标生产表达式；推广前应处理 GitHub 内置 `schedule` 的重复触发。

Dashboard 编辑器只读取 Worker 代码；`wrangler.toml` 的 Cron 不会自动同步到一个由 Dashboard 手工维护的 Worker。两种配置方式不要同时启用。

## Wrangler 方式（可选，均未执行）

如后续决定用仓库配置部署，需要在本机安装/授权 Wrangler，并在批准后执行。以下命令不会存储在本项目的依赖中：

```text
cd scheduler
npx wrangler secret put GITHUB_ACTIONS_TOKEN
npx wrangler deploy
npx wrangler tail ai-market-scheduler
```

`wrangler.toml` 目前是低频测试配置；目标生产 Cron 只写在注释中。不要为了试跑而提交真实 `.dev.vars` 或 Cloudflare API Token。

## 本地测试

无需安装 npm 依赖：

```text
node --check scheduler/src/worker.mjs
node --test scheduler/test/worker.test.mjs
```

测试覆盖公开只读表面、Cron 映射、测试配置只含低频表达式、缺失 Secret 失败关闭、精确 GitHub URL/请求、日志不含令牌、活动/近期运行跳过、上一正常槽位放行、GET 失败不 POST、POST 不重试和同 isolate 并发拦截。测试不证明 Cloudflare 生产调度时延，也不替代部署后的真实运行验收。

`.github/workflows/web-validate.yml` 在拉取请求或手动验证时，对 `scheduler/**` 变更运行同一项模拟测试；该 CI 只需 Node.js，不注入 GitHub Secret，也不会调用 Cloudflare 或触发采集。
