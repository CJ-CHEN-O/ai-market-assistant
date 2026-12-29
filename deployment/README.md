# 网页构建、验证与发布手册

本目录为统一源码迁移和将来切换发布方式提供工具，不改变当前生产。当前线上仍由 `gh-pages:5c39504` 服务；`main` 和 `refactor/unify-source` 上的工作流都不会部署正式页面。

## 1. 基线与目录

- `web/`：从 `gh-pages:5c39504` 原样提取的 52 个文件，保持根 `index.html`、`.nojekyll` 和 `preview/` 相对结构。
- `deployment/web-5c39504.sha256`：上述基线逐文件 SHA-256。路径相对 `web/`，共 52 项。
- `scripts/web/verify.mjs`：校验源码基线、JSON、外部与内联 JavaScript 语法、本地静态引用和前端敏感内容。
- `scripts/web/build.mjs`：只把基线列出的 `web/` 文件复制到 `dist/web-site/`，生成可审计清单 `dist/web-build-manifest.json`。
- `scripts/web/serve.mjs`：仅监听回环地址的本地预览服务器。
- `.github/workflows/web-validate.yml`：只在拉取请求或手动验证时运行检查，不包含部署步骤，权限仅为 `contents: read`。
- `deployment/pages-release.workflow.yml.example`：**未启用的发布模板**，故意不放在 `.github/workflows/`，复制到那里之前不会成为可运行工作流。
- `dist/`：本地产物，已被 Git 忽略，不得提交。

基线迁移时文件总字节数为 15,502,495。按路径排序的 `sha256sum` 风格内容摘要为 `8392109ba35fcc587554897f4612f999d3b19eb0e609c7630b8ab80b74b62520`，构建清单也记录此值。

## 2. 本地可重复构建与检查

仓库当前不要求安装 npm 或 Python 第三方依赖，使用已有 Node.js、Python 和 Git。

```text
node scripts/web/verify.mjs
node scripts/web/build.mjs
node scripts/web/verify.mjs --artifact dist/web-site
```

构建脚本先拒绝与基线不一致的 `web/`，只清理并重建受保护的 `dist/web-site/`，不触碰源码。构建后逐个比较 52 个文件的路径和内容哈希，并在 `dist/web-build-manifest.json` 记录文件清单、总字节、目录摘要和源提交。清单不含时间戳，同一提交重复构建应得到同一清单哈希。

已有后台单元测试按原样运行：

```text
python3 -m unittest discover -s news
python3 -m unittest discover -s economics
```

`web-validate.yml` 将上述检查放在同一验证作业中，使用固定到完整提交 SHA 的官方 actions。它没有 `push`、定时生产发布或 Pages 权限；本阶段没有推送，所以该工作流尚未在 GitHub 上实际运行。

## 3. 本地预览

先构建，再在单独终端启动：

```text
node scripts/web/serve.mjs --port 4173
```

入口：

- `http://127.0.0.1:4173/`：迁入的默认静态首页，保持原内容和设计。
- `http://127.0.0.1:4173/preview/`：动态行情、快讯、自选和图表入口。
- `http://127.0.0.1:4173/preview/news.html`：新闻、早晚模板简报、人物言论、阅读、单词与笔记入口。
- `http://127.0.0.1:4173/preview/calendar.html`：财经日历和宏观实际值。

服务器默认只读取 `dist/web-site/`，不会自动部署或改写 `web/`。它只绑定 `127.0.0.1` 并拒绝越界路径。`fresh.js` 在本机读取相对路径 `data/news.json`；为不改动原页面基线，预览服务器把 `/preview/data/news.json` 虚拟映射到本机 Git 中的公开 `origin/news-data:news.json`，不把该大文件写入仓库。也可用 `--news-file <导出的公开news.json>` 指定公开导出副本；不要传入个人数据库。

部分动态指标会优先读公开 GitHub Raw，读取失败时回退到页面已有快照，因此本地预览表现受网络和上游数据时间影响。本地页面可打开不等于线上部署已验证。

## 4. 将来切换发布的步骤（需另行批准）

1. 审阅并合并独立开发分支后，在受保护的 `main` 上建立发布标签，例如 `release/web-2026.12.29.1`；标签必须指向已通过检查的提交。
2. 由仓库管理员配置受保护的 `github-pages` 环境，要求人工审批并限制可部署分支/标签；这些设置本阶段未修改。
3. 经明确切换授权后，才把模板复制为 `.github/workflows/pages-release.yml`。模板仅有 `workflow_dispatch`，要求输入受保护的发布标签和 `DEPLOY` 确认，不因普通推送自动上线。
4. 由管理员把 GitHub Pages 来源从分支切换到 GitHub Actions。这是不可由本仓库文件单独完成的外部设置，必须单独批准。
5. 发布作业重新运行单元测试、源码与制品校验，通过后才把 `dist/web-site` 交给官方 Pages 制品上传/部署 actions。环境审批是生产的最后门槛。

模板引用的 actions 已固定到本次核对的版本提交，未来启用前仍应复核版本与权限。任何阶段都不把公开数据分支合入 main，不改 `market-data`、`news-data` 的历史。

## 5. 回滚

- 发布前：任一检查失败都停止，生产不变。
- 发布后：优先从 `workflow_dispatch` 选择上一个已知正常的 `release/web-*` 标签重新部署；新制品不依赖运行中工作区。
- 紧急回退：由管理员把 Pages 来源切回冻结的 `gh-pages` 分支。切换前须确认 Pages 设置权限和分支保护；模板不自动执行此操作。
- 不删除 `gh-pages`、`market-data`、`news-data`、旧 V2 或第一阶段备份，不用强制推送覆盖历史。

## 6. 何时更新基线

本阶段的目标是证明迁移前后字节相同，因此 `scripts/web/build.mjs` 默认要求 `web/` 等于 `gh-pages:5c39504` 清单。以后经批准修改线上源码时，应在同一个功能变更中重新生成并审阅 `deployment/web-5c39504.sha256`，在 CHANGELOG/HANDOVER 说明差异；不要为绕过校验而直接删检查。建议未来给新基线改用新版本文件名并保留旧清单作为历史证据。
