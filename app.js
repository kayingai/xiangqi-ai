/* 浏览器对弈界面 */
(function () {
  "use strict";
  const X = window.Xiangqi, E = window.XiangqiEngine;
  const { RED, BLACK, PIECE_NAMES } = X;

  const CELL = 56, PAD = 52;
  const W = PAD * 2 + CELL * 8, H = PAD * 2 + CELL * 9;

  const boardEl = document.getElementById("board");
  const statusEl = document.getElementById("status");
  const feedbackEl = document.getElementById("feedback");
  const modelEl = document.getElementById("model-status");
  const listEl = document.getElementById("move-list");

  const state = {
    pos: new X.Position(),
    human: RED,
    flipped: false,
    depth: 3,
    engine: "neural",
    selected: null,
    legal: [],
    records: [],      // {mv, keyBefore, text, side}
    over: false,
    resultText: "",
    thinking: false,
    lastMove: null,
    hintMove: null,
    gameId: 0,
    pendingAi: null,   // AI 已决定但尚未落子（等待右侧步骤播放完）
    presenting: false,
    mode: "hvsn",      // hvsn 真人VS模型 | hvsf 真人VS函数 | mvsf 模型VS函数
  };

  let neural = null;
  let neuralInfo = "";
  let loadedModel = null;   // 实际加载的模型权重，用于计算模型版本

  // ---------- 模型加载 ----------
  function loadModel() {
    try {
      if (window.XIANGQI_MODEL && window.XIANGQI_MODEL.W1) {
        neural = new E.NeuralEval(window.XIANGQI_MODEL);
        loadedModel = window.XIANGQI_MODEL;
        neuralInfo = "已加载（内嵌权重，隐藏层 " + neural.hidden + "）";
        return;
      }
    } catch (e) {
      neuralInfo = "内嵌权重读取失败：" + e.message;
    }
    // 备用：通过 fetch 读取 model.json（需要 http 服务，file:// 下通常会被拦截）
    if (typeof fetch === "function") {
      fetch("model.json").then((r) => r.json()).then((m) => {
        neural = new E.NeuralEval(m);
        loadedModel = m;
        computeVersions().then(() => { renderMatchPanel(); syncCloud(); });
        modelEl.textContent = "已加载（model.json，隐藏层 " + neural.hidden + "）";
        updateStatus();
        render();
      }).catch(() => {
        neural = null;
        state.engine = "heuristic";
        modelEl.textContent = "未能加载模型，已改用手写评估";
        syncButtons();
        renderInference();
      });
      neuralInfo = "正在尝试读取 model.json…";
    } else {
      neuralInfo = "未能加载模型";
    }
  }

  function evalFn(pos) {
    if (state.engine === "neural" && neural) return neural.score(pos);
    return E.heuristicEval(pos);
  }

  // 模型VS函数模式下，棋盘显示的是对战或回放的局面
  function viewPos() { return state.mode === "mvsf" ? matchDisplay() : null; }

  // ---------- 坐标 ----------
  function xy(r, c) {
    const dr = state.flipped ? 9 - r : r;
    const dc = state.flipped ? 8 - c : c;
    return [PAD + dc * CELL, PAD + dr * CELL];
  }

  function drawLines() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    const line = (x1, y1, x2, y2, w) => {
      const l = document.createElementNS(ns, "line");
      l.setAttribute("x1", x1); l.setAttribute("y1", y1);
      l.setAttribute("x2", x2); l.setAttribute("y2", y2);
      l.setAttribute("stroke", "#6b3f12");
      l.setAttribute("stroke-width", w || 1.5);
      svg.appendChild(l);
    };
    const P = (r, c) => xy(r, c);
    for (let r = 0; r < 10; r++) { const a = P(r, 0), b = P(r, 8); line(a[0], a[1], b[0], b[1]); }
    for (let c = 0; c < 9; c++) {
      const a = P(0, c), b = P(9, c);
      if (c === 0 || c === 8) line(a[0], a[1], b[0], b[1]);
      else {
        const m1 = P(4, c), m2 = P(5, c);
        line(a[0], a[1], m1[0], m1[1]);
        line(m2[0], m2[1], b[0], b[1]);
      }
    }
    // 九宫斜线
    let a = P(0, 3), b = P(2, 5); line(a[0], a[1], b[0], b[1]);
    a = P(0, 5); b = P(2, 3); line(a[0], a[1], b[0], b[1]);
    a = P(7, 3); b = P(9, 5); line(a[0], a[1], b[0], b[1]);
    a = P(7, 5); b = P(9, 3); line(a[0], a[1], b[0], b[1]);
    // 外边框
    a = P(0, 0); b = P(9, 8);
    const rect = document.createElementNS(ns, "rect");
    rect.setAttribute("x", Math.min(a[0], b[0]) - 6);
    rect.setAttribute("y", Math.min(a[1], b[1]) - 6);
    rect.setAttribute("width", CELL * 8 + 12);
    rect.setAttribute("height", CELL * 9 + 12);
    rect.setAttribute("fill", "none");
    rect.setAttribute("stroke", "#6b3f12");
    rect.setAttribute("stroke-width", 3);
    svg.appendChild(rect);
    // 楚河汉界
    const t1 = document.createElementNS(ns, "text");
    const mid1 = P(4.5, 2), mid2 = P(4.5, 6);
    for (const [pt, txt] of [[mid1, state.flipped ? "汉界" : "楚河"], [mid2, state.flipped ? "楚河" : "汉界"]]) {
      const t = document.createElementNS(ns, "text");
      t.setAttribute("x", pt[0]); t.setAttribute("y", pt[1] + 8);
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("font-size", "24");
      t.setAttribute("fill", "#6b3f12");
      t.setAttribute("font-family", "KaiTi, STKaiti, serif");
      t.textContent = txt;
      svg.appendChild(t);
    }
    return svg;
  }

  function render() {
    boardEl.style.width = W + "px";
    boardEl.style.height = H + "px";
    boardEl.innerHTML = "";
    boardEl.appendChild(drawLines());

    // 坐标标注：下方为列 a-i，左侧为行 0-9（均为红方视角的固定含义）
    for (let c = 0; c < 9; c++) {
      const [x] = xy(9, c);
      const el = document.createElement("div");
      el.className = "coord";
      el.textContent = String.fromCharCode(97 + c);
      el.style.left = x + "px";
      el.style.top = (H - 16) + "px";
      boardEl.appendChild(el);
    }
    for (let r = 0; r < 10; r++) {
      const [, y] = xy(r, 0);
      const el = document.createElement("div");
      el.className = "coord";
      el.textContent = String(9 - r);
      el.style.left = "16px";
      el.style.top = y + "px";
      boardEl.appendChild(el);
    }

    const vp = viewPos();
    const b = vp ? vp.board : state.pos.board;
    const lastMv = vp ? vp.lastMove : state.lastMove;
    const checkSide = vp ? (vp.inCheck ? vp.side : 0) : (!state.over && state.pos.inCheck() ? state.pos.side : 0);
    const checkedKing = checkSide ? state.pos.findKing(checkSide) : null;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const p = b[r][c];
        if (p === ".") continue;
        const el = document.createElement("div");
        const red = X.colorOf(p) === RED;
        el.className = "piece " + (red ? "red" : "black");
        el.textContent = PIECE_NAMES[p];
        el.dataset.r = r; el.dataset.c = c;
        const [x, y] = xy(r, c);
        el.style.left = x + "px"; el.style.top = y + "px";
        if (!vp && state.selected && state.selected[0] === r && state.selected[1] === c) el.classList.add("selected");
        if (lastMv && ((lastMv[0] === r && lastMv[1] === c) || (lastMv[2] === r && lastMv[3] === c)))
          el.classList.add("last");
        if (checkedKing && checkedKing[0] === r && checkedKing[1] === c) el.classList.add("incheck");
        boardEl.appendChild(el);
      }
    }
    if (state.hintMove && !vp) {
      for (const [r, c] of [[state.hintMove[0], state.hintMove[1]], [state.hintMove[2], state.hintMove[3]]]) {
        const el = document.createElement("div");
        el.className = "ring";
        const [x, y] = xy(r, c);
        el.style.left = x + "px"; el.style.top = y + "px";
        el.style.borderColor = "rgba(46, 125, 50, 0.9)";
        boardEl.appendChild(el);
      }
    }
    if (state.selected && !vp) {
      for (const mv of state.legal) {
        if (mv[0] !== state.selected[0] || mv[1] !== state.selected[1]) continue;
        const target = b[mv[2]][mv[3]];
        const el = document.createElement("div");
        el.className = target === "." ? "dot" : "ring";
        const [x, y] = xy(mv[2], mv[3]);
        el.style.left = x + "px"; el.style.top = y + "px";
        boardEl.appendChild(el);
      }
    }
    renderList();
    renderInference();
  }


  // ---------- 右侧：教学式分步演示 ----------
  const inferBody = document.getElementById("infer-body");
  const inferMode = document.getElementById("infer-mode");
  const PLANE_INFO = [
    ["K", "红帅", true], ["A", "红仕", true], ["B", "红相", true], ["N", "红马", true], ["R", "红车", true], ["C", "红炮", true], ["P", "红兵", true],
    ["k", "黑将", false], ["a", "黑士", false], ["b", "黑象", false], ["n", "黑马", false], ["r", "黑车", false], ["c", "黑炮", false], ["p", "黑卒", false],
  ];
  const MATE = E.MATE;
  let suggestCache = null;   // {key, decision}
  let thinkToken = 0;
  let pendingThink = null;
  let svgSeq = 0;
  const teach = { step: 0, focus: false, playing: false, timer: null, candOpen: false, planesOpen: false };
  const STAGE_NAMES = ["看到棋盘", "变成数字", "隐藏层计算", "得到局面分数", "试走每一步", "选出行动"];

  function fmt(v, d) { return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d); }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function signed(v) { return (v > 0 ? "+" : "") + v; }
  function isMate(v) { return Math.abs(v) > MATE - 1000; }
  function scoreText(v) {
    if (isMate(v)) return v > 0 ? "必胜（将死对方）" : "必败（被将死）";
    return signed(v);
  }
  function engineName(kind) { return kind === "neural" ? "神经网络" : "手写评估"; }

  function planeHtml(x, i) {
    const [ch, name, red] = PLANE_INFO[i];
    let cells = "", cnt = 0;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const on = x[i * 90 + r * 9 + c] !== 0;
        if (on) cnt++;
        cells += '<i class="' + (on ? (red ? "on r" : "on b") : "") + '"></i>';
      }
    }
    return '<div class="plane" title="' + name + '所在的格子为 1，其余为 0；共 ' + cnt + ' 个"><div class="plane-grid">' + cells +
      '</div><div class="plane-name ' + (red ? "r" : "b") + '">' + name + ' ×' + cnt + '</div></div>';
  }

  // 中文记谱：红方用一至九（从红方右侧数起），黑方用 1 至 9（从黑方右侧数起）
  const CN_NUM = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  function fileLabel(side, c) { return side === RED ? CN_NUM[9 - c] : String(c + 1); }
  function numLabel(side, n) { return side === RED ? CN_NUM[n] : String(n); }
  function chineseMove(board, mv) {
    const [fr, fc, tr, tc] = mv;
    const p = board[fr][fc];
    if (p === ".") return X.moveToStr(mv);
    const side = X.colorOf(p);
    const name = PIECE_NAMES[p];
    const rows = [];
    for (let r = 0; r < 10; r++) if (board[r][fc] === p) rows.push(r);
    rows.sort((a, b) => side === RED ? a - b : b - a);
    let prefix;
    if (rows.length >= 2) {
      const idx = rows.indexOf(fr);
      let tag;
      if (rows.length === 2) tag = idx === 0 ? "前" : "后";
      else if (rows.length === 3) tag = ["前", "中", "后"][idx];
      else tag = numLabel(side, idx + 1);
      prefix = tag + name;
    } else prefix = name + fileLabel(side, fc);
    if (tr === fr) return prefix + "平" + fileLabel(side, tc);
    const forward = side === RED ? tr < fr : tr > fr;
    const action = forward ? "进" : "退";
    const straight = "RKCP".includes(p.toUpperCase());
    if (straight) return prefix + action + numLabel(side, Math.abs(tr - fr));
    return prefix + action + fileLabel(side, tc);
  }
  function moveLabel(board, mv) {
    const cap = board[mv[2]][mv[3]];
    return chineseMove(board, mv) + (cap !== "." ? "（吃" + PIECE_NAMES[cap] + "）" : "");
  }

  function verdictOf(score, stm) {
    const a = Math.abs(score);
    if (a <= 30) return "双方大致均势";
    if (a <= 150) return score > 0 ? stm + "略占优势" : stm + "略处下风";
    if (a <= 400) return score > 0 ? stm + "明显占优" : stm + "明显处于劣势";
    return score > 0 ? stm + "优势很大" : stm + "劣势很大";
  }

  function snapshot(pos) { return { board: pos.board.map((r) => r.slice()), side: pos.side }; }
  function restore(snap) { return new X.Position(snap.board, snap.side); }

  function currentEvalFn(kind) {
    if (kind === "neural" && neural) return (p) => neural.score(p);
    return E.heuristicEval;
  }

  /* 对某个局面做一次与 AI 选棋相同的搜索，并记录每个候选走法的分数 */
  function analyze(snap, histKeys, depth, kind) {
    const pos = restore(snap);
    const searcher = new E.Searcher(currentEvalFn(kind), depth);
    const t0 = performance.now();
    const res = searcher.analyzeRoot(pos, depth, histKeys);
    const [mv, val] = new E.Searcher(currentEvalFn(kind), depth).choose(restore(snap), depth, histKeys);
    const ms = performance.now() - t0;
    const cands = res.candidates.map((c) => ({ mv: c.mv, score: c.score, bound: c.bound, exact: c.exact, order: c.order }));
    if (cands.length > 1) {
      const top = cands[0].score;
      for (let i = 1; i < cands.length; i++) {
        const c = cands[i];
        if (c.score !== top) break;
        if (c.bound === "upper") {
          c.exact = searcher.exactRootScore(restore(snap), c.mv, depth, histKeys);
          c.bound = "exact";
          c.score = c.exact;
        }
      }
      cands.sort((a, b) => (b.score - a.score) || (a.order - b.order));
    }
    return {
      board: snap.board, side: snap.side, depth, engine: kind,
      candidates: cands,
      chosen: mv, chosenScore: val,
      analysisMove: res.move, analysisScore: res.score,
      agree: !!mv && !!res.move && X.sameMove(mv, res.move) && val === res.score,
      ms, nodes: res.nodes,
    };
  }

  function recordAiDecision(snap, histKeys, played, playedScore) {
    const kind = state.engine === "neural" && neural ? "neural" : "heuristic";
    const d = analyze(snap, histKeys, state.depth, kind);
    d.kind = "ai";
    d.played = played;
    d.playedScore = playedScore;
    d.ply = state.records.length + 1;
    return d;
  }

  function lastAiRecord() {
    const last = state.records[state.records.length - 1];
    if (last && last.side !== state.human && last.decision) return last;
    return null;
  }

  // ---------- 小棋盘 ----------
  function miniBoard(board, opts) {
    opts = opts || {};
    const cell = opts.cell || 17, pad = opts.pad || 11;
    const flipped = opts.flipped === undefined ? state.flipped : opts.flipped;
    const Wd = pad * 2 + cell * 8, Ht = pad * 2 + cell * 9;
    const uid = "ar" + (++svgSeq);
    const P = (r, c) => [pad + (flipped ? 8 - c : c) * cell, pad + (flipped ? 9 - r : r) * cell];
    let s = '<svg class="mini-board" viewBox="0 0 ' + Wd + ' ' + Ht + '" width="' + Wd + '" height="' + Ht + '" role="img" aria-label="棋盘示意">';
    s += '<rect x="0" y="0" width="' + Wd + '" height="' + Ht + '" rx="4" fill="#f3d79a"/>';
    const ln = (a, b) => '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="#7a4a1d" stroke-width="0.8"/>';
    for (let r = 0; r < 10; r++) s += ln(P(r, 0), P(r, 8));
    for (let c = 0; c < 9; c++) {
      if (c === 0 || c === 8) s += ln(P(0, c), P(9, c));
      else { s += ln(P(0, c), P(4, c)); s += ln(P(5, c), P(9, c)); }
    }
    s += ln(P(0, 3), P(2, 5)) + ln(P(0, 5), P(2, 3)) + ln(P(7, 3), P(9, 5)) + ln(P(7, 5), P(9, 3));
    const o1 = P(0, 0), o2 = P(9, 8);
    s += '<rect x="' + (Math.min(o1[0], o2[0]) - 3) + '" y="' + (Math.min(o1[1], o2[1]) - 3) + '" width="' + (cell * 8 + 6) + '" height="' + (cell * 9 + 6) + '" fill="none" stroke="#7a4a1d" stroke-width="1.6"/>';
    const arrows = opts.arrows || [];
    const moved = new Set();
    arrows.forEach((a) => { moved.add(a.mv[2] + "," + a.mv[3]); });
    const rad = cell * 0.44;
    for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (p === ".") continue;
      const [x, y] = P(r, c);
      const red = X.colorOf(p) === RED;
      const ghost = arrows.length && arrows.some((a) => a.mv[2] === r && a.mv[3] === c) && arrows.every((a) => !(a.mv[0] === r && a.mv[1] === c));
      s += '<circle cx="' + x + '" cy="' + y + '" r="' + rad.toFixed(1) + '" fill="' + (ghost ? "#f8e6bd" : "#fff6df") + '" stroke="' + (red ? "#c62828" : "#1f1f1f") + '" stroke-width="1"' + (ghost ? ' stroke-dasharray="2 1.5" opacity="0.8"' : "") + '/>';
      s += '<text x="' + x + '" y="' + (y + cell * 0.17).toFixed(1) + '" text-anchor="middle" font-size="' + (cell * 0.56).toFixed(1) + '" font-weight="700" fill="' + (red ? "#c62828" : "#1f1f1f") + '"' + (ghost ? ' opacity="0.55"' : "") + '>' + PIECE_NAMES[p] + '</text>';
    }
    if (arrows.length) {
      s += '<defs>';
      arrows.forEach((a, i) => {
        s += '<marker id="' + uid + "-" + i + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="' + a.color + '"/></marker>';
      });
      s += '</defs>';
      arrows.forEach((a, i) => {
        const [x1, y1] = P(a.mv[0], a.mv[1]), [x2, y2] = P(a.mv[2], a.mv[3]);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
        const ex = x2 - dx / len * rad * 1.15, ey = y2 - dy / len * rad * 1.15;
        const sx = x1 + dx / len * rad * 0.6, sy = y1 + dy / len * rad * 0.6;
        s += '<line x1="' + sx.toFixed(1) + '" y1="' + sy.toFixed(1) + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '" stroke="' + a.color + '" stroke-width="' + (a.width || 2.2) + '" stroke-linecap="round" marker-end="url(#' + uid + "-" + i + ')"' + (a.dash ? ' stroke-dasharray="4 2"' : "") + ' opacity="' + (a.opacity || 0.95) + '"/>';
        if (a.label) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          s += '<circle cx="' + mx.toFixed(1) + '" cy="' + my.toFixed(1) + '" r="6" fill="' + a.color + '" stroke="#fff" stroke-width="1"/>';
          s += '<text x="' + mx.toFixed(1) + '" y="' + (my + 3).toFixed(1) + '" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">' + a.label + '</text>';
        }
      });
    }
    s += '</svg>';
    return s;
  }

  // ---------- 各阶段 ----------
  function stageWrap(n, title, principle, body, extraClass) {
    return '<section class="tstage' + (extraClass ? " " + extraClass : "") + '" id="tstage-' + n + '" data-stage="' + n + '">' +
      '<div class="tstage-head"><span class="tstage-no">' + n + '</span><span class="tstage-title">' + title + '</span></div>' +
      '<p class="tstage-principle">' + principle + '</p>' +
      '<div class="tstage-body">' + body + '</div></section>';
  }

  function countPieces(board) {
    let red = 0, black = 0;
    for (const row of board) for (const p of row) if (p !== ".") { if (X.colorOf(p) === RED) red++; else black++; }
    return { red, black };
  }

  function stage1(ctx) {
    const stm = ctx.side === RED ? "红方" : "黑方";
    const cnt = countPieces(ctx.board);
    let body = '<div class="s1"><div class="s1-board">' + miniBoard(ctx.board, { cell: 20, pad: 12 }) + '</div>';
    body += '<div class="s1-info">';
    body += '<div class="s1-row"><span>观察的局面</span><b>' + esc(ctx.posLabel) + '</b></div>';
    body += '<div class="s1-row"><span>轮到</span><b class="' + (ctx.side === RED ? "c-red" : "c-black") + '">' + stm + '（' + (ctx.moverIsAI ? "AI" : "你") + '）</b></div>';
    body += '<div class="s1-row"><span>棋子</span><b><span class="c-red">红 ' + cnt.red + '</span> · <span class="c-black">黑 ' + cnt.black + '</span></b></div>';
    body += '<div class="s1-row"><span>往后看</span><b>' + ctx.depth + ' 层</b></div>';
    body += '</div></div>';
    body += '<p class="tstage-note">' + esc(ctx.decisionLabel) + '。整个演示都围绕这个局面展开。</p>';
    return stageWrap(1, "看到棋盘", "一切从棋盘上的局面开始：每个棋子在哪里，以及轮到谁走。", body);
  }

  function stage2(ctx) {
    if (!neural) return stageWrap(2, "变成数字", "神经网络不能直接看棋盘，要先把局面变成一串数字。", '<p class="tstage-note">神经网络尚未加载。</p>');
    const pos = new X.Position(ctx.board, ctx.side);
    const t = neural.inspect(pos);
    ctx.trace = t;
    const x = t.x;
    // 示例：选一张有棋子的平面
    let ex = 5;
    const cntOf = (i) => Math.round(x[14 * 90 + 1 + i] * 5);
    if (!cntOf(ex)) { for (let i = 0; i < 14; i++) if (cntOf(i)) { ex = i; break; } }
    let cells = "";
    for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
      const on = x[ex * 90 + r * 9 + c] !== 0;
      cells += '<i class="' + (on ? (PLANE_INFO[ex][2] ? "on r" : "on b") : "") + '">' + (on ? "1" : "") + '</i>';
    }
    let body = '<div class="s2-flow">';
    body += '<div class="s2-src">' + miniBoard(ctx.board, { cell: 13, pad: 8 }) + '<span>棋盘</span></div>';
    body += '<div class="s2-arrow">→<small>每种棋子<br>一张表</small></div>';
    body += '<div class="s2-plane"><div class="num-grid">' + cells + '</div><span>' + PLANE_INFO[ex][1] + '的位置表<br>有子 = 1，空 = 0</span></div>';
    body += '</div>';
    body += '<div class="s2-sub">14 张位置表（每种棋子一张，数字是这种棋子的个数）</div><div class="chips">';
    for (let i = 0; i < 14; i++) {
      const [ch, name, red] = PLANE_INFO[i];
      body += '<span class="chip ' + (red ? "r" : "b") + (cntOf(i) ? "" : " zero") + '"><b>' + PIECE_NAMES[ch] + '</b><small>' + cntOf(i) + '</small></span>';
    }
    body += '</div>';
    const sideVal = x[14 * 90];
    const mat = x[x.length - 1];
    body += '<div class="s2-sub">另外 16 个数字</div><div class="extras">';
    body += '<div class="extra"><span>轮到谁走</span><b>' + fmt(sideVal, 0) + '</b><small>' + (sideVal === 1 ? "红方走记 1" : "黑方走记 0") + '</small></div>';
    body += '<div class="extra"><span>各兵种数量</span><b>14 个</b><small>每种数量 ÷ 5</small></div>';
    body += '<div class="extra"><span>子力差</span><b>' + fmt(mat, 2) + '</b><small>从走子方看</small></div>';
    body += '</div>';
    body += '<div class="s2-total">合计 <b>14 × 90 + 16 = ' + x.length + '</b> 个数字，其中 <b>' + t.nonzero + '</b> 个不是 0。这就是网络的输入。</div>';
    body += '<details class="net-details" id="planes-details"' + (teach.planesOpen ? " open" : "") + '><summary>展开 14 张位置表</summary><div class="planes">';
    for (let i = 0; i < 14; i++) body += planeHtml(x, i);
    body += '</div></details>';
    return stageWrap(2, "变成数字", "网络只认识数字：把每种棋子的位置分别记成一张 0/1 表，再加上轮到谁走等信息。", body);
  }

  function hiddenGrid(t) {
    let maxAct = 0;
    for (let j = 0; j < t.act.length; j++) maxAct = Math.max(maxAct, t.act[j]);
    let html = '<div class="hidden-grid">';
    for (let j = 0; j < t.act.length; j++) {
      const a = t.act[j];
      const on = a > 0;
      const alpha = on && maxAct > 0 ? 0.18 + 0.82 * (a / maxAct) : 0;
      const style = on ? ' style="background:rgba(30,100,200,' + alpha.toFixed(3) + ');color:' + (alpha > 0.55 ? "#fff" : "#1a2a44") + '"' : "";
      const tip = "单元 " + (j + 1) + "：加权和 " + fmt(t.pre[j], 3) + "，ReLU 后 " + fmt(a, 3) + "，输出权重 " + fmt(t.W2[j], 3) + "，贡献 " + fmt(t.contrib[j], 3);
      html += '<div class="hcell' + (on ? "" : " off") + '"' + style + ' title="' + esc(tip) + '">' + (j + 1) + '</div>';
    }
    return html + '</div>';
  }

  function stage3(ctx) {
    const t = ctx.trace;
    if (!t) return stageWrap(3, "隐藏层计算", "每个隐藏单元把输入加权求和，再用 ReLU 去掉负数。", '<p class="tstage-note">神经网络尚未加载。</p>');
    // 示例单元：激活最强的那个
    let best = 0;
    for (let j = 1; j < t.act.length; j++) if (t.act[j] > t.act[best]) best = j;
    let body = '<div class="s3">';
    body += '<div class="s3-in"><b>' + t.x.length + '</b><span>个输入<br>数字</span></div>';
    body += '<div class="s3-arrow">→<small>各自<br>加权求和</small></div>';
    body += '<div class="s3-grid">' + hiddenGrid(t) + '<span>64 个隐藏单元</span></div>';
    body += '</div>';
    body += '<div class="legend"><span><i class="lg on"></i>激活（蓝色越深越强）</span><span><i class="lg off"></i>未激活（≤ 0）</span><span>本次激活 <b>' + t.activeCount + '</b> / 64</span></div>';
    const pre = t.pre[best], act = t.act[best];
    body += '<div class="relu"><div class="relu-title">以激活最强的单元 ' + (best + 1) + ' 为例</div>';
    body += '<div class="relu-line"><span class="rbox">加权和<br><b>' + fmt(pre, 3) + '</b></span><span class="rarrow">→ ReLU →</span><span class="rbox ' + (act > 0 ? "lit" : "") + '">保留<br><b>' + fmt(act, 3) + '</b></span></div>';
    body += '<div class="relu-rule">ReLU 规则：加权和大于 0 就原样保留，小于等于 0 就变成 0（这个单元不激活）。</div></div>';
    return stageWrap(3, "隐藏层计算", "64 个隐藏单元各自给输入数字加权求和，再用 ReLU 把负数变成 0，得到一组“激活值”。", body);
  }

  function stage4(ctx) {
    const t = ctx.trace;
    const stm = ctx.side === RED ? "红方" : "黑方";
    if (!t) {
      const h = E.heuristicEval(new X.Position(ctx.board, ctx.side));
      return stageWrap(4, "得到局面分数", "网络把隐藏层的结果汇总成一个分数。", '<div class="score-box"><div class="score-num">' + signed(h) + '</div></div><p class="tstage-note">神经网络尚未加载，这里是手写评估的分数。</p>');
    }
    const score = t.score;
    const pct = Math.max(-100, Math.min(100, t.raw * 100));
    let sumC = 0;
    for (let j = 0; j < t.contrib.length; j++) sumC += t.contrib[j];
    let body = '<div class="s4-flow">';
    body += '<div class="fbox"><b>64</b><span>个激活值<br>各乘输出权重</span></div><div class="farrow">→<small>相加</small></div>';
    body += '<div class="fbox"><b>' + fmt(t.z, 3) + '</b><span>z<br>含偏置 ' + fmt(t.b2, 3) + '</span></div><div class="farrow">→<small>tanh</small></div>';
    body += '<div class="fbox"><b>' + fmt(t.raw, 3) + '</b><span>压缩到<br>−1 到 1</span></div><div class="farrow">→<small>换算</small></div>';
    body += '<div class="fbox out"><b>' + signed(score) + '</b><span>局面<br>分数</span></div>';
    body += '</div>';
    body += '<div class="score-box"><div class="score-num ' + (score > 0 ? "pos" : score < 0 ? "neg" : "") + '" id="net-score" data-score="' + score + '">' + signed(score) + '</div>';
    body += '<div class="meter"><span class="meter-mid"></span><span class="meter-mark" style="left:' + (50 + pct / 2).toFixed(2) + '%"></span></div>';
    body += '<div class="meter-labels"><span>← 不利于' + stm + '</span><span>0</span><span>利于' + stm + ' →</span></div></div>';
    body += '<p class="tstage-note center">从<b>' + stm + '</b>（当前走子方）的角度看：<b>' + verdictOf(score, stm) + '</b>。正分表示' + stm + '占优，负分表示吃亏。</p>';
    const order = Array.from(t.contrib.keys()).sort((a, b) => Math.abs(t.contrib[b]) - Math.abs(t.contrib[a])).slice(0, 5);
    let maxC = 0;
    for (const j of order) maxC = Math.max(maxC, Math.abs(t.contrib[j]));
    body += '<details class="net-details"><summary>哪些隐藏单元对分数影响最大</summary><div class="contribs">';
    for (const j of order) {
      const c = t.contrib[j];
      const w = maxC > 0 ? Math.abs(c) / maxC * 50 : 0;
      body += '<div class="crow"><span class="clabel">单元 ' + (j + 1) + '</span><span class="cbar"><span class="cfill ' + (c >= 0 ? "pos" : "neg") +
        '" style="' + (c >= 0 ? "left:50%;" : "right:50%;") + 'width:' + w.toFixed(1) + '%"></span></span><span class="cval">' + fmt(c, 3) + '</span></div>';
    }
    body += '</div><p class="help">所有单元的贡献相加（' + fmt(sumC, 3) + '）再加上偏置，就是 z。</p></details>';
    body += '<div class="bridge"><b>注意：</b>神经网络到这里就结束了。它只给<b>局面</b>打分，<b>不会直接说出该走哪一步</b>。要决定走法，需要下一步的搜索。</div>';
    if (ctx.kind !== "neural") body += '<p class="tstage-note warn-text">当前 AI 选用手写评估来打分，上面的网络分数只用于观察；第 5、6 步的搜索分数来自手写评估（这个局面为 ' + signed(E.heuristicEval(new X.Position(ctx.board, ctx.side))) + '）。</p>';
    return stageWrap(4, "得到局面分数", "把激活的隐藏单元按各自的输出权重加起来，再压缩、换算，得到一个表示局面好坏的分数。", body);
  }

  function candScoreText(c) {
    if (c.bound === "upper") return "≤ " + scoreText(c.score);
    return scoreText(c.score);
  }

  function barWidth(v, lo, hi) {
    if (isMate(v)) return v > 0 ? 100 : 2;
    if (hi === lo) return 50;
    return 4 + 96 * (v - lo) / (hi - lo);
  }

  const CAND_COLORS = ["#e65100", "#1565c0", "#2e7d32", "#6a1b9a"];

  function stage5(ctx) {
    const d = ctx.decision;
    const principle = "搜索把每种合法走法都试走一遍，往后推演 " + ctx.depth + " 层，末端的局面交给" + (ctx.kind === "neural" ? "神经网络" : "手写评估") + "打分，再把分数换算回当前走子方。";
    if (!d) {
      return stageWrap(5, "试走每一步", principle, '<p class="tstage-note">' + esc(ctx.pendingText || "正在比较各种走法…") + '</p>', "pending");
    }
    const stm = d.side === RED ? "红方" : "黑方";
    const chosen = d.played || d.chosen;
    const cands = d.candidates;
    const top = cands.slice(0, 4);
    let body = '<div class="decision-tag ' + (d.kind === "ai" ? "past" : "suggest") + '">' + esc(ctx.decisionLabel) + '</div>';
    body += '<p class="tstage-note">轮到<b>' + stm + '</b>走，共有 <b>' + cands.length + '</b> 种合法走法。分数从' + stm + '的角度看，越高越好。</p>';
    // 总览：在棋盘上画出前几名的走法
    const arrows = top.map((c, i) => ({ mv: c.mv, color: CAND_COLORS[i], width: chosen && X.sameMove(c.mv, chosen) ? 3 : 2, label: String(i + 1), dash: !(chosen && X.sameMove(c.mv, chosen)) })).reverse();
    body += '<div class="s5-overview"><div>' + miniBoard(d.board, { cell: 18, pad: 11, arrows }) + '</div><div class="s5-legend">';
    top.forEach((c, i) => {
      body += '<div class="s5-li"><i style="background:' + CAND_COLORS[i] + '">' + (i + 1) + '</i><span>' + esc(moveLabel(d.board, c.mv)) + '</span><b>' + esc(candScoreText(c)) + '</b></div>';
    });
    body += '<div class="help">箭头是排名前 ' + top.length + ' 的走法，实线是第 1 名。</div></div></div>';

    const finite = cands.map((c) => c.score).filter((v) => !isMate(v));
    const lo = Math.min.apply(null, finite.length ? finite : [0]);
    const hi = Math.max.apply(null, finite.length ? finite : [1]);
    body += '<div class="bars">';
    top.forEach((c, i) => {
      const isChosen = chosen && X.sameMove(c.mv, chosen);
      const w = barWidth(c.score, lo, hi);
      body += '<div class="bar-row' + (isChosen ? " chosen" : "") + '" data-move="' + X.moveToStr(c.mv) + '" data-score="' + c.score + '" data-bound="' + c.bound + '">';
      body += '<div class="bar-thumb">' + miniBoard(d.board, { cell: 9, pad: 5, arrows: [{ mv: c.mv, color: CAND_COLORS[i], width: 2 }] }) + '</div>';
      body += '<div class="bar-main"><div class="bar-name"><span class="bar-rank" style="background:' + CAND_COLORS[i] + '">' + (i + 1) + '</span><b>' + esc(moveLabel(d.board, c.mv)) + '</b><small>' + X.moveToStr(c.mv) + '</small>' +
        (isChosen ? '<span class="cand-flag">' + (d.kind === "ai" ? "已选" : "最佳") + '</span>' : "") + '</div>';
      body += '<div class="bar-track"><div class="bar-fill' + (c.bound === "upper" ? " upper" : "") + '" style="width:' + w.toFixed(1) + '%;background:' + CAND_COLORS[i] + '"></div></div></div>';
      body += '<div class="bar-score">' + esc(candScoreText(c)) + '</div></div>';
    });
    body += '</div>';
    if (cands.length > top.length) {
      body += '<details class="net-details" id="cand-details"' + (teach.candOpen ? " open" : "") + '><summary>查看全部 ' + cands.length + ' 种走法</summary><ol class="cand-list" id="cand-list">';
      cands.forEach((c, i) => {
        const isChosen = chosen && X.sameMove(c.mv, chosen);
        body += '<li class="cand' + (isChosen ? " chosen" : "") + '" data-move="' + X.moveToStr(c.mv) + '" data-score="' + c.score + '" data-bound="' + c.bound + '">' +
          '<span class="cand-rank">' + (i + 1) + '</span>' +
          '<span class="cand-move"><b>' + esc(moveLabel(d.board, c.mv)) + '</b><small>' + X.moveToStr(c.mv) + '</small></span>' +
          '<span class="cand-score">' + esc(candScoreText(c)) + '</span>' +
          (isChosen ? '<span class="cand-flag">' + (d.kind === "ai" ? "已选" : "最佳") + '</span>' : '') +
          '</li>';
      });
      body += '</ol></details>';
    }
    if (cands.some((c) => c.bound === "upper")) {
      body += '<p class="help">带 “≤” 的分数是搜索为了加快速度提前停止计算时得到的上限：真实分数不会更高，但可能更低。斜纹柱表示上限。</p>';
    }
    body += '<p class="help">这里的分数是往后看 ' + d.depth + ' 层之后的结果，和第 4 步只看当前局面的分数不是一回事。</p>';
    return stageWrap(5, "试走每一步", principle, body);
  }

  function stage6(ctx) {
    const d = ctx.decision;
    const principle = "比较所有候选走法的搜索分数，选出分数最高的那一步，这就是最终的行动。";
    if (!d) return stageWrap(6, "选出行动", principle, '<p class="tstage-note">' + esc(ctx.pendingText || "等待比较结果…") + '</p>', "pending");
    const chosen = d.played || d.chosen;
    if (!chosen) return stageWrap(6, "选出行动", principle, '<p class="tstage-note">这个局面没有合法走法。</p>');
    const stm = d.side === RED ? "红方" : "黑方";
    const best = d.candidates.find((c) => X.sameMove(c.mv, chosen)) || d.candidates[0];
    const others = d.candidates.filter((c) => !X.sameMove(c.mv, chosen));
    const next = others[0];
    const bs = d.kind === "ai" && d.playedScore !== undefined ? d.playedScore : best.score;
    let body = '<div class="decision-tag ' + (d.kind === "ai" ? "past" : "suggest") + '">' + esc(ctx.decisionLabel) + '</div>';
    body += '<div class="s6"><div class="s6-board">' + miniBoard(d.board, { cell: 20, pad: 12, arrows: [{ mv: chosen, color: "#e65100", width: 3.2 }] }) + '</div>';
    body += '<div class="s6-info"><div class="s6-kicker">' + (d.kind === "ai" ? "AI 走出了" : "AI 会走") + '</div>';
    body += '<div class="result-move" id="result-move" data-move="' + X.moveToStr(chosen) + '">' + esc(chineseMove(d.board, chosen)) + '</div>' + (d.board[chosen[2]][chosen[3]] !== '.' ? '<div class="s6-cap">吃' + PIECE_NAMES[d.board[chosen[2]][chosen[3]]] + '</div>' : '');
    body += '<div class="result-meta"><small>' + X.moveToStr(chosen) + '</small> · 搜索分数 <b id="result-score" data-score="' + bs + '">' + esc(scoreText(bs)) + '</b></div>';
    body += '<div class="result-meta">深度 ' + d.depth + ' · ' + engineName(d.engine) + '打分</div></div></div>';
    if (next) {
      const finite = [bs, next.score].filter((v) => !isMate(v));
      const lo = Math.min(0, ...finite), hi = Math.max(1, ...finite);
      body += '<div class="vs">';
      body += '<div class="vs-row chosen"><span class="vs-tag">选出</span><span class="vs-name">' + esc(moveLabel(d.board, chosen)) + '</span><span class="vs-track"><i style="width:' + barWidth(bs, lo, hi).toFixed(1) + '%;background:#e65100"></i></span><b>' + esc(scoreText(bs)) + '</b></div>';
      body += '<div class="vs-row"><span class="vs-tag">第二</span><span class="vs-name">' + esc(moveLabel(d.board, next.mv)) + '</span><span class="vs-track"><i class="' + (next.bound === "upper" ? "upper" : "") + '" style="width:' + barWidth(next.score, lo, hi).toFixed(1) + '%;background:#90a4ae"></i></span><b>' + esc(candScoreText(next)) + '</b></div>';
      body += '</div>';
    }
    let why = "";
    if (!next) why = "这个局面只有这一种合法走法，所以只能走它。";
    else {
      const nextName = esc(moveLabel(d.board, next.mv));
      if (next.score < bs) {
        if (next.bound === "upper") why = "第二名「" + nextName + "」的分数至多为 " + scoreText(next.score) + "，低于这一步的 " + scoreText(bs) + "，所以这一步更好。";
        else if (isMate(bs) || isMate(next.score)) why = "这一步的结果是 " + scoreText(bs) + "，第二名「" + nextName + "」是 " + scoreText(next.score) + "。";
        else why = "这一步比第二名「" + nextName + "」高 " + (bs - next.score) + " 分（" + signed(bs) + " 对 " + signed(next.score) + "），所以被选中。";
      } else if (next.score === bs) {
        const ties = others.filter((c) => c.score === bs).length;
        why = "它和「" + nextName + "」" + (ties > 1 ? "等 " + ties + " 种走法" : "") + "分数相同，都是 " + scoreText(bs) + "。同分时选搜索顺序中靠前的那一步（搜索先考虑吃子）。";
      } else why = "它的分数是 " + scoreText(bs) + "。";
    }
    body += '<p class="tstage-note" id="result-why">' + why + '</p>';
    body += '<div class="bridge chain"><span>棋盘</span>→<span>数字</span>→<span>隐藏层</span>→<span>局面分数</span>→<span>搜索比较各走法</span>→<span class="end">选出 ' + esc(chineseMove(d.board, chosen)) + '</span></div>';
    body += '<p class="help">小结：神经网络负责给局面打分；搜索负责试走和比较，最后选出行动。分数从' + stm + '的角度看。</p>';
    if (!d.agree) body += '<p class="help warn-text">注意：展示用的分析与实际选棋结果不一致。</p>';
    if (d.kind === "ai" && d.played && d.chosen && !X.sameMove(d.played, d.chosen)) body += '<p class="help warn-text">注意：实际走出的一步与分析选出的一步不同。</p>';
    return stageWrap(6, "选出行动", principle, body);
  }

  // ---------- 组装 ----------
  function buildContext() {
    const usingNeural = state.engine === "neural" && !!neural;
    const kind = usingNeural ? "neural" : "heuristic";
    const ctx = { kind, decision: null, pendingText: "" };
    if (state.pendingAi && state.pendingAi.decision && !state.thinking) {
      const d = state.pendingAi.decision;
      ctx.decision = d;
      ctx.board = d.board; ctx.side = d.side; ctx.depth = d.depth; ctx.kind = d.engine;
      ctx.mode = "ai";
      ctx.posLabel = "AI 第 " + d.ply + " 手之前";
      ctx.decisionLabel = "AI 即将走出（第 " + d.ply + " 手）";
      ctx.moverIsAI = true;
      ctx.banner = "下面展示 AI 在第 " + d.ply + " 手落子之前，是怎样一步步选出这一步的。步骤播放完后，AI 才会在棋盘上落子。";
      return ctx;
    }
    const aiRec = !state.thinking ? lastAiRecord() : null;
    if (aiRec) {
      const d = aiRec.decision;
      ctx.decision = d;
      ctx.board = d.board; ctx.side = d.side; ctx.depth = d.depth; ctx.kind = d.engine;
      ctx.mode = "ai";
      ctx.posLabel = "AI 第 " + d.ply + " 手之前";
      ctx.decisionLabel = "AI 刚才的选择（第 " + d.ply + " 手）";
      ctx.moverIsAI = true;
      ctx.banner = "下面演示 AI 在第 " + d.ply + " 手走棋之前，是怎样一步步选出这一步的。";
      return ctx;
    }
    ctx.board = state.pos.board; ctx.side = state.pos.side; ctx.depth = state.depth;
    ctx.moverIsAI = state.pos.side !== state.human;
    if (state.thinking) {
      ctx.mode = "thinking";
      ctx.posLabel = "当前局面";
      ctx.decisionLabel = "AI 正在决定";
      ctx.pendingText = "AI 正在思考，比较各种走法…";
      ctx.banner = "AI 正在思考。下面先展示它看到的局面和网络的计算。";
      return ctx;
    }
    if (state.over) {
      ctx.mode = "over";
      ctx.posLabel = "终局局面";
      ctx.decisionLabel = "对局已结束";
      ctx.pendingText = "对局已结束：" + state.resultText;
      ctx.banner = "对局已结束。下面展示网络对终局局面的计算。";
      return ctx;
    }
    if (state.pos.side === state.human) {
      const key = state.pos.key() + "|" + state.depth + "|" + kind + "|" + state.records.length + "|" + historyKeys().join(",");
      ctx.mode = "suggest";
      ctx.posLabel = "当前局面";
      ctx.decisionLabel = "如果现在由 AI 走";
      ctx.moverIsAI = false;
      ctx.banner = "现在轮到你走。下面演示：如果现在由 AI 来走，它会怎样一步步选出行动。";
      if (suggestCache && suggestCache.key === key) ctx.decision = suggestCache.decision;
      else { ctx.mode = "pending"; ctx.pendingText = "正在比较各种走法…"; ctx.scheduleKey = key; }
      return ctx;
    }
    ctx.mode = "wait";
    ctx.posLabel = "当前局面";
    ctx.pendingText = "等待 AI 走棋…";
    ctx.banner = "等待 AI 走棋。";
    return ctx;
  }

  function renderInference() {
    if (!inferBody) return;
    const cd = document.getElementById("cand-details");
    if (cd) teach.candOpen = cd.open;
    const pd = document.getElementById("planes-details");
    if (pd) teach.planesOpen = pd.open;
    const ctx = buildContext();
    const usingNeural = state.engine === "neural" && !!neural;
    inferMode.textContent = ctx.banner + (usingNeural ? "" : (neural ? "（当前 AI 用手写评估选棋）" : "（模型尚未加载）"));
    inferMode.className = "infer-mode" + (usingNeural ? "" : " warn");
    let html = "";
    html += stage1(ctx);
    html += stage2(ctx);
    html += stage3(ctx);
    html += stage4(ctx);
    html += stage5(ctx);
    html += stage6(ctx);
    inferBody.innerHTML = html;
    inferBody.dataset.mode = ctx.mode;
    inferBody.dataset.key = state.pos.key();
    inferBody.dataset.chosen = ctx.decision && (ctx.decision.played || ctx.decision.chosen) ? X.moveToStr(ctx.decision.played || ctx.decision.chosen) : "";
    inferBody.dataset.decisionScore = ctx.decision ? String(ctx.decision.kind === "ai" && ctx.decision.playedScore !== undefined ? ctx.decision.playedScore : ctx.decision.chosenScore) : "";
    inferBody.dataset.analyzedSide = String(ctx.side);
    applyTeachView(false);
    renderProcess(ctx);
    if (ctx.scheduleKey) scheduleSuggestion(ctx.scheduleKey, kind0(ctx));
  }
  function kind0(ctx) { return ctx.kind; }

  function scheduleSuggestion(key, kind) {
    if (pendingThink === key) return;
    pendingThink = key;
    const token = ++thinkToken;
    const snap = snapshot(state.pos);
    const hist = historyKeys();
    const depth = state.depth;
    setTimeout(() => {
      if (token !== thinkToken) return;
      pendingThink = null;
      if (state.thinking) return;
      const d = analyze(snap, hist, depth, kind);
      d.kind = "suggest";
      suggestCache = { key, decision: d };
      renderInference();
    }, 20);
  }

  // ---------- 分步控制 ----------
  function applyTeachView(scroll) {
    const stages = inferBody.querySelectorAll(".tstage");
    stages.forEach((el) => {
      const n = Number(el.dataset.stage);
      el.classList.toggle("current", teach.step === n);
      el.classList.toggle("hidden-stage", teach.focus && teach.step !== 0 && n !== teach.step);
      el.classList.toggle("future", teach.step !== 0 && n > teach.step);
    });
    if (teach.focus && teach.step === 0) {
      stages.forEach((el) => el.classList.toggle("hidden-stage", Number(el.dataset.stage) !== 1));
    }
    const pos = document.getElementById("teach-pos");
    if (pos) pos.textContent = teach.step === 0 ? "全部 6 步" : "第 " + teach.step + " / 6 步 · " + STAGE_NAMES[teach.step - 1];
    document.querySelectorAll("#teach-dots button").forEach((b) => b.classList.toggle("active", Number(b.dataset.step) === teach.step));
    const vb = document.getElementById("teach-view");
    if (vb) { vb.textContent = teach.focus ? "显示全部" : "只看这一步"; vb.classList.toggle("active", teach.focus); }
    const pb = document.getElementById("teach-play");
    if (pb) { pb.textContent = teach.playing ? "暂停" : "逐步播放"; pb.classList.toggle("active", teach.playing); }
    const panel = document.getElementById("infer-panel");
    if (panel) { panel.dataset.step = String(teach.step); panel.dataset.focus = teach.focus ? "1" : "0"; }
    if (scroll && teach.step >= 1) {
      const el = document.getElementById("tstage-" + teach.step);
      if (el && !teach.focus) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function stopPlay() {
    teach.playing = false;
    if (teach.timer) { clearInterval(teach.timer); teach.timer = null; }
  }

  function gotoStep(n, scroll) {
    teach.step = Math.max(0, Math.min(6, n));
    applyTeachView(scroll !== false);
  }

  function setupTeachControls() {
    const dots = document.getElementById("teach-dots");
    if (!dots) return;
    let h = '<button type="button" data-step="0" title="显示全部">全</button>';
    for (let i = 1; i <= 6; i++) h += '<button type="button" data-step="' + i + '" title="' + STAGE_NAMES[i - 1] + '">' + i + '</button>';
    dots.innerHTML = h;
    dots.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      stopPlay();
      gotoStep(Number(b.dataset.step));
    };
    document.getElementById("teach-prev").onclick = () => { stopPlay(); gotoStep(teach.step <= 1 ? 6 : teach.step - 1); };
    document.getElementById("teach-next").onclick = () => { stopPlay(); gotoStep(teach.step >= 6 ? 1 : teach.step + 1); };
    document.getElementById("teach-view").onclick = () => {
      teach.focus = !teach.focus;
      if (teach.focus && teach.step === 0) teach.step = 1;
      applyTeachView(true);
    };
    document.getElementById("teach-play").onclick = () => {
      if (teach.playing) { stopPlay(); applyTeachView(false); return; }
      teach.playing = true;
      if (teach.step === 0 || teach.step >= 6) teach.step = 1;
      applyTeachView(true);
      teach.timer = setInterval(() => {
        if (teach.step >= 6) { stopPlay(); applyTeachView(false); return; }
        teach.step++;
        applyTeachView(true);
      }, 2600);
    };
  }
  setupTeachControls();

  function renderList() {
    if (!listEl) return;
    listEl.innerHTML = "";
    state.records.forEach((rec, i) => {
      const li = document.createElement("li");
      li.textContent = (rec.side === RED ? "红 " : "黑 ") + rec.text;
      li.value = i + 1;
      listEl.appendChild(li);
    });
    listEl.scrollTop = listEl.scrollHeight;
  }

  function setFeedback(msg, ok) {
    feedbackEl.textContent = msg || "";
    feedbackEl.className = "feedback" + (ok ? " ok" : "");
  }

  function sideName(s) { return s === RED ? "红方" : "黑方"; }

  function updateStatus() {
    let s;
    if (state.mode === "mvsf") s = matchStatusText();
    else if (state.over) s = state.resultText;
    else if (state.thinking) s = "AI 思考中…";
    else if (state.presenting) s = "AI 正在展示思考过程，随后落子…";
    else {
      const turn = state.pos.side;
      s = "轮到" + sideName(turn) + (turn === state.human ? "（你）" : (state.mode === "hvsf" ? "（函数）" : "（模型）"));
      if (state.pos.inCheck(turn)) s += "，" + sideName(turn) + "被将军！";
    }
    statusEl.textContent = s;
    const opp = document.getElementById("opponent-label");
    if (opp) opp.textContent = state.mode === "hvsf" ? "手写评估函数" : (state.mode === "mvsf" ? "模型与函数互相对弈" : "神经网络模型");
    if (state.mode === "mvsf") modelEl.textContent = neural ? "神经网络模型与手写评估函数" : "模型未加载，红黑双方都用手写评估";
    else modelEl.textContent = state.engine === "neural"
      ? (neural ? (neuralInfo.startsWith("已加载") ? neuralInfo : "已加载（隐藏层 " + neural.hidden + "）") : neuralInfo)
      : "当前使用手写评估（对照）";
    renderInference();
  }

  function describe(posBefore, mv) {
    const p = posBefore.board[mv[0]][mv[1]];
    const cap = posBefore.board[mv[2]][mv[3]];
    let s = PIECE_NAMES[p] + " " + X.moveToStr(mv);
    if (cap !== ".") s += " 吃" + PIECE_NAMES[cap];
    return s;
  }

  function historyKeys() { return state.records.map((r) => r.keyBefore); }

  function checkEnd() {
    const [over, result] = state.pos.isGameOver();
    if (over) {
      state.over = true;
      if (result === 0) state.resultText = "和棋。";
      else state.resultText = (result === state.human ? "你赢了！" : (state.mode === "hvsf" ? "函数获胜。" : "模型获胜。")) +
        "（" + sideName(-state.pos.side) + "胜，" + sideName(state.pos.side) + "无子可走）";
      return true;
    }
    if (state.records.length >= 4) {
      const keys = historyKeys();
      const k = state.pos.key();
      if (keys.filter((x) => x === k).length >= 2) {
        state.over = true;
        state.resultText = "局面重复出现，按和棋处理。";
        return true;
      }
    }
    if (state.records.length >= 300) {
      state.over = true;
      state.resultText = "步数过多，按和棋处理。";
      return true;
    }
    return false;
  }

  function applyMove(mv) {
    const keyBefore = state.pos.key();
    const text = describe(state.pos, mv);
    const side = state.pos.side;
    state.pos.make(mv);
    state.records.push({ mv, keyBefore, text, side });
    state.lastMove = mv;
    state.selected = null;
    state.hintMove = null;
  }

  function aiMove() {
    if (state.over || state.pos.side === state.human || state.pendingAi) return;
    state.thinking = true;
    updateStatus();
    const gid = state.gameId;
    setTimeout(() => {
      if (gid !== state.gameId) return;
      const searcher = new E.Searcher(evalFn, state.depth);
      const t0 = performance.now();
      const histBefore = historyKeys();
      const snapBefore = snapshot(state.pos);
      const [mv, val] = searcher.choose(state.pos, state.depth, histBefore);
      const dt = performance.now() - t0;
      state.thinking = false;
      if (!mv) {
        checkEnd();
        render();
        updateStatus();
        return;
      }
      const text = describe(state.pos, mv);
      let decision = null;
      try { decision = recordAiDecision(snapBefore, histBefore, mv, val); } catch (e) { decision = null; }
      const pending = { mv, val, decision, text, dt, gid };
      // 右侧是过程展示且会播放动画时：先播完步骤，再落子
      if (decision && processAnimates()) {
        state.pendingAi = pending;
        state.presenting = true;
        setFeedback("AI 已想好，正在右侧展示思考过程，播放完后落子。", true);
        render();
        updateStatus();
        return;
      }
      commitAiMove(pending);
    }, 30);
  }

  function commitAiMove(p) {
    if (!p || p.gid !== state.gameId) return;
    state.pendingAi = null;
    state.presenting = false;
    applyMove(p.mv);
    state.records[state.records.length - 1].decision = p.decision;
    setFeedback("AI 走：" + p.text + "（评估 " + p.val + "，用时 " + (p.dt / 1000).toFixed(2) + " 秒）", true);
    checkEnd();
    render();
    updateStatus();
  }

  // 取消尚未落子的 AI 走法（悔棋、新对局等）
  function cancelPendingAi() {
    state.pendingAi = null;
    state.presenting = false;
    stopProcessAnim();
    procAnim.running = false;
  }

  function humanMove(mv) {
    const text = describe(state.pos, mv);
    applyMove(mv);
    setFeedback("你走：" + text, true);
    if (!checkEnd()) {
      render();
      updateStatus();
      aiMove();
    } else {
      render();
      updateStatus();
    }
  }

  function squareName(r, c) { return String.fromCharCode(97 + c) + (9 - r); }

  function onSquare(r, c) {
    if (state.mode === "mvsf") { setFeedback("模型VS函数由双方自动对弈，请用右侧的回放按钮查看过程。"); return; }
    if (state.over) { setFeedback("对局已结束，请点击“新对局”。"); return; }
    if (state.thinking) { setFeedback("AI 正在思考，请稍候。"); return; }
    if (state.presenting) { setFeedback("AI 正在展示思考过程，随后落子，请稍候。"); return; }
    if (state.pos.side !== state.human) { setFeedback("还没轮到你走。"); return; }
    const p = state.pos.board[r][c];
    const own = p !== "." && X.colorOf(p) === state.human;
    if (state.selected) {
      const [sr, sc] = state.selected;
      if (sr === r && sc === c) { state.selected = null; setFeedback(""); render(); return; }
      if (own) {
        state.selected = [r, c];
        const n = state.legal.filter((m) => m[0] === r && m[1] === c).length;
        setFeedback("已选择 " + PIECE_NAMES[p] + " " + squareName(r, c) + "，可走 " + n + " 处" + (n ? "（蓝点）" : ""), true);
        render();
        return;
      }
      const mv = state.legal.find((m) => m[0] === sr && m[1] === sc && m[2] === r && m[3] === c);
      if (mv) { humanMove(mv); return; }
      const piece = state.pos.board[sr][sc];
      setFeedback("不合法：" + PIECE_NAMES[piece] + " 不能从 " + squareName(sr, sc) + " 走到 " + squareName(r, c) + "。");
      return;
    }
    if (own) {
      state.selected = [r, c];
      state.legal = state.pos.legalMoves();
      const n = state.legal.filter((m) => m[0] === r && m[1] === c).length;
      setFeedback("已选择 " + PIECE_NAMES[p] + " " + squareName(r, c) + "，可走 " + n + " 处" + (n ? "（蓝点）" : ""), true);
      render();
      return;
    }
    if (p !== ".") setFeedback("这是对方的棋子，请选择你自己的棋子（" + (state.human === RED ? "红方" : "黑方") + "）。");
    else setFeedback("这里没有棋子，请先点击你自己的棋子。");
  }

  boardEl.addEventListener("click", (ev) => {
    const rect = boardEl.getBoundingClientRect();
    const scaleX = W / rect.width, scaleY = H / rect.height;
    const x = (ev.clientX - rect.left) * scaleX, y = (ev.clientY - rect.top) * scaleY;
    let dc = Math.round((x - PAD) / CELL), dr = Math.round((y - PAD) / CELL);
    if (dc < 0 || dc > 8 || dr < 0 || dr > 9) return;
    const px = PAD + dc * CELL, py = PAD + dr * CELL;
    if (Math.hypot(x - px, y - py) > CELL * 0.48) return;
    const r = state.flipped ? 9 - dr : dr;
    const c = state.flipped ? 8 - dc : dc;
    onSquare(r, c);
  });

  const moveForm = document.getElementById("move-form");
  if (moveForm) moveForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const input = document.getElementById("move-input") || { value: "" };
    const raw = input.value;
    if (state.over) { setFeedback("对局已结束，请点击“新对局”。"); return; }
    if (state.thinking || state.pos.side !== state.human) { setFeedback("还没轮到你走。"); return; }
    const mv = X.strToMove(raw);
    if (!mv) { setFeedback("格式不对：“" + raw + "”。请写成起点加终点，例如 h2e2。"); return; }
    const legal = state.pos.legalMoves();
    if (!legal.some((m) => X.sameMove(m, mv))) {
      const p = state.pos.board[mv[0]][mv[1]];
      if (p === ".") setFeedback("不合法：" + squareName(mv[0], mv[1]) + " 上没有棋子。");
      else if (X.colorOf(p) !== state.human) setFeedback("不合法：" + squareName(mv[0], mv[1]) + " 上是对方的棋子。");
      else setFeedback("不合法：" + X.moveToStr(mv) + " 不符合走法规则，或走后会被将军。");
      return;
    }
    input.value = "";
    humanMove(mv);
  });

  function newGame() {
    state.gameId++;
    state.pos = new X.Position();
    state.records = [];
    state.selected = null;
    state.legal = [];
    state.over = false;
    state.resultText = "";
    state.thinking = false;
    cancelPendingAi();
    state.lastMove = null;
    state.hintMove = null;
    state.flipped = state.human === BLACK;
    setFeedback("新对局开始，你执" + (state.human === RED ? "红" : "黑") + "。", true);
    render();
    updateStatus();
    if (state.human === BLACK) aiMove();
  }

  function undo() {
    if (state.thinking) { setFeedback("AI 正在思考，请稍候。"); return; }
    if (state.pendingAi) {
      // AI 已决定但还没落子：取消这次落子，再撤回你的上一步
      cancelPendingAi();
      state.gameId++;
    }
    if (!state.records.length) {
      setFeedback("没有可悔的棋。");
      render();
      updateStatus();
      if (!state.over && state.pos.side !== state.human) aiMove();
      return;
    }
    let undone = 0;
    // 如果已经结束且最后一步是 AI 走的，也一并撤回
    while (state.records.length && undone < 2) {
      state.pos.unmake();
      state.records.pop();
      undone++;
      if (state.pos.side === state.human && !state.over) break;
      if (state.pos.side === state.human) break;
    }
    state.over = false;
    state.resultText = "";
    state.selected = null;
    state.hintMove = null;
    const last = state.records[state.records.length - 1];
    state.lastMove = last ? last.mv : null;
    state.gameId++;
    setFeedback("已悔棋。", true);
    render();
    updateStatus();
    if (state.pos.side !== state.human) aiMove();
  }

  function hint() {
    if (state.over || state.thinking || state.presenting || state.pos.side !== state.human) { setFeedback("现在不能提示。"); return; }
    const searcher = new E.Searcher(evalFn, state.depth);
    const [mv, val] = searcher.choose(state.pos, state.depth, historyKeys());
    if (!mv) return;
    state.hintMove = mv;
    state.selected = null;
    setFeedback("建议：" + describe(state.pos, mv) + "（评估 " + val + "）", true);
    render();
  }

  function syncButtons() {
    document.getElementById("side-red").classList.toggle("active", state.human === RED);
    document.getElementById("side-black").classList.toggle("active", state.human === BLACK);
    for (const d of [2, 3, 4]) document.getElementById("depth-" + d).classList.toggle("active", state.depth === d);
  }

  document.getElementById("side-red").onclick = () => { state.human = RED; syncButtons(); newGame(); };
  document.getElementById("side-black").onclick = () => { state.human = BLACK; syncButtons(); newGame(); };
  for (const d of [2, 3, 4]) document.getElementById("depth-" + d).onclick = () => { state.depth = d; syncButtons(); setFeedback("搜索深度已设为 " + d + "。", true); renderInference(); };
  // 对手由对战模式决定：真人VS模型用神经网络，真人VS函数用手写评估函数
  document.getElementById("new-game").onclick = newGame;
  document.getElementById("undo").onclick = undo;
  document.getElementById("hint").onclick = hint;
  document.getElementById("flip").onclick = () => { state.flipped = !state.flipped; render(); };


  // ---------- 左右分屏 ----------
  const splitEl = document.getElementById("split");
  const splitterEl = document.getElementById("splitter");
  const paneGame = document.getElementById("pane-game");
  const SPLIT_KEY = "xiangqi-split";
  const SPLIT_DEFAULT = 60;
  let splitPct = SPLIT_DEFAULT;

  function splitPad() {
    const cs = getComputedStyle(splitEl);
    return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  }
  function splitBounds() {
    const total = splitEl.clientWidth - splitPad() - 14;
    const minL = Math.min(300, total * 0.45), minR = Math.min(260, total * 0.4);
    return { total, lo: (minL / total) * 100, hi: 100 - (minR / total) * 100 };
  }
  function applySplit(pct, save) {
    const b = splitBounds();
    if (b.total > 0) pct = Math.max(b.lo, Math.min(b.hi, pct));
    splitPct = pct;
    splitEl.style.setProperty("--split", pct.toFixed(2) + "%");
    if (splitterEl) splitterEl.setAttribute("aria-valuenow", String(Math.round(pct)));
    if (save) { try { localStorage.setItem(SPLIT_KEY, pct.toFixed(2)); } catch (e) {} }
    fitBoard();
  }
  function fitBoard() {
    const wrap = document.querySelector(".board-wrap");
    if (!wrap || !paneGame) return;
    const scaler = document.getElementById("board-scaler");
    // 可用宽度：左侧区域内，棋盘所在位置的宽度
    let avail;
    const left = document.querySelector(".panel-left");
    const sideBySide = left && wrap.getBoundingClientRect().left >= left.getBoundingClientRect().right - 1;
    if (sideBySide) {
      const pr = paneGame.getBoundingClientRect();
      avail = pr.right - wrap.getBoundingClientRect().left - 12;
    } else {
      avail = paneGame.clientWidth - 8;
    }
    const scale = Math.max(0.4, Math.min(1, (avail - 8) / W));
    scaler.style.setProperty("--board-scale", scale.toFixed(4));
    scaler.dataset.scale = scale.toFixed(3);
    fitThink();
  }
  // 过程展示：顶部与棋盘顶部对齐，总高度等于棋盘高度；内容过高时整体缩小以完整显示
  function fitThink() {
    const panel = document.getElementById("infer-panel");
    const scaler = document.getElementById("board-scaler");
    if (!panel || !scaler) return;
    const card = document.getElementById("process-view");
    panel.style.paddingTop = "";
    if (card) { card.style.height = ""; card.style.transform = ""; card.style.width = ""; card.style.marginBottom = ""; }
    if (window.innerWidth <= 860 || panel.dataset.view === "trad" || !card || card.hidden) return;
    const b = scaler.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    const cs = getComputedStyle(panel);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const shift = Math.max(0, b.top - (pr.top + padTop));
    panel.style.paddingTop = (padTop + shift) + "px";
    const sw = panel.querySelector(".view-switch");
    const gap = parseFloat(cs.rowGap || cs.gap) || 0;
    const swH = sw ? sw.getBoundingClientRect().height + gap : 0;
    const target = b.height - swH;
    if (target <= 0) return;
    const baseW = card.getBoundingClientRect().width;
    card.style.overflow = "hidden";
    let natural = card.offsetHeight;
    let k = 1;
    if (natural > target + 1) {
      k = target / natural;
      for (let i = 0; i < 5; i++) {
        card.style.width = (baseW / k).toFixed(2) + "px";
        natural = card.offsetHeight;
        const nk = Math.min(1, target / natural);
        if (Math.abs(nk - k) < 0.003) { k = nk; break; }
        k = nk;
      }
      // 最终宽度与缩放必须配套：缩放后的视觉宽度等于原来的宽度
      card.style.width = (baseW / k).toFixed(2) + "px";
      natural = card.offsetHeight;
      if (natural * k > target) k = target / natural;
      card.style.width = (baseW / k).toFixed(2) + "px";
      card.style.transformOrigin = "0 0";
      card.style.transform = "scale(" + k.toFixed(4) + ")";
      // 缩放不改变布局高度，用负边距收掉多出来的布局空间
      card.style.height = (target / k).toFixed(2) + "px";
      card.style.marginBottom = (-((target / k) * (1 - k))).toFixed(2) + "px";
    }
    card.dataset.fit = k.toFixed(3);
  }
  function setupSplit() {
    if (!splitEl || !splitterEl) return;
    try {
      const v = parseFloat(localStorage.getItem(SPLIT_KEY));
      if (isFinite(v) && v > 5 && v < 95) splitPct = v;
    } catch (e) {}
    applySplit(splitPct, false);
    let dragging = false;
    const pctFromX = (x) => {
      const r = splitEl.getBoundingClientRect();
      const left0 = r.left + splitPad() / 2;
      const total = splitEl.clientWidth - splitPad() - 14;
      return ((x - left0) / total) * 100;
    };
    splitterEl.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      dragging = true;
      splitterEl.setPointerCapture(e.pointerId);
      splitterEl.classList.add("dragging");
      document.body.classList.add("splitting");
      e.preventDefault();
    });
    splitterEl.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      applySplit(pctFromX(e.clientX), false);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      splitterEl.classList.remove("dragging");
      document.body.classList.remove("splitting");
      applySplit(splitPct, true);
    };
    splitterEl.addEventListener("pointerup", end);
    splitterEl.addEventListener("pointercancel", end);
    splitterEl.addEventListener("dblclick", () => applySplit(SPLIT_DEFAULT, true));
    splitterEl.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { applySplit(splitPct - 2, true); e.preventDefault(); }
      if (e.key === "ArrowRight") { applySplit(splitPct + 2, true); e.preventDefault(); }
      if (e.key === "Home") { applySplit(SPLIT_DEFAULT, true); e.preventDefault(); }
    });
    window.addEventListener("resize", () => { applySplit(splitPct, false); });
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(() => fitBoard()).observe(paneGame);
    }
  }

  // ---------- 右侧：过程展示 / 传统界面 切换 ----------
  const viewState = { mode: "process" };
  function applyViewMode() {
    const pv = document.getElementById("process-view"), tv = document.getElementById("trad-view");
    const bp = document.getElementById("view-process"), bt = document.getElementById("view-trad");
    const proc = viewState.mode === "process";
    if (pv) pv.hidden = !proc;
    if (tv) tv.hidden = proc;
    if (bp) { bp.classList.toggle("active", proc); bp.setAttribute("aria-selected", proc ? "true" : "false"); }
    if (bt) { bt.classList.toggle("active", !proc); bt.setAttribute("aria-selected", proc ? "false" : "true"); }
    const panel = document.getElementById("infer-panel");
    if (panel) panel.dataset.view = viewState.mode;
  }
  function setupViewSwitch() {
    try {
      const v = localStorage.getItem("xiangqi-right-view");
      if (v === "trad" || v === "process") viewState.mode = v;
    } catch (e) {}
    const set = (m) => {
      viewState.mode = m; try { localStorage.setItem("xiangqi-right-view", m); } catch (e) {} applyViewMode();
      if (m !== "process" && state.pendingAi) { stopProcessAnim(); procAnim.running = false; procAnim.shown = 7; commitAiMove(state.pendingAi); }
      fitBoard();
    };
    const bp = document.getElementById("view-process"), bt = document.getElementById("view-trad");
    if (bp) bp.onclick = () => set("process");
    if (bt) bt.onclick = () => set("trad");
    const rb = document.getElementById("proc-replay");
    if (rb) rb.onclick = () => startProcessAnim(true);
    applyViewMode();
  }

  // ---------- 过程展示（Bot 式进度） ----------
  const PROC_NAMES = ["观察棋盘", "把局面变成数字", "隐藏层计算", "得到局面分数", "比较候选走法", "选出行动"];
  const procAnim = { key: null, shown: 6, timer: null, running: false, lastCtx: null };

  function decisionWhy(d) {
    const chosen = d.played || d.chosen;
    if (!chosen) return "";
    const best = d.candidates.find((c) => X.sameMove(c.mv, chosen)) || d.candidates[0];
    const others = d.candidates.filter((c) => !X.sameMove(c.mv, chosen));
    const next = others[0];
    const bs = d.kind === "ai" && d.playedScore !== undefined ? d.playedScore : best.score;
    if (!next) return "这个局面只有这一种合法走法。";
    const nextName = moveLabel(d.board, next.mv);
    if (next.score < bs) {
      if (next.bound === "upper") return "第二名「" + nextName + "」至多 " + scoreText(next.score) + " 分，低于这一步的 " + scoreText(bs) + " 分。";
      if (isMate(bs) || isMate(next.score)) return "这一步的结果是 " + scoreText(bs) + "，第二名「" + nextName + "」是 " + scoreText(next.score) + "。";
      return "比第二名「" + nextName + "」高 " + (bs - next.score) + " 分（" + signed(bs) + " 对 " + signed(next.score) + "）。";
    }
    if (next.score === bs) return "和第二名「" + nextName + "」同分（" + scoreText(bs) + "），按搜索顺序取靠前的一步。";
    return "";
  }

  function buildProcessSteps(ctx) {
    const stm = ctx.side === RED ? "红方" : "黑方";
    const cnt = countPieces(ctx.board);
    const d = ctx.decision;
    const steps = [];
    steps.push({
      text: "看到" + ctx.posLabel + "，轮到" + stm + "（" + (ctx.moverIsAI ? "AI" : "你") + "）走。",
      chips: ['<span class="pchip c-red">红方 <b>' + cnt.red + '</b> 子</span>', '<span class="pchip">黑方 <b>' + cnt.black + '</b> 子</span>', '<span class="pchip">搜索深度 <b>' + ctx.depth + '</b></span>'],
    });
    let t = null;
    if (neural) { try { t = neural.inspect(new X.Position(ctx.board, ctx.side)); } catch (e) { t = null; } }
    if (t) {
      steps.push({
        text: "把棋盘翻译成网络能读的 " + t.x.length + " 个数字：每种棋子一张位置表，再加上轮到谁走等信息。",
        chips: ['<span class="pchip">输入 <b>' + t.x.length + '</b> 个数字</span>', '<span class="pchip">非零 <b>' + t.nonzero + '</b> 个</span>'],
      });
      let maxA = 0, bestJ = 0;
      for (let j = 0; j < t.act.length; j++) if (t.act[j] > maxA) { maxA = t.act[j]; bestJ = j; }
      let mini = '<div class="pmini" title="每个小方块是一个隐藏单元，蓝色表示被激活">';
      for (let j = 0; j < t.act.length; j++) {
        const a = t.act[j];
        mini += '<i class="' + (a > 0 ? (maxA > 0 && a / maxA > 0.5 ? "on" : "mid") : "") + '"></i>';
      }
      mini += '</div>';
      steps.push({
        text: "64 个隐藏单元各自对输入加权求和，再用 ReLU 去掉负数，得到激活值。",
        chips: ['<span class="pchip">激活 <b>' + t.activeCount + '</b> / 64</span>', '<span class="pchip">最强：单元 <b>' + (bestJ + 1) + '</b>（' + fmt(maxA, 2) + '）</span>'],
        extra: mini,
      });
      steps.push({
        text: "把激活值按输出权重汇总，得到这个局面的分数 " + signed(t.score) + "：从" + stm + "看，" + verdictOf(t.score, stm) + "。",
        chips: ['<span class="pchip">局面分数 <b>' + signed(t.score) + '</b></span>'],
        note: "神经网络到这里就结束了：它只给局面打分，不会直接说出走哪一步。" + (ctx.kind !== "neural" ? "当前 AI 用手写评估打分，网络分数仅供观察。" : ""),
      });
    } else {
      steps.push({ text: "神经网络尚未加载，无法把局面变成数字。", chips: [] });
      steps.push({ text: "神经网络尚未加载。", chips: [] });
      const h = E.heuristicEval(new X.Position(ctx.board, ctx.side));
      steps.push({ text: "改用手写评估给局面打分：" + signed(h) + "。", chips: ['<span class="pchip">局面分数 <b>' + signed(h) + '</b></span>'] });
    }
    if (!d) {
      const pend = ctx.pendingText || "正在比较各种走法…";
      steps.push({ text: pend, chips: [], pending: true });
      steps.push({ text: ctx.mode === "over" ? "对局已结束，不再选棋。" : "等待比较结果。", chips: [], pending: true, stop: ctx.mode === "over" });
      return steps;
    }
    const chosen = d.played || d.chosen;
    const top = d.candidates.slice(0, 3).map((c, i) => {
      const pick = chosen && X.sameMove(c.mv, chosen);
      return '<span class="pchip' + (pick ? " pick" : "") + '">' + (i + 1) + '. ' + esc(moveLabel(d.board, c.mv)) + ' <b>' + esc(candScoreText(c)) + '</b></span>';
    });
    steps.push({
      text: "搜索把 " + d.candidates.length + " 种合法走法逐一试走，往后推演 " + d.depth + " 层，末端局面交给" + engineName(d.engine) + "打分，再比较各走法的分数。",
      chips: top,
      note: d.candidates.some((c) => c.bound === "upper") ? "带 “≤” 的是提前停止计算得到的上限。" : "",
    });
    if (chosen) {
      const bs = d.kind === "ai" && d.playedScore !== undefined ? d.playedScore : d.chosenScore;
      steps.push({
        text: (d.kind === "ai" ? "AI 最终走出 " : "最终选出 ") + moveLabel(d.board, chosen) + "，搜索分数 " + scoreText(bs) + "。",
        chips: ['<span class="pchip pick">' + esc(chineseMove(d.board, chosen)) + ' <small>' + X.moveToStr(chosen) + '</small></span>', '<span class="pchip">搜索分数 <b>' + esc(scoreText(bs)) + '</b></span>'],
        note: decisionWhy(d),
      });
    } else {
      steps.push({ text: "这个局面没有合法走法。", chips: [] });
    }
    return steps;
  }

  function processKey(ctx) {
    const d = ctx.decision;
    const mv = d && (d.played || d.chosen) ? X.moveToStr(d.played || d.chosen) : "";
    if (ctx.mode === "ai" && d) return ["ai", d.ply, ctx.depth, ctx.kind, mv, state.gameId].join("|");
    return [ctx.mode, ctx.posLabel, state.records.length, ctx.depth, ctx.kind, mv, d ? d.chosenScore : "", state.gameId].join("|");
  }

  function renderProcess(ctx) {
    const feed = document.getElementById("proc-feed");
    if (!feed) return;
    procAnim.lastCtx = ctx;
    const key = processKey(ctx);
    const ready = !!ctx.decision;
    if (key !== procAnim.key) {
      procAnim.key = key;
      if (ready) startProcessAnim(false, ctx.mode === "pending");
      else { stopProcessAnim(); procAnim.shown = 6; procAnim.running = false; }
    }
    paintProcess(ctx);
  }

  function stopProcessAnim() {
    if (procAnim.timer) { clearInterval(procAnim.timer); procAnim.timer = null; }
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  // 右侧过程展示当前是否会逐步播放（传统界面或减少动态效果时不播放）
  function processAnimates() {
    return viewState.mode === "process" && !reducedMotion();
  }

  function startProcessAnim(force, skip) {
    const ctx = procAnim.lastCtx;
    stopProcessAnim();
    if (!ctx || !ctx.decision) { procAnim.shown = 6; procAnim.running = false; if (ctx) paintProcess(ctx); return; }
    if (reducedMotion() || (skip && !force) || (viewState.mode !== "process" && !force)) {
      procAnim.shown = 7; procAnim.running = false; paintProcess(ctx);
      onProcessDone();
      return;
    }
    procAnim.shown = 1;
    procAnim.running = true;
    paintProcess(ctx);
    procAnim.timer = setInterval(() => {
      procAnim.shown++;
      if (procAnim.shown >= 7) {
        procAnim.shown = 7; procAnim.running = false; stopProcessAnim();
        if (procAnim.lastCtx) paintProcess(procAnim.lastCtx);
        onProcessDone();
        return;
      }
      if (procAnim.lastCtx) paintProcess(procAnim.lastCtx);
    }, 750);
  }

  // 步骤全部播完：如果 AI 有一步在等着落子，现在落到棋盘上
  function onProcessDone() {
    if (state.pendingAi) commitAiMove(state.pendingAi);
  }

  function stepHtml(i, s) {
    const n = i + 1;
    let h = '<div class="pmark"></div><div class="pbody">';
    h += '<div class="ptitle"><span>' + n + '. ' + PROC_NAMES[i] + '</span><span class="pbadge"></span></div>';
    h += '<div class="ptext">' + esc(s.text) + '</div>';
    if (s.chips && s.chips.length) h += '<div class="pdetail">' + s.chips.join("") + '</div>';
    if (s.extra) h += s.extra;
    if (s.note) h += '<div class="pnote">' + esc(s.note) + '</div>';
    h += '</div>';
    return h;
  }

  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }

  // 只更新各步的状态（已完成 / 进行中 / 等待），不重建节点，避免闪烁和布局跳动
  function paintProcess(ctx) {
    const feed = document.getElementById("proc-feed");
    const statusEl2 = document.getElementById("proc-status");
    const modeEl = document.getElementById("proc-mode");
    const resEl = document.getElementById("proc-result");
    if (!feed) return;
    const steps = buildProcessSteps(ctx);
    const ready = !!ctx.decision;
    const animating = procAnim.running && ready;
    // shown: 动画中已出现的步数（1..6），第 shown 步为进行中；7 表示全部完成
    const shown = animating ? procAnim.shown : 7;
    const sig = (procAnim.key || "") + "#" + steps.map((s) => s.text + "|" + (s.chips || []).join("") + "|" + (s.extra || "") + "|" + (s.note || "")).join("||");
    let rebuilt = false;
    if (feed.dataset.sig !== sig || feed.children.length !== 6) {
      let html = "";
      for (let i = 0; i < 6; i++) html += '<li class="pstep waiting" data-step="' + (i + 1) + '">' + stepHtml(i, steps[i]) + '</li>';
      feed.innerHTML = html;
      feed.dataset.sig = sig;
      rebuilt = true;
    }
    let doneCount = 0;
    for (let i = 0; i < 6; i++) {
      const n = i + 1;
      const li = feed.children[i];
      let st;
      if (animating) st = n < shown ? "done" : n === shown ? "running" : "waiting";
      else if (!ready && (i === 4 || i === 5)) st = (i === 4 && ctx.mode !== "over") ? "running" : "waiting";
      else st = "done";
      if (st === "done") doneCount++;
      if (li.dataset.state !== st) {
        li.className = "pstep " + st;
        li.dataset.state = st;
        setText(li.querySelector(".pmark"), st === "done" ? "✓" : String(n));
        setText(li.querySelector(".pbadge"), st === "done" ? "已完成" : st === "running" ? "进行中" : "等待");
      }
    }
    feed.dataset.key = procAnim.key || "";
    const finished = ready && !animating;
    feed.dataset.finished = finished ? "1" : "0";
    feed.dataset.shown = String(animating ? shown : 6);
    const d = ctx.decision;
    const chosen = d && (d.played || d.chosen);
    feed.dataset.chosen = chosen ? X.moveToStr(chosen) : "";
    if (rebuilt && typeof fitThink === "function") requestAnimationFrame(fitThink);
    if (statusEl2) {
      let label, running;
      if (animating) { label = "思考中 · 第 " + Math.min(shown, 6) + " / 6 步：" + PROC_NAMES[Math.min(shown, 6) - 1]; running = true; }
      else if (!ready) { label = ctx.mode === "over" ? "对局已结束" : (ctx.pendingText || "思考中…"); running = ctx.mode !== "over"; }
      else { label = "已完成 · 6 / 6 步"; running = false; }
      const pct = animating ? Math.round((shown - 1) / 6 * 100) : (ready ? 100 : Math.round(doneCount / 6 * 100));
      if (!statusEl2.querySelector(".plabel")) {
        statusEl2.innerHTML = '<span class="pdot"></span><span class="plabel"></span><span class="pbar"><i></i></span>';
      }
      const cls = "proc-status" + (running ? " running" : "");
      if (statusEl2.className !== cls) statusEl2.className = cls;
      setText(statusEl2.querySelector(".plabel"), label);
      const bar = statusEl2.querySelector(".pbar i");
      if (bar.style.width !== pct + "%") bar.style.width = pct + "%";
    }
    if (modeEl) {
      const usingNeural = state.engine === "neural" && !!neural;
      setText(modeEl, ctx.banner.replace("下面演示", "下面展示") + (usingNeural ? "" : (neural ? "（当前 AI 用手写评估选棋）" : "（模型尚未加载）")));
      const mc = "infer-mode" + (usingNeural ? "" : " warn");
      if (modeEl.className !== mc) modeEl.className = mc;
    }
    if (resEl) {
      let rhtml, rcls, hold = false;
      if (ready && chosen) {
        const bs = d.kind === "ai" && d.playedScore !== undefined ? d.playedScore : d.chosenScore;
        rcls = "proc-result";
        hold = !finished;
        rhtml = '<div class="rk">' + esc(ctx.decisionLabel) + ' · 结果</div>' +
          '<div class="rm" data-move="' + X.moveToStr(chosen) + '">' + esc(chineseMove(d.board, chosen)) + '<small>' + X.moveToStr(chosen) + '</small></div>' +
          '<p>搜索分数 <b data-score="' + bs + '">' + esc(scoreText(bs)) + '</b> · 深度 ' + d.depth + ' · ' + engineName(d.engine) + '打分。' + esc(decisionWhy(d)) + '</p>' +
          '<p class="pnote">分工：神经网络负责给局面打分；搜索负责试走、比较各走法，并选出最终行动。</p>';
      } else if (!ready) {
        rcls = "proc-result pending";
        rhtml = '<div class="rk">结果</div><p>' + esc(ctx.pendingText || "正在思考…") + '</p>';
      } else {
        rcls = "proc-result pending";
        rhtml = '<div class="rk">结果</div><p>这个局面没有合法走法。</p>';
      }
      resEl.hidden = false;
      if (resEl.dataset.html !== rhtml) { resEl.innerHTML = rhtml; resEl.dataset.html = rhtml; }
      const rc = rcls + (hold ? " hold" : "");
      if (resEl.className !== rc) resEl.className = rc;
      resEl.dataset.hold = hold ? "1" : "0";
    }
  }


  // ---------- 对战模式、模型VS函数、记录与回放 ----------
  const MATCH_KEY = "xiangqi-match-records";
  // 旧版本记住的对战模式。现在每次打开页面都默认「模型VS函数」，不再使用这个值。
  const LEGACY_MODE_KEY = "xiangqi-mode";
  const NEXT_RED_KEY = "xiangqi-match-next-neural-red";
  const AUTO_MS = 30 * 60 * 1000;          // 30 分钟内没有手动发起，就自动开始一局
  const MATCH_DEPTH = 3;
  const MATCH_MOVE_DELAY = 350;            // 每步之间留出时间，页面保持可响应
  const MATCH_MAX_PLY = 240;

  const match = {
    running: false,
    pos: new X.Position(),
    moves: [],          // {mv, text, side, by}
    neuralRed: true,
    trigger: "manual",
    startedAt: 0,
    over: false,
    result: null,       // "neural" | "function" | "draw"
    reason: "",
    timer: null,
    seq: 0,
    records: [],
    view: null,         // 正在回放的记录
    ply: 0,
    playTimer: null,
    autoDeadline: 0,
    autoTimer: null,
    nextNeuralRed: true,
  };

  function loadRecords() {
    try {
      const raw = localStorage.getItem(MATCH_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      match.records = Array.isArray(arr) ? arr : [];
    } catch (e) { match.records = []; }
    try {
      const raw = localStorage.getItem(PENDING_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      cloud.pending = Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
    } catch (e) { cloud.pending = []; }
    try {
      const v = localStorage.getItem(NEXT_RED_KEY);
      if (v === "0") match.nextNeuralRed = false;
    } catch (e) {}
  }
  function saveRecords() {
    try { localStorage.setItem(MATCH_KEY, JSON.stringify(match.records.slice(0, 200))); } catch (e) {}
  }
  function savePending() {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify(cloud.pending)); } catch (e) {}
  }

  // ---------- 版本：由模型和公式的实际内容计算 SHA-256，取前 12 位 ----------
  const versions = { model: null, formula: null, ready: null };

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  function modelSource(m) {
    return JSON.stringify({ format: m.format, hidden: m.hidden, features: m.features, W1: m.W1, b1: m.b1, W2: m.W2, b2: m.b2 });
  }
  function computeVersions() {
    versions.ready = (async () => {
      try {
        if (!versions.formula && E.formulaSource) versions.formula = "fn-" + (await sha256Hex(E.formulaSource())).slice(0, 12);
        if (!versions.model && loadedModel) versions.model = "nn-" + (await sha256Hex(modelSource(loadedModel))).slice(0, 12);
      } catch (e) { /* 无法计算时保持为空 */ }
      return versions;
    })();
    return versions.ready;
  }
  function versionText(rec) {
    const mv = rec.modelVersion || "未记录";
    const fv = rec.formulaVersion || "未记录";
    return "模型版本 " + mv + " · 公式版本 " + fv + (rec.versionsBackfilled ? "（补记）" : "");
  }

  // ---------- Cloudflare 保存 ----------
  // 网站部署在记录接口所在的 Worker 上时，直接用同源地址；GitHub Pages 等其他位置仍调用 Worker 的完整地址。
  const CLOUD_WORKER = "https://xiangqi-records.wordsvideo2025.workers.dev";
  // workers.dev 和绑定到这个 Worker 的自定义域名都用同源 /records。
  // GitHub Pages、本地静态服务和 file:// 仍然跨域调用 workers.dev。
  let CLOUD_API = location.origin === CLOUD_WORKER ? "" : CLOUD_WORKER;
  let cloudApiReady = null;
  function resolveCloudApi() {
    if (!cloudApiReady) {
      cloudApiReady = (async () => {
        if (location.origin === CLOUD_WORKER) { CLOUD_API = ""; return; }
        if (location.protocol !== "http:" && location.protocol !== "https:") { CLOUD_API = CLOUD_WORKER; return; }
        if (location.hostname === "kayingai.github.io") { CLOUD_API = CLOUD_WORKER; return; }
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
        try {
          const res = await fetch("/records", Object.assign({ cache: "no-store" }, ctrl ? { signal: ctrl.signal } : {}));
          const data = await res.json().catch(() => null);
          if (res.ok && data && Array.isArray(data.records)) { CLOUD_API = ""; return; }
        } catch (e) {
        } finally {
          if (timer) clearTimeout(timer);
        }
        CLOUD_API = CLOUD_WORKER;
      })();
    }
    return cloudApiReady;
  }
  const PENDING_KEY = "xiangqi-match-pending";
  const cloud = { status: "loading", pending: [], syncing: false, lastError: "" };

  function cloudStatusText() {
    if (cloud.status === "loading") return "Cloudflare：读取中…";
    if (cloud.status === "saving") return "Cloudflare：保存中…";
    if (cloud.status === "ok") return cloud.pending.length ? ("Cloudflare：已连接，" + cloud.pending.length + " 局待上传") : "Cloudflare：已连接";
    return "Cloudflare：离线，暂存本浏览器" + (cloud.pending.length ? "（" + cloud.pending.length + " 局待上传）" : "");
  }
  function renderCloudStatus() {
    const el = document.getElementById("cloud-status");
    if (!el) return;
    el.textContent = cloudStatusText();
    el.dataset.state = cloud.status;
  }

  async function cloudFetch(path, opts) {
    await resolveCloudApi();
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
    try {
      const res = await fetch(CLOUD_API + path, Object.assign({ cache: "no-store" }, opts || {}, ctrl ? { signal: ctrl.signal } : {}));
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return data;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function sortRecords() {
    match.records.sort((a, b) => (b.time - a.time) || String(b.id).localeCompare(String(a.id)));
  }

  // 旧记录没有版本：补上当前版本并标记为补记
  function fillVersions(rec) {
    let changed = false;
    if (!rec.modelVersion && versions.model) { rec.modelVersion = versions.model; changed = true; }
    if (!rec.formulaVersion && versions.formula) { rec.formulaVersion = versions.formula; changed = true; }
    if (changed) rec.versionsBackfilled = true;
    return changed;
  }

  function uploadBody(rec) {
    const body = {
      id: rec.id, time: rec.time, endedAt: rec.endedAt || rec.time, trigger: rec.trigger === "auto" ? "auto" : "manual",
      neuralRed: !!rec.neuralRed, depth: rec.depth || MATCH_DEPTH, moves: rec.moves, texts: rec.texts || rec.moves,
      result: rec.result, reason: rec.reason || "", moveCount: rec.moves.length,
      modelVersion: rec.modelVersion, formulaVersion: rec.formulaVersion,
    };
    if (rec.versionsBackfilled) body.versionsBackfilled = true;
    return body;
  }

  async function uploadRecord(rec) {
    if (!rec.modelVersion || !rec.formulaVersion) {
      if (!cloud.pending.includes(rec.id)) { cloud.pending.push(rec.id); savePending(); }
      return false;
    }
    try {
      await cloudFetch("/records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(uploadBody(rec)) });
      cloud.pending = cloud.pending.filter((id) => id !== rec.id);
      savePending();
      rec.cloud = true;
      cloud.status = "ok";
      return true;
    } catch (e) {
      cloud.lastError = String(e && e.message || e);
      cloud.status = "offline";
      if (!cloud.pending.includes(rec.id)) { cloud.pending.push(rec.id); savePending(); }
      return false;
    }
  }

  // 从 Cloudflare 读取记录，与本浏览器的记录合并；本浏览器里还没上传的记录补传上去
  async function syncCloud() {
    if (cloud.syncing) return;
    cloud.syncing = true;
    if (versions.ready) await versions.ready;
    try {
      const data = await cloudFetch("/records");
      const remote = data && Array.isArray(data.records) ? data.records : [];
      const remoteIds = new Set(remote.map((r) => r.id));
      const byId = new Map();
      for (const r of match.records) byId.set(r.id, r);
      for (const r of remote) {
        const local = byId.get(r.id);
        byId.set(r.id, Object.assign({}, local || {}, r, { cloud: true }));
      }
      match.records = Array.from(byId.values());
      for (const r of match.records) {
        if (remoteIds.has(r.id)) { cloud.pending = cloud.pending.filter((id) => id !== r.id); continue; }
        // 只有本浏览器产生、尚未上传的记录才补传；升级前保存在本浏览器的旧记录也一并上传
        if (!cloud.pending.includes(r.id)) cloud.pending.push(r.id);
      }
      let filled = false;
      for (const r of match.records) {
        if (cloud.pending.includes(r.id) && (!r.modelVersion || !r.formulaVersion)) { if (fillVersions(r)) filled = true; }
      }
      savePending();
      cloud.status = "ok";
      const todo = match.records.filter((r) => cloud.pending.includes(r.id));
      for (const r of todo) {
        const ok = await uploadRecord(r);
        if (!ok) break;
      }
      sortRecords();
      saveRecords();
      if (!match.view && !match.running && match.records.length && state.mode === "mvsf") {
        match.view = match.records[0];
        match.ply = match.view.moves.length;
        render();
        updateStatus();
      } else if (match.view) {
        const again = match.records.find((r) => r.id === match.view.id);
        if (again) match.view = again;
      }
      renderMatchPanel();
    } catch (e) {
      cloud.lastError = String(e && e.message || e);
      cloud.status = "offline";
    } finally {
      cloud.syncing = false;
      renderCloudStatus();
    }
  }

  // ---------- 导出单局 ----------
  function exportRecord(id) {
    const rec = match.records.find((r) => r.id === id);
    if (!rec) return;
    const data = {
      format: "xiangqi-model-vs-function-record",
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      id: rec.id,
      startedAt: new Date(rec.time).toISOString(),
      endedAt: rec.endedAt ? new Date(rec.endedAt).toISOString() : null,
      time: rec.time,
      trigger: rec.trigger,
      sides: {
        red: rec.neuralRed ? "neural" : "function",
        black: rec.neuralRed ? "function" : "neural",
      },
      neuralRed: rec.neuralRed,
      depth: rec.depth,
      result: rec.result,
      resultText: rec.result === "stopped" ? "未完成" : resultLabel(rec),
      reason: rec.reason || "",
      moveCount: rec.moveCount != null ? rec.moveCount : rec.moves.length,
      moves: rec.moves,
      moveTexts: rec.texts || rec.moves,
      modelVersion: rec.modelVersion || null,
      formulaVersion: rec.formulaVersion || null,
      versionsBackfilled: !!rec.versionsBackfilled,
      savedOnCloudflare: !!rec.cloud,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const d = new Date(rec.time);
    const p = (n) => String(n).padStart(2, "0");
    a.href = url;
    a.download = "xiangqi-match-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + "-" + rec.id + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setFeedback("已导出本局对战数据。", true);
  }

  function engineOfSide(side, neuralRed) {
    const red = side === RED;
    return red === neuralRed ? "neural" : "function";
  }
  function engineLabel(kind) { return kind === "neural" ? "模型" : "函数"; }

  function matchDisplay() {
    // 回放优先；否则显示正在进行或最近一局的实时局面
    if (match.view && !(match.running && match.followLive)) {
      const rec = match.view;
      const pos = new X.Position();
      let last = null;
      for (let i = 0; i < match.ply && i < rec.moves.length; i++) {
        const mv = X.strToMove(rec.moves[i]);
        if (!mv) break;
        last = mv;
        pos.make(mv);
      }
      return { board: pos.board, side: pos.side, lastMove: last, inCheck: pos.inCheck() };
    }
    const last = match.moves.length ? match.moves[match.moves.length - 1].mv : null;
    return { board: match.pos.board, side: match.pos.side, lastMove: last, inCheck: !match.over && match.moves.length >= 0 && match.pos.inCheck() };
  }

  function matchStatusText() {
    if (match.running) {
      const side = match.pos.side;
      return "模型VS函数进行中：第 " + (match.moves.length + 1) + " 手，轮到" + sideName(side) + "（" + engineLabel(engineOfSide(side, match.neuralRed)) + "）";
    }
    if (match.view) {
      return "回放：" + resultLabel(match.view) + "，第 " + match.ply + " / " + match.view.moves.length + " 手";
    }
    if (match.over) return "本局结束：" + liveResultLabel();
    return "模型VS函数：点击“开始对战”发起一局";
  }

  function resultLabel(rec) {
    if (rec.result === "draw") return "和棋";
    const winnerSide = rec.result === "neural" ? (rec.neuralRed ? "红方" : "黑方") : (rec.neuralRed ? "黑方" : "红方");
    return (rec.result === "neural" ? "模型胜" : "函数胜") + "（" + winnerSide + "）";
  }
  function liveResultLabel() {
    return resultLabel({ result: match.result, neuralRed: match.neuralRed });
  }

  function fmtTime(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function resetAutoTimer() {
    match.autoDeadline = Date.now() + AUTO_MS;
    if (match.autoTimer) clearTimeout(match.autoTimer);
    match.autoTimer = setTimeout(onAutoDue, AUTO_MS);
    updateCountdown();
  }
  function onAutoDue() {
    if (match.running) {
      // 正在对局：等本局结束后再自动开始
      match.autoPending = true;
      return;
    }
    const humanBusy = state.mode !== "mvsf" && state.records.length > 0 && !state.over;
    if (!humanBusy && state.mode !== "mvsf") applyMode("mvsf", false);
    startMatch("auto");
  }
  function updateCountdown() {
    const el = document.getElementById("auto-countdown");
    if (!el) return;
    const left = Math.max(0, match.autoDeadline - Date.now());
    const m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000);
    el.textContent = (match.running ? "本局进行中，" : "") + "距下次自动开局 " + m + " 分 " + String(sec).padStart(2, "0") + " 秒";
    el.dataset.deadline = String(match.autoDeadline);
    el.dataset.autoMs = String(AUTO_MS);
  }

  function startMatch(trigger) {
    if (match.running) return;
    if (trigger === "manual") resetAutoTimer();
    match.seq++;
    match.running = true;
    match.over = false;
    match.result = null;
    match.reason = "";
    match.pos = new X.Position();
    match.moves = [];
    match.neuralRed = match.nextNeuralRed;
    match.nextNeuralRed = !match.nextNeuralRed;
    try { localStorage.setItem(NEXT_RED_KEY, match.nextNeuralRed ? "1" : "0"); } catch (e) {}
    match.trigger = trigger;
    match.startedAt = Date.now();
    match.view = null;
    match.followLive = true;
    match.ply = 0;
    stopReplayPlay();
    const sb = document.getElementById("match-start");
    const st = document.getElementById("match-stop");
    if (sb) sb.disabled = true;
    if (st) st.disabled = false;
    setFeedback((trigger === "auto" ? "自动发起" : "手动发起") + "模型VS函数：模型执" + (match.neuralRed ? "红" : "黑") + "，函数执" + (match.neuralRed ? "黑" : "红") + "。", true);
    renderMatchPanel();
    render();
    updateStatus();
    const seq = match.seq;
    match.timer = setTimeout(() => matchStep(seq), 300);
  }

  // 开局变化只用于模型VS函数：前 OPENING_PLIES 手，只在“搜索分数与最佳走法相差不超过 OPENING_MARGIN”的走法里随机选择。
  const OPENING_PLIES = 6;
  const OPENING_MARGIN = 45;
  function chooseOpeningMove(searcher, pos, hist) {
    const legal = pos.legalMoves();
    if (!legal.length) return null;
    const scored = legal.map((m) => ({ m, score: searcher.exactRootScore(pos, m, MATCH_DEPTH, hist) }));
    const best = Math.max(...scored.map((x) => x.score));
    const pool = scored.filter((x) => best - x.score <= OPENING_MARGIN);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    match.openingChoices = match.openingChoices || [];
    match.openingChoices.push({ ply: match.moves.length + 1, candidates: pool.length, chosen: X.moveToStr(pick.m), best: X.moveToStr(scored.find((x) => x.score === best).m) });
    return pick.m;
  }

  function matchStep(seq) {
    if (seq !== match.seq || !match.running) return;
    const end = matchEndCheck();
    if (end) { finishMatch(end[0], end[1]); return; }
    const side = match.pos.side;
    const kind = engineOfSide(side, match.neuralRed);
    const fn = kind === "neural" && neural ? (p) => neural.score(p) : E.heuristicEval;
    const hist = match.moves.map((m) => m.keyBefore);
    const searcher = new E.Searcher(fn, MATCH_DEPTH);
    let mv;
    if (match.moves.length < OPENING_PLIES) {
      // 开局阶段：在搜索分数接近最佳的合理走法中随机选一个，避免每局重复同一盘棋
      mv = chooseOpeningMove(searcher, match.pos, hist);
    } else {
      [mv] = searcher.choose(match.pos, MATCH_DEPTH, hist);
    }
    if (!mv) { finishMatch(side === RED ? BLACK : RED, "无子可走"); return; }
    const keyBefore = match.pos.key();
    const text = describe(match.pos, mv);
    match.pos.make(mv);
    match.moves.push({ mv, text, side, by: kind, keyBefore, str: X.moveToStr(mv) });
    renderMatchPanel();
    render();
    updateStatus();
    match.timer = setTimeout(() => matchStep(seq), MATCH_MOVE_DELAY);
  }

  function matchEndCheck() {
    const [over, result] = match.pos.isGameOver();
    if (over) return [result, "无子可走"];
    const keys = match.moves.map((m) => m.keyBefore);
    const k = match.pos.key();
    if (keys.filter((x) => x === k).length >= 2) return [0, "局面重复"];
    if (match.moves.length >= MATCH_MAX_PLY) return [0, "步数过多"];
    return null;
  }

  function finishMatch(winnerSide, reason, stopped) {
    match.running = false;
    match.over = true;
    if (match.timer) { clearTimeout(match.timer); match.timer = null; }
    let result;
    if (stopped) result = "stopped";
    else if (winnerSide === 0 || winnerSide === null) result = "draw";
    else result = engineOfSide(winnerSide, match.neuralRed);
    match.result = result;
    match.reason = reason || "";
    const rec = {
      id: String(match.startedAt) + "-" + match.seq,
      time: match.startedAt,
      endedAt: Date.now(),
      trigger: match.trigger,
      neuralRed: match.neuralRed,
      depth: MATCH_DEPTH,
      moves: match.moves.map((m) => m.str),
      texts: match.moves.map((m) => m.text),
      result,
      reason: match.reason,
      moveCount: match.moves.length,
      modelVersion: versions.model || undefined,
      formulaVersion: versions.formula || undefined,
    };
    match.records.unshift(rec);
    saveRecords();
    cloud.pending.push(rec.id);
    savePending();
    (async () => {
      if (versions.ready) await versions.ready;
      if (!rec.modelVersion) rec.modelVersion = versions.model || undefined;
      if (!rec.formulaVersion) rec.formulaVersion = versions.formula || undefined;
      cloud.status = "saving";
      renderCloudStatus();
      await uploadRecord(rec);
      saveRecords();
      renderMatchPanel();
      renderCloudStatus();
    })();
    match.view = rec;
    match.followLive = false;
    match.ply = rec.moves.length;
    const sb = document.getElementById("match-start");
    const st = document.getElementById("match-stop");
    if (sb) sb.disabled = false;
    if (st) st.disabled = true;
    if (stopped) setFeedback("已停止本局，已记录为未完成。", true);
    else setFeedback("模型VS函数结束：" + resultLabel(rec) + "，共 " + rec.moveCount + " 手。", true);
    if (match.trigger === "auto") resetAutoTimer();
    if (match.autoPending) {
      match.autoPending = false;
      resetAutoTimer();
    }
    renderMatchPanel();
    render();
    updateStatus();
  }

  function stopMatch() {
    if (!match.running) return;
    match.seq++;
    finishMatch(null, "手动停止", true);
  }

  function showRecord(id) {
    const rec = match.records.find((r) => r.id === id);
    if (!rec) return;
    stopReplayPlay();
    match.view = rec;
    match.followLive = false;
    match.ply = 0;
    renderMatchPanel();
    render();
    updateStatus();
  }

  function setPly(n) {
    if (!match.view) return;
    match.ply = Math.max(0, Math.min(match.view.moves.length, n));
    renderMatchPanel();
    render();
    updateStatus();
  }
  function stopReplayPlay() {
    if (match.playTimer) { clearInterval(match.playTimer); match.playTimer = null; }
    const b = document.getElementById("rp-play");
    if (b) b.textContent = "▶ 播放";
  }
  function toggleReplayPlay() {
    if (match.playTimer) { stopReplayPlay(); return; }
    if (!match.view) return;
    if (match.ply >= match.view.moves.length) match.ply = 0;
    const b = document.getElementById("rp-play");
    if (b) b.textContent = "❚❚ 暂停";
    match.playTimer = setInterval(() => {
      if (!match.view || match.ply >= match.view.moves.length) { stopReplayPlay(); return; }
      setPly(match.ply + 1);
    }, 800);
  }

  function renderMatchPanel() {
    const live = document.getElementById("match-live");
    if (live) {
      if (match.running) live.textContent = (match.trigger === "auto" ? "自动发起" : "手动发起") + "，模型执" + (match.neuralRed ? "红" : "黑") + "，已走 " + match.moves.length + " 手";
      else if (match.over) live.textContent = liveResultLabel() + "，共 " + match.moves.length + " 手";
      else live.textContent = "尚未开始";
    }
    const hist = document.getElementById("match-history");
    const sum = document.getElementById("match-summary");
    if (sum) {
      const done = match.records.filter((r) => r.result !== "stopped");
      const nw = done.filter((r) => r.result === "neural").length;
      const fw = done.filter((r) => r.result === "function").length;
      const dr = done.filter((r) => r.result === "draw").length;
      sum.textContent = match.records.length ? ("共 " + match.records.length + " 局：模型胜 " + nw + "，函数胜 " + fw + "，和棋 " + dr) : "还没有对战记录";
    }
    if (hist) {
      hist.innerHTML = "";
      match.records.forEach((rec, i) => {
        const li = document.createElement("li");
        li.className = "mh-item" + (match.view && match.view.id === rec.id ? " active" : "");
        li.dataset.id = rec.id;
        li.tabIndex = 0;
        const res = rec.result === "stopped" ? "未完成" : resultLabel(rec);
        li.innerHTML = '<div class="mh-top"><b>#' + (match.records.length - i) + '</b> <span>' + fmtTime(rec.time) + '</span> <span class="mh-tag">' + (rec.trigger === "auto" ? "自动" : "手动") + '</span></div>' +
          '<div class="mh-sub">模型执' + (rec.neuralRed ? "红" : "黑") + ' · 函数执' + (rec.neuralRed ? "黑" : "红") + '</div>' +
          '<div class="mh-res ' + rec.result + '">' + res + ' · ' + rec.moveCount + ' 手</div>' +
          '<div class="mh-ver">' + versionText(rec) + (rec.cloud ? ' · 已存云端' : (cloud.pending.includes(rec.id) ? ' · 待上传' : '')) + '</div>' +
          '<button type="button" class="mh-export">导出本局</button>';
        li.onclick = () => showRecord(rec.id);
        li.querySelector(".mh-export").onclick = (ev) => { ev.stopPropagation(); exportRecord(rec.id); };
        hist.appendChild(li);
      });
    }
    renderMatchView();
    updateCountdown();
  }

  function renderMatchView() {
    const sides = document.getElementById("mv-sides");
    const st = document.getElementById("mv-status");
    const posEl = document.getElementById("replay-pos");
    const list = document.getElementById("mv-moves");
    const slider = document.getElementById("replay-slider");
    if (!sides) return;
    const liveShown = match.running && match.followLive;
    const rec = liveShown ? null : match.view;
    const neuralRed = rec ? rec.neuralRed : match.neuralRed;
    sides.innerHTML = '<span class="mv-side red">红方：' + (neuralRed ? "神经网络模型" : "手写评估函数") + '</span><span class="mv-vs">VS</span><span class="mv-side black">黑方：' + (neuralRed ? "手写评估函数" : "神经网络模型") + '</span>';
    if (liveShown) {
      const last = match.moves[match.moves.length - 1];
      st.textContent = "对局进行中（" + (match.trigger === "auto" ? "自动发起" : "手动发起") + "），已走 " + match.moves.length + " 手" + (last ? "，最近一步：" + sideName(last.side) + "（" + engineLabel(last.by) + "）" + last.text : "");
    } else if (rec) {
      st.textContent = fmtTime(rec.time) + " · " + (rec.trigger === "auto" ? "自动发起" : "手动发起") + " · " + (rec.result === "stopped" ? "未完成" : resultLabel(rec)) + " · " + rec.moveCount + " 手";
    } else {
      st.textContent = "还没有对局。点击“开始对战”发起一局。";
    }
    const total = liveShown ? match.moves.length : (rec ? rec.moves.length : 0);
    const ply = liveShown ? match.moves.length : (rec ? match.ply : 0);
    if (posEl) {
      let txt = "第 " + ply + " / " + total + " 手";
      if (!liveShown && rec && ply > 0) {
        const i = ply - 1;
        const side = i % 2 === 0 ? RED : BLACK;
        txt += "： " + sideName(side) + "（" + engineLabel(engineOfSide(side, rec.neuralRed)) + "）" + (rec.texts && rec.texts[i] ? rec.texts[i] : rec.moves[i]);
      }
      if (!liveShown && rec && ply === rec.moves.length && rec.moves.length) txt += "（终局）";
      posEl.textContent = txt;
    }
    const verEl = document.getElementById("mv-versions");
    if (verEl) verEl.textContent = rec ? versionText(rec) : "";
    const exBtn = document.getElementById("export-record");
    if (exBtn) exBtn.disabled = !rec;
    if (slider) {
      slider.max = String(total);
      slider.value = String(ply);
      slider.disabled = liveShown || !rec;
    }
    for (const id of ["rp-start", "rp-prev", "rp-next", "rp-end", "rp-play"]) {
      const b = document.getElementById(id);
      if (b) b.disabled = liveShown || !rec;
    }
    if (list) {
      list.innerHTML = "";
      const moves = liveShown ? match.moves.map((m) => m.str) : (rec ? rec.moves : []);
      const texts = liveShown ? match.moves.map((m) => m.text) : (rec ? (rec.texts || rec.moves) : []);
      const nr = neuralRed;
      for (let i = 0; i < moves.length; i += 2) {
        const li = document.createElement("li");
        li.value = i / 2 + 1;
        for (let j = i; j < i + 2 && j < moves.length; j++) {
          const span = document.createElement("span");
          const side = j % 2 === 0 ? RED : BLACK;
          span.className = "mv-mv" + (!liveShown && match.ply === j + 1 ? " current" : "") + (liveShown && j === moves.length - 1 ? " current" : "");
          span.dataset.ply = String(j + 1);
          span.textContent = engineLabel(engineOfSide(side, nr)) + " " + (texts[j] || moves[j]);
          if (!liveShown) span.onclick = () => { stopReplayPlay(); setPly(j + 1); };
          li.appendChild(span);
        }
        list.appendChild(li);
      }
      const cur = list.querySelector(".current");
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
      else if (liveShown) list.scrollTop = list.scrollHeight;
    }
  }

  function applyMode(mode, fresh) {
    if (mode !== "hvsn" && mode !== "hvsf" && mode !== "mvsf") mode = "mvsf";
    state.mode = mode;
    for (const m of ["hvsn", "hvsf", "mvsf"]) {
      const b = document.getElementById("mode-" + m);
      if (b) { b.classList.toggle("active", m === mode); b.setAttribute("aria-selected", m === mode ? "true" : "false"); }
    }
    const isMatch = mode === "mvsf";
    const card = document.querySelector(".panel-left .card:nth-of-type(2)");
    if (card) card.hidden = isMatch;
    const mc = document.getElementById("match-card");
    if (mc) mc.hidden = !isMatch;
    const mv = document.getElementById("match-view");
    if (mv) mv.hidden = !isMatch;
    const vs = document.querySelector(".pane-think .view-switch");
    if (vs) vs.hidden = isMatch;
    const pv = document.getElementById("process-view"), tv = document.getElementById("trad-view");
    if (isMatch) { if (pv) pv.hidden = true; if (tv) tv.hidden = true; }
    else applyViewMode();
    document.body.dataset.mode = mode;
    if (!isMatch) {
      const want = mode === "hvsf" || !neural ? "heuristic" : "neural";
      const changed = state.engine !== want;
      state.engine = want;
      if (fresh || changed) {
        newGame();
        setFeedback(mode === "hvsf" ? "真人VS函数：你的对手是手写评估函数。" : "人机对战（真人VS模型）：你的对手是神经网络模型。", true);
      } else {
        syncButtons(); render(); updateStatus();
      }
    } else {
      cancelPendingAi();
      state.gameId++;
      state.thinking = false;
      if (!match.view && !match.running && match.records.length) {
        match.view = match.records[0];
        match.ply = match.view.moves.length;
      }
      setFeedback("模型VS函数：神经网络模型与手写评估函数自动对弈。", true);
      renderMatchPanel();
      render();
      updateStatus();
    }
    syncButtons();
    fitBoard();
  }

  function setupModes() {
    loadRecords();
    for (const m of ["hvsn", "hvsf", "mvsf"]) {
      const b = document.getElementById("mode-" + m);
      if (b) b.onclick = () => applyMode(m, true);
    }
    computeVersions();
    const sb = document.getElementById("match-start");
    if (sb) sb.onclick = () => startMatch("manual");
    const ex = document.getElementById("export-record");
    if (ex) ex.onclick = () => { const rec = match.view; if (rec) exportRecord(rec.id); };
    const rf = document.getElementById("cloud-refresh");
    if (rf) rf.onclick = () => { cloud.status = "loading"; renderCloudStatus(); syncCloud(); };
    const st = document.getElementById("match-stop");
    if (st) st.onclick = stopMatch;
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    on("rp-start", () => { stopReplayPlay(); setPly(0); });
    on("rp-prev", () => { stopReplayPlay(); setPly(match.ply - 1); });
    on("rp-next", () => { stopReplayPlay(); setPly(match.ply + 1); });
    on("rp-end", () => { stopReplayPlay(); if (match.view) setPly(match.view.moves.length); });
    on("rp-play", toggleReplayPlay);
    const slider = document.getElementById("replay-slider");
    if (slider) slider.oninput = () => { stopReplayPlay(); setPly(Number(slider.value)); };
    resetAutoTimer();
    setInterval(updateCountdown, 1000);
    syncCloud();
    // 页面重新可见时再同步一次，便于看到其他浏览器保存的记录
    document.addEventListener("visibilitychange", () => { if (!document.hidden) syncCloud(); });
    try { localStorage.removeItem(LEGACY_MODE_KEY); } catch (e) {}
    applyMode("mvsf", false);
    window.XiangqiMatch = {
      AUTO_MS,
      state: match,
      start: startMatch,
      deadline: () => match.autoDeadline,
      versions,
      cloud,
      syncCloud,
      exportRecord,
    };
  }

  setupSplit();
  setupViewSwitch();
  loadModel();
  syncButtons();
  newGame();
  setupModes();

  // 供自动测试读取
  window.XiangqiApp = {
    state,
    modelLoaded: () => !!neural,
    evalStart: () => neural ? neural.score(new X.Position()) : null,
    clickSquare: (name) => {
      const c = name.charCodeAt(0) - 97, r = 9 - Number(name[1]);
      onSquare(r, c);
    },
  };

  if (location.search.includes("autotest")) runAutotest();

  function sleep(ms) { return new Promise((res) => setTimeout(res, ms)); }
  async function waitIdle() {
    for (let i = 0; i < 600; i++) { if (!state.thinking) return; await sleep(50); }
  }
  function clickAt(name) {
    const c = name.charCodeAt(0) - 97, r = 9 - Number(name[1]);
    const [x, y] = xy(r, c);
    const rect = boardEl.getBoundingClientRect();
    boardEl.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: rect.left + x * rect.width / W, clientY: rect.top + y * rect.height / H }));
  }
  async function runAutotest() {
    const out = { modelLoaded: !!neural, errors: [] };
    window.addEventListener("error", (e) => out.errors.push(String(e.message)));
    try {
      await sleep(100);
      out.modelLoaded = !!neural;
      out.startEval = neural ? neural.score(new X.Position()) : null;
      out.protocol = location.protocol;
      // 非法：点击空格
      clickAt("e5");
      out.afterEmptyClick = feedbackEl.textContent;
      // 非法：红炮 h2 走到 h3 再往前? 先选炮，再点非法位置
      clickAt("h2");
      out.selected = state.selected ? squareName(state.selected[0], state.selected[1]) : null;
      out.dots = boardEl.querySelectorAll(".dot, .ring").length;
      clickAt("e5"); // e5 不在炮的直线上，非法
      out.afterIllegalClick = feedbackEl.textContent;
      out.recordsAfterIllegal = state.records.length;
      // 合法：h2e2
      clickAt("e2");
      await sleep(50);
      await waitIdle();
      out.movesAfterHuman = state.records.map((r) => X.moveToStr(r.mv));
      out.feedback = feedbackEl.textContent;
      out.status = statusEl.textContent;
      out.modelStatus = modelEl.textContent;
      // 输入框走法
      const input = document.getElementById("move-input") || { value: "" };
      input.value = "b0c2";
      document.getElementById("move-form").dispatchEvent(new Event("submit", { cancelable: true }));
      await sleep(50);
      await waitIdle();
      out.movesAfterInput = state.records.map((r) => X.moveToStr(r.mv));
      // 非法输入
      input.value = "a0a5";
      // a 车往前，可能合法。用明显非法
      input.value = "e0e5";
      document.getElementById("move-form").dispatchEvent(new Event("submit", { cancelable: true }));
      out.afterIllegalInput = feedbackEl.textContent;
      // 悔棋
      const before = state.records.length;
      undo();
      await sleep(50);
      await waitIdle();
      out.undo = { before, after: state.records.length, moves: state.records.map((r) => X.moveToStr(r.mv)), side: state.pos.side };
      // 执黑
      document.getElementById("side-black").click();
      await sleep(50);
      await waitIdle();
      out.black = { human: state.human, flipped: state.flipped, moves: state.records.map((r) => X.moveToStr(r.mv)), side: state.pos.side, status: statusEl.textContent };
      // 黑方走一步
      clickAt("h7");
      clickAt("g7");
      await sleep(50);
      await waitIdle();
      out.blackAfter = { moves: state.records.map((r) => X.moveToStr(r.mv)), feedback: feedbackEl.textContent };
      out.pieces = boardEl.querySelectorAll(".piece").length;
    } catch (e) {
      out.errors.push(String(e && e.stack || e));
    }
    document.getElementById("autotest-result").textContent = JSON.stringify(out);
    document.title = "AUTOTEST_DONE";
  }
})();
