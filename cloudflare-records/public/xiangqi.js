/* 中国象棋规则引擎（由 xiangqi.py 移植）。
 * 棋盘：10 行 x 9 列。内部行 0 在黑方底线（上方），内部行 9 在红方底线（下方）。
 * 对外坐标：列 a-i 从左到右，行 0-9 从红方底线往上，即对外行 = 9 - 内部行。
 * 棋子：大写红方 K A B N R C P，小写黑方 k a b n r c p，空格 "."。
 * 走法：[fr, fc, tr, tc]（内部坐标）。
 */
(function (root) {
  "use strict";
  const ROWS = 10, COLS = 9;
  const RED = 1, BLACK = -1;
  const START_ROWS = [
    "rnbakabnr",
    ".........",
    ".c.....c.",
    "p.p.p.p.p",
    ".........",
    ".........",
    "P.P.P.P.P",
    ".C.....C.",
    ".........",
    "RNBAKABNR",
  ];
  const PIECE_NAMES = {
    K: "帅", A: "仕", B: "相", N: "马", R: "车", C: "炮", P: "兵",
    k: "将", a: "士", b: "象", n: "马", r: "车", c: "炮", p: "卒",
  };

  function colorOf(p) {
    if (p === ".") return 0;
    return p >= "A" && p <= "Z" ? RED : BLACK;
  }

  class Position {
    constructor(board, side) {
      const src = board || START_ROWS;
      this.board = src.map((row) => (typeof row === "string" ? row.split("") : row.slice()));
      this.side = side === undefined ? RED : side;
      this.history = [];
    }

    copy() { return new Position(this.board, this.side); }

    key() { return this.board.map((r) => r.join("")).join("") + (this.side === RED ? "w" : "b"); }

    findKing(side) {
      const target = side === RED ? "K" : "k";
      const r0 = side === RED ? 7 : 0, r1 = side === RED ? 10 : 3;
      for (let r = r0; r < r1; r++)
        for (let c = 3; c < 6; c++)
          if (this.board[r][c] === target) return [r, c];
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          if (this.board[r][c] === target) return [r, c];
      return null;
    }

    make(mv) {
      const [fr, fc, tr, tc] = mv;
      const b = this.board;
      const captured = b[tr][tc];
      b[tr][tc] = b[fr][fc];
      b[fr][fc] = ".";
      this.history.push([mv, captured, this.side]);
      this.side = -this.side;
      return captured;
    }

    unmake() {
      const [mv, captured, side] = this.history.pop();
      const [fr, fc, tr, tc] = mv;
      const b = this.board;
      b[fr][fc] = b[tr][tc];
      b[tr][tc] = captured;
      this.side = side;
    }

    pseudoMoves(side) {
      if (side === undefined) side = this.side;
      const b = this.board;
      const moves = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const p = b[r][c];
          if (p === "." || colorOf(p) !== side) continue;
          switch (p.toUpperCase()) {
            case "K": this._kingMoves(r, c, side, moves); break;
            case "A": this._advisorMoves(r, c, side, moves); break;
            case "B": this._elephantMoves(r, c, side, moves); break;
            case "N": this._horseMoves(r, c, side, moves); break;
            case "R": this._rookMoves(r, c, side, moves); break;
            case "C": this._cannonMoves(r, c, side, moves); break;
            case "P": this._pawnMoves(r, c, side, moves); break;
          }
        }
      }
      return moves;
    }

    _okTarget(r, c, side) {
      if (!(r >= 0 && r < ROWS && c >= 0 && c < COLS)) return false;
      return colorOf(this.board[r][c]) !== side;
    }

    static inPalace(r, c, side) {
      if (!(c >= 3 && c <= 5)) return false;
      return side === RED ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
    }

    _kingMoves(r, c, side, moves) {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (Position.inPalace(nr, nc, side) && this._okTarget(nr, nc, side)) moves.push([r, c, nr, nc]);
      }
    }

    _advisorMoves(r, c, side, moves) {
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (Position.inPalace(nr, nc, side) && this._okTarget(nr, nc, side)) moves.push([r, c, nr, nc]);
      }
    }

    _elephantMoves(r, c, side, moves) {
      const b = this.board;
      for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const nr = r + dr, nc = c + dc;
        if (!(nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS)) continue;
        if (side === RED && nr < 5) continue;
        if (side === BLACK && nr > 4) continue;
        if (b[r + dr / 2][c + dc / 2] !== ".") continue;
        if (this._okTarget(nr, nc, side)) moves.push([r, c, nr, nc]);
      }
    }

    _horseMoves(r, c, side, moves) {
      const b = this.board;
      const legs = [
        [[-1, 0], [-2, -1]], [[-1, 0], [-2, 1]],
        [[1, 0], [2, -1]], [[1, 0], [2, 1]],
        [[0, -1], [-1, -2]], [[0, -1], [1, -2]],
        [[0, 1], [-1, 2]], [[0, 1], [1, 2]],
      ];
      for (const [[lr, lc], [dr, dc]] of legs) {
        const lgr = r + lr, lgc = c + lc;
        if (!(lgr >= 0 && lgr < ROWS && lgc >= 0 && lgc < COLS)) continue;
        if (b[lgr][lgc] !== ".") continue;
        const nr = r + dr, nc = c + dc;
        if (this._okTarget(nr, nc, side)) moves.push([r, c, nr, nc]);
      }
    }

    _rookMoves(r, c, side, moves) {
      const b = this.board;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nr = r + dr, nc = c + dc;
        while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
          const q = b[nr][nc];
          if (q === ".") moves.push([r, c, nr, nc]);
          else {
            if (colorOf(q) !== side) moves.push([r, c, nr, nc]);
            break;
          }
          nr += dr; nc += dc;
        }
      }
    }

    _cannonMoves(r, c, side, moves) {
      const b = this.board;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nr = r + dr, nc = c + dc;
        while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && b[nr][nc] === ".") {
          moves.push([r, c, nr, nc]);
          nr += dr; nc += dc;
        }
        nr += dr; nc += dc;
        while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
          const q = b[nr][nc];
          if (q !== ".") {
            if (colorOf(q) !== side) moves.push([r, c, nr, nc]);
            break;
          }
          nr += dr; nc += dc;
        }
      }
    }

    _pawnMoves(r, c, side, moves) {
      const fwd = side === RED ? -1 : 1;
      const nr = r + fwd;
      if (this._okTarget(nr, c, side)) moves.push([r, c, nr, c]);
      const crossed = side === RED ? r <= 4 : r >= 5;
      if (crossed) {
        for (const dc of [-1, 1]) {
          if (this._okTarget(r, c + dc, side)) moves.push([r, c, r, c + dc]);
        }
      }
    }

    kingsFace() {
      const rk = this.findKing(RED), bk = this.findKing(BLACK);
      if (rk === null || bk === null) return false;
      if (rk[1] !== bk[1]) return false;
      const c = rk[1];
      const lo = Math.min(rk[0], bk[0]), hi = Math.max(rk[0], bk[0]);
      for (let r = lo + 1; r < hi; r++) if (this.board[r][c] !== ".") return false;
      return true;
    }

    isAttacked(r, c, bySide) {
      const b = this.board;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nr = r + dr, nc = c + dc;
        let seen = 0;
        while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
          const q = b[nr][nc];
          if (q !== ".") {
            if (seen === 0) {
              if (colorOf(q) === bySide && q.toUpperCase() === "R") return true;
              if (colorOf(q) === bySide && q.toUpperCase() === "K") return true;
            } else if (seen === 1) {
              if (colorOf(q) === bySide && q.toUpperCase() === "C") return true;
              break;
            }
            seen += 1;
            if (seen >= 2) break;
          }
          nr += dr; nc += dc;
        }
      }
      const horseFrom = [
        [-2, -1], [-2, 1], [2, -1], [2, 1],
        [-1, -2], [1, -2], [-1, 2], [1, 2],
      ];
      for (const [dr, dc] of horseFrom) {
        const hr = r + dr, hc = c + dc;
        if (!(hr >= 0 && hr < ROWS && hc >= 0 && hc < COLS)) continue;
        const q = b[hr][hc];
        if (q !== "." && colorOf(q) === bySide && q.toUpperCase() === "N") {
          const ddr = r - hr, ddc = c - hc;
          let legR, legC;
          if (Math.abs(ddr) === 2) { legR = hr + ddr / 2; legC = hc; }
          else { legR = hr; legC = hc + ddc / 2; }
          if (b[legR][legC] === ".") return true;
        }
      }
      if (bySide === RED) {
        if (r + 1 < ROWS && b[r + 1][c] === "P") return true;
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc >= 0 && nc < COLS && b[r][nc] === "P" && r <= 4) return true;
        }
      } else {
        if (r - 1 >= 0 && b[r - 1][c] === "p") return true;
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc >= 0 && nc < COLS && b[r][nc] === "p" && r >= 5) return true;
        }
      }
      const adv = bySide === RED ? "A" : "a";
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ar = r + dr, ac = c + dc;
        if (ar >= 0 && ar < ROWS && ac >= 0 && ac < COLS && b[ar][ac] === adv) {
          if (Position.inPalace(ar, ac, bySide) && Position.inPalace(r, c, bySide)) return true;
        }
      }
      const ele = bySide === RED ? "B" : "b";
      for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const er = r + dr, ec = c + dc;
        if (!(er >= 0 && er < ROWS && ec >= 0 && ec < COLS)) continue;
        if (b[er][ec] !== ele) continue;
        if (bySide === RED && er < 5) continue;
        if (bySide === BLACK && er > 4) continue;
        if (b[er + (r - er) / 2][ec + (c - ec) / 2] === ".") {
          if (bySide === RED && r < 5) continue;
          if (bySide === BLACK && r > 4) continue;
          return true;
        }
      }
      return false;
    }

    inCheck(side) {
      if (side === undefined) side = this.side;
      const k = this.findKing(side);
      if (k === null) return true;
      return this.isAttacked(k[0], k[1], -side);
    }

    legalMoves(side) {
      if (side === undefined) side = this.side;
      const legal = [];
      for (const mv of this.pseudoMoves(side)) {
        this.make(mv);
        const bad = this.inCheck(side) || this.kingsFace();
        this.unmake();
        if (!bad) legal.push(mv);
      }
      return legal;
    }

    isGameOver() {
      if (this.findKing(RED) === null) return [true, BLACK];
      if (this.findKing(BLACK) === null) return [true, RED];
      if (this.legalMoves().length === 0) return [true, -this.side];
      return [false, null];
    }
  }

  function moveToStr(mv) {
    const [fr, fc, tr, tc] = mv;
    return String.fromCharCode(97 + fc) + (9 - fr) + String.fromCharCode(97 + tc) + (9 - tr);
  }

  function strToMove(s) {
    s = String(s).trim().toLowerCase().replace(/-/g, "").replace(/ /g, "");
    if (s.length !== 4) return null;
    const fc = s.charCodeAt(0) - 97, tc = s.charCodeAt(2) - 97;
    if (!/^[0-9]$/.test(s[1]) || !/^[0-9]$/.test(s[3])) return null;
    const fr = 9 - Number(s[1]), tr = 9 - Number(s[3]);
    if (!(fr >= 0 && fr < 10 && tr >= 0 && tr < 10 && fc >= 0 && fc < 9 && tc >= 0 && tc < 9)) return null;
    return [fr, fc, tr, tc];
  }

  function sameMove(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]; }

  const api = { ROWS, COLS, RED, BLACK, START_ROWS, PIECE_NAMES, colorOf, Position, moveToStr, strToMove, sameMove };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Xiangqi = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
