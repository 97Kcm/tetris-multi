// createRoom.js
const nickInput = document.getElementById("cr-nick");
const roomInput = document.getElementById("cr-room");
const cancelBtn = document.getElementById("cr-cancel");
const createBtn = document.getElementById("cr-create");

const params = new URLSearchParams(window.location.search);
const fromName = params.get("name");
if (fromName && nickInput) nickInput.value = fromName;

if (cancelBtn) {
  cancelBtn.addEventListener("click", ()=>{
    window.location.href = "lobby.html";
  });
}

if (createBtn) {
  createBtn.addEventListener("click", ()=>{
    const nick = nickInput.value.trim();
    const room = roomInput.value.trim();
    if (!nick){
      alert("닉네임을 입력해주세요.");
      return;
    }
    if (!room){
      alert("방 ID를 입력해주세요.");
      return;
    }
    const url = new URL("multiPlay.html", window.location.href);
    url.searchParams.set("name", nick);
    url.searchParams.set("room", room);
    window.location.href = url.toString();
  });
}
