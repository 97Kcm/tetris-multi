// server.js
const { WebSocketServer } = require('ws');

const PORT = 3001;
const wss = new WebSocketServer({ port: PORT });
console.log(`WS listening on ws://localhost:${PORT}`);

const rooms = new Map(); // roomId -> Set<ws>
let nextId = 1;

function send(ws, msg) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {}
}

function getRoom(roomId) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Set());
  return rooms.get(roomId);
}

// 🔥 방 + 플레이어 목록 만들기
function makeRoomList() {
  const list = [];
  for (const [roomId, set] of rooms.entries()) {
    if (set.size === 0) continue;

    const players = [];
    for (const peer of set) {
      players.push({
        id: peer.id,
        name: peer.name || peer.id,
        ready: !!peer.isReady,
      });
    }

    list.push({
      id: roomId,
      size: set.size,
      players,
    });
  }

  console.log('makeRoomList() ->', JSON.stringify(list, null, 2));
  return list;
}

// 🔥 모든 클라이언트에게 방 목록 전송
function broadcastRoomList() {
  const list = makeRoomList();
  const msg = JSON.stringify({ type: 'room-list', rooms: list });
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg);
  }
}

wss.on('connection', (ws) => {
  ws.id = `p${nextId++}`;
  ws.roomId = null;
  ws.name = null;
  ws.isReady = false;

  console.log('▶ 새 클라이언트 접속:', ws.id);

  // 접속 직후 현재 방 목록 전송
  send(ws, { type: 'room-list', rooms: makeRoomList() });

  ws.on('message', (buf) => {
    let msg;
    try { msg = JSON.parse(buf.toString()); } catch { return; }

    const { type, roomId, name, ready, state } = msg;
    console.log('◀ message:', msg);

    // ===== 방 목록 요청 =====
    if (type === 'get-rooms') {
      send(ws, { type: 'room-list', rooms: makeRoomList() });
      return;
    }

    // ===== 방 입장 / 생성 =====
    if (type === 'join') {
      if (!roomId) {
        return send(ws, { type: 'error', message: 'roomId required' });
      }

      // 이전 방에서 제거
      if (ws.roomId) {
        const old = rooms.get(ws.roomId);
        old?.delete(ws);
      }

      ws.roomId = roomId;
      ws.name   = name || ws.id;
      ws.isReady = false;              // 🔥 들어올 때는 무조건 준비 해제

      const room = getRoom(roomId);
      room.add(ws);

      console.log(`★ ${ws.name} 가 방 "${roomId}" 에 입장 (size=${room.size})`);

      send(ws, {
        type: 'joined',
        roomId,
        yourId: ws.id,
        size: room.size,
      });

      // 다른 사람들에게 입장 알림
      for (const peer of room) {
        if (peer !== ws && peer.readyState === 1) {
          send(peer, {
            type: 'peer-joined',
            playerId: ws.id,
            name: ws.name,
            size: room.size,
          });
        }
      }

      broadcastRoomList();
      return;
    }

    // ===== 준비 / 준비 해제 =====
    if (type === 'ready') {
      if (!ws.roomId) return;
      const room = rooms.get(ws.roomId);
      if (!room) return;

      ws.isReady = !!ready;   // 🔥 이 사람이 준비/해제 했다는 뜻

      // 같은 방 사람들에게 이 플레이어 준비 상태 알려주기
      for (const peer of room) {
        if (peer !== ws && peer.readyState === 1) {
          send(peer, {
            type: 'peer-ready',
            playerId: ws.id,
            ready: ws.isReady,
          });
        }
      }

      // 로비/방 목록 갱신
      broadcastRoomList();

      // 🔥 모두 준비 완료인지 체크
      const players = [...room];                 // Set → 배열
      const enoughPlayers = players.length >= 2; // 2명 이상
      const allReady = players.every(p => p.isReady);

      console.log('ready check:', {
        roomId: ws.roomId,
        enoughPlayers,
        allReady,
        list: players.map(p => ({ id: p.id, name: p.name, isReady: p.isReady }))
      });

      if (enoughPlayers && allReady) {
        // 모든 플레이어에게 게임 시작 신호 보내기
        for (const peer of room) {
          if (peer.readyState === 1) {
            send(peer, { type: 'start' });
            // peer.isReady = false;  // 필요하면 시작하면서 준비 해제 가능(선택)
          }
        }
      }

      return;
    }

    // ===== 게임 상태 중계 =====
if (type === 'state') {
  if (!ws.roomId) return;
  const room = rooms.get(ws.roomId);
  if (!room) return;

  console.log('STATE from', ws.id, 'room', ws.roomId, '=>',
        JSON.stringify(state).slice(0, 80));

  // 1) 상대에게 상태 중계
  for (const peer of room) {
    if (peer !== ws && peer.readyState === 1) {
      send(peer, { type: 'op-state', payload: state });
    }
  }

  // 2) 여기서 "이번 상태가 게임오버인지" 확인
    if (state && state.status === 'gameover') {
      const players = [...room];
      if (players.length === 2) {
        const loser = ws;
        const winner = players.find(p => p !== ws);

        if (winner) {
          const payload = {
            type: 'match-result',
            winnerId:   winner.id,
            winnerName: winner.name || winner.id,
            loserId:    loser.id,
            loserName:  loser.name || loser.id,
          };

          // 방 안 모든 사람에게 결과 전송
          for (const peer of room) {
            if (peer.readyState === 1) {
              send(peer, payload);
            }
          }
        }
      }
    }

    return;
  }


    // 🔥 공격(garbage) 중계 추가
    if (type === 'attack') {
      if (!ws.roomId) return;
      const room = rooms.get(ws.roomId);
      if (!room) return;

      const lines = msg.lines || 0; // 몇 줄의 방해 블록인지

      for (const peer of room) {
        if (peer !== ws && peer.readyState === 1) {
          send(peer, { type: 'garbage', lines });
        }
      }
      return;
    }

    // 🔥 퀵채팅 중계
  if (type === 'chat') {
    if (!ws.roomId) return;
    const room = rooms.get(ws.roomId);
    if (!room) return;

    const { code, text } = msg;  // 보낸 사람이 넣은 코드/텍스트

    for (const peer of room) {
      if (peer.readyState === 1 && peer !== ws) {
        send(peer, {
          type: 'chat',
          from: ws.id,   // 누가 보냈는지 필요하면 쓰고
          code,
          text,
        });
      }
    }
    return;
  }


    // ===== 방 나가기 =====
    if (type === 'leave') {
      if (!ws.roomId) return;
      const room = rooms.get(ws.roomId);
      if (room) {
        room.delete(ws);
        ws.isReady = false;            // 🔥 나갈 때 준비 상태 해제
        for (const peer of room) {
          if (peer.readyState === 1) {
            send(peer, { type: 'peer-left', playerId: ws.id });
          }
        }
        if (room.size === 0) rooms.delete(ws.roomId);
      }
      ws.roomId = null;
      ws.isReady = false;
      broadcastRoomList();
      return;
    }
  });

  ws.on('close', () => {
    console.log('✖ 클라이언트 종료:', ws.id);
    if (!ws.roomId) return;
    const room = rooms.get(ws.roomId);
    if (!room) return;

    room.delete(ws);
    ws.isReady = false;                // 🔥 끊길 때도 준비 해제

    for (const peer of room) {
      if (peer.readyState === 1) {
        send(peer, { type: 'peer-left', playerId: ws.id });
      }
    }
    if (room.size === 0) rooms.delete(ws.roomId);

    broadcastRoomList();
  });
});