# 对战记录存储（Cloudflare Worker + KV）

线上地址：https://xiangqi-records.wordsvideo2025.workers.dev

- GET /records 列出记录
- GET /records/:id 读取单局
- POST /records 保存一局（校验格式，单条最大 64 KB）

部署：在本目录运行 `npx wrangler deploy`，需要有权限的 Cloudflare API token（只在部署环境中使用，不写入前端代码）。
