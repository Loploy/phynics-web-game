/**
 * 로딩 화면
 *
 * 마스코트 4명이 파동 모양 진행선을 따라 달림. 순서는 시작할 때 무작위로 정해 끝까지 유지함(추월해도 앞뒤가 바뀌지 않음).
 * 진행률은 스크립트·GLB의 다운로드 진행과 시간 진행 중 느린 쪽을 따름.
 * 시간 진행을 섞은 이유: 캐시가 있으면 로딩이 순식간에 끝나 마스코트를 볼 수 없기 때문임.
 * 한 탭에서 처음 열 때만 자동으로 보이고, 이후에는 시작 메뉴의 `로딩 화면 보기`나 주소의 ?loading으로 다시 봄.
 * 문구는 Grok 제안을 바탕으로 한 임시안이며 확정되지 않음.
 */
(() => {
  "use strict";

  const root = document.querySelector("#loading");
  if (!root) return;
  const canvas = root.querySelector("#loading-canvas");
  const mascotBox = root.querySelector("#loading-mascots");
  const percentText = root.querySelector("#loading-percent");
  const tipText = root.querySelector("#loading-tip");
  // 진행 상태는 로딩 화면 루트(role=progressbar)에 표시함
  const bar = root;
  const seenKey = "phynics-loading-seen";

  // 로딩 화면 설정값. 시간·간격은 이곳에서만 바꿈
  // 자동 로딩이 최소한 이 시간 동안은 보이게 함. 마스코트가 달리는 모습을 보여 주기 위한 값임.
  // 처음에는 3.4초였으나 답답하다는 의견으로 2.2초로 줄임. 캠프 준비를 따로 기다리므로 연출을 길게 잡을 필요가 없음
  const minMs = 2200;
  // 게임 모드에서는 캠프 화면이 뜨고 저장 상태를 받을 때까지 100%를 미룸. 그래도 이 시간이 지나면 기다리지 않고 넘어감(캠프가 안 뜨는 경우 대비)
  const campWaitMs = 6000;
  // 100%가 된 뒤 이 시간이 지나야 터치를 받음. 로딩 직전 누른 손가락이 바로 시작시키는 것을 막음
  const startGuardMs = 500;
  // 시작 터치 후 로딩이 사라진 뒤에도 입력을 막는 시간(ms). 같은 터치의 클릭이나 곧바로 이어지는 탭이 홈에 닿지 않게 함
  const startInputGuardMs = 700;
  // TIP 문구가 바뀌는 간격. 처음 2.3초가 짧다는 피드백으로 사용자가 3초로 정함
  const tipIntervalMs = 3000;
  // 진행선 양 끝 여백과 마스코트 사이 간격(px)
  const margin = 26;
  const gap = 58;
  // 100%가 된 뒤 흔들림을 줄이며 자기 자리로 달려 들어가는 시간(초). 이 시간이 끝나면 멈춰 서서 터치할 때까지 계속 점프함
  // 바로 0으로 바꾸면 자리로 순간이동하듯 끊겨 보임
  const arriveSec = 0.7;
  // 좌우 흔들림 폭(간격 대비 비율). 인접한 두 명이 반대로 흔들려도 서로 앞뒤가 바뀌지 않도록 0.5 미만으로 둠
  const wobbleRatio = 0.4;
  // 기존 점프의 최고 높이(px), 사인 위상 속도(rad/s), 주자별 시작 간격(초)
  const hopHeight = 26;
  // 점프 속도를 7→4.5로 낮춰 천천히 뜀(한 번 약 0.7초). 7이면 착지하자마자 바로 다시 뛰어 정신없어 보였음
  const hopRate = 4.5;
  // 착지한 뒤 다음 점프 전까지 쉬는 시간(초)
  // 쉬는 동안 숨 쉬는 동작을 보여 주려고 0.35→0.8초로 늘림
  const hopRestSec = 0.8;
  const hopDelaySec = 0.08;
  // 로딩을 시작할 때마다 기준값에서 조금씩만 흔드는 랜덤 범위. 크게 흔들면 두 명이 계속 나란히 달려 가려지므로 작게 둠
  const runJitter = {
    speedSpread: 0.06,  // 기준 속도의 ±6%
    phaseSpread: 0.7,   // 흔들림 시작 위치 ±0.7rad(약 ±40도)
  };

  // 로딩 팁: 로봇·물리 상식과 이 게임의 실제 동작 안내를 섞음. 말투는 "~한다."로 통일함
  // 확률·가격 같은 수치는 아직 확정이 아니므로 넣지 않음
  // kind: fact=로봇·물리 상식(노랑), game=이 게임 안내(파랑). 라벨은 둘 다 TIP이고 색만 달라짐
  // 대상은 고등학생이라 개념 이름과 식의 의미를 정확히 씀
  const facts = [
    "용수철이 늘어난 길이에 비례해 복원력도 커진다. 이것이 훅의 법칙이다.",
    "급정거하면 몸이 앞으로 쏠리는 것은 관성 때문이다.",
    "전압이 같을 때 저항이 클수록 전류는 작아진다.",
    "직렬 연결에서는 저항이 더해지고 전류는 어디서나 같다.",
    "병렬 연결에서는 각 가지에 걸리는 전압이 같다.",
    "같은 힘이라면 질량이 작을수록 가속도가 크다.",
    "최대 정지 마찰력은 보통 운동 마찰력보다 크다.",
    "모터는 자기장 속에서 전류가 받는 힘으로 돈다.",
    "진폭이 작을 때 진자의 주기는 길이가 길수록 길고 질량과는 무관하다.",
    "무게중심이 낮고 바닥 면이 넓을수록 로봇은 안정적이다.",
    "바퀴가 한 바퀴 돌 때 가는 거리는 지름 × 원주율이다.",
    "알짜힘이 0이면 물체는 정지하거나 등속 직선 운동을 한다.",
    "작은 기어가 큰 기어를 돌리면 회전 속도는 줄고 토크는 커진다.",
    "배터리를 직렬로 이으면 전압이 더해진다.",
    "센서는 주변 정보를 전기 신호로 바꾸는 장치다.",
    "맞물린 기어는 서로 반대 방향으로 돈다.",
    "공기 저항은 속력이 빠를수록 커진다.",
    "자석은 같은 극끼리 밀어내고 다른 극끼리 끌어당긴다.",
    "소리의 높낮이는 진동수가, 크기는 진폭이 정한다.",
    "빛이 반사될 때 입사각과 반사각은 같다.",
    "던진 물체는 수평으로 등속, 수직으로는 중력 가속도로 움직인다.",
    "전력은 전압과 전류의 곱이다.",
    "외력이 없으면 충돌 전후로 운동량의 합은 변하지 않는다.",
    "소리는 매질을 통해 전달되어 진공에서는 들리지 않는다.",
  ];
  const gameTips = [
    "상자는 실험실에서 용수철, 배터리, 풍선으로 모은다.",
    "용수철과 배터리는 단계가 높을수록 더 좋은 등급이 나온다.",
    "풍선이 터지면 모아 둔 상자를 모두 잃는다. 적당할 때 묶는다.",
    "조립 탭에서는 몸통을 먼저 골라야 나머지 칸이 열린다.",
    "마스코트 보기에서 마스코트를 돌려 보고 동작도 골라 볼 수 있다.",
    "저장소에서 이름을 바꾸거나 다시 불러올 수 있다. 불러오기는 부품을 쓰지 않는다.",
  ];
  // 이스터에그 힌트: 이스터에그가 만들어진 뒤에 채움(없는 것을 가리키는 거짓 팁을 막기 위해 비워 둠)
  const eggTips = [];
  const tips = [
    ...facts.map(text => ({ kind: "fact", text })),
    ...gameTips.map(text => ({ kind: "game", text })),
    ...eggTips.map(text => ({ kind: "egg", text })),
  ];
  // 종류별 노출 가중치. 문구 개수와 무관하게 이 비율로 종류를 먼저 정한 뒤 그 안에서 고름.
  // 문구가 없는 종류는 제외하고 나머지 비율로 다시 계산함. 이스터에그 8%는 사용자와 정한 임시값임.
  const tipWeights = { fact: 60, game: 32, egg: 8 };
  const formulas = [
    ["F = ma", 8, 26, -6], ["V = IR", 72, 24, 5], ["E = hf", 14, 52, 4], ["v = fλ", 70, 46, -4],
    ["F = −kx", 38, 30, 3], ["p = mv", 6, 78, -3], ["T = 2π√(L/g)", 52, 70, 4],
  ];
  // 마스코트별 앞서거니 뒤서거니 하는 위상과 기본 순서
  const mascots = [
    { id: "spani", order: 0, phase: 0.0, speed: 1.00, basePhase: 0.0, baseSpeed: 1.00 },
    { id: "pulse", order: 1, phase: 1.9, speed: 0.93, basePhase: 1.9, baseSpeed: 0.93 },
    { id: "core", order: 2, phase: 3.7, speed: 1.07, basePhase: 3.7, baseSpeed: 1.07 },
    { id: "nutty", order: 3, phase: 5.2, speed: 0.89, basePhase: 5.2, baseSpeed: 0.89 },
  ];
  const query = new URLSearchParams(location.search);
  const renderer = query.has("sprite") ? null : window.PhynicsLoading3D?.(root, mascots, {
    arriveSec, hopHeight, hopRate, hopRestSec, hopDelaySec, forceGl: query.has("gl"),
  });

  /** [min, max] 범위의 무작위 수 */
  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  /** 로딩 시작 때 기준값에서 조금씩 흔들어 매번 추월 타이밍이 달라지게 함. 동작 줄이기 설정은 기준값 그대로 */
  function rollMascots() {
    // 달리는 순서를 무작위로 섞음. 이후 끝까지 이 순서를 유지함. 동작 줄이기 설정은 기본 순서 그대로
    const orders = mascots.map((_, index) => index);
    if (!reducedMotion) {
      for (let i = orders.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [orders[i], orders[j]] = [orders[j], orders[i]];
      }
    }
    mascots.forEach((mascot, index) => { mascot.order = orders[index]; });
    for (const mascot of mascots) {
      mascot.phase = reducedMotion ? mascot.basePhase : mascot.basePhase + randomBetween(-runJitter.phaseSpread, runJitter.phaseSpread);
      mascot.speed = reducedMotion ? mascot.baseSpeed : mascot.baseSpeed * (1 + randomBetween(-runJitter.speedSpread, runJitter.speedSpread));
    }
  }

  let frameId = 0;
  let startTime = 0;
  let loaded = false;
  let realProgress = 0;
  let shown = 0;
  let finishedAt = 0;
  // 100%가 된 뒤 사용자가 터치하길 기다리는 중인지와 터치를 받기 시작하는 시각
  let waitingTouch = false;
  let touchReadyAt = 0;
  let tipIndex = 0;
  let tipTimer = 0;
  let tipFadeTimer = 0;
  let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dom = new Map();

  /** 배경 공식과 마스코트 요소를 한 번만 만듦 */
  function build() {
    const layer = root.querySelector("#loading-formulas");
    for (const [text, left, top, tilt] of formulas) {
      const span = document.createElement("span");
      span.textContent = text;
      span.style.cssText = `left:${left}%;top:${top}%;font-size:${1.1 + (left % 5) * 0.12}rem;--tilt:${tilt}deg;animation-delay:${-(left % 7)}s`;
      layer.append(span);
    }
    for (const mascot of mascots) {
      const element = document.createElement("div");
      element.className = "ld-mascot";
      element.dataset.id = mascot.id;
      element.append(document.createElement("i"), document.createElement("b"));
      mascotBox.append(element);
      dom.set(mascot.id, element);
    }
  }

  /** 진행선 캔버스를 화면 크기에 맞춤. 반환값은 CSS 픽셀 크기 */
  function fitCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    return { width, height, ratio };
  }

  /** 진행선을 그림: 안 채운 구간은 점선, 채운 구간은 출렁이는 파동, 끝에는 전자가 도는 빛 */
  function drawTrack(time, progress, settle, { width, height, ratio }) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const y = height - 24;
    const startX = margin;
    const endX = width - margin;
    const headX = leaderX(progress, width);

    // 눈금: 0, 25, 50, 75, 100%
    ctx.strokeStyle = "rgba(201, 224, 201, .35)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      const x = startX + ((endX - startX) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, y + 8);
      ctx.lineTo(x, y + 16);
      ctx.stroke();
    }
    // 도착하면 곧게 가라앉음
    const calm = 1 - settle;
    const length = Math.max(1, headX - startX);
    // 파동 높이: 시작에서 머리까지 진폭이 2→11px로 커지고, 머리 뒤 점선 구간은 11px을 유지해 머리에서 끊기지 않고 이어짐
    const waveAt = x => {
      const along = Math.min(1, (x - startX) / length);
      return Math.sin((x - startX) * 0.085 - time * 7.5) * (2 + 9 * along) * calm;
    };

    // 안 채운 구간: 채운 구간과 같은 파동을 따라가는 점선
    ctx.setLineDash([6, 7]);
    ctx.strokeStyle = "rgba(201, 224, 201, .4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(headX, y + waveAt(headX));
    for (let x = headX + 3; x < endX; x += 3) ctx.lineTo(x, y + waveAt(x));
    ctx.lineTo(endX, y + waveAt(endX));
    ctx.stroke();
    ctx.setLineDash([]);

    // 채운 구간: 머리 쪽으로 갈수록 진폭이 커지는 사인파
    ctx.shadowColor = "#5ee6ff";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "#5ee6ff";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let x = startX; x <= headX; x += 3) {
      const wave = waveAt(x);
      if (x === startX) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 머리: 핵과 그 둘레를 도는 전자 3개
    const headY = y + waveAt(headX);
    const glow = ctx.createRadialGradient(headX, headY, 0, headX, headY, 22);
    glow.addColorStop(0, "rgba(94, 230, 255, .75)");
    glow.addColorStop(1, "rgba(94, 230, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(headX, headY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff5db";
    ctx.beginPath();
    ctx.arc(headX, headY, 5, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const angle = time * (4 + i) + (i * Math.PI * 2) / 3;
      const rx = 15 + i * 2;
      const ry = 6 + i * 2;
      const tilt = (i * Math.PI) / 3;
      const px = Math.cos(angle) * rx;
      const py = Math.sin(angle) * ry;
      ctx.fillStyle = "#ffc857";
      ctx.beginPath();
      ctx.arc(headX + px * Math.cos(tilt) - py * Math.sin(tilt), headY + px * Math.sin(tilt) + py * Math.cos(tilt), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** 맨 앞 마스코트의 x 위치. 시작점에서는 4명이 줄지어 서고, 끝점에서 100%가 됨 */
  function leaderX(progress, width) {
    const start = margin + gap * 3;
    const end = width - margin - 6;
    return start + (end - start) * progress;
  }

  /**
   * 가중치로 종류를 먼저 고르고, 그 종류 안에서 무작위로 팁 번호를 고름
   * @param {number} previous 직전 팁 번호. 다른 문구가 있으면 같은 문구를 피함
   * @returns {number} tips 배열의 번호
   */
  function pickTipIndex(previous) {
    const kinds = Object.keys(tipWeights).filter(kind => tips.some(tip => tip.kind === kind));
    const total = kinds.reduce((sum, kind) => sum + tipWeights[kind], 0);
    let roll = Math.random() * total;
    const kind = kinds.find(name => (roll -= tipWeights[name]) < 0) || kinds[0];
    const pool = tips.map((tip, index) => (tip.kind === kind ? index : -1)).filter(index => index >= 0 && index !== previous);
    const choices = pool.length ? pool : tips.map((tip, index) => index);
    return choices[Math.floor(Math.random() * choices.length)];
  }

  /** 현재 팁의 글과 종류(상식/게임)를 표시함. 종류는 라벨 색을 정함 */
  function showTip() {
    tipText.textContent = tips[tipIndex].text;
    tipText.dataset.kind = tips[tipIndex].kind;
  }

  /** 문구를 부드럽게 바꿈 */
  function nextTip() {
    tipText.classList.add("ld-fade");
    tipFadeTimer = window.setTimeout(() => {
      // 매번 무작위로 고르되 직전과 같은 문구는 피함
      tipIndex = pickTipIndex(tipIndex);
      showTip();
      tipText.classList.remove("ld-fade");
    }, 280);
  }

  /** 3D와 스프라이트에 공통 위치를 적용함. 스프라이트 위치는 즉시 폴백할 수 있도록 함께 갱신함 */
  function placeMascots(time, progress, dimensions, done) {
    const { width } = dimensions;
    const head = leaderX(progress, width);
    // 도착 뒤 0→1로 부드럽게 올라가는 값(smoothstep). 흔들림을 이만큼 줄여 자리로 걸어 들어가게 함
    const t = done ? Math.min(1, Math.max(0, (time - finishedAt) / arriveSec)) : 0;
    const arrive = t * t * (3 - 2 * t);
    const afterArrival = done ? time - finishedAt : -1;
    const hopTime = afterArrival - arriveSec;
    const positions = [];
    for (const mascot of mascots) {
      // 기본 간격에 사인파 흔들림을 더해 서로 추월하는 느낌을 냄
      const wobble = reducedMotion ? 0 : Math.sin(time * 1.3 * mascot.speed + mascot.phase) * gap * wobbleRatio * (1 - arrive);
      // head는 진행선 끝이므로 맨 앞 마스코트가 그 앞에 걸치도록 몸 너비의 절반쯤 뒤로 당김.
      // 오른쪽 끝에서 잘리거나 서로 포개지지 않게 화면 안쪽으로 제한함.
      let x = head - 46 - mascot.order * gap + wobble;
      x = Math.max(margin - 10, Math.min(width - margin - 74, x));
      const bob = reducedMotion ? 0 : Math.abs(Math.sin(time * 9.4 * mascot.speed + mascot.phase)) * 7 * (1 - arrive);
      // 자리에 도착한 뒤에만 점프하고, 한 명씩 조금씩 늦게 시작해 동시에 튀지 않게 함. 0에서 시작해 끊기지 않음
      const hopLength = Math.PI / hopRate;
      const hopPhase = Math.max(0, hopTime - mascot.order * hopDelaySec) % (hopLength + hopRestSec);
      const hop = hopTime > 0 && hopPhase < hopLength ? Math.sin(hopPhase * hopRate) * hopHeight : 0;
      const element = dom.get(mascot.id);
      // 점프는 바닥에서 눌렸다가(가로로 넓게) 올라가며 늘어나고(세로로 길게) 다시 눌리며 착지함
      // 점프 시작 직후 0.15초에 걸쳐 서서히 적용해 걷기에서 점프로 넘어가는 순간이 끊기지 않게 함
      const height = hop / hopHeight;
      const blend = hopTime > 0 ? Math.min(1, hopTime / 0.15) : 0;
      // 쉬는 구간: 앞뒤 20%는 웅크린 자세로 이어 주고 가운데는 숨 쉬듯 몸이 살짝 커졌다 줄어듦
      const resting = hopTime > 0 && hopPhase >= hopLength;
      const restProgress = resting ? (hopPhase - hopLength) / hopRestSec : 0;
      const crouchWeight = !resting ? 1 : restProgress < 0.2 ? 1 - restProgress / 0.2 : restProgress > 0.8 ? (restProgress - 0.8) / 0.2 : 0;
      // 숨 쉬는 크기 변화 2.5%, 주기는 약 1.7초. 마스코트마다 위상을 달리해 한꺼번에 부풀지 않게 함
      const breath = resting ? Math.sin(time * 3.7 + mascot.phase) * 0.025 : 0;
      const scaleY = 1 + (0.88 + 0.2 * height - 1) * blend * crouchWeight + breath * (1 - crouchWeight);
      const scaleX = 1 + (1.1 - 0.14 * height - 1) * blend * crouchWeight - breath * 0.5 * (1 - crouchWeight);
      element.style.transform = `translate(${x}px, ${-(hopTime > 0 ? hop : bob)}px) scale(${scaleX}, ${scaleY})`;
      // 앞 순서(order가 작음)가 항상 위에 보이게 함. 위치로 정하면 추월할 때 앞뒤가 뒤집혀 보임
      element.style.zIndex = String(mascots.length - mascot.order);
      if (renderer) positions.push({ id: mascot.id, order: mascot.order, speed: mascot.speed, x, bob, spriteHop: hop });
    }
    return renderer?.render(positions, time, afterArrival, dimensions, reducedMotion);
  }

  /** 한 프레임 진행. 시간·실제 진행률로 표시 진행률을 정하고 그림 */
  function tick(now) {
    const frameStart = performance.now();
    frameId = window.requestAnimationFrame(tick);
    const time = (now - startTime) / 1000;
    const elapsed = now - startTime;
    // 시간 진행과 실제 진행 중 느린 쪽을 따름. 실제 진행이 끝나기 전에는 92%에서 기다림.
    const timeProgress = Math.min(1, elapsed / minMs);
    const assetProgress = renderer?.progress(realProgress) ?? realProgress;
    // 캠프 준비: 홈 스크립트가 캠프를 열어 둔 게임 모드에서만 기다림. 준비 신호는 home-lab.js가 window.PhynicsCampReady로 알림
    const campOk = !window.PhynicsCampExpected || window.PhynicsCampReady || elapsed > campWaitMs;
    const realTarget = loaded && !renderer?.pending && campOk ? 1 : Math.min(0.92, assetProgress);
    const target = Math.min(realTarget, timeProgress);
    shown += (target - shown) * 0.12;
    if (target >= 1 && shown > 0.998) shown = 1;
    const done = shown >= 1;
    if (done && !finishedAt) {
      finishedAt = time;
      showStartPrompt();
    }
    // 기존 스프라이트는 입장 중간부터 멈춰 선 그림으로 전환함
    if (done && time - finishedAt >= arriveSec * 0.5) root.classList.add("ld-done");
    const settle = done ? Math.min(1, (time - finishedAt) * 2) : 0;
    const dimensions = fitCanvas();
    drawTrack(time, shown, settle, dimensions);
    const rendered = placeMascots(time, shown, dimensions, done);
    const percent = done ? 100 : Math.min(99, Math.round(shown * 100));
    percentText.textContent = percent + "%";
    if (bar.getAttribute("aria-valuenow") !== String(percent) && percent % 5 === 0) bar.setAttribute("aria-valuenow", String(percent));
    if (rendered) renderer.recordFrame(performance.now() - frameStart, now);
  }

  /** 100%가 되면 TIP 대신 "터치해서 시작" 안내를 보여 주고 터치를 기다림 */
  function showStartPrompt() {
    window.clearInterval(tipTimer);
    window.clearTimeout(tipFadeTimer);
    waitingTouch = true;
    touchReadyAt = performance.now() + startGuardMs;
    tipText.classList.remove("ld-fade");
    tipText.classList.add("ld-start");
    delete tipText.dataset.kind;
    tipText.textContent = "화면을 터치해서 시작";
    root.tabIndex = 0;
    root.focus({ preventScroll: true });
  }

  /** 시작 대기 중일 때 터치·클릭·Enter·Space를 받으면 로딩 화면을 닫음 */
  function tryStart(event) {
    if (!waitingTouch || performance.now() < touchReadyAt) return;
    if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    waitingTouch = false;
    close();
  }

  /**
   * 시작 터치가 아래 화면에 전달되지 않도록 화면 전체를 투명하게 덮어 입력을 잠깐 막음(무적 시간)
   * 터치로 로딩이 사라진 직후 같은 손가락의 클릭·다음 탭이 홈의 건물이나 버튼에 닿아 의도치 않게 눌리던 문제 방지
   * 닫히는 연출(520ms)이 끝난 뒤 startInputGuardMs만큼 더 막음
   */
  function guardInput() {
    const shield = document.createElement("div");
    shield.setAttribute("aria-hidden", "true");
    shield.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:transparent;touch-action:none";
    for (const type of ["pointerdown", "pointerup", "click", "touchstart", "touchend", "mousedown", "mouseup"]) {
      shield.addEventListener(type, event => { event.preventDefault(); event.stopPropagation(); });
    }
    document.body.append(shield);
    window.setTimeout(() => shield.remove(), 520 + startInputGuardMs);
  }

  /** 로딩 화면을 닫고 반복을 멈춤 */
  function close() {
    guardInput();
    root.classList.add("ld-out");
    window.setTimeout(() => {
      root.hidden = true;
      root.classList.remove("ld-out", "ld-done");
      tipText.classList.remove("ld-start");
      root.removeAttribute("tabindex");
      window.cancelAnimationFrame(frameId);
      window.clearInterval(tipTimer);
      window.clearTimeout(tipFadeTimer);
      frameId = 0;
      try { sessionStorage.setItem(seenKey, "1"); } catch (error) { /* 저장 불가 환경은 무시 */ }
    }, 520);
  }

  /** 로딩 화면을 처음부터 보여 줌. 메뉴에서 다시 열 때는 스크립트가 준비된 상태로 시작함 */
  function play(simulate) {
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    loaded = simulate || document.readyState === "complete";
    realProgress = loaded ? 1 : realProgress;
    shown = 0;
    finishedAt = 0;
    waitingTouch = false;
    rollMascots();
    tipText.classList.remove("ld-start", "ld-fade");
    tipIndex = pickTipIndex(-1);
    showTip();
    root.classList.remove("ld-out", "ld-done");
    root.hidden = false;
    startTime = performance.now();
    renderer?.resetTiming();
    renderer?.prepare();
    window.cancelAnimationFrame(frameId);
    window.clearInterval(tipTimer);
    window.clearTimeout(tipFadeTimer);
    tipTimer = window.setInterval(nextTip, tipIntervalMs);
    frameId = window.requestAnimationFrame(tick);
  }

  /** index.html의 스크립트가 불러와지는 만큼 실제 진행률을 올림 */
  function watchScripts() {
    // 로딩용 두 스크립트는 이 시점에 이미 실행됨. 이후 load를 받을 defer 스크립트만 셈.
    const files = [...document.querySelectorAll("script[src][defer]")];
    let count = 0;
    const step = () => {
      count += 1;
      realProgress = Math.min(1, count / Math.max(1, files.length));
    };
    for (const script of files) {
      script.addEventListener("load", step);
      script.addEventListener("error", step);
    }
    window.addEventListener("load", () => {
      loaded = true;
      realProgress = 1;
    });
  }

  root.addEventListener("pointerdown", tryStart);
  root.addEventListener("keydown", tryStart);
  build();
  watchScripts();
  const forced = query.has("loading") || query.has("sprite") || query.has("gl");
  let seen = false;
  try { seen = sessionStorage.getItem(seenKey) === "1"; } catch (error) { /* 무시 */ }
  // 게임 모드(기본 주소)는 새로고침해도 매번 보여 줌. 테스트 메뉴(?menu)만 탭당 한 번.
  if (seen && !forced && query.has("menu")) {
    root.hidden = true;
  } else {
    play(false);
  }
  // 이 스크립트는 body 맨 위에서 실행돼 버튼이 아직 없으므로 문서 전체에서 클릭을 받음
  document.addEventListener("click", event => {
    if (event.target.closest("[data-loading-open]")) play(true);
  });
})();
