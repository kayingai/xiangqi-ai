# 象棋网站与对战记录存储（Cloudflare Worker + 静态资源 + KV）

网站本身也由这个 Worker 提供：https://xiangqi-records.wordsvideo2025.workers.dev/

`public/` 是网站的静态文件副本，内容与仓库根目录一致。修改网站后，把根目录的 index.html、app.js、engine.js、i18n.js、style.css、model-data.js、model.json、xiangqi.js 复制到 `public/`，再部署。

部署在 Worker 上的页面用同源地址访问记录接口；GitHub Pages 上的页面仍然跨域调用这个 Worker。

线上地址：https://xiangqi-records.wordsvideo2025.workers.dev

- GET /records 列出记录
- GET /records/:id 读取单局
- POST /records 保存一局（校验格式，单条最大 64 KB）

部署：在本目录运行 `npx wrangler deploy`，需要有权限的 Cloudflare API token（只在部署环境中使用，不写入前端代码）。
