/* 神经网络评估与 alpha-beta 搜索（由 model.py、search.py 移植）。 */
(function (root) {
  "use strict";
  const X = root.Xiangqi || (typeof require !== "undefined" ? require("./xiangqi.js") : null);
  const MATE = 100000;
  const PIECE_INDEX = { K: 0, A: 1, B: 2, N: 3, R: 4, C: 5, P: 6, k: 7, a: 8, b: 9, n: 10, r: 11, c: 12, p: 13 };
  const N_FEATURES = 14 * 90 + 1 + 14 + 1;
  const ENC_VALUES = [0, 2, 2, 4.5, 9, 4.5, 1, 0, 2, 2, 4.5, 9, 4.5, 1];

  function encode(pos) {
    const x = new Float64Array(N_FEATURES);
    const b = pos.board;
    for (let r = 0; r < 10; r++) {
      const base = r * 9;
      for (let c = 0; c < 9; c++) {
        const p = b[r][c];
        if (p !== ".") x[PIECE_INDEX[p] * 90 + base + c] = 1.0;
      }
    }
    const side = pos.side === 1 ? 1.0 : -1.0;
    x[14 * 90] = pos.side === 1 ? 1.0 : 0.0;
    let mat = 0.0;
    for (let i = 0; i < 14; i++) {
      let cnt = 0;
      for (let k = i * 90; k < (i + 1) * 90; k++) cnt += x[k];
      x[14 * 90 + 1 + i] = cnt / 5.0;
      mat += cnt * ENC_VALUES[i] * (i < 7 ? 1 : -1);
    }
    x[N_FEATURES - 1] = (mat * side) / 20.0;
    return x;
  }

  class NeuralEval {
    /* model: {W1:[features*hidden], b1, W2, b2, hidden, features} 行优先展开 */
    constructor(model, scale) {
      this.hidden = model.hidden || model.b1.length;
      this.features = model.features || N_FEATURES;
      if (this.features !== N_FEATURES) throw new Error("模型特征数不匹配");
      this.W1 = Float64Array.from(model.W1);
      this.b1 = Float64Array.from(model.b1);
      this.W2 = Float64Array.from(model.W2);
      this.b2 = Float64Array.from(model.b2);
      if (this.W1.length !== this.features * this.hidden) throw new Error("W1 尺寸不匹配");
      this.scale = scale === undefined ? 1200.0 : scale;
      this.h = new Float64Array(this.hidden);
    }

    /* 返回网络原始输出 tanh(z)，约在 (-1, 1) */
    raw(pos) {
      const x = encode(pos);
      const H = this.hidden, F = this.features;
      const h = this.h;
      for (let j = 0; j < H; j++) h[j] = this.b1[j];
      for (let i = 0; i < F; i++) {
        const xi = x[i];
        if (xi === 0) continue;
        const off = i * H;
        for (let j = 0; j < H; j++) h[j] += xi * this.W1[off + j];
      }
      let z = this.b2[0];
      for (let j = 0; j < H; j++) if (h[j] > 0) z += h[j] * this.W2[j];
      return Math.tanh(z);
    }

    /* 展示用：对当前局面做一次前向计算，并返回每一层的中间结果（不影响评估） */
    inspect(pos) {
      const x = encode(pos);
      const H = this.hidden, F = this.features;
      const pre = new Float64Array(H);
      for (let j = 0; j < H; j++) pre[j] = this.b1[j];
      let nonzero = 0;
      for (let i = 0; i < F; i++) {
        const xi = x[i];
        if (xi === 0) continue;
        nonzero++;
        const off = i * H;
        for (let j = 0; j < H; j++) pre[j] += xi * this.W1[off + j];
      }
      const act = new Float64Array(H);
      const contrib = new Float64Array(H);
      let z = this.b2[0];
      let activeCount = 0;
      for (let j = 0; j < H; j++) {
        act[j] = pre[j] > 0 ? pre[j] : 0;   // ReLU
        if (act[j] > 0) activeCount++;
        contrib[j] = act[j] * this.W2[j];
        z += contrib[j];
      }
      const raw = Math.tanh(z);
      const v = Math.max(-0.999, Math.min(0.999, raw));
      const score = Math.trunc(Math.atanh(v) * this.scale / 2.0);
      return { x, pre, act, contrib, z, raw, score, nonzero, activeCount, b2: this.b2[0], W2: this.W2, side: pos.side };
    }

    /* 与 Python NeuralEval 相同：换算成整数分数，从当前走子方角度 */
    score(pos) {
      let v = this.raw(pos);
      v = Math.max(-0.999, Math.min(0.999, v));
      return Math.trunc(Math.atanh(v) * this.scale / 2.0);
    }
  }

  const VALUES = { K: 10000, R: 900, N: 450, C: 450, B: 200, A: 200, P: 100 };
  const PAWN_RED = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [90, 90, 110, 120, 120, 120, 110, 90, 90],
    [90, 90, 110, 120, 120, 120, 110, 90, 90],
    [70, 90, 100, 110, 110, 110, 100, 90, 70],
    [60, 80, 100, 100, 100, 100, 100, 80, 60],
    [20, 0, 40, 0, 50, 0, 40, 0, 20],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
  ];
  const HORSE_RED = [
    [0, -4, 0, 0, 0, 0, 0, -4, 0],
    [0, 2, 4, 4, -2, 4, 4, 2, 0],
    [4, 2, 8, 8, 4, 8, 8, 2, 4],
    [2, 6, 8, 6, 10, 6, 8, 6, 2],
    [4, 12, 16, 14, 12, 14, 16, 12, 4],
    [6, 16, 14, 18, 16, 18, 14, 16, 6],
    [8, 24, 18, 24, 20, 24, 18, 24, 8],
    [12, 14, 16, 20, 18, 20, 16, 14, 12],
    [4, 10, 28, 16, 8, 16, 28, 10, 4],
    [4, 8, 16, 12, 4, 12, 16, 8, 4],
  ];
  const ROOK_RED = [
    [14, 14, 12, 18, 16, 18, 12, 14, 14],
    [16, 20, 18, 24, 26, 24, 18, 20, 16],
    [12, 12, 12, 18, 18, 18, 12, 12, 12],
    [12, 18, 16, 22, 22, 22, 16, 18, 12],
    [12, 14, 12, 18, 18, 18, 12, 14, 12],
    [12, 16, 14, 20, 20, 20, 14, 16, 12],
    [6, 10, 8, 14, 14, 14, 8, 10, 6],
    [4, 8, 6, 14, 12, 14, 6, 8, 4],
    [8, 4, 8, 16, 8, 16, 8, 4, 8],
    [-2, 10, 6, 14, 12, 14, 6, 10, -2],
  ];
  const CANNON_RED = [
    [6, 4, 0, -10, -12, -10, 0, 4, 6],
    [2, 2, 0, -4, -14, -4, 0, 2, 2],
    [2, 2, 0, -10, -8, -10, 0, 2, 2],
    [0, 0, -2, 4, 10, 4, -2, 0, 0],
    [0, 0, 0, 2, 8, 2, 0, 0, 0],
    [-2, 0, 4, 2, 6, 2, 4, 0, -2],
    [0, 0, 0, 2, 4, 2, 0, 0, 0],
    [4, 0, 8, 6, 10, 6, 8, 0, 4],
    [0, 2, 4, 6, 6, 6, 4, 2, 0],
    [0, 0, 2, 6, 6, 6, 2, 0, 0],
  ];
  const PST = { P: PAWN_RED, N: HORSE_RED, R: ROOK_RED, C: CANNON_RED };

  function heuristicEval(pos) {
    let score = 0;
    const b = pos.board;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const p = b[r][c];
        if (p === ".") continue;
        const t = p.toUpperCase();
        let v = VALUES[t];
        const table = PST[t];
        if (p >= "A" && p <= "Z") {
          if (table) v += table[r][c];
          score += v;
        } else {
          if (table) v += table[9 - r][c];
          score -= v;
        }
      }
    }
    return pos.side === 1 ? score : -score;
  }

  function moveOrderKey(pos, mv) {
    const victim = pos.board[mv[2]][mv[3]];
    if (victim === ".") return 0;
    const attacker = pos.board[mv[0]][mv[1]];
    return 10 * VALUES[victim.toUpperCase()] - VALUES[attacker.toUpperCase()];
  }

  function orderMoves(pos, moves) {
    // 稳定排序，按吃子价值从高到低（与 Python 的 sorted(..., reverse=True) 一致）
    const keyed = moves.map((m, i) => [moveOrderKey(pos, m), i, m]);
    keyed.sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
    return keyed.map((k) => k[2]);
  }

  class Searcher {
    constructor(evalFn, depth) {
      this.evalFn = evalFn;
      this.depth = depth === undefined ? 3 : depth;
      this.nodes = 0;
    }

    choose(pos, depth, historyKeys) {
      depth = depth === undefined || depth === null ? this.depth : depth;
      this.nodes = 0;
      this.path = (historyKeys || []).slice();
      let moves = pos.legalMoves();
      if (!moves.length) return [null, -MATE];
      moves = orderMoves(pos, moves);
      const scored = [];
      let alpha = -MATE * 2;
      const beta = MATE * 2;
      this.path.push(pos.key());
      for (const mv of moves) {
        pos.make(mv);
        const val = -this._negamax(pos, depth - 1, -beta, -alpha, 1);
        pos.unmake();
        scored.push([val, mv]);
        if (val > alpha) alpha = val;
      }
      const keyed = scored.map((s, i) => [s[0], i, s[1]]);
      keyed.sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
      return [keyed[0][2], keyed[0][0]];
    }

    _negamax(pos, depth, alpha, beta, ply) {
      this.nodes += 1;
      let moves = pos.legalMoves();
      if (!moves.length) return -MATE + ply;
      const key = pos.key();
      if (this.path.includes(key)) return 0;
      if (depth <= 0) return this.evalFn(pos);
      moves = orderMoves(pos, moves);
      let best = -MATE * 2;
      this.path.push(key);
      for (const mv of moves) {
        pos.make(mv);
        const val = -this._negamax(pos, depth - 1, -beta, -alpha, ply + 1);
        pos.unmake();
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
      }
      this.path.pop();
      return best;
    }
  }

  /* 展示用：重走根节点的搜索，记录每个候选走法搜索给出的分数。
   * 根节点窗口从 (-inf, +inf) 开始，之后 beta 始终是 +inf，所以某个走法若没有抬高 alpha，
   * 它得到的分数是真实分数的上限（可能因剪枝而偏高），标记为 upper；抬高了 alpha 的走法分数是精确的。
   * 选出的走法和 choose() 相同。 */
  Searcher.prototype.analyzeRoot = function (pos, depth, historyKeys) {
    depth = depth === undefined || depth === null ? this.depth : depth;
    this.nodes = 0;
    this.path = (historyKeys || []).slice();
    let moves = pos.legalMoves();
    if (!moves.length) return { move: null, score: -MATE, candidates: [], depth, nodes: 0 };
    moves = orderMoves(pos, moves);
    const scored = [];
    let alpha = -MATE * 2;
    const beta = MATE * 2;
    this.path.push(pos.key());
    moves.forEach((mv, i) => {
      const before = alpha;
      pos.make(mv);
      const val = -this._negamax(pos, depth - 1, -beta, -alpha, 1);
      pos.unmake();
      const raised = val > before;
      scored.push({ mv, score: val, bound: raised ? "exact" : "upper", order: i, exact: raised ? val : null });
      if (raised) alpha = val;
    });
    const sorted = scored.slice().sort((a, b) => (b.score - a.score) || (a.order - b.order));
    return { move: sorted[0].mv, score: sorted[0].score, candidates: sorted, depth, nodes: this.nodes, path: this.path };
  };

  /* 展示用：用完整窗口重新搜索某个根候选走法，得到它的精确分数。 */
  Searcher.prototype.exactRootScore = function (pos, mv, depth, historyKeys) {
    depth = depth === undefined || depth === null ? this.depth : depth;
    this.path = (historyKeys || []).slice();
    this.path.push(pos.key());
    pos.make(mv);
    const val = -this._negamax(pos, depth - 1, -MATE * 2, MATE * 2, 1);
    pos.unmake();
    this.path.pop();
    return val;
  };

  // 公式版本的依据：手写评估用到的子力价值、位置表和评估函数本身的代码。内容不变，版本就不变。
  function formulaSource() {
    return JSON.stringify({ name: "heuristic-material-pst", values: VALUES, pst: PST, eval: heuristicEval.toString() });
  }

  const api = { MATE, N_FEATURES, encode, NeuralEval, heuristicEval, Searcher, moveOrderKey, formulaSource };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.XiangqiEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
