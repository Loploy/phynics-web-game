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
  const bubble = root.querySelector("#loading-bubble");
  const percentText = root.querySelector("#loading-percent");
  const tipText = root.querySelector("#loading-tip");
  // 진행 상태는 로딩 화면 루트(role=progressbar)에 표시함
  const bar = root;
  const replayButton = document.querySelector("#loading-open");
  const seenKey = "phynics-loading-seen";

  // 자동 로딩이 최소한 이 시간 동안은 보이게 함. 마스코트가 달리는 모습을 보여 주기 위한 값임.
  const minMs = 3400;
  // 도착한 뒤 사라지기까지 마스코트가 뛰며 기뻐하는 시간
  const celebrateMs = 1100;
  // 진행선 양 끝 여백과 마스코트 사이 간격(px)
  const margin = 26;
  const gap = 58;

  const tips = [
    "용수철은 늘수록 더 세게 튐", "급정거하면 몸은 앞으로", "회로가 끊기면 전류도 멈춰",
    "소리는 공기 타고 가는 파동", "중력 특기, 아래로 당기기", "보통 나사는 오른쪽으로 조여",
    "긴 진자는 천천히 왔다 갔다", "같은 힘이면 가벼운 게 빨리 가속", "전압 같고 저항 작으면 전류 큼",
    "마찰이 크면 잘 안 미끄러져", "모터는 전기로 빙글 돌아", "빛은 물속에서 공기보다 느려",
  ];
  const formulas = [
    ["F = ma", 8, 26, -6], ["V = IR", 72, 24, 5], ["E = hf", 14, 52, 4], ["v = fλ", 70, 46, -4],
    ["F = −kx", 38, 30, 3], ["p = mv", 6, 78, -3], ["T = 2π√(L/g)", 52, 70, 4],
  ];
  // 진행 구간별 말풍선: 구간 끝(비율), 말하는 마스코트, 대사
  const lines = [
    [0.25, "core", "궤도에 올라타. 출발."],
    [0.5, "pulse", "신호가 달리는 중이야!"],
    [0.75, "spani", "이 속도론 내가 이겨!"],
    [0.995, "nutty", "마지막 나사만 조이면 돼"],
    [2, "core", "도착. 이제 조립하자."],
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

  /** 진행 구간에 맞는 말풍선 줄을 고름 */
  function lineFor(progress) {
    return lines.find(line => progress < line[0]) || lines.at(-1);
  }

  /** 문구를 부드럽게 바꿈 */
  function nextTip() {
    tipText.classList.add("ld-fade");
    window.setTimeout(() => {
      tipIndex = (tipIndex + 1) % tips.length;
      tipText.textContent = tips[tipIndex];
      tipText.classList.remove("ld-fade");
    }, 280);
  }

  /** 마스코트와 말풍선 위치를 갱신함 */
  function placeMascots(time, progress, width, done) {
    const head = leaderX(progress, width);
    const line = lineFor(done ? 2 : progress);
    const spots = [];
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
      spots.push([mascot.id, x]);
    }
    const speaker = spots.find(spot => spot[0] === line[1]);
    bubble.textContent = line[2];
    const bubbleWidth = bubble.offsetWidth || 150;
    const left = Math.max(8, Math.min(width - bubbleWidth - 8, speaker[1] - 10));
    bubble.style.transform = `translateX(${left}px)`;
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
      if (simulated && replayButton) replayButton.focus();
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
    tipText.textContent = tips[tipIndex];
    root.classList.remove("ld-out", "ld-done");
    root.hidden = false;
    startTime = performance.now();
    window.cancelAnimationFrame(frameId);
    window.clearInterval(tipTimer);
    tipTimer = window.setInterval(nextTip, 2300);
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
  if (replayButton) replayButton.addEventListener("click", () => play(true));
})();
