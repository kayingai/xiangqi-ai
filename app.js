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


  // ---------- 神经网络推理过程可视化 ----------
  const inferBody = document.getElementById("infer-body");
  const inferMode = document.getElementById("infer-mode");
  const PLANE_INFO = [
    ["K", "红帅", true], ["A", "红仕", true], ["B", "红相", true], ["N", "红马", true], ["R", "红车", true], ["C", "红炮", true], ["P", "红兵", true],
    ["k", "黑将", false], ["a", "黑士", false], ["b", "黑象", false], ["n", "黑马", false], ["r", "黑车", false], ["c", "黑炮", false], ["p", "黑卒", false],
  ];

  function fmt(v, d) { return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d); }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  function planeHtml(x, i) {
    const [ch, name, red] = PLANE_INFO[i];
    let cells = "", cnt = 0;
    // 第 0 行是黑方底线，画在最上面，与红方视角的棋盘一致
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

  function renderInference() {
    if (!inferBody) return;
    const usingNeural = state.engine === "neural" && !!neural;
    if (!neural) {
      inferMode.textContent = "模型尚未加载，暂时无法展示神经网络推理。";
      inferMode.className = "infer-mode warn";
      inferBody.innerHTML = "";
      return;
    }
    if (usingNeural) {
      inferMode.textContent = "当前 AI 使用神经网络评估。下面是网络对“当前局面”的一次完整前向计算。";
      inferMode.className = "infer-mode";
    } else {
      inferMode.textContent = "注意：当前 AI 使用手写评估来选棋，下面展示的神经网络推理只用于观察，并没有参与 AI 的选择。";
      inferMode.className = "infer-mode warn";
    }

    const t = neural.inspect(state.pos);
    const x = t.x;
    const stm = state.pos.side === RED ? "红方" : "黑方";
    const sideVal = x[14 * 90];
    const matVal = x[x.length - 1];

    let html = "";
    // 流程
    html += '<div class="flow">' +
      '<div class="flow-box"><b>输入层</b><span>1276 个数</span></div><div class="flow-arrow">→</div>' +
      '<div class="flow-box"><b>隐藏层</b><span>64 个单元，ReLU</span></div><div class="flow-arrow">→</div>' +
      '<div class="flow-box"><b>输出</b><span>1 个分数</span></div></div>';

    // 1. 输入
    html += '<div class="infer-step"><div class="step-title">① 输入：把当前局面编码成 1276 个数</div>';
    html += '<p class="help">14 张“棋子平面”，每种棋子一张 10×9 的格子，棋子所在处为 1，其余为 0（共 1260 个数）。下面每张小图对应一张平面，方向与红方视角的棋盘一致（黑方在上）。</p>';
    html += '<div class="planes">';
    for (let i = 0; i < 14; i++) html += planeHtml(x, i);
    html += '</div>';
    html += '<div class="scalars">';
    html += '<div class="srow"><div class="shead"><span>轮到谁走</span><b class="num">' + fmt(sideVal, 0) + '</b></div><div class="snote">' + (sideVal === 1 ? "红方走，记为 1" : "黑方走，记为 0") + '</div></div>';
    let counts = "";
    for (let i = 0; i < 14; i++) {
      const v = x[14 * 90 + 1 + i];
      counts += '<span class="cnt ' + (PLANE_INFO[i][2] ? "r" : "b") + '">' + PLANE_INFO[i][1] + " " + fmt(v, 1) + "</span>";
    }
    html += '<div class="srow"><div class="shead"><span>各兵种数量 ÷ 5</span><b class="num">14 个</b></div><div class="snote cnts">' + counts + '</div></div>';
    html += '<div class="srow"><div class="shead"><span>子力差（当前走子方视角）÷ 20</span><b class="num">' + fmt(matVal, 3) + '</b></div><div class="snote">正数表示' + stm + '子力较多，负数表示较少</div></div>';
    html += '</div>';
    html += '<p class="help">1276 个输入中有 <b>' + t.nonzero + '</b> 个不为 0，只有这些输入会参与后面的加权求和。</p></div>';

    // 2. 隐藏层
    let maxAct = 0;
    for (let j = 0; j < t.act.length; j++) maxAct = Math.max(maxAct, t.act[j]);
    html += '<div class="infer-step"><div class="step-title">② 隐藏层：64 个单元</div>';
    html += '<p class="help">每个单元先把所有输入乘以各自的权重再相加，加上偏置，得到“加权和”；再用 ReLU：加权和 ≤ 0 的单元输出 0（不激活），大于 0 的保留原值。格子颜色越深表示激活值越大，灰色表示未激活。鼠标悬停可看具体数值。</p>';
    html += '<div class="hidden-grid">';
    for (let j = 0; j < t.act.length; j++) {
      const a = t.act[j];
      const on = a > 0;
      const alpha = on && maxAct > 0 ? 0.18 + 0.82 * (a / maxAct) : 0;
      const style = on ? ' style="background:rgba(30,100,200,' + alpha.toFixed(3) + ');color:' + (alpha > 0.55 ? "#fff" : "#1a2a44") + '"' : "";
      const tip = "单元 " + (j + 1) + "：加权和 " + fmt(t.pre[j], 3) + "，ReLU 后 " + fmt(a, 3) + "，输出权重 " + fmt(t.W2[j], 3) + "，对输出的贡献 " + fmt(t.contrib[j], 3);
      html += '<div class="hcell' + (on ? "" : " off") + '"' + style + ' title="' + esc(tip) + '">' + (j + 1) + '</div>';
    }
    html += '</div>';
    html += '<p class="help">本次有 <b>' + t.activeCount + '</b> / ' + t.act.length + ' 个单元被激活。</p></div>';

    // 3. 输出
    const order = Array.from(t.contrib.keys()).sort((a, b) => Math.abs(t.contrib[b]) - Math.abs(t.contrib[a])).slice(0, 6);
    let maxC = 0;
    for (const j of order) maxC = Math.max(maxC, Math.abs(t.contrib[j]));
    let sumPos = 0, sumNeg = 0;
    for (let j = 0; j < t.contrib.length; j++) { if (t.contrib[j] >= 0) sumPos += t.contrib[j]; else sumNeg += t.contrib[j]; }
    html += '<div class="infer-step"><div class="step-title">③ 输出：汇总成一个分数</div>';
    html += '<p class="help">每个激活的单元乘以它的输出权重，全部相加，再加上输出偏置，得到 z；z 经过 tanh 压到 (-1, 1) 之间；最后换算成整数分数。</p>';
    html += '<div class="scalars">';
    html += '<div class="srow"><div class="shead"><span>输出偏置</span><b class="num">' + fmt(t.b2, 4) + '</b></div><div class="snote"></div></div>';
    html += '<div class="srow"><div class="shead"><span>各单元贡献之和</span><b class="num">' + fmt(sumPos + sumNeg, 4) + '</b></div><div class="snote">正向贡献合计 ' + fmt(sumPos, 3) + '，负向贡献合计 ' + fmt(sumNeg, 3) + '</div></div>';
    html += '<div class="srow"><div class="shead"><span>z</span><b class="num">' + fmt(t.z, 4) + '</b></div><div class="snote"></div></div>';
    html += '<div class="srow"><div class="shead"><span>tanh(z)</span><b class="num">' + fmt(t.raw, 4) + '</b></div><div class="snote"></div></div>';
    html += '</div>';
    html += '<div class="contrib-title">对 z 影响最大的 6 个隐藏单元（贡献 = 激活值 × 输出权重）</div><div class="contribs">';
    for (const j of order) {
      const c = t.contrib[j];
      const w = maxC > 0 ? Math.abs(c) / maxC * 50 : 0;
      html += '<div class="crow"><span class="clabel">单元 ' + (j + 1) + '</span><span class="cbar"><span class="cfill ' + (c >= 0 ? "pos" : "neg") +
        '" style="' + (c >= 0 ? "left:50%;" : "right:50%;") + 'width:' + w.toFixed(1) + '%"></span></span><span class="cval">' + fmt(c, 3) + '</span></div>';
    }
    html += '</div>';

    const score = t.score;
    const pct = Math.max(-100, Math.min(100, t.raw * 100));
    html += '<div class="score-box"><div class="score-num ' + (score > 0 ? "pos" : score < 0 ? "neg" : "") + '">' + (score > 0 ? "+" : "") + score + '</div>';
    html += '<div class="meter"><span class="meter-mid"></span><span class="meter-mark" style="left:' + (50 + pct / 2).toFixed(2) + '%"></span></div>';
    html += '<div class="meter-labels"><span>← 不利于' + stm + '</span><span>0</span><span>利于' + stm + ' →</span></div></div>';
    html += '</div>';

    // 解读
    let verdict;
    const a = Math.abs(score);
    if (a <= 30) verdict = "接近 0，网络认为双方大致均势";
    else if (a <= 150) verdict = "网络认为" + (score > 0 ? stm + "略占优势" : stm + "略处下风");
    else if (a <= 400) verdict = "网络认为" + (score > 0 ? stm + "明显占优" : stm + "明显处于劣势");
    else verdict = "网络认为" + (score > 0 ? stm + "优势很大" : stm + "劣势很大");
    html += '<div class="infer-step interpret"><div class="step-title">解读</div>';
    html += '<p>现在轮到<b>' + stm + '</b>走。网络给当前局面打出的分数是 <b>' + (score > 0 ? "+" : "") + score + '</b>（从' + stm + '的角度看），' + verdict + '。</p>';
    html += '<p>分数的流向：局面先变成 1276 个输入；隐藏层的 64 个单元各自对输入做加权求和并用 ReLU 筛选，这次有 ' + t.activeCount +
      ' 个单元被激活；这些单元的激活值乘以输出权重后相加，得到 z = ' + fmt(t.z, 4) + '，tanh(z) = ' + fmt(t.raw, 4) + '，换算后就是上面的分数。</p>';
    html += '<p class="help">这个分数只看当前局面本身。AI 实际选棋时，会用搜索往后多看几步，再综合各个后续局面的评分来决定走哪一步，所以搜索给出的评估值和这里的分数可能不同。这个网络是模仿手写评估训练出来的，分数只是它的估计。</p>';
    html += '</div>';

    inferBody.innerHTML = html;
    inferBody.dataset.score = String(score);
    inferBody.dataset.key = state.pos.key();
    inferBody.dataset.side = String(state.pos.side);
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
      const [mv, val] = searcher.choose(state.pos, state.depth, historyKeys());
      const dt = performance.now() - t0;
      state.thinking = false;
      if (mv) {
        const text = describe(state.pos, mv);
        applyMove(mv);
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
  for (const d of [2, 3, 4]) document.getElementById("depth-" + d).onclick = () => { state.depth = d; syncButtons(); setFeedback("搜索深度已设为 " + d + "。", true); };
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
