// singlePlay.js (ESM)
import { TetrisGame } from '../client/tetrisCore.js';

// ========= 기본 참조 =========
const cvs = document.getElementById("board");
const ctx = cvs.getContext("2d");
const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const linesEl = document.getElementById("lines");
const backBtn = document.getElementById("backBtn");
const mainEl  = document.querySelector("main");

// ========= 내부 논리 해상도(고정) =========
const COLS = 10, ROWS = 20, SIZE = 30;
const LOGICAL_W = 300, LOGICAL_H = 600;
cvs.width = LOGICAL_W;
cvs.height = LOGICAL_H;

// ========= 반응형 스케일링 =========
let GUTTER_W = 24;
let GUTTER_H = 90;

function resizeCanvasToMain() {
  const rect = mainEl.getBoundingClientRect();
  const availW = Math.max(200, rect.width  - GUTTER_W);
  const availH = Math.max(300, rect.height - GUTTER_H);
  const scale = Math.min(availW / LOGICAL_W, availH / LOGICAL_H, 1.0);
  cvs.style.width  = `${Math.floor(LOGICAL_W * scale)}px`;
  cvs.style.height = `${Math.floor(LOGICAL_H * scale)}px`;
}

const ro = new ResizeObserver(resizeCanvasToMain);
ro.observe(mainEl);
window.addEventListener("resize", resizeCanvasToMain);
window.addEventListener("orientationchange", resizeCanvasToMain);
window.addEventListener("load", resizeCanvasToMain);
document.addEventListener("DOMContentLoaded", resizeCanvasToMain);

// ========= 색상 =========
const COLORS = {
  I:"#9be9a8", O:"#f9e2af", T:"#cba6f7",
  S:"#a6e3a1", Z:"#f38ba8", J:"#89b4fa", L:"#fab387"
};

// ========= 렌더링 유틸 =========
function drawCell(x, y, color){
  ctx.fillStyle = color;
  ctx.fillRect(x*SIZE, y*SIZE, SIZE, SIZE);
  ctx.strokeStyle = "#0b121b";
  ctx.lineWidth = 1;
  ctx.strokeRect(x*SIZE, y*SIZE, SIZE, SIZE);
}

function drawAll(board, piece){
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

  for (let y=0; y<ROWS; y++){
    for (let x=0; x<COLS; x++){
      const v = board[y][x];
      if (v) drawCell(x, y, COLORS[v]);
    }
  }

  if (piece) {
    piece.shape.forEach((row, py)=>{
      row.forEach((v, px)=>{
        if (v) drawCell(piece.x + px, piece.y + py, COLORS[piece.type]);
      });
    });
  }
}

// ========= 엔진 =========
const game = new TetrisGame({ cols: COLS, rows: ROWS });

function updateHUD() {
  const s = game.getState();
  scoreEl.textContent = s.score;
  levelEl.textContent = s.level;
  linesEl.textContent = s.lines;
}

// ========= 루프 =========
let lastTime = 0;
function frame(t = 0) {
  const s = game.getState();
  const dt = t - lastTime; lastTime = t;

  if (!s.gameOver) {
    game.tick(dt);
    const st = game.getState();
    drawAll(st.board, st.piece);
    updateHUD();
    requestAnimationFrame(frame);
  } else {
    drawAll(s.board, null);
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, LOGICAL_H/2 - 30, LOGICAL_W, 60);
    ctx.fillStyle = "#ff6b6b";
    ctx.textAlign = "center";
    ctx.font = "20px 'Press Start 2P'";
    ctx.fillText("GAME OVER", LOGICAL_W/2, LOGICAL_H/2 + 6);
  }
}

// ========= 입력 =========
document.addEventListener("keydown", (e)=>{
  if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space"].includes(e.code)) {
    e.preventDefault();
  }
  const s = game.getState();
  if (s.gameOver) return;

  if (e.code === "ArrowLeft") {
    game.move(-1);
  } else if (e.code === "ArrowRight") {
    game.move(+1);
  } else if (e.code === "ArrowDown") {
    game.softDrop();
  } else if (e.code === "ArrowUp") {
    game.rotateCW();
  } else if (e.code === "Space") {
    game.hardDrop(2);
  }
});

// ========= 시작 =========
updateHUD();
resizeCanvasToMain();
requestAnimationFrame(frame);

// 메인으로 복귀
function main() {
  window.location.href = "main.html";
}
window.main = main;
