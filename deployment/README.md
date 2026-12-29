# 网页构建、验证与发布手册

本目录为统一源码迁移和将来切换发布方式提供工具，不改变当前生产。当前线上仍由 `gh-pages:5c39504` 服务；任何工作流都不会自动部署正式页面。

## 1. 两种基线：历史证据与日常开发

| 文件 | 性质 | 谁使用 |
|---|---|---|
| `deployment/web-5c39504.sha256` | 迁移当时的不可变历史证据，记录原 `gh-pages:5c39504` 52 文件 | `verify.mjs`/`build.mjs` 只核对其文件自身 SHA-256 是否为锁定值，不再要求未来网页永远等于它 |
| `deployment/web-current.sha256` | 当前受评审的开发基线，可随授权网页修改更新 | `verify.mjs` 默认按它检查 `web/`，`build.mjs` 只构建其中列出的当前文件 |

两份清单当前都记录 52 个文件、15,502,495 字节、规范化目录树摘要 `8392109ba35fcc587554897f4612f999d3b19eb0e609c7630b8ab80b74b62520`，所以 Phase 2 当时 `web/` 仍与历史一致。未来经批准改动网页后，只应更新 `web-current.sha256`；历史清单和代码中的历史指纹保持不变。

- `deployment/web-5c39504.sha256` 自身 SHA-256 固定为 `48415965d1ba88138f9e8ff26121b10a0f8f22dc4c9b478a3c71b1a578e257e2`。
- `deployment/web-current.sha256` 是按路径排序的规范 `sha256sum` 清单，当前文件 SHA-256 为 `8392109ba35fcc587554897f4612f999d3b19eb0e609c7630b8ab80b74b62520`。
- `.gitattributes` 对 `web/**` 和两份清单禁用行尾转换，Windows 与 Linux 检出保持原始字节。

## 2. 工具

- `scripts/web/verify.mjs`：核对当前清单、历史证据指纹、受跟踪/候选 JSON、外部 JS `node --check`、HTML 内联经典脚本编译、本地静态引用、前端敏感模式/禁止缓存文件名。
- `scripts/web/build.mjs`：先确认 `web/` 等于当前清单、历史证据未被改写，再只在受保护的 `dist/web-site/` 重建并逐字节核对；写出无时间戳的 `dist/web-build-manifest.json`，记录当前/历史清单哈希及 `currentMatchesHistorical`。
- `scripts/web/update-baseline.mjs`：**仅用于有意的当前源码变更**，重新计算 `web/` 并写 `deployment/web-current.sha256`；历史清单缺失、被改或当前清单落盘不一致都会失败。
- `scripts/web/serve.mjs`：只监听回环地址的本地预览服务器。

日常开发不要运行更新命令“让测试变绿”；先确认 `web/` 改动经过评审和实际测试。更新清单后在同一个提交中审阅其 diff。正常新增/修改网页后，`currentMatchesHistorical=false` 是预期状态，不应拿历史哈希限制新版本。

## 3. 本地可重复构建与检查

仓库不要求安装 npm 或 Python 第三方依赖，使用已有 Node.js、Python 和 Git。

```text
node scripts/web/verify.mjs
node scripts/web/build.mjs
node scripts/web/verify.mjs --artifact dist/web-site
```

只有有意修改并经测试的网页源码才额外执行：

```text
node scripts/web/update-baseline.mjs
```

该命令只写 `deployment/web-current.sha256`，然后需要重跑 verify/build/artifact verify并审阅、提交清单差异。构建只清理 `dist/web-site/`，不触碰 `web/`。清单不含时间戳，同一提交重复构建应得到相同哈希。

已有后台测试：

```text
python3 -m unittest discover -s news
python3 -m unittest discover -s economics
```

`.github/workflows/web-validate.yml` 把这些检查放在 PR/手动验证作业中，只用官方固定 SHA 的 actions、只读权限，无部署能力。它已在 GitHub 草稿 PR #2（run 52564028331）和同步后的 main（run 52564436877）实际运行成功；这两个运行只验证源码与构建制品，没有上传/部署 Pages。

## 4. 本地预览

先构建，再在单独终端启动：

```text
node scripts/web/serve.mjs --port 4173
```

入口：`/`（默认静态首页）、`/preview/`（动态行情）、`/preview/news.html`（新闻/简报/阅读学习）、`/preview/calendar.html`（财经日历）。服务器只读 `dist/web-site/`、仅绑定 `127.0.0.1`、拒绝越界和写方法。

`fresh.js` 在本机读取相对路径 `data/news.json`；为不改原页面，服务器把 `/preview/data/news.json` 虚拟映射到本机 Git 的公开 `origin/news-data:news.json`，不把大文件写入仓库。也可传公开导出 `--news-file`，不要传个人数据库。动态指标优先读公开 GitHub Raw，失败回退页面快照；本地能打开不等于生产上线或多浏览器验收。

## 5. 将来切换发布的步骤（需另行批准）

1. 在受保护的 main 提交上建立 `release/web-YYYY.MM.DD.N` 标签；标签必须指向已通过当前基线校验的提交。
2. 管理员配置受保护的 `github-pages` 环境，要求人工审批并限制可部署分支/标签；当前设置未修改。
3. 经明确切页授权后，才把未启用模板复制为 `.github/workflows/pages-release.yml`。模板仅 `workflow_dispatch`，要求发布标签与 `DEPLOY` 确认，不因普通 push 自动上线。
4. 管理员把 Pages 来源从分支切换为 GitHub Actions；这不在仓库文件权限内，必须单独批准。
5. 发布作业重跑 Python 测试、当前源码/制品校验，通过后才上传和部署 `dist/web-site`；环境保护审批是最后门槛。

模板 action 固定到核对过的版本提交，未来启用前仍复核权限与版本。不把 `market-data`、`news-data` 历史合入 main，不改数据分支。

## 6. 回退

- 发布前任一检查失败即停止，生产不变。
- 发布后优先用 `workflow_dispatch` 重新部署上一个已验证 `release/web-*` 标签。
- 紧急回退由管理员把 Pages 来源切回冻结 `gh-pages` 分支。模板不自动改 Pages 设置。
- 不删除 `gh-pages`、`market-data`、`news-data`、旧 V2 或备份，不强推覆盖历史。

## 7. 版本控制与升级原则

历史清单永远不更新。当前清单只跟随经过评审、测试和提交的网页变更；若需要从历史候选恢复文件，也先恢复源码再显式更新当前清单。验证失败时先查明是未经批准的源码差异、清单未同步、历史证据被误改还是构建环境行尾问题，不能用改写历史基线或删除检查来绕过。
