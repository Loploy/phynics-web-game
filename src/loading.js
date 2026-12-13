/**
 * 로딩 화면
 *
 * 마스코트 4명이 파동 모양 진행선을 따라 달리며 서로 앞서거니 뒤서거니 함.
 * 진행률은 index.html의 스크립트 파일이 불러와진 비율과 시간 진행 중 느린 쪽을 따름.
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
  const minMs = 3400;
  // 100%가 된 뒤 이 시간이 지나야 터치를 받음. 로딩 직전 누른 손가락이 바로 시작시키는 것을 막음
  const startGuardMs = 500;
  // TIP 문구가 바뀌는 간격. 처음 2.3초가 짧다는 피드백으로 사용자가 3초로 정함
  const tipIntervalMs = 3000;
  // 진행선 양 끝 여백과 마스코트 사이 간격(px)
  const margin = 26;
  const gap = 58;
  // 마스코트 달리기 랜덤 설정(로딩을 시작할 때마다 새로 뽑음)
  const runRandom = {
    speedSpread: 0.15,       // 기준 속도에서 ±15%
    minGapPx: 54,            // 서로 이 거리보다 가까워지지 않게 밀어냄(마스코트 폭 84px의 약 65%). 위치 간격 58보다 작아야 도착 때 줄이 흐트러지지 않음
    burstEverySec: [1.6, 3.2], // 한 명이 잠깐 치고 나가는 간격 범위(초)
    burstPx: 40,             // 치고 나가는 거리
    burstSec: 0.9,           // 치고 나가는 데 걸리는 시간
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
    "만든 로봇은 미니게임 탭에서 파견을 보낼 수 있다.",
    "마스코트 보기에서 마스코트를 돌려 보고 동작도 골라 볼 수 있다.",
    "내 로봇에서 이름을 바꾸거나 다시 불러올 수 있다. 불러오기는 부품을 쓰지 않는다.",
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
    { id: "spani", order: 0, phase: 0.0, speed: 1.00, baseSpeed: 1.00 },
    { id: "pulse", order: 1, phase: 1.9, speed: 0.93, baseSpeed: 0.93 },
    { id: "core", order: 2, phase: 3.7, speed: 1.07, baseSpeed: 1.07 },
    { id: "nutty", order: 3, phase: 5.2, speed: 0.89, baseSpeed: 0.89 },
  ];
  // 현재 진행 중인 치고 나가기(없으면 null)와 다음 치고 나가기 시각
  let burst = null;
  let nextBurstAt = 0;

  /** [min, max] 범위의 무작위 수 */
  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  /** 로딩 시작 때 순서·위상·속도를 새로 뽑음. 동작 줄이기 설정에서는 기준값 그대로 둠 */
  function rollMascots() {
    burst = null;
    nextBurstAt = randomBetween(...runRandom.burstEverySec);
    const slots = [0, 1, 2, 3];
    if (!reducedMotion) {
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [slots[i], slots[j]] = [slots[j], slots[i]];
      }
    }
    mascots.forEach((mascot, index) => {
      mascot.order = slots[index];
      mascot.phase = reducedMotion ? mascot.phase : Math.random() * Math.PI * 2;
      mascot.speed = reducedMotion ? mascot.baseSpeed : mascot.baseSpeed * (1 + randomBetween(-runRandom.speedSpread, runRandom.speedSpread));
    });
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
  let simulated = false;
  let tipIndex = 0;
  let tipTimer = 0;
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
      element.append(document.createElement("i"));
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
  function drawTrack(time, progress, settle) {
    const { width, height, ratio } = fitCanvas();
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
    // 안 채운 구간
    ctx.setLineDash([6, 7]);
    ctx.strokeStyle = "rgba(201, 224, 201, .4)";
    ctx.beginPath();
    ctx.moveTo(headX, y);
    ctx.lineTo(endX, y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 채운 구간: 머리 쪽으로 갈수록 진폭이 커지는 사인파. 도착하면 곧게 가라앉음.
    const calm = 1 - settle;
    ctx.shadowColor = "#5ee6ff";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "#5ee6ff";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    const length = Math.max(1, headX - startX);
    for (let x = startX; x <= headX; x += 3) {
      const along = (x - startX) / length;
      const amplitude = (2 + 9 * along) * calm;
      const wave = Math.sin((x - startX) * 0.085 - time * 7.5) * amplitude;
      if (x === startX) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 머리: 핵과 그 둘레를 도는 전자 3개
    const headY = y + Math.sin((headX - startX) * 0.085 - time * 7.5) * (11 * calm);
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
    window.setTimeout(() => {
      // 매번 무작위로 고르되 직전과 같은 문구는 피함
      tipIndex = pickTipIndex(tipIndex);
      showTip();
      tipText.classList.remove("ld-fade");
    }, 280);
  }

  /** 마스코트와 말풍선 위치를 갱신함 */
  function placeMascots(time, progress, width, done) {
    const head = leaderX(progress, width);
    // 가끔 무작위 한 명이 잠깐 앞으로 치고 나감
    if (!reducedMotion && !done && time >= nextBurstAt) {
      burst = { id: mascots[Math.floor(Math.random() * mascots.length)].id, start: time };
      nextBurstAt = time + randomBetween(...runRandom.burstEverySec);
    }
    if (burst && (done || time - burst.start > runRandom.burstSec)) burst = null;
    const spots = mascots.map(mascot => {
      // 기본 간격에 사인파 흔들림을 더해 서로 추월하는 느낌을 냄
      const wobble = reducedMotion || done ? 0 : Math.sin(time * 1.3 * mascot.speed + mascot.phase) * gap * 0.55;
      const rush = burst && burst.id === mascot.id ? Math.sin(Math.PI * (time - burst.start) / runRandom.burstSec) * runRandom.burstPx : 0;
      // head는 진행선 끝이므로 맨 앞 마스코트가 그 앞에 걸치도록 몸 너비의 절반쯤 뒤로 당김.
      // 시작 때는 줄 뒤쪽이 화면 왼쪽 밖에서 들어오도록 왼쪽 한계를 넉넉히 둠. 오른쪽은 잘리지 않게 제한함.
      const x = Math.max(-40, Math.min(width - margin - 74, head - 46 - mascot.order * gap + wobble + rush));
      return { mascot, x };
    });
    // 앞에서부터 보며 너무 가까우면 뒤쪽을 밀어냄. 추월은 되지만 완전히 포개지지는 않음
    spots.sort((a, b) => b.x - a.x);
    for (let i = 1; i < spots.length; i++) {
      spots[i].x = Math.min(spots[i].x, spots[i - 1].x - runRandom.minGapPx);
    }
    for (const { mascot, x } of spots) {
      const bob = reducedMotion ? 0 : Math.abs(Math.sin(time * 9.4 * mascot.speed + mascot.phase)) * 7;
      const hop = done ? Math.abs(Math.sin((time - finishedAt) * 7 + mascot.phase)) * 26 : 0;
      const element = dom.get(mascot.id);
      element.style.transform = `translate(${x}px, ${-(done ? hop : bob)}px)`;
      // 앞에 있는 마스코트가 위에 보이게 함
      element.style.zIndex = String(Math.round(x) + 100);
    }
  }

  /** 한 프레임 진행. 시간·실제 진행률로 표시 진행률을 정하고 그림 */
  function tick(now) {
    frameId = window.requestAnimationFrame(tick);
    const time = (now - startTime) / 1000;
    const elapsed = now - startTime;
    // 시간 진행과 실제 진행 중 느린 쪽을 따름. 실제 진행이 끝나기 전에는 92%에서 기다림.
    const timeProgress = Math.min(1, elapsed / minMs);
    const realTarget = loaded ? 1 : Math.min(0.92, realProgress);
    const target = Math.min(realTarget, timeProgress);
    shown += (target - shown) * 0.12;
    if (target >= 1 && shown > 0.998) shown = 1;
    const done = shown >= 1;
    if (done && !finishedAt) {
      finishedAt = time;
      root.classList.add("ld-done");
      showStartPrompt();
    }
    const settle = done ? Math.min(1, (time - finishedAt) * 2) : 0;
    const { width } = fitCanvas();
    drawTrack(time, shown, settle);
    placeMascots(time, shown, width, done);
    const percent = Math.round(shown * 100);
    percentText.textContent = percent + "%";
    if (bar.getAttribute("aria-valuenow") !== String(percent) && percent % 5 === 0) bar.setAttribute("aria-valuenow", String(percent));
  }

  /** 100%가 되면 TIP 대신 "터치해서 시작" 안내를 보여 주고 터치를 기다림 */
  function showStartPrompt() {
    window.clearInterval(tipTimer);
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

  /** 로딩 화면을 닫고 반복을 멈춤 */
  function close() {
    root.classList.add("ld-out");
    window.setTimeout(() => {
      root.hidden = true;
      root.classList.remove("ld-out", "ld-done");
      tipText.classList.remove("ld-start");
      root.removeAttribute("tabindex");
      window.cancelAnimationFrame(frameId);
      window.clearInterval(tipTimer);
      frameId = 0;
      try { sessionStorage.setItem(seenKey, "1"); } catch (error) { /* 저장 불가 환경은 무시 */ }
    }, 520);
  }

  /** 로딩 화면을 처음부터 보여 줌. simulate가 true면 실제 파일 진행과 무관하게 시간으로만 진행함 */
  function play(simulate) {
    simulated = simulate;
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    loaded = simulate || document.readyState === "complete";
    realProgress = loaded ? 1 : realProgress;
    shown = 0;
    finishedAt = 0;
    waitingTouch = false;
    rollMascots();
    tipText.classList.remove("ld-start");
    tipIndex = pickTipIndex(-1);
    showTip();
    root.classList.remove("ld-out", "ld-done");
    root.hidden = false;
    startTime = performance.now();
    window.cancelAnimationFrame(frameId);
    window.clearInterval(tipTimer);
    tipTimer = window.setInterval(nextTip, tipIntervalMs);
    frameId = window.requestAnimationFrame(tick);
  }

  /** index.html의 스크립트가 불러와지는 만큼 실제 진행률을 올림 */
  function watchScripts() {
    const files = [...document.querySelectorAll("script[src]")].filter(script => script.src !== document.currentScript?.src);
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
  const forced = new URLSearchParams(location.search).has("loading");
  let seen = false;
  try { seen = sessionStorage.getItem(seenKey) === "1"; } catch (error) { /* 무시 */ }
  if (seen && !forced) {
    root.hidden = true;
  } else {
    play(false);
  }
  // 이 스크립트는 body 맨 위에서 실행돼 버튼이 아직 없으므로 문서 전체에서 클릭을 받음
  document.addEventListener("click", event => {
    if (event.target.closest("[data-loading-open]")) play(true);
  });
})();
