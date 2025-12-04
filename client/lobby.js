// lobby.js

// ===== DOM 참조 =====
const nicknameInput      = document.getElementById('nickname');
const nickConfirmBtn     = document.getElementById('nickConfirmBtn');
const nickStatusEl       = document.getElementById('nickStatus');
const createRoomBtn      = document.getElementById('createRoomBtn');

const placeholderMessage = document.getElementById('placeholderMessage');
const listsWrapper       = document.getElementById('listsWrapper');

const roomListEl         = document.getElementById('roomList');
const refreshRoomsBtn    = document.getElementById('refreshRoomsBtn');
const joinRoomBtn        = document.getElementById('joinRoomBtn');

const selectedRoomLabel  = document.getElementById('selectedRoomLabel');
const playerListEl       = document.getElementById('playerList');

const backMainBtn        = document.getElementById('backMainBtn');

// ===== 상태 =====
let ws = null;
let selectedRoomId = null;

// ===== 닉네임 관련 =====
function setNicknameConfirmedUI(confirmed, nickname) {
  if (confirmed) {
    createRoomBtn.disabled = false;
    placeholderMessage.classList.add('hidden');
    listsWrapper.classList.remove('hidden');

    nickStatusEl.textContent = `현재 닉네임: ${nickname}`;
    nickStatusEl.classList.add('ok');
  } else {
    createRoomBtn.disabled = true;
    listsWrapper.classList.add('hidden');
    placeholderMessage.classList.remove('hidden');

    nickStatusEl.textContent = '닉네임을 입력한 뒤 확인을 눌러주세요.';
    nickStatusEl.classList.remove('ok');
  }
}

// 페이지 로드 시 닉네임 복원
document.addEventListener('DOMContentLoaded', () => {
  const saved = localStorage.getItem('tetrisNickname');
  if (saved && nicknameInput) {
    nicknameInput.value = saved;
    setNicknameConfirmedUI(true, saved);
    connectWS();
  } else {
    setNicknameConfirmedUI(false, '');
  }
});

// 닉네임 확인
if (nickConfirmBtn) {
  nickConfirmBtn.addEventListener('click', () => {
    const nick = nicknameInput.value.trim();
    if (!nick) {
      alert('닉네임을 입력해 주세요.');
      return;
    }

    localStorage.setItem('tetrisNickname', nick);
    setNicknameConfirmedUI(true, nick);
    connectWS();
  });
}

// ===== WebSocket: 방 목록 받기 =====
function connectWS(url) {
  if (ws && ws.readyState === WebSocket.OPEN) return;

  if (!url) {
    const host = window.location.hostname;
    url = `ws://${host}:3001`;
  }

  ws = new WebSocket(url);

  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'get-rooms' }));
  };

  ws.onmessage = (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }

    if (msg.type === 'room-list') {
      renderRoomList(msg.rooms);
    }
  };

  ws.onclose = () => {
    // 필요시 재연결 가능
  };
}

if (refreshRoomsBtn) {
  refreshRoomsBtn.addEventListener('click', () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'get-rooms' }));
    } else {
      connectWS();
    }
  });
}

// ===== 방 목록 렌더링 =====
function renderRoomList(rooms) {
  if (!roomListEl) return;

  roomListEl.innerHTML = '';
  selectedRoomId = null;
  joinRoomBtn.disabled = true;
  selectedRoomLabel.textContent = '방이 선택되지 않았습니다';
  playerListEl.innerHTML = '';

  if (!rooms || rooms.length === 0) {
    const li = document.createElement('li');
    li.textContent = '현재 생성된 방이 없습니다.';
    li.classList.add('list-item', 'empty-room'); 
    roomListEl.appendChild(li);
    return;
  }


  rooms.forEach((room) => {
    const li = document.createElement('li');
    li.textContent = `${room.id} (${room.size}명)`;
    li.classList.add('list-item', 'room-item'); 

    li.addEventListener('click', () => {
      [...roomListEl.querySelectorAll('.room-item')].forEach(el => {
        el.classList.remove('selected');
      });
      li.classList.add('selected');

      selectedRoomId = room.id;
      selectedRoomLabel.textContent = `선택된 방: ${room.id}`;
      selectedRoomLabel.classList.add('selected');
      joinRoomBtn.disabled = false;

      // 플레이어 목록 표시
      playerListEl.innerHTML = '';
      if (room.players && room.players.length > 0) {
        room.players.forEach(p => {
          const pi = document.createElement('li');
          pi.textContent = `${p.name} (${p.ready ? '준비완료' : '대기중'})`;
          pi.classList.add('list-item', 'player-item'); 
          playerListEl.appendChild(pi);
        });
      } else {
        const pi = document.createElement('li');
        pi.textContent = '플레이어가 없습니다.';
        pi.classList.add('list-item', 'empty-player'); 
        playerListEl.appendChild(pi);
      }
    });

    roomListEl.appendChild(li);
  });

}

// ===== 방 만들기 / 입장 =====
if (createRoomBtn) {
  createRoomBtn.addEventListener('click', () => {
    const savedNick = localStorage.getItem('tetrisNickname');
    const inputNick = nicknameInput?.value.trim();
    const nick = savedNick || inputNick || '';

    const url = new URL('createRoom.html', window.location.href);
    if (nick) {
      url.searchParams.set('name', nick);
    }
    window.location.href = url.toString();
  });
}

if (joinRoomBtn) {
  joinRoomBtn.addEventListener('click', () => {
    if (!selectedRoomId) return;

    const nick = localStorage.getItem('tetrisNickname')
               || (nicknameInput?.value.trim() || 'Player');

    const url = new URL('multiPlay.html', window.location.href);
    url.searchParams.set('roomId', selectedRoomId);
    url.searchParams.set('nickname', nick);
    window.location.href = url.toString();
  });
}

// 메인 화면으로
if (backMainBtn) {
  backMainBtn.addEventListener('click', () => {
    window.location.href = 'main.html';
  });
}
