# 中国象棋小 AI

[简体中文](README.md) | [English](README.en.md)

这是一个在浏览器里运行的中国象棋小程序。棋规、训练好的小神经网络和 alpha-beta 搜索都在页面本地执行。页面负责下棋和展示思考过程，对战记录由 Cloudflare Worker 保存。

在线地址：

- Cloudflare Worker（当前主站）：https://xiangqi-records.wordsvideo2025.workers.dev/
- GitHub Pages（仍然可用）：https://kayingai.github.io/xiangqi-ai/

两个地址打开的是同一套页面，读写的也是同一份对战记录。

## 怎么下

- 点击自己的棋子，蓝点是可以走到的位置，再点击目标位置。
- 列 a–i 从左到右（红方视角），行 0–9 从红方底线往上。
- 难度是搜索深度 2、3、4，默认 3。
- 页面支持简体中文、繁體中文和 English。
- 左右分屏可以拖动中间的分割线调整宽度。右侧默认按步骤展示思考和行动过程，也可以切换到传统的步骤列表。

## 三种模式

- **人机对战（真人VS模型）**：你和神经网络对下。
- **真人VS函数**：你和手写评估函数对下。这个函数按子力和位置给局面打分，再配合搜索选步。
- **模型VS函数**：神经网络和手写评估函数自动对弈，双方轮流执红。可以手动发起。页面保持打开时，如果 30 分钟内没有手动发起，会自动开始一局。关闭页面后，这个计时不会继续。

模型VS函数的对局可以单步回放，也可以导出单局数据。

## 对战记录

模型VS函数的一局结束后，记录会保存到 Cloudflare KV。换一个浏览器打开页面，也能看到已经保存的记录。连不上 Cloudflare 时，记录先留在当前浏览器，恢复连接后再补传。

保存时会记下当时的模型版本和公式版本。版本号来自实际内容的 SHA-256，取前 12 位十六进制：

- 模型版本：`nn-7d672d627993`，根据加载的权重计算。
- 公式版本：`fn-6598a215c264`，根据手写评估的子力分、位置表和评估代码计算。

每条记录和回放区都有「导出本局」，下载的 JSON 包含走法、结果、时间、双方执棋、发起方式，以及这两个版本。

记录接口和网站在同一个 Worker 上：

- `GET /records` 列出记录，最多返回 200 局。
- `GET /records/:id` 读取单局。
- `POST /records` 保存一局。单条最大 64 KB，云端最多保留 1000 局。

在 Worker 地址上打开的页面，直接用同一个地址读写记录。GitHub Pages 上的页面会跨域调用这个 Worker。

目前没有登录。打开页面的人看到的是同一份记录。知道接口地址的人可以提交格式正确的记录，但不能改掉或删除已有记录。

## 模型和公式

神经网络是单隐藏层，64 个单元。它模仿的是手写的子力加位置评分，本身不直接输出走法，走哪一步由 alpha-beta 搜索决定。棋力有限。

「公式」指这套手写评估，不是把神经网络压缩成一条短公式。

## 部署

网站和对战记录都由 Worker `xiangqi-records` 提供。配置在 `cloudflare-records/wrangler.jsonc`：

- Worker 代码：`cloudflare-records/worker.js`
- 静态文件：`cloudflare-records/public/`
- KV 绑定：`RECORDS`，命名空间 `xiangqi-match-records`

这个 Worker 已经连接到 GitHub 仓库 `kayingai/xiangqi-ai`。之后推送到 `main`，Cloudflare 会直接部署。

仓库根目录的页面文件，和 `cloudflare-records/public/` 里的副本目前一致。修改网站后，需要把根目录的 `index.html`、`app.js`、`engine.js`、`xiangqi.js`、`i18n.js`、`style.css`、`model-data.js`、`model.json` 同步到 `cloudflare-records/public/`，再推送 `main`。这两处不会自动互相同步。

也可以在 `cloudflare-records/` 目录手动部署：

```bash
npx wrangler deploy
```

手动部署需要有权限的 Cloudflare API token。token 只用于部署，不要写进前端代码。

## 本地打开

直接打开 `index.html` 也可以下棋。权重已经写进 `model-data.js`，用 `file://` 打开也能加载模型。本地打开时，对战记录仍会尝试保存到 Cloudflare；连不上时留在当前浏览器。

也可以起一个静态服务：

```bash
python3 -m http.server 8000
```

然后访问 http://127.0.0.1:8000/ 。

## 文件

- `index.html`、`style.css`、`app.js`：页面、样式和对局流程
- `xiangqi.js`：棋规
- `engine.js`：神经网络评估、手写评估和搜索
- `i18n.js`：简体中文、繁體中文和 English
- `model-data.js`、`model.json`：同一组权重
- `cloudflare-records/`：Worker、部署配置和静态文件副本

## 限制

- 没有实现比赛中的长将、长捉判负。同一局面第三次出现时按和棋处理，超过 300 步也按和棋处理。
- 搜索在页面主线程里进行。深度较高时，个别局面可能让页面暂时不能操作。
- 30 分钟自动开局只在页面打开期间计时。
- Cloudflare KV 的列表是最终一致的，另一个浏览器可能短暂看到稍旧的记录列表。
