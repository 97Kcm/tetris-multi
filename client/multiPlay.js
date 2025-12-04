// multiPlay.js (ESM)
import { TetrisGame } from '../client/tetrisCore.js';



// ========= 기본 참조 =========
const myCvs = document.getElementById("myBoard");
const myCtx  = myCvs.getContext("2d");
const opCvs = document.getElementById("opBoard");
const opCtx  = opCvs.getContext("2d");

const myScoreEl = document.getElementById("myScore");
const myLevelEl = document.getElementById("myLevel");
const myLinesEl = document.getElementById("myLines");

const opScoreEl = document.getElementById("opScore");
const opLevelEl = document.getElementById("opLevel");
const opLinesEl = document.getElementById("opLines");

const myStatusEl = document.getElementById("myStatus");
const opStatusEl = document.getElementById("opStatus");

const backBtn = document.getElementById("backBtn");
const mainEl  = document.querySelector("main");
const arenaEl = document.querySelector(".arena");
const panels  = [...document.querySelectorAll(".panel")];

// 결과 모달 관련 요소
const resultModal   = document.getElementById('resultModal');
const winnerNameEl  = document.getElementById('winnerName');
const loserNameEl   = document.getElementById('loserName');
const rematchBtn    = document.getElementById('rematchBtn');
const exitBtn       = document.getElementById('exitBtn');

// panel-head 내부 요소 가져오기
const myPanelHead = myStatusEl.parentElement;
const opPanelHead = opStatusEl.parentElement;

// 메시지 표시용 엘리먼트 생성
const myMsgEl = document.createElement('div');
myMsgEl.id = 'myQuickMsg';
myMsgEl.className = 'quick-msg';

const opMsgEl = document.createElement('div');
opMsgEl.id = 'opQuickMsg';
opMsgEl.className = 'quick-msg';

// h2 바로 아래에 삽입
const myTitleEl = myPanelHead.querySelector('h2');
const opTitleEl = opPanelHead.querySelector('h2');

myPanelHead.insertBefore(myMsgEl, myStatusEl);
opPanelHead.insertBefore(opMsgEl, opStatusEl);

let myMsgTimeoutId = null;
let opMsgTimeoutId = null;

// ========= URL 파라미터(방 / 닉네임) =========
const params   = new URLSearchParams(window.location.search);
const urlRoom  = params.get("room")    || params.get("roomId");
const urlName  = params.get("name")    || params.get("nickname");

// ========= 내부 논리 해상도(고정) =========
const COLS = 10, ROWS = 20, SIZE = 30;
const LOGICAL_W = 300, LOGICAL_H = 600;
myCvs.width = LOGICAL_W; myCvs.height = LOGICAL_H;
opCvs.width = LOGICAL_W; opCvs.height = LOGICAL_H;

// ========= 반응형 스케일링 =========
function resizeBoardsToMain() {
  if (!mainEl) return;
  const rect = mainEl.getBoundingClientRect();
  const isStacked = window.matchMedia("(max-width: 900px)").matches;

  const sample = panels[0];
  const paddTop = parseFloat(getComputedStyle(sample).paddingTop);
  const paddBot = parseFloat(getComputedStyle(sample).paddingBottom);
  const headH   = sample.querySelector(".panel-head")?.getBoundingClientRect().height || 28;
  const hudH    = sample.querySelector(".hud")?.getBoundingClientRect().height || 18;
  const overhead = paddTop + paddBot + headH + hudH + 12;

  const arenaStyles = getComputedStyle(arenaEl);
  const gap = parseFloat(arenaStyles.gap || arenaStyles.rowGap || 0);

  let boardH;
  if (!isStacked) {
    boardH = rect.height - overhead;
  } else {
    boardH = (rect.height - overhead * 2 - gap) / 2;
  }

  boardH = Math.max(180, Math.min(Math.floor(boardH), 800));
  const boardW = Math.floor(boardH * (LOGICAL_W / LOGICAL_H));

  [myCvs, opCvs].forEach(c => {
    c.style.width  = `${boardW}px`;
    c.style.height = `${boardH}px`;
  });
}

const ro = new ResizeObserver(resizeBoardsToMain);
if (mainEl) ro.observe(mainEl);
if (arenaEl) ro.observe(arenaEl);
panels.forEach(p => ro.observe(p));
window.addEventListener("resize", resizeBoardsToMain);
window.addEventListener("orientationchange", resizeBoardsToMain);
window.addEventListener("load", resizeBoardsToMain);
document.addEventListener("DOMContentLoaded", resizeBoardsToMain);

// ========= 색상 =========
const COLORS = {
  I:"#9be9a8", O:"#f9e2af", T:"#cba6f7",
  S:"#a6e3a1", Z:"#f38ba8", J:"#89b4fa", L:"#fab387",
  G:"#888888", 
};

// ========= 렌더 유틸 =========
function drawCell(ctx, x, y, color){
  ctx.fillStyle = color;
  ctx.fillRect(x*SIZE, y*SIZE, SIZE, SIZE);
  ctx.strokeStyle = "#0b121b";
  ctx.lineWidth = 1;
  ctx.strokeRect(x*SIZE, y*SIZE, SIZE, SIZE);
}

function drawAll(ctx, board, piece){
  ctx.clearRect(0,0,LOGICAL_W,LOGICAL_H);
  for (let y=0; y<ROWS; y++){
    for (let x=0; x<COLS; x++){
      const v = board[y][x];
      if (v) drawCell(ctx, x, y, COLORS[v]);
    }
  }
  if (piece){
    piece.shape.forEach((row, py)=>{
      row.forEach((v, px)=>{
        if (v) drawCell(ctx, piece.x + px, piece.y + py, COLORS[piece.type]);
      });
    });
  }
}

const QUICK_MESSAGES = {
  1: "ㅋㅋㅋㅋㅋㅋㅋ",
  2: "개못하네",
  3: "흐아암~",
};

function getMyNickname() {
  // multiPlay.html로 들어올 때 URL에 ?nickname=... 이 붙어있음
  const fromUrl = urlName && urlName.trim();
  if (fromUrl) return fromUrl;

  const fromStorage = localStorage.getItem('tetrisNickname');
  if (fromStorage) return fromStorage.trim();

  return 'Player';
}


// OP 패널 쪽에 말풍선 표시
function showOpQuickMessage(text, duration = 2000) {
  if (!opMsgEl) return;
  opMsgEl.textContent = text;
  opMsgEl.classList.add('show');

  if (opMsgTimeoutId) clearTimeout(opMsgTimeoutId);
  opMsgTimeoutId = setTimeout(() => {
    opMsgEl.classList.remove('show');
    opMsgEl.textContent = '';
    opMsgTimeoutId = null;
  }, duration);
}

// MY 패널 쪽에 말풍선 표시
function showMyQuickMessage(text, duration = 2000) {
  if (!myMsgEl) return;
  myMsgEl.textContent = text;
  myMsgEl.classList.add('show');

  if (myMsgTimeoutId) clearTimeout(myMsgTimeoutId);
  myMsgTimeoutId = setTimeout(() => {
    myMsgEl.classList.remove('show');
    myMsgEl.textContent = '';
    myMsgTimeoutId = null;
  }, duration);
}





// ========= 상태 =========
let ws = null;
let joined = false;
let myId = null;
let sendTicker = null;
let readyState = false;
let lastTime = 0;
let gameRunning = false;
let matchOver = false;   // 🔥 이번 판이 끝났는지 여부 (승/패 확정)


// ========= 내 게임(엔진) =========
const game = new TetrisGame({ cols: COLS, rows: ROWS });

function getMyStatusCode() {
  const s = game.getState();

  // 🔥 1순위: 죽었는지부터 확인
  if (s.gameOver) return "gameover";

  // 🔥 그 다음에 진행 중인지
  if (gameRunning) return "playing";

  // 아직 게임 시작 전이면
  if (readyState) return "ready";
  return "idle";
}

function updateMyStats(winnerName, loserName) {
  const myNick = getMyNickname();
  if (!myNick) return;

  const key = `tetrisStats_${myNick}`;
  let stats;
  try {
    stats = JSON.parse(localStorage.getItem(key)) || { wins: 0, losses: 0 };
  } catch {
    stats = { wins: 0, losses: 0 };
  }

  if (myNick === winnerName) {
    stats.wins++;
  } else if (myNick === loserName) {
    stats.losses++;
  } else {
    // 내가 관전자이거나, 이름이 안 맞는 경우는 무시
  }

  localStorage.setItem(key, JSON.stringify(stats));
  console.log('내 전적 업데이트:', myNick, stats);
}

function showResultModal(winnerName, loserName) {
  if (!resultModal) return;
  winnerNameEl.textContent = winnerName;
  loserNameEl.textContent  = loserName;
  resultModal.classList.remove('hidden');
}


function updateMyHUD() {
  const s = game.getState();
  myScoreEl.textContent = s.score;
  myLevelEl.textContent = s.level;
  myLinesEl.textContent = s.lines;

  const status = getMyStatusCode();
  if (status === "gameover")      myStatusEl.textContent = "게임오버";
  else if (status === "playing")  myStatusEl.textContent = "플레이중";
  else if (status === "ready")    myStatusEl.textContent = "준비";
  else                            myStatusEl.textContent = "대기중";
}


// ========= 상대(스펙터) =========
const opState = {
  board: Array.from({length: ROWS}, () => Array(COLS).fill(0)),
  piece: null,
  score: 0, level: 1, lines: 0,
  isAlive: false,
  status: "idle",
};
// 🔥 상대 게임이 실제로 시작됐는지 여부
let opGameStarted = false;
// 🔥 상대 상태(op-state)를 실제로 한 번이라도 받은 적 있는지
let opHasState = false;

function updateOpHUD(){
  opScoreEl.textContent = opState.score;
  opLevelEl.textContent = opState.level;
  opLinesEl.textContent = opState.lines;

  // 아직 상태 패킷을 한 번도 못 받은 경우
  if (!opHasState) return;

  // 🔥 status 코드 기준으로 표시
  const st = opState.status;
  if (st === "gameover")      opStatusEl.textContent = "상대 게임오버";
  else if (st === "playing")  opStatusEl.textContent = "상대 플레이중";
  else if (st === "ready")    opStatusEl.textContent = "상대 준비";
  else                        opStatusEl.textContent = "상대 대기중";
}



export function setOpponentState(payload){
  if (payload.board)  opState.board = payload.board.map(r => r.slice());
  if (payload.piece)  opState.piece = { ...payload.piece, shape: payload.piece.shape.map(r=>r.slice()) };
  if (typeof payload.score === 'number') opState.score = payload.score;
  if (typeof payload.level === 'number') opState.level = payload.level;
  if (typeof payload.lines === 'number') opState.lines = payload.lines;
  if (typeof payload.isAlive === 'boolean') opState.isAlive = payload.isAlive;
  if (typeof payload.status === 'string')  opState.status = payload.status;

  opHasState = true;

  // 🔥 여기서 "상대가 죽었는지" 확인
  if (!matchOver) {
    const myState = game.getState();

    // 나는 아직 살아 있고, 상대 상태가 gameover라면 → 내가 승리
    if (!myState.gameOver && opState.status === "gameover") {
      matchOver = true;
      gameRunning = false;

      // 내 현재 보드 + WIN 배너
      drawAll(myCtx, myState.board, myState.piece);
      myCtx.fillStyle = "rgba(0,0,0,0.6)";
      myCtx.fillRect(0, LOGICAL_H/2 - 30, LOGICAL_W, 60);
      myCtx.fillStyle = "#9be9a8";
      myCtx.textAlign = "center";
      myCtx.font = "20px 'Press Start 2P'";
      myCtx.fillText("YOU WIN", LOGICAL_W/2, LOGICAL_H/2 + 6);

      // 상대 보드는 마지막 상태 그대로
      drawAll(opCtx, opState.board, null);
      updateMyHUD();
      return;   // 🔥 여기서 종료 (아래 일반 렌더링 안 함)
    }
  }

  // 일반적인 경우: 그냥 상대 보드만 갱신
  updateOpHUD();
  drawAll(opCtx, opState.board, opState.piece);
}


window.setOpponentState = setOpponentState;

// ========= 게임 루프 =========
function frame(t = 0){
  if (matchOver) return;
  if (!gameRunning) return;

  const s = game.getState();
  const dt = t - lastTime;
  lastTime = t;

  if (!s.gameOver){
    game.tick(dt);

    // 🔥 여기서 이번 프레임에 몇 줄 지웠는지 확인
    const clearedNow = typeof game.popLastCleared === 'function'
      ? game.popLastCleared()       // popLastCleared()를 만들었으면 이걸 쓰고
      : game.getState().lastCleared // 아니면 lastCleared를 그냥 읽고 0으로 직접 리셋
    ;

    if (clearedNow >= 2) {
      // 2줄→1줄, 3줄→2줄, 4줄→3줄
      const attackLines = clearedNow - 1;

      // 서버에 공격 메시지 전송
      sendAttack(attackLines);
    }

    const st = game.getState();
    drawAll(myCtx, st.board, st.piece);
    drawAll(opCtx, opState.board, opState.piece);
    updateMyHUD();

    // 🔥 매 프레임마다 내 상태 전송
    //console.log('[multi] sendMyState from frame (playing)');

    sendMyState();
    requestAnimationFrame(frame);
  } else {

    // 🔥 여기서 "내가 진 경우" 처리
    matchOver = true;        // 이번 판은 끝났다
    gameRunning = false;

    // 마지막 상태 한 번 더 상대에게 전송 (isAlive=false, status="gameover")
    sendMyState && sendMyState();

    // 내 보드 + LOSE 배너
    drawAll(myCtx, s.board, null);
    myCtx.fillStyle = "rgba(0,0,0,0.6)";
    myCtx.fillRect(0, LOGICAL_H/2 - 30, LOGICAL_W, 60);
    myCtx.fillStyle = "#ff6b6b";
    myCtx.textAlign = "center";
    myCtx.font = "20px 'Press Start 2P'";
    myCtx.fillText("YOU LOSE", LOGICAL_W/2, LOGICAL_H/2 + 6);

    // 상대 보드는 그대로 표시
    drawAll(opCtx, opState.board, opState.piece);
    updateMyHUD();
    // requestAnimationFrame(frame) 호출 안 함 → 루프 종료
  }
}

// 게임 시작 트리거 (서버에서 'start' 받을 때만 호출)
function startGame() {
  if (gameRunning) return;
  gameRunning = true;
  lastTime = performance.now();
  myStatusEl.textContent = "플레이중";

  // 🔥 게임 시작하자마자 내 현재 상태를 한 번 보내기
  // sendMyState();

  opStatusEl.textContent = opState.isAlive ? "플레이중" : "대기중";
  requestAnimationFrame(frame);
}


// ========= 입력 =========
document.addEventListener("keydown", (e)=>{
  // 방향키/스페이스 기본 동작 막기
  if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space"].includes(e.code)) {
    e.preventDefault();
  }

  // 🔹 숫자 1,2,3 → 퀵채팅 (상대 패널에만 표시)
  if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3") {
    const num = (e.code === "Digit1") ? 1 :
                (e.code === "Digit2") ? 2 : 3;

    const text = QUICK_MESSAGES[num];
    if (text) {
      // 내 화면에서: OP 패널 쪽에 말풍선 띄우기
      showOpQuickMessage(text);
      // 상대에게도 전송
      sendQuickChat(num);
    }
    return; // 숫자키는 테트리스 조작 X
  }

  const s = game.getState();
  if (!gameRunning || s.gameOver || matchOver) return;

  if (e.code === "ArrowLeft")  game.move(-1);
  else if (e.code === "ArrowRight") game.move(+1);
  else if (e.code === "ArrowDown")  game.softDrop();
  else if (e.code === "ArrowUp")    game.rotateCW();
  else if (e.code === "Space")      game.hardDrop(2);
});


// ========= 초기 렌더 =========
updateMyHUD();
updateOpHUD();
resizeBoardsToMain();

// 메인(로비)로
if (backBtn) backBtn.addEventListener("click", ()=>{ window.location.href = "lobby.html"; });

// ========= WebSocket 멀티플레이 =========
const roomInput  = document.getElementById('roomId');
const nameInput  = document.getElementById('playerName');
const joinBtn    = document.getElementById('joinBtn');
const readyBtn   = document.getElementById('readyBtn');

// 페이지 로드 시 URL에서 받은 room/name을 인풋에 반영
document.addEventListener('DOMContentLoaded', () => {
  if (nameInput && urlName && !nameInput.value) {
    nameInput.value = urlName;
  }
  if (roomInput && urlRoom && !roomInput.value) {
    roomInput.value = urlRoom;
  }
  if (urlRoom) {
    connectWS();
    setTimeout(sendJoin, 200);
  }
});

// WS 연결
function connectWS(url) {
  if (ws && ws.readyState === WebSocket.OPEN) return;

  if (!url) {
    const host = window.location.hostname;
    url = `ws://${host}:3001`;
  }

  ws = new WebSocket(url);

  ws.onopen = () => {
    sendJoin();
  };

  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    const { type } = msg;

    if (type === 'joined') {
      joined = true;
      myId = msg.yourId;

      // 🔥 내 준비/게임 상태 초기화
      readyState  = false;
      gameRunning = false;
      opGameStarted = false;
      if (readyBtn) {
        readyBtn.disabled = false;
        readyBtn.textContent = '준비';
      }
      myStatusEl.textContent = '대기중';
      updateMyHUD();
    }
    else if (type === 'peer-joined') {
      opGameStarted = false;
      opStatusEl.textContent = '상대 입장';
    }
    else if (type === 'peer-left') {
      opGameStarted = false;
      opHasState = false;
      opStatusEl.textContent = '상대 퇴장';
      setOpponentState({
        board: Array.from({length: ROWS},()=>Array(COLS).fill(0)),
        piece: null,
        isAlive:false,
        score:0, level:1, lines:0
      });
    }
    else if (type === 'peer-ready') {
      opStatusEl.textContent = msg.ready ? '상대 준비' : '대기중';
    }
    else if (type === 'op-state') {
      setOpponentState(msg.payload);
    }
    else if (type === 'garbage') {
      // 🔥 상대가 공격해서 내가 방해 블록을 받는 경우
      const n = msg.lines || 0;
      if (gameRunning) {
        addGarbageLines(n);
      }
    }
    else if (type === 'start') {
      opGameStarted = true;
      opHasState = false;
      matchOver = false;
      startGame();
      updateOpHUD();
    }
    else if (type === 'room-list') {
      // 필요하면 디버깅
    }
    else if (type === 'error') {
      alert(msg.message || 'WS error');
    }
    else if (type === 'chat') {
      console.log('[CHAT MSG]', msg);   // 🔥 추가
      const text = msg.text || QUICK_MESSAGES[msg.code];
      if (text) {
        showMyQuickMessage(text);
      }
    }
    else if (type === 'match-result') {
      const { winnerName, loserName } = msg;

      // 모달 표시
      showResultModal(winnerName, loserName);

      // 내 전적 업데이트
      updateMyStats(winnerName, loserName);
    }

  };

  ws.onclose = () => {
    joined = false; myId = null;
    readyState = false;
    gameRunning = false;
    opGameStarted = false;
    opHasState = false;
    matchOver = false;

    if (readyBtn) {
      readyBtn.disabled = true;
      readyBtn.textContent = '준비';
    }
    myStatusEl.textContent = '연결 끊김';
    updateMyHUD();
    if (sendTicker) { clearInterval(sendTicker); sendTicker = null; }
  };
}

// join 메시지 전송
function sendJoin() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const roomId = (roomInput?.value || urlRoom || 'alpha').trim();
  const name   = (nameInput?.value || urlName || 'Player').trim();
  if (!roomId) return;

  ws.send(JSON.stringify({
    type:'join',
    roomId,
    name
  }));
}

function sendQuickChat(code) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const text = QUICK_MESSAGES[code];
  if (!text) return;

  const roomId = (roomInput?.value || urlRoom || 'alpha').trim();
  if (!roomId) return;

  ws.send(JSON.stringify({
    type: 'chat',
    roomId,
    code,
    text,
  }));
}



// 내 상태 보내기 (게임 시작 후에만)
function sendMyState(){
  if (!ws || ws.readyState !== WebSocket.OPEN) return;

  const s = game.getState();
  const status = getMyStatusCode();   // 🔥 아까 만든 함수 사용

  const payload = {
    board: s.board,
    piece: s.piece ? {
      type: s.piece.type,
      x: s.piece.x,
      y: s.piece.y,
      shape: s.piece.shape
    } : null,
    score: s.score,
    level: s.level,
    lines: s.lines,
    isAlive: status === "playing",  // playing 상태일 때만 true로 두고,
    status                          // 🔥 새로 추가
  };

  const roomId = (roomInput?.value || urlRoom || 'alpha').trim();
  if (!roomId) return;

  ws.send(JSON.stringify({ type:'state', roomId, state: payload }));
}

// ========= 방해 블록 적용 =========
// count 줄 만큼, 맨 위 줄을 밀어 올리고 맨 아래에 회색 라인 삽입
function addGarbageLines(count) {
  if (count <= 0) return;
  const s = game.getState();
  const board = s.board;   // 내부 배열에 대한 참조 (직접 수정 가능)

  for (let i = 0; i < count; i++) {
    // 1) 맨 위 줄 제거 (보드 전체 한 칸 위로 밀리는 효과)
    board.shift();

    // 2) 방해 블록 줄 생성 (G로 가득 + 랜덤 구멍 하나)
    const row = Array(COLS).fill('G');
    const holeX = Math.floor(Math.random() * COLS);
    row[holeX] = 0;    // 한 칸은 비워두기 (지울 수 있게)

    // 3) 맨 아래에 추가
    board.push(row);
  }
}

function sendAttack(lines) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (!lines || lines <= 0) return;

  const roomId = (roomInput?.value || urlRoom || 'alpha').trim();
  if (!roomId) return;

  ws.send(JSON.stringify({
    type: 'attack',
    roomId,
    lines
  }));
}


// 버튼 핸들러
if (joinBtn) {
  joinBtn.addEventListener('click', () => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      connectWS();
      setTimeout(sendJoin, 200);
    } else {
      sendJoin();
    }
  });
}

if (readyBtn) {
  readyBtn.addEventListener('click', () => {
    readyState = !readyState;
    readyBtn.textContent = readyState ? '준비 해제' : '준비';
    const roomId = (roomInput?.value || urlRoom || 'alpha').trim();
    if (ws && ws.readyState === WebSocket.OPEN){
      ws.send(JSON.stringify({
        type:'ready',
        roomId,
        ready: readyState
      }));
    }
    updateMyHUD();
  });
}

if (rematchBtn) {
  rematchBtn.addEventListener('click', () => {
    // 간단 버전: 같은 방으로 multiPlay.html을 새로 열기 → 다시 준비해서 시작
    const roomId = urlRoom || (roomInput?.value || 'alpha');
    const nick   = getMyNickname();

    const url = new URL('multiPlay.html', window.location.href);
    url.searchParams.set('roomId', roomId);
    url.searchParams.set('nickname', nick);

    window.location.href = url.toString();
  });
}

if (exitBtn) {
  exitBtn.addEventListener('click', () => {
    // 나가기: 로비로
    window.location.href = 'lobby.html';
  });
}


// 페이지 떠날 때 leave
window.addEventListener('beforeunload', () => {
  try{
    const roomId = (roomInput?.value || urlRoom || 'alpha').trim();
    if (ws && ws.readyState === WebSocket.OPEN){
      ws.send(JSON.stringify({ type:'leave', roomId }));
      ws.close();
    }
  }catch{}
});
