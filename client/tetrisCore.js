// tetrisCore.js
export class TetrisGame {
  // ---- 생성자 ----
  constructor({ cols = 10, rows = 20 } = {}) {
    // 게임판 크기 설정
    this.COLS = cols;
    this.ROWS = rows;

    // 테트로미노 정의 (회전은 단일 상태만 정의, 회전 함수에서 처리)
    this.TETROMINOES = {
      I:[[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]]],
      O:[[[1,1],[1,1]]],
      T:[[[0,1,0],[1,1,1],[0,0,0]]],
      S:[[[0,1,1],[1,1,0],[0,0,0]]],
      Z:[[[1,1,0],[0,1,1],[0,0,0]]],
      J:[[[1,0,0],[1,1,1],[0,0,0]]],
      L:[[[0,0,1],[1,1,1],[0,0,0]]],
    };
    // 게임 상태 초기화
    this.reset();
  }

  reset() {
    this.board = Array.from({ length: this.ROWS }, () => Array(this.COLS).fill(0));
    this.piece = this._randomPiece();
    this.lastTime = 0;
    this.dropCounter = 0;
    this.dropInterval = 800; // ms
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.gameOver = false;
  }

  // ---- 상태 조회 ----
  getState() {
    return {
      board: this.board,
      piece: this.piece,
      score: this.score,
      lines: this.lines,
      level: this.level,
      dropInterval: this.dropInterval,
      gameOver: this.gameOver,
    };
  }

  // ---- 게임 루프용 tick ----
  tick(deltaMs) {
    if (this.gameOver) return;
    this.dropCounter += deltaMs;
    if (this.dropCounter > this.dropInterval) {
      this.softDrop();
    }
  }

  // ---- 조작 ----
  move(dx) {
    if (this.gameOver) return;
    this.piece.x += dx;
    if (this._collide()) this.piece.x -= dx;
  }

  softDrop() {
    if (this.gameOver) return;
    this.piece.y++;
    if (this._collide()) {
      this.piece.y--;
      this._lockAndSpawn();
    }
    this.dropCounter = 0;
  }

  hardDrop(addScorePerCell = 2) {
    if (this.gameOver) return;
    // 스폰 즉시 충돌 보호
    if (this._collide()) return;

    let dist = 0;
    while (!this._collide()) {
      this.piece.y++;
      dist++;
    }
    this.piece.y--;
    if (addScorePerCell) this._addScore(dist * addScorePerCell);
    this._lockAndSpawn();
  }

  rotateCW() {
    if (this.gameOver) return;
    const prev = this.piece.shape;
    const rotated = prev[0].map((_, i) => prev.map(r => r[i]).reverse());
    this.piece.shape = rotated;

    // 간단 월킥 (벽 끼임 완화)
    const kicks = [0, +1, -1, +2, -2];
    let ok = false;
    for (const dx of kicks) {
      this.piece.x += dx;
      if (!this._collide()) { ok = true; break; }
      this.piece.x -= dx;
    }
    if (!ok) this.piece.shape = prev;
  }

  // ---- 내부 로직 ----
  _randomPiece() {
    const keys = Object.keys(this.TETROMINOES);
    const type = keys[(Math.random() * keys.length) | 0];
    const shape = this.TETROMINOES[type][0].map(r => r.slice());
    return { type, shape, x: 3, y: 0 };
  }

  _collide() {
    const { shape, x: px, y: py } = this.piece;
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        const bx = px + x;
        const by = py + y;
        if (bx < 0 || bx >= this.COLS || by >= this.ROWS) return true;
        if (by >= 0 && this.board[by][bx]) return true;
      }
    }
    return false;
  }

  _merge() {
    const { shape, x: px, y: py, type } = this.piece;
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (shape[y][x] && py + y >= 0) {
          this.board[py + y][px + x] = type;
        }
      }
    }
  }

  _lockAndSpawn() {
    this._merge();
    this._clearLines();
    this.piece = this._randomPiece();
    if (this._collide()) this.gameOver = true;
  }

  _clearLines() {
    let cleared = 0;
    for (let y = this.ROWS - 1; y >= 0; y--) {
      if (this.board[y].every(v => !!v)) {
        this.board.splice(y, 1);
        this.board.unshift(Array(this.COLS).fill(0));
        cleared++; y++;
      }
    }
    if (cleared) {
      this._addScore([0, 100, 300, 500, 800][cleared]);
      this.lines += cleared;
      this.level = 1 + Math.floor(this.lines / 10);
      this.dropInterval = Math.max(200, 800 - this.level * 50);
    }
  }

  _addScore(n) {
    this.score += n;
  }
}
