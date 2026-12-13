/**
 * 마스코트 보기 화면
 *
 * 시작 메뉴의 `마스코트 보기`에서 진입함. 4종을 골라 가만히 선 모습과 달리기를 볼 수 있음.
 * 달리기는 투명 PNG 8프레임을 12fps로 순환 재생함. GLB의 run 클립과 같은 속도임.
 * 캐릭터 설정 글은 yesrain-festival/docs/design/mascot.md 기준이며, 게임 화면에는 아직 연결되지 않음.
 */
(() => {
  "use strict";

  const base = "assets/mascots/";
  const frameCount = 8;
  // 달리기 PNG 재생 속도. GLB 달리기 클립(약 0.667초 8프레임)과 같음.
  const frameMs = 1000 / 12;

  const characters = [
    { id: "core", name: "CORE", tagline: "세계관 안내자 · 시스템의 중심",
      personality: "차분하고 친절한 리더 타입",
      role: "메인 마스코트. 첫 접속 때 게임 방법, 부품 수집, 코인 교환을 안내함",
      where: "메인 로고, 로딩 화면, 도움말 팝업" },
    { id: "pulse", name: "PULSE", tagline: "신호 연결 · 미션 네비게이터",
      personality: "호기심 많고 반응이 빠른 조력자",
      role: "미션 목표를 알려 주고 막힐 때 힌트와 피드백을 줌",
      where: "퀘스트 창, 진행 바, 알림" },
    { id: "nutty", name: "NUTTY", tagline: "부품 수집 · 로봇 조립 마스터",
      personality: "손재주 좋고 엉뚱하면서 열정적인 메이커",
      role: "로봇 조립을 맡고, 새 부품을 얻거나 조립을 마치면 나와 성취감을 높여 줌",
      where: "조립실, 도감, 코인 교환소" },
    { id: "spani", name: "SPANI", tagline: "챌린지 · 보너스 미션 메이커",
      personality: "승부욕 강하고 장난기 넘치는 도전자",
      role: "돌발 퀘스트와 미니게임, 타임어택, 랭킹 경쟁을 이끎",
      where: "보너스 미션, 리더보드, 미니게임" },
  ];

  const menu = document.querySelector("#start");
  const openButton = document.querySelector("#mascot-open");
  const screen = document.querySelector("#mascots");
  const title = document.querySelector("#mascots-title");
  const backButton = document.querySelector("#mascots-back");
  const picker = document.querySelector("#mascots-picker");
  const image = document.querySelector("#mascots-image");
  const idleButton = document.querySelector("#mascots-idle");
  const runButton = document.querySelector("#mascots-run");
  const fields = {
    name: document.querySelector("#mascots-name"),
    tagline: document.querySelector("#mascots-tagline"),
    personality: document.querySelector("#mascots-personality"),
    role: document.querySelector("#mascots-role"),
    where: document.querySelector("#mascots-where"),
  };
  if (!screen || !openButton) return;

  let current = characters[0];
  let running = false;
  let frame = 0;
  let timer = 0;
  // 캐릭터별로 이미 불러온 프레임. 달리기를 처음 켤 때 한 번만 내려받음.
  const preloaded = new Map();

  /** 달리기 프레임 8장을 미리 불러 재생 중 깜빡임을 막음 */
  function preload(character) {
    if (preloaded.has(character.id)) return;
    const frames = Array.from({ length: frameCount }, (_, index) => {
      const picture = new Image();
      picture.src = base + character.id + "/run_0" + index + ".png";
      return picture;
    });
    preloaded.set(character.id, frames);
  }

  /** 재생을 멈춤 */
  function stopTimer() {
    window.clearInterval(timer);
    timer = 0;
  }

  /** 지금 상태(가만히/달리기)에 맞게 이미지를 갱신함 */
  function renderImage() {
    stopTimer();
    image.alt = current.name + (running ? " 달리는 모습" : " 서 있는 모습");
    if (!running) {
      image.src = base + current.id + "/idle.png";
      return;
    }
    preload(current);
    frame = 0;
    const frames = preloaded.get(current.id);
    image.src = frames[0].src;
    timer = window.setInterval(() => {
      frame = (frame + 1) % frameCount;
      image.src = frames[frame].src;
    }, frameMs);
  }

  /** 동작 버튼의 눌림 상태를 맞춤 */
  function renderActions() {
    idleButton.setAttribute("aria-pressed", String(!running));
    runButton.setAttribute("aria-pressed", String(running));
  }

  /** 선택한 캐릭터의 이미지와 설명을 화면에 반영함 */
  function renderCharacter() {
    for (const input of picker.querySelectorAll("input")) input.checked = input.value === current.id;
    fields.name.textContent = current.name;
    fields.tagline.textContent = current.tagline;
    fields.personality.textContent = current.personality;
    fields.role.textContent = current.role;
    fields.where.textContent = current.where;
    renderActions();
    renderImage();
  }

  /** 가만히/달리기 전환 */
  function setRunning(value) {
    running = value;
    renderActions();
    renderImage();
  }

  /** 캐릭터 선택 칩을 만듦 */
  function buildPicker() {
    for (const character of characters) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const text = document.createElement("span");
      input.type = "radio";
      input.name = "mascot";
      input.value = character.id;
      text.textContent = character.name;
      input.addEventListener("change", () => {
        current = character;
        renderCharacter();
      });
      label.append(input, text);
      picker.append(label);
    }
  }

  /** 시작 메뉴에서 마스코트 화면을 엶 */
  function enter() {
    menu.hidden = true;
    screen.hidden = false;
    running = false;
    renderCharacter();
    title.focus();
  }

  /** 마스코트 화면을 닫고 시작 메뉴로 돌아감. 재생도 멈춤 */
  function leave() {
    stopTimer();
    screen.hidden = true;
    menu.hidden = false;
    openButton.focus();
  }

  buildPicker();
  openButton.addEventListener("click", enter);
  backButton.addEventListener("click", leave);
  idleButton.addEventListener("click", () => setRunning(false));
  runButton.addEventListener("click", () => setRunning(true));
  // 그림을 직접 눌러도 가만히/달리기가 바뀜
  image.addEventListener("click", () => setRunning(!running));
})();
