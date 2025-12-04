// Minimal multiplayer Tetris client
// - 게임 루프/입력/보드/블록/라인 제거
// - WebSocket 네트워킹(방 참여, 준비, 상태/가비지/채팅)

// DOM refs
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const cvs = document.getElementById("board");
const ctx = cvs.getContext("2d");
const scoreEl = document.getElementById("score");
const statusEl = document.getElementById("status");
const playersEl = document.getElementById("players");
const joinBtn = document.getElementById("joinBtn");
const readyBtn = document.getElementById("readyBtn");
const roomIdInput = document.getElementById("roomId");
const playerNameInput = document.getElementById("playerName");
const chatLog = document.getElementById("chatLog");
const chatText = document.getElementById("chatText");
const chatSend = document.getElementById("chatSend");

// Networking
let ws = null;
let roomId = null;
let playerId = crypto.randomUUID();
let myName = "Player";

// Game constants
const COLS = 10, ROWS = 20, SIZE = 30;
const DROP_INTERVAL_START = 1000; // ms

cvs.width = COLS * SIZE; cvs.height = ROWS * SIZE;

// Tetrominoes
const TETROMINOES = {
  I: [
    [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
    [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],
  ],
  O: [ [[1,1],[1,1]] ],
  T: [
    [[0,1,0],[1,1,1],[0,0,0]],
    [[0,1,0],[0,1,1],[0,1,0]],
    [[0,0,0],[1,1,1],[0,1,0]],
    [[0,1,0],[1,1,0],[0,1,0]],
  ],
  S: [
    [[0,1,1],[1,1,0],[0,0,0]],
    [[0,1,0],[0,1,1],[0,0,1]],
  ],
  Z: [
    [[1,1,0],[0,1,1],[0,0,0]],
    [[0,0,1],[0,1,1],[0,1,0]],
  ],
  J: [
    [[1,0,0],[1,1,1],[0,0,0]],
    [[0,1,1],[0,1,0],[0,1,0]],
    [[0,0,0],[1,1,1],[0,0,1]],
    [[0,1,0],[0,1,0],[1,1,0]],
  ],
  L: [
    [[0,0,1],[1,1,1],[0,0,0]],
    [[0,1,0],[0,1,0],[0,1,1]],
    [[0,0,0],[1,1,1],[1,0,0]],
    [[1,1,0],[0,1,0],[0,1,0]],
  ],
};
const COLORS = { I:'#9be9a8', O:'#f9e2af', T:'#cba6f7', S:'#a6e3a1', Z:'#f38ba8', J:'#89b4fa', L:'#fab387' };

// Board state
function createBoard() { return Array.from({length: ROWS}, () => Array(COLS).fill(0)); }
let board = createBoard();
let hold = null, canHold = true;

function randPiece() {
  const keys = Object.keys(TETROMINOES);
  const type = keys[(Math.random()*keys.length)|0];
  const shape = TETROMINOES[type][0];
  return { type, rot:0, shape, x: (COLS>>1)-((shape[0].length/2)|0), y: -1 };
}

let current = randPiece();
let next = randPiece();
let dropInterval = DROP_INTERVAL_START;
let dropAccum = 0;
let running = false;
let alive = true;
let score = 0;

// Helpers
function rotate(piece, dir=1){
  const seq = TETROMINOES[piece.type];
  const rot = (piece.rot + dir + seq.length) % seq.length;
  const shape = seq[rot];
  return { ...piece, rot, shape };
}
function collide(b, p){
  for (let y=0;y<p.shape.length;y++){
    for (let x=0;x<p.shape[y].length;x++){
      if (!p.shape[y][x]) continue;
      const bx = p.x+x, by = p.y+y;
      if (by < 0) continue;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (b[by][bx]) return true;
    }
  }
  return false;
}
function merge(b,p){
  for (let y=0;y<p.shape.length;y++){
    for (let x=0;x<p.shape[y].length;x++){
      if (p.shape[y][x]){
        const by = p.y+y, bx = p.x+x;
        if (by>=0) b[by][bx] = p.type;
      }
    }
  }
}
function clearLines(){
  let cleared = 0;
  for (let y=ROWS-1;y>=0;y--){
    if (board[y].every(v=>!!v)){
      board.splice(y,1);
      board.unshift(Array(COLS).fill(0));
      cleared++;
      y++;
    }
  }
  if (cleared>0){
    score += [0,100,300,500,800][cleared] || 0;
    // 2줄 이상 지우면 (n-1) 줄 가비지 전송
    if (ws && ws.readyState===WebSocket.OPEN && cleared>=2){
      ws.send(JSON.stringify({ type: 'garbage', lines: cleared-1 }));
    }
  }
}
function addGarbage(n){
  for (let i=0;i<n;i++){
    board.shift();
    const gap = Math.floor(Math.random()*COLS);
    const row = Array(COLS).fill('X'); // X는 가비지 셀 표시용
    row[gap] = 0;
    board.push(row);
  }
}

// Draw
function drawCell(x,y,type){
  ctx.strokeStyle = '#0b121b';
  ctx.lineWidth = 1;
  ctx.fillStyle = COLORS[type] || '#334155';
  ctx.fillRect(x*SIZE, y*SIZE, SIZE, SIZE);
  ctx.strokeRect(x*SIZE, y*SIZE, SIZE, SIZE);
}
function draw(){
  ctx.clearRect(0,0,cvs.width,cvs.height);
  for (let y=0;y<ROWS;y++) for (let x=0;x<COLS;x++) if (board[y][x]) drawCell(x,y,board[y][x]);
  if (current){
    for (let y=0;y<current.shape.length;y++){
      for (let x=0;x<current.shape[y].length;x++){
        if (current.shape[y][x]){
          const by = current.y+y, bx = current.x+x;
          if (by>=0) drawCell(bx, by, current.type);
        }
      }
    }
  }
}

// Input
window.addEventListener('keydown', e=>{
  if (!running || e.repeat) return;
  switch(e.code){
    case 'ArrowLeft': {
      const p = { ...current, x: current.x-1 };
      if (!collide(board,p)) current = p; break;
    }
    case 'ArrowRight': {
      const p = { ...current, x: current.x+1 };
      if (!collide(board,p)) current = p; break;
    }
    case 'ArrowUp': {
      const p = rotate(current, +1);
      const kicks = [0,-1,1,-2,2]; // 간단 월킥
      for (const k of kicks){ const c = { ...p, x: p.x+k }; if (!collide(board,c)) { current=c; break; } }
      break;
    }
    case 'ArrowDown': step(); break;
    case 'Space': hardDrop(); break;
    case 'KeyC': holdSwap(); break;
  }
  draw();
});

function hardDrop(){
  while (!collide(board, { ...current, y: current.y+1 })) current.y++;
  lockPiece();
}
function holdSwap(){
  if (!canHold) return;
  if (hold){
    const tmp = hold; hold = { type: current.type, rot:0, shape:TETROMINOES[current.type][0] };
    current = { ...tmp, x:(COLS>>1)-1, y:-1 };
  } else {
    hold = { type: current.type, rot:0, shape:TETROMINOES[current.type][0] };
    current = next; next = randPiece();
  }
  canHold = false;
}
function step(){
  const p = { ...current, y: current.y+1 };
  if (!collide(board,p)) { current = p; }
  else { lockPiece(); }
}
function lockPiece(){
  merge(board, current);
  clearLines();
  current = next; next = randPiece();
  canHold = true;
  if (collide(board, { ...current, y: current.y })) {
    alive = false; running = false; statusEl.textContent = '탈락'; statusEl.className = 'status-dead';
  }
  pushState();
}

// Loop
let last = performance.now();
function loop(now){
  const dt = now - last; last = now;
  if (running){
    dropAccum += dt;
    if (dropAccum >= dropInterval){
      dropAccum = 0; step();
    }
    draw();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Networking
function connect(){
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.addEventListener('open', () => {
    ws.send(JSON.stringify({ type:'join', roomId, playerId, name: myName }));
  });
  ws.addEventListener('message', (ev) => {
    const pkt = JSON.parse(ev.data);
    switch(pkt.type){
      case 'welcome':
      case 'players':
        renderPlayers(pkt.snapshot);
        break;

      case 'start':
        statusEl.textContent = '시작 대기...';
        setTimeout(startGame, pkt.inMs || 0);
        break;

      case 'garbage':
        addGarbage(pkt.lines || 1);
        break;

      case 'chat':
        addChat(`${pkt.name}: ${pkt.text}`);
        break;

      case 'game-over': {
        const msg = pkt.winnerId ? (pkt.winnerId===playerId ? '우승!' : `우승: ${findPlayerName(pkt.winnerId)}`) : '게임 종료';
        addChat(msg);
        statusEl.textContent = msg; running = false;
        break;
      }
    }
  });
}
function renderPlayers(snapshot){
  playersEl.innerHTML = '';
  snapshot.players.forEach(p => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${escapeHtml(p.name)}</span><span class="${p.isAlive? 'status-alive':'status-dead'}">${p.ready? '준비됨' : (snapshot.started? (p.isAlive? '플레이중':'탈락') : '대기')}</span>`;
    playersEl.appendChild(li);
  });
}
function findPlayerName(id){ return id?.slice(0,4) || '???'; }

function pushState(){
  if (ws && ws.readyState===WebSocket.OPEN){
    ws.send(JSON.stringify({ type:'state', score, isAlive: alive }));
  }
  scoreEl.textContent = String(score);
}
function startGame(){
  board = createBoard();
  score = 0; alive = true; running = true;
  current = randPiece(); next = randPiece(); canHold = true;
  dropInterval = DROP_INTERVAL_START; dropAccum = 0;
  statusEl.textContent = '플레이중'; statusEl.className = 'status-alive';
  pushState(); draw();
}

// Chat
function addChat(s){
  const div = document.createElement('div');
  div.textContent = s; chatLog.appendChild(div); chatLog.scrollTop = chatLog.scrollHeight;
}
chatSend.addEventListener('click', ()=>{
  const text = chatText.value.trim(); if (!text) return; chatText.value='';
  if (ws && ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify({ type:'chat', text }));
});

// Join/Ready
joinBtn.addEventListener('click', () => {
  roomId = roomIdInput.value.trim() || 'lobby';
  myName = playerNameInput.value.trim() || 'Player';
  connect();
  readyBtn.disabled = false; joinBtn.disabled = true; roomIdInput.disabled = true; playerNameInput.disabled = true;
});
readyBtn.addEventListener('click', () => {
  if (ws && ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify({ type:'set-ready', ready:true }));
  statusEl.textContent = '준비됨'; readyBtn.disabled = true;
});

// Utils
function escapeHtml(s){ return s.replace(/[&<>"]+/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
