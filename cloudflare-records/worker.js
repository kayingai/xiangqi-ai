// 中国象棋小 AI：模型VS函数 对战记录存储（Cloudflare Worker + KV）
// 接口：
//   GET  /records        列出已保存的记录（按开始时间倒序，最多 200 局）
//   GET  /records/:id    读取单局
//   POST /records        保存一局（只接受规定的记录格式）
//   GET  /health         健康检查

const MAX_BODY = 64 * 1024;      // 单条记录最大 64 KB
const MAX_RECORDS = 1000;        // 最多保留的记录数，超出时删除最早的
const MAX_MOVES = 400;
const LIST_LIMIT = 200;

const ALLOWED_ORIGINS = [
  "https://kayingai.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
];

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const h = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.includes(origin) || origin === "null") h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...corsHeaders(request) },
  });
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MOVE_RE = /^[a-i][0-9][a-i][0-9]$/;
const VERSION_RE = /^[a-z]{2,8}-[0-9a-f]{8,64}$/;
const RESULTS = ["neural", "function", "draw", "stopped"];
const TRIGGERS = ["manual", "auto"];

function isInt(n, lo, hi) { return Number.isInteger(n) && n >= lo && n <= hi; }

function validate(rec) {
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return "记录必须是对象";
  if (typeof rec.id !== "string" || !ID_RE.test(rec.id)) return "id 格式不正确";
  if (!isInt(rec.time, 1577836800000, 4102444800000)) return "time 不正确";
  if (rec.endedAt !== undefined && !isInt(rec.endedAt, 1577836800000, 4102444800000)) return "endedAt 不正确";
  if (!TRIGGERS.includes(rec.trigger)) return "trigger 不正确";
  if (typeof rec.neuralRed !== "boolean") return "neuralRed 不正确";
  if (!isInt(rec.depth, 1, 10)) return "depth 不正确";
  if (!RESULTS.includes(rec.result)) return "result 不正确";
  if (!Array.isArray(rec.moves) || rec.moves.length > MAX_MOVES) return "moves 不正确";
  for (const m of rec.moves) if (typeof m !== "string" || !MOVE_RE.test(m)) return "着法格式不正确";
  if (rec.texts !== undefined) {
    if (!Array.isArray(rec.texts) || rec.texts.length !== rec.moves.length) return "texts 不正确";
    for (const t of rec.texts) if (typeof t !== "string" || t.length > 16) return "着法说明过长";
  }
  if (rec.reason !== undefined && (typeof rec.reason !== "string" || rec.reason.length > 40)) return "reason 不正确";
  if (rec.moveCount !== undefined && rec.moveCount !== rec.moves.length) return "moveCount 与 moves 不一致";
  if (typeof rec.modelVersion !== "string" || !VERSION_RE.test(rec.modelVersion)) return "缺少或错误的模型版本";
  if (typeof rec.formulaVersion !== "string" || !VERSION_RE.test(rec.formulaVersion)) return "缺少或错误的公式版本";
  if (rec.versionsBackfilled !== undefined && typeof rec.versionsBackfilled !== "boolean") return "versionsBackfilled 不正确";
  return null;
}

function clean(rec) {
  const out = {
    id: rec.id,
    time: rec.time,
    endedAt: rec.endedAt ?? rec.time,
    trigger: rec.trigger,
    neuralRed: rec.neuralRed,
    depth: rec.depth,
    moves: rec.moves,
    texts: rec.texts ?? rec.moves,
    result: rec.result,
    reason: rec.reason ?? "",
    moveCount: rec.moves.length,
    modelVersion: rec.modelVersion,
    formulaVersion: rec.formulaVersion,
  };
  if (rec.versionsBackfilled) out.versionsBackfilled = true;
  return out;
}

async function listAll(env) {
  const keys = [];
  let cursor;
  do {
    const page = await env.RECORDS.list({ prefix: "rec:", cursor, limit: 1000 });
    keys.push(...page.keys);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return keys;
}

// 记录编号索引。KV 的 list 结果可能延迟更新，直接读索引键可以更快看到刚保存的记录。
const INDEX_KEY = "index";

async function readIndex(env) {
  const idx = await env.RECORDS.get(INDEX_KEY, "json");
  return Array.isArray(idx) ? idx.filter((x) => typeof x === "string" && ID_RE.test(x)) : [];
}

async function addToIndex(env, id) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const idx = await readIndex(env);
    if (idx.includes(id)) return;
    idx.push(id);
    await env.RECORDS.put(INDEX_KEY, JSON.stringify(idx.slice(-MAX_RECORDS * 2)));
    const again = await readIndex(env);
    if (again.includes(id)) return;
  }
}

async function readAll(env) {
  const listed = await listAll(env);
  const names = new Set(listed.map((k) => k.name));
  for (const id of await readIndex(env)) names.add("rec:" + id);
  const keys = Array.from(names).map((name) => ({ name }));
  const out = [];
  for (let i = 0; i < keys.length; i += 25) {
    const chunk = keys.slice(i, i + 25);
    const vals = await Promise.all(chunk.map((k) => env.RECORDS.get(k.name, "json")));
    for (const v of vals) if (v) out.push(v);
  }
  out.sort((a, b) => (b.time - a.time) || String(b.id).localeCompare(String(a.id)));
  return out;
}

async function trim(env) {
  const all = await readAll(env);
  if (all.length <= MAX_RECORDS) return;
  const extra = all.slice(MAX_RECORDS);
  await Promise.all(extra.map((r) => env.RECORDS.delete("rec:" + r.id)));
  const keep = new Set(all.slice(0, MAX_RECORDS).map((r) => r.id));
  const idx = await readIndex(env);
  await env.RECORDS.put(INDEX_KEY, JSON.stringify(idx.filter((id) => keep.has(id))));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request) });

    if (request.method === "GET" && path === "/health") {
      return json(request, { ok: true, service: "xiangqi-match-records" });
    }

    if (request.method === "GET" && path === "/records") {
      const all = await readAll(env);
      return json(request, { ok: true, count: all.length, records: all.slice(0, LIST_LIMIT) });
    }

    const m = path.match(/^\/records\/([^/]+)$/);
    if (request.method === "GET" && m) {
      const id = decodeURIComponent(m[1]);
      if (!ID_RE.test(id)) return json(request, { ok: false, error: "id 格式不正确" }, 400);
      const rec = await env.RECORDS.get("rec:" + id, "json");
      if (!rec) return json(request, { ok: false, error: "未找到" }, 404);
      return json(request, { ok: true, record: rec });
    }

    if (request.method === "POST" && path === "/records") {
      const len = Number(request.headers.get("Content-Length") || "0");
      if (len > MAX_BODY) return json(request, { ok: false, error: "记录过大" }, 413);
      const text = await request.text();
      if (text.length > MAX_BODY) return json(request, { ok: false, error: "记录过大" }, 413);
      let body;
      try { body = JSON.parse(text); } catch (e) { return json(request, { ok: false, error: "JSON 格式不正确" }, 400); }
      const err = validate(body);
      if (err) return json(request, { ok: false, error: err }, 400);
      const rec = clean(body);
      const key = "rec:" + rec.id;
      const existing = await env.RECORDS.get(key, "json");
      if (existing) {
        // 同一局重复提交：保留已存的记录，不覆盖
        return json(request, { ok: true, stored: false, duplicate: true, record: existing });
      }
      rec.savedAt = Date.now();
      await env.RECORDS.put(key, JSON.stringify(rec), { metadata: { time: rec.time } });
      await addToIndex(env, rec.id);
      ctx.waitUntil(trim(env));
      return json(request, { ok: true, stored: true, record: rec }, 201);
    }

    // 其余请求交给静态资源：网站页面、脚本、样式和模型文件
    if (env.ASSETS && (request.method === "GET" || request.method === "HEAD")) {
      return env.ASSETS.fetch(request);
    }
    return json(request, { ok: false, error: "不支持的请求" }, 404);
  },
};
