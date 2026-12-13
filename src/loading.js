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
  // 도착한 뒤 사라지기까지 마스코트가 뛰며 기뻐하는 시간
  const celebrateMs = 1100;
  // TIP 문구가 바뀌는 간격. 처음 2.3초가 짧다는 피드백으로 0.4배 늘린 값(2300×1.4)
  const tipIntervalMs = 3220;
  // 진행선 양 끝 여백과 마스코트 사이 간격(px)
  const margin = 26;
  const gap = 58;

  // 로딩 팁: 로봇·물리 상식과 이 게임의 실제 동작 안내를 섞음. 말투는 "~한다."로 통일함
  // 확률·가격 같은 수치는 아직 확정이 아니므로 넣지 않음
  // kind: fact=로봇·물리 상식, game=이 게임 안내. 라벨은 둘 다 TIP이고 색만 달라짐
  const facts = [
    "용수철은 많이 늘릴수록 더 세게 튀어 오른다.",
    "급정거하면 몸은 계속 앞으로 가려 한다. 이것이 관성이다.",
    "회로가 끊기면 전류도 함께 멈춘다.",
    "소리는 공기를 타고 가는 파동이다.",
    "같은 힘이라면 가벼운 물체가 더 빨리 가속한다.",
    "마찰이 크면 물체는 잘 미끄러지지 않는다.",
    "모터는 전기가 만드는 자석의 힘으로 돈다.",
    "긴 진자일수록 천천히 왔다 갔다 한다.",
    "전압이 같다면 저항이 작을수록 전류는 커진다.",
    "무게중심이 낮은 로봇은 잘 넘어지지 않는다.",
    "바퀴가 크면 한 바퀴에 더 멀리 간다.",
    "물체는 힘을 받지 않으면 하던 운동을 계속한다.",
    "무거운 물체를 움직이려면 더 큰 힘이 필요하다.",
    "배터리를 직렬로 이으면 전압이 더해진다.",
    "센서는 로봇의 눈과 귀 역할을 한다.",
    "기어가 맞물리면 서로 반대 방향으로 돈다.",
    "작은 기어가 큰 기어를 돌리면 힘은 커지고 속도는 느려진다.",
    "공기의 저항은 빨리 움직일수록 커진다.",
    "자석은 같은 극끼리 밀어내고 다른 극끼리 끌어당긴다.",
    "로봇의 관절이 많을수록 더 다양한 동작을 할 수 있다.",
    "물체를 던지면 위로 올라가다가 중력 때문에 다시 떨어진다.",
    "소리가 높을수록 진동수는 커진다.",
    "빛은 거울에 부딪히면 들어온 각도와 같은 각도로 튕겨 나간다.",
    "전기는 저항이 작은 길로 더 많이 흐른다.",
  ];
  const gameTips = [
    "상자는 실험실에서 용수철, 배터리, 풍선으로 모은다.",
    "강화 단계가 높을수록 더 좋은 등급이 나온다.",
    "풍선이 터지면 모아 둔 상자를 모두 잃는다. 적당할 때 묶는다.",
    "조립 탭에서는 몸통을 먼저 골라야 나머지 칸이 열린다.",
    "만든 로봇은 미니게임 탭에서 파견을 보낼 수 있다.",
    "시작 메뉴의 마스코트 보기에서 마스코트를 돌려 볼 수 있다.",
    "만든 로봇은 내 로봇에서 이름을 바꿀 수 있다.",
    "내 로봇의 불러오기는 부품을 소비하지 않는다.",
    "용수철은 단계가 오를수록 더 좋은 등급의 공이 나온다.",
    "마스코트는 동작을 골라 보면서 확대하고 돌려 볼 수 있다.",
  ];
  const tips = [
    ...facts.map(text => ({ kind: "fact", text })),
    ...gameTips.map(text => ({ kind: "game", text })),
  ];
  const formulas = [
    ["F = ma", 8, 26, -6], ["V = IR", 72, 24, 5], ["E = hf", 14, 52, 4], ["v = fλ", 70, 46, -4],
    ["F = −kx", 38, 30, 3], ["p = mv", 6, 78, -3], ["T = 2π√(L/g)", 52, 70, 4],
  ];
  // 마스코트별 앞서거니 뒤서거니 하는 위상과 기본 순서
  const mascots = [
    { id: "spani", order: 0, phase: 0.0, speed: 1.00 },
    { id: "pulse", order: 1, phase: 1.9, speed: 0.93 },
    { id: "core", order: 2, phase: 3.7, speed: 1.07 },
    { id: "nutty", order: 3, phase: 5.2, speed: 0.89 },
  ];

  let frameId = 0;
  let startTime = 0;
  let loaded = false;
  let realProgress = 0;
  let shown = 0;
  let finishedAt = 0;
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
      let next = tipIndex;
      while (next === tipIndex) next = Math.floor(Math.random() * tips.length);
      tipIndex = next;
      showTip();
      tipText.classList.remove("ld-fade");
    }, 280);
  }

  /** 마스코트와 말풍선 위치를 갱신함 */
  function placeMascots(time, progress, width, done) {
    const head = leaderX(progress, width);
    for (const mascot of mascots) {
      // 기본 간격에 사인파 흔들림을 더해 서로 추월하는 느낌을 냄
      const wobble = reducedMotion || done ? 0 : Math.sin(time * 1.3 * mascot.speed + mascot.phase) * gap * 0.55;
      // head는 진행선 끝이므로 맨 앞 마스코트가 그 앞에 걸치도록 몸 너비의 절반쯤 뒤로 당김.
      // 오른쪽 끝에서 잘리거나 서로 포개지지 않게 화면 안쪽으로 제한함.
      let x = head - 46 - mascot.order * gap + wobble;
      x = Math.max(margin - 10, Math.min(width - margin - 74, x));
      const bob = reducedMotion ? 0 : Math.abs(Math.sin(time * 9.4 * mascot.speed + mascot.phase)) * 7;
      const hop = done ? Math.abs(Math.sin((time - finishedAt) * 7 + mascot.phase)) * 26 : 0;
      const element = dom.get(mascot.id);
      element.style.transform = `translate(${x}px, ${-(done ? hop : bob)}px)`;
      // 앞에 있는 마스코트가 위에 보이게 함
      element.style.zIndex = String(Math.round(x));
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
      window.setTimeout(close, celebrateMs);
    }
    const settle = done ? Math.min(1, (time - finishedAt) * 2) : 0;
    const { width } = fitCanvas();
    drawTrack(time, shown, settle);
    placeMascots(time, shown, width, done);
    const percent = Math.round(shown * 100);
    percentText.textContent = percent + "%";
    if (bar.getAttribute("aria-valuenow") !== String(percent) && percent % 5 === 0) bar.setAttribute("aria-valuenow", String(percent));
  }

  /** 로딩 화면을 닫고 반복을 멈춤 */
  function close() {
    root.classList.add("ld-out");
    window.setTimeout(() => {
      root.hidden = true;
      root.classList.remove("ld-out", "ld-done");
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
    tipIndex = Math.floor(Math.random() * tips.length);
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
