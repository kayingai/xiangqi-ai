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
  };

  let neural = null;
  let neuralInfo = "";

  // ---------- 模型加载 ----------
  function loadModel() {
    try {
      if (window.XIANGQI_MODEL && window.XIANGQI_MODEL.W1) {
        neural = new E.NeuralEval(window.XIANGQI_MODEL);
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

    const b = state.pos.board;
    const checkSide = !state.over && state.pos.inCheck() ? state.pos.side : 0;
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
        if (state.selected && state.selected[0] === r && state.selected[1] === c) el.classList.add("selected");
        if (state.lastMove && ((state.lastMove[0] === r && state.lastMove[1] === c) || (state.lastMove[2] === r && state.lastMove[3] === c)))
          el.classList.add("last");
        if (checkedKing && checkedKing[0] === r && checkedKing[1] === c) el.classList.add("incheck");
        boardEl.appendChild(el);
      }
    }
    if (state.hintMove) {
      for (const [r, c] of [[state.hintMove[0], state.hintMove[1]], [state.hintMove[2], state.hintMove[3]]]) {
        const el = document.createElement("div");
        el.className = "ring";
        const [x, y] = xy(r, c);
        el.style.left = x + "px"; el.style.top = y + "px";
        el.style.borderColor = "rgba(46, 125, 50, 0.9)";
        boardEl.appendChild(el);
      }
    }
    if (state.selected) {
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


  // ---------- 右侧：模型的思考过程与结果 ----------
  const inferBody = document.getElementById("infer-body");
  const inferMode = document.getElementById("infer-mode");
  const PLANE_INFO = [
    ["K", "红帅", true], ["A", "红仕", true], ["B", "红相", true], ["N", "红马", true], ["R", "红车", true], ["C", "红炮", true], ["P", "红兵", true],
    ["k", "黑将", false], ["a", "黑士", false], ["b", "黑象", false], ["n", "黑马", false], ["r", "黑车", false], ["c", "黑炮", false], ["p", "黑卒", false],
  ];
  const MATE = E.MATE;
  let detailsOpen = false;
  let suggestCache = null;   // {key, decision}
  let thinkToken = 0;
  let pendingThink = null;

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
    rows.sort((a, b) => side === RED ? a - b : b - a);   // 靠前（接近对方）的在前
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
    // 与第一名同分（按搜索给出的分数）的候选，如果只是上限，就补算精确分数，便于判断是否真的同分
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
    d.ply = state.records.length + 1;   // 走完之后的手数
    return d;
  }

  function networkBlock() {
    const pos = state.pos;
    const stm = pos.side === RED ? "红方" : "黑方";
    const who = state.over ? "" : (pos.side === state.human ? "（你）" : "（AI）");
    let html = '<section class="think-step" id="step-position"><div class="think-head"><span class="think-no">1</span>现在的局面</div>';
    if (!neural) {
      html += '<p class="think-text">神经网络尚未加载，无法给出网络评分。';
      html += '当前局面轮到<b>' + stm + '</b>' + who + '走，手写评估给出的分数是 <b>' + signed(E.heuristicEval(pos)) + '</b>。</p></section>';
      return html;
    }
    const t = neural.inspect(pos);
    const score = t.score;
    const pct = Math.max(-100, Math.min(100, t.raw * 100));
    html += '<p class="think-text">现在轮到<b>' + stm + '</b>' + who + '走。神经网络只看这个局面本身，给它打了 <b>' + signed(score) + '</b> 分（从' + stm + '的角度看）：' + verdictOf(score, stm) + '。</p>';
    html += '<div class="score-box"><div class="score-num ' + (score > 0 ? "pos" : score < 0 ? "neg" : "") + '" id="net-score">' + signed(score) + '</div>';
    html += '<div class="meter"><span class="meter-mid"></span><span class="meter-mark" style="left:' + (50 + pct / 2).toFixed(2) + '%"></span></div>';
    html += '<div class="meter-labels"><span>← 不利于' + stm + '</span><span>0</span><span>利于' + stm + ' →</span></div></div>';
    html += '<div class="flow compact">' +
      '<div class="flow-box"><b>输入</b><span>局面编码<br>' + t.nonzero + ' 个非零</span></div><div class="flow-arrow">→</div>' +
      '<div class="flow-box"><b>隐藏层</b><span>64 个单元<br>激活 ' + t.activeCount + ' 个</span></div><div class="flow-arrow">→</div>' +
      '<div class="flow-box"><b>输出</b><span>分数<br>' + signed(score) + '</span></div></div>';
    if (state.engine !== "neural" || !neural) {
      html += '<p class="help">当前 AI 用手写评估选棋。这个局面的手写评估分数是 <b>' + signed(E.heuristicEval(pos)) + '</b>。上面的网络分数只用于观察。</p>';
    } else {
      html += '<p class="help">这一步只是给局面打分。AI 选哪一步，还要看它往后多看几步的结果，见下面第 2、3 步。</p>';
    }

    // 内部细节，默认折叠
    const x = t.x;
    html += '<details class="net-details" id="net-details"' + (detailsOpen ? " open" : "") + '><summary>查看网络内部计算</summary>';
    html += '<div class="infer-step"><div class="step-title">输入：把局面编码成 1276 个数</div>';
    html += '<p class="help">14 张棋子平面，每种棋子一张 10×9 的格子，棋子所在处为 1（黑方在上，与红方视角的棋盘一致）。</p><div class="planes">';
    for (let i = 0; i < 14; i++) html += planeHtml(x, i);
    html += '</div><div class="scalars">';
    html += '<div class="srow"><div class="shead"><span>轮到谁走</span><b class="num">' + fmt(x[14 * 90], 0) + '</b></div><div class="snote">' + (x[14 * 90] === 1 ? "红方走，记为 1" : "黑方走，记为 0") + '</div></div>';
    let counts = "";
    for (let i = 0; i < 14; i++) counts += '<span class="cnt ' + (PLANE_INFO[i][2] ? "r" : "b") + '">' + PLANE_INFO[i][1] + " " + fmt(x[14 * 90 + 1 + i], 1) + "</span>";
    html += '<div class="srow"><div class="shead"><span>各兵种数量 ÷ 5</span><b class="num">14 个</b></div><div class="snote cnts">' + counts + '</div></div>';
    html += '<div class="srow"><div class="shead"><span>子力差（当前走子方视角）÷ 20</span><b class="num">' + fmt(x[x.length - 1], 3) + '</b></div></div>';
    html += '</div></div>';

    let maxAct = 0;
    for (let j = 0; j < t.act.length; j++) maxAct = Math.max(maxAct, t.act[j]);
    html += '<div class="infer-step"><div class="step-title">隐藏层：64 个单元</div>';
    html += '<p class="help">每个单元对输入加权求和后用 ReLU 筛选，结果 ≤ 0 的不激活（灰色）。颜色越深激活越强。本次激活 <b>' + t.activeCount + '</b> 个。</p><div class="hidden-grid">';
    for (let j = 0; j < t.act.length; j++) {
      const a = t.act[j];
      const on = a > 0;
      const alpha = on && maxAct > 0 ? 0.18 + 0.82 * (a / maxAct) : 0;
      const style = on ? ' style="background:rgba(30,100,200,' + alpha.toFixed(3) + ');color:' + (alpha > 0.55 ? "#fff" : "#1a2a44") + '"' : "";
      const tip = "单元 " + (j + 1) + "：加权和 " + fmt(t.pre[j], 3) + "，ReLU 后 " + fmt(a, 3) + "，输出权重 " + fmt(t.W2[j], 3) + "，贡献 " + fmt(t.contrib[j], 3);
      html += '<div class="hcell' + (on ? "" : " off") + '"' + style + ' title="' + esc(tip) + '">' + (j + 1) + '</div>';
    }
    html += '</div></div>';

    const order = Array.from(t.contrib.keys()).sort((a, b) => Math.abs(t.contrib[b]) - Math.abs(t.contrib[a])).slice(0, 6);
    let maxC = 0;
    for (const j of order) maxC = Math.max(maxC, Math.abs(t.contrib[j]));
    html += '<div class="infer-step"><div class="step-title">输出：汇总成一个分数</div>';
    html += '<p class="help">激活值乘以输出权重后相加，加输出偏置 ' + fmt(t.b2, 4) + '，得到 z = ' + fmt(t.z, 4) + '；tanh(z) = ' + fmt(t.raw, 4) + '，再换算成整数分数 ' + signed(score) + '。</p>';
    html += '<div class="contrib-title">对 z 影响最大的 6 个隐藏单元</div><div class="contribs">';
    for (const j of order) {
      const c = t.contrib[j];
      const w = maxC > 0 ? Math.abs(c) / maxC * 50 : 0;
      html += '<div class="crow"><span class="clabel">单元 ' + (j + 1) + '</span><span class="cbar"><span class="cfill ' + (c >= 0 ? "pos" : "neg") +
        '" style="' + (c >= 0 ? "left:50%;" : "right:50%;") + 'width:' + w.toFixed(1) + '%"></span></span><span class="cval">' + fmt(c, 3) + '</span></div>';
    }
    html += '</div></div></details></section>';
    return html;
  }

  function candidateScoreHtml(c) {
    if (c.bound === "upper" && !isMate(c.score)) return '<span class="ub" title="搜索剪枝后得到的上限，真实分数不会比它更高">≤ ' + signed(c.score) + '</span>';
    if (c.bound === "upper" && isMate(c.score)) return '<span class="ub">≤ ' + esc(scoreText(c.score)) + '</span>';
    return esc(scoreText(c.score));
  }

  function decisionBlock(d, note) {
    const stm = d.side === RED ? "红方" : "黑方";
    const label = d.kind === "ai" ? "AI 刚才的选择" : "如果现在由 AI 走";
    let html = '<section class="think-step" id="step-candidates"><div class="think-head"><span class="think-no">2</span>它在比较哪些走法</div>';
    html += '<div class="decision-tag ' + (d.kind === "ai" ? "past" : "suggest") + '">' + label + '</div>';
    if (note) html += '<p class="help">' + note + '</p>';
    const evalDesc = d.engine === "neural" ? "神经网络给后续局面打分" : "手写评估给后续局面打分";
    html += '<p class="think-text">在' + (d.kind === "ai" ? "它走棋之前的局面" : "当前局面") + '里，轮到<b>' + stm + '</b>（AI）走，共有 <b>' + d.candidates.length +
      '</b> 种合法走法。AI 把每一种都试走，再往后看共 <b>' + d.depth + '</b> 层，用' + evalDesc + '，得到下面的分数。分数从' + stm + '的角度看，越高越好。</p>';
    if (d.engine !== "neural") html += '<p class="help warn-text">这次选择使用的是手写评估，不是神经网络。</p>';

    const chosen = d.played || d.chosen;
    html += '<ol class="cand-list" id="cand-list">';
    d.candidates.forEach((c, i) => {
      const isChosen = chosen && X.sameMove(c.mv, chosen);
      html += '<li class="cand' + (isChosen ? " chosen" : "") + '" data-move="' + X.moveToStr(c.mv) + '" data-score="' + c.score + '" data-bound="' + c.bound + '">' +
        '<span class="cand-rank">' + (i + 1) + '</span>' +
        '<span class="cand-move"><b>' + esc(moveLabel(d.board, c.mv)) + '</b><small>' + X.moveToStr(c.mv) + '</small></span>' +
        '<span class="cand-score">' + candidateScoreHtml(c) + '</span>' +
        (isChosen ? '<span class="cand-flag">' + (d.kind === "ai" ? "已选" : "建议") + '</span>' : '') +
        '</li>';
    });
    html += '</ol>';
    if (d.candidates.some((c) => c.bound === "upper")) {
      html += '<p class="help">带 “≤” 的分数是搜索为了加快速度而提前停止计算时得到的上限：这一步的真实分数不会更高，但可能更低。没有 “≤” 的是精确分数。排序按搜索给出的分数。</p>';
    }
    html += '</section>';

    // 3. 结果
    html += '<section class="think-step result" id="step-result"><div class="think-head"><span class="think-no">3</span>结果</div>';
    if (!chosen) {
      html += '<p class="think-text">这个局面没有合法走法。</p></section>';
      return html;
    }
    const best = d.candidates.find((c) => X.sameMove(c.mv, chosen)) || d.candidates[0];
    const others = d.candidates.filter((c) => !X.sameMove(c.mv, chosen));
    const next = others[0];
    html += '<div class="decision-tag ' + (d.kind === "ai" ? "past" : "suggest") + '">' + label + '</div>';
    html += '<div class="result-move" id="result-move" data-move="' + X.moveToStr(chosen) + '">' + esc(moveLabel(d.board, chosen)) + '<small>' + X.moveToStr(chosen) + '</small></div>';
    html += '<div class="result-meta">搜索后的分数 <b>' + esc(scoreText(d.kind === "ai" && d.playedScore !== undefined ? d.playedScore : d.chosenScore)) +
      '</b> · 搜索深度 <b>' + d.depth + '</b> · ' + engineName(d.engine) + '</div>';
    let why = "";
    if (!next) {
      why = "这个局面只有这一种合法走法，所以只能走它。";
    } else {
      const bs = d.kind === "ai" && d.playedScore !== undefined ? d.playedScore : best.score;
      const nextName = esc(moveLabel(d.board, next.mv));
      if (next.score < bs) {
        if (next.bound === "upper") {
          why = "它排在第一。第二名「" + nextName + "」的分数至多为 " + scoreText(next.score) + "，低于这一步的 " + scoreText(bs) + "，所以这一步更好。";
        } else if (isMate(bs) || isMate(next.score)) {
          why = "它排在第一。第二名是「" + nextName + "」（" + scoreText(next.score) + "），这一步的结果是 " + scoreText(bs) + "。";
        } else {
          why = "它排在第一，比第二名「" + nextName + "」高 " + (bs - next.score) + " 分（" + signed(bs) + " 对 " + signed(next.score) + "）。";
        }
      } else if (next.score === bs) {
        const ties = others.filter((c) => c.score === bs).length;
        why = "它和「" + nextName + "」" + (ties > 1 ? "等 " + ties + " 种走法" : "") + "的分数相同，都是 " + scoreText(bs) + "。同分时，AI 选搜索顺序中排在前面的那一步（搜索会先考虑吃子的走法）。";
      } else {
        why = "它的分数是 " + scoreText(bs) + "。";
      }
    }
    html += '<p class="think-text" id="result-why">' + why + '</p>';
    html += '<p class="help">分数是往后看 ' + d.depth + ' 层之后的结果，不是第 1 步里只看当前局面的分数，两者可能不同。</p>';
    if (!d.agree) html += '<p class="help warn-text">注意：展示用的分析与实际选棋结果不一致。</p>';
    html += '</section>';
    return html;
  }

  function lastAiRecord() {
    const last = state.records[state.records.length - 1];
    if (last && last.side !== state.human && last.decision) return last;
    return null;
  }

  function renderInference() {
    if (!inferBody) return;
    const det = document.getElementById("net-details");
    if (det) detailsOpen = det.open;
    const usingNeural = state.engine === "neural" && !!neural;
    if (state.engine === "heuristic" || !neural) {
      inferMode.textContent = neural ? "当前 AI 用手写评估选棋。下面按步骤展示它怎样比较走法并做出选择。" : "模型尚未加载，AI 暂时用手写评估选棋。";
      inferMode.className = "infer-mode warn";
    } else {
      inferMode.textContent = "神经网络负责给局面打分，AI 再用搜索往后看几步，比较各种走法后选出一步。下面按这个顺序展示。";
      inferMode.className = "infer-mode";
    }

    let html = networkBlock();

    if (state.thinking) {
      html += '<section class="think-step"><div class="think-head"><span class="think-no">2</span>它在比较哪些走法</div><p class="think-text">AI 正在思考…</p></section>';
      inferBody.innerHTML = html;
      return;
    }

    const aiRec = lastAiRecord();
    if (aiRec) {
      const d = aiRec.decision;
      const note = "这是 AI 在第 " + d.ply + " 手做出的选择，会一直显示到 AI 下一次走棋。";
      html += decisionBlock(d, note);
      inferBody.dataset.mode = "ai";
      inferBody.dataset.chosen = d.played ? X.moveToStr(d.played) : "";
    } else if (state.over) {
      html += '<section class="think-step"><div class="think-head"><span class="think-no">2</span>它在比较哪些走法</div><p class="think-text">对局已结束。</p></section>';
      inferBody.dataset.mode = "over";
    } else if (state.pos.side === state.human) {
      const kind = usingNeural ? "neural" : "heuristic";
      const key = state.pos.key() + "|" + state.depth + "|" + kind + "|" + state.records.length + "|" + historyKeys().join(",");
      if (suggestCache && suggestCache.key === key) {
        html += decisionBlock(suggestCache.decision, "现在轮到你走。下面是假如现在由 AI 来走，它会怎样比较和选择。");
        inferBody.dataset.mode = "suggest";
        inferBody.dataset.chosen = suggestCache.decision.chosen ? X.moveToStr(suggestCache.decision.chosen) : "";
      } else {
        html += '<section class="think-step" id="step-candidates"><div class="think-head"><span class="think-no">2</span>它在比较哪些走法</div><p class="think-text">正在比较各种走法…</p></section>';
        inferBody.dataset.mode = "pending";
        scheduleSuggestion(key, kind);
      }
    } else {
      html += '<section class="think-step"><div class="think-head"><span class="think-no">2</span>它在比较哪些走法</div><p class="think-text">等待 AI 走棋…</p></section>';
    }
    inferBody.innerHTML = html;
    inferBody.dataset.key = state.pos.key();
  }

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

  function renderList() {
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
    if (state.over) s = state.resultText;
    else if (state.thinking) s = "AI 思考中…";
    else {
      const turn = state.pos.side;
      s = "轮到" + sideName(turn) + (turn === state.human ? "（你）" : "（AI）");
      if (state.pos.inCheck(turn)) s += "，" + sideName(turn) + "被将军！";
    }
    statusEl.textContent = s;
    modelEl.textContent = state.engine === "neural"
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
      else state.resultText = (result === state.human ? "你赢了！" : "AI 获胜。") +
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
    if (state.over || state.pos.side === state.human) return;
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
      if (mv) {
        const text = describe(state.pos, mv);
        let decision = null;
        try { decision = recordAiDecision(snapBefore, histBefore, mv, val); } catch (e) { decision = null; }
        applyMove(mv);
        state.records[state.records.length - 1].decision = decision;
        setFeedback("AI 走：" + text + "（评估 " + val + "，用时 " + (dt / 1000).toFixed(2) + " 秒）", true);
      }
      checkEnd();
      render();
      updateStatus();
    }, 30);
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
    if (state.over) { setFeedback("对局已结束，请点击“新对局”。"); return; }
    if (state.thinking) { setFeedback("AI 正在思考，请稍候。"); return; }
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

  document.getElementById("move-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const input = document.getElementById("move-input");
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
    if (!state.records.length) { setFeedback("没有可悔的棋。"); return; }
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
    if (state.over || state.thinking || state.pos.side !== state.human) { setFeedback("现在不能提示。"); return; }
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
    document.getElementById("engine-neural").classList.toggle("active", state.engine === "neural");
    document.getElementById("engine-heuristic").classList.toggle("active", state.engine === "heuristic");
  }

  document.getElementById("side-red").onclick = () => { state.human = RED; syncButtons(); newGame(); };
  document.getElementById("side-black").onclick = () => { state.human = BLACK; syncButtons(); newGame(); };
  for (const d of [2, 3, 4]) document.getElementById("depth-" + d).onclick = () => { state.depth = d; syncButtons(); setFeedback("搜索深度已设为 " + d + "。", true); renderInference(); };
  document.getElementById("engine-neural").onclick = () => {
    if (!neural) { setFeedback("模型未加载，无法使用神经网络。"); return; }
    state.engine = "neural"; syncButtons(); updateStatus(); setFeedback("AI 改用神经网络评估。", true);
  };
  document.getElementById("engine-heuristic").onclick = () => { state.engine = "heuristic"; syncButtons(); updateStatus(); setFeedback("AI 改用手写评估。", true); };
  document.getElementById("new-game").onclick = newGame;
  document.getElementById("undo").onclick = undo;
  document.getElementById("hint").onclick = hint;
  document.getElementById("flip").onclick = () => { state.flipped = !state.flipped; render(); };

  loadModel();
  syncButtons();
  newGame();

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
      const input = document.getElementById("move-input");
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
