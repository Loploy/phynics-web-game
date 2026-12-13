(() => {
  "use strict";

  const screen = document.querySelector("#mascot-blend");
  if (!screen) return;

  const engine = window.PhynicsMascotEngine;
  const menu = document.querySelector("#start");
  const openButton = document.querySelector("#mascot-blend-open");
  const backButton = screen.querySelector("#mascot-blend-back");
  const title = screen.querySelector("#mascot-blend-title");
  const replayButton = screen.querySelector("#mascot-blend-replay");
  const durationInput = screen.querySelector("#mascot-blend-duration");
  const durationValue = screen.querySelector("#mascot-blend-duration-value");
  const phase = screen.querySelector("#mascot-blend-phase");
  const sprite = screen.querySelector("#mascot-blend-sprite");
  const runLayer = sprite.querySelector("i");
  const spriteStatus = screen.querySelector("#mascot-blend-sprite-status");
  const canvas = screen.querySelector("#mascot-blend-canvas");
  const glStatus = screen.querySelector("#mascot-blend-gl-status");
  const sheetSize = screen.querySelector("#mascot-blend-sheet-size");
  const glbSize = screen.querySelector("#mascot-blend-glb-size");
  const loadMs = screen.querySelector("#mascot-blend-load-ms");
  const frameMs = screen.querySelector("#mascot-blend-frame-ms");
  const baked = screen.querySelector("#mascot-blend-baked");
  const bakedStatus = screen.querySelector("#mascot-blend-baked-status");
  const bakedSize = screen.querySelector("#mascot-blend-baked-size");

  const coreGlb = "assets/mascots/core/core.glb";
  const coreSheet = "assets/mascots/sprites/core-run.png";
  const coreIdle = "assets/mascots/sprites/core-idle.png";
  const coreTransition = "assets/mascots/sprites/core-transition.png";
  // 전환 시트 18프레임. 0번은 run 마지막 자세와 같아 1번부터 재생함. 12fps는 달리기와 동일함.
  const transitionFrames = 18;
  const bakedFps = 12;
  const runSec = 2.5;
  // 로딩 화면의 자리 정돈 0.7초와 세 번째 주자(CORE)의 점프 지연 0.16초를 사용함.
  const settleSec = 0.7;
  const fadeSec = settleSec * 0.5;
  const liftOffSec = settleSec + 0.16;
  // 기존 사인파 점프의 첫 반주기에 정점과 착지를 맞춤. 반복 대기 점프는 생략함.
  const hopRate = 7;
  const apexSec = liftOffSec + Math.PI / (2 * hopRate);
  const landSec = liftOffSec + Math.PI / hopRate;
  // GLB cheer의 24fps 키 중 웅크림, 도약 정점, 착지에 해당하는 프레임임.
  const cheerCrouch = 6 / 24;
  const cheerApex = 13 / 24;
  const cheerLand = 25 / 24;
  // 최근 60프레임을 사용하고, 수치 표시는 초당 네 번으로 제한함.
  const frameSamples = new Float64Array(60);
  const metricIntervalMs = 250;

  let readiness;
  let visit = 0;
  let spriteReady = false;
  let bakedReady = false;
  let bakedBytes = 0;
  let scene = null;
  let runAnimation;
  let frameId = 0;
  let lastNow;
  let elapsedMs = 0;
  let blendSec = Number(durationInput.value);
  let sampleCount = 0;
  let sampleIndex = 0;
  let sampleTotal = 0;
  let lastMetricAt = -Infinity;

  /** 응답 전체를 읽어 실제 애셋 바이트 수를 구함 */
  async function loadBytes(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.arrayBuffer();
  }

  /** 첫 프레임 전에 스프라이트 한 장을 디코딩함 */
  function decodeImage(url) {
    const image = new Image();
    image.src = url;
    return image.decode();
  }

  /** A와 B의 다운로드 크기를 같은 단위로 표시함 */
  function formatKb(bytes) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  /** 스프라이트 시트와 정지 그림을 비교 시작 전에 준비함 */
  async function prepareSprite() {
    try {
      const [sheet] = await Promise.all([loadBytes(coreSheet), decodeImage(coreSheet), decodeImage(coreIdle)]);
      spriteReady = true;
      sheetSize.textContent = formatKb(sheet.byteLength);
      return sheet.byteLength;
    } catch (error) {
      spriteStatus.textContent = "CORE 스프라이트를 불러오지 못했어요.";
      spriteStatus.hidden = false;
      return 0;
    }
  }

  /** C의 전환 시트를 준비하고 A의 달리기 시트와 합친 크기를 표시함 */
  async function prepareBaked() {
    try {
      const [sheet] = await Promise.all([loadBytes(coreTransition), decodeImage(coreTransition)]);
      bakedReady = true;
      bakedBytes = sheet.byteLength;
    } catch (error) {
      bakedStatus.textContent = "전환 스프라이트를 불러오지 못했어요.";
      bakedStatus.hidden = false;
    }
  }

  /** C: 도착 순간 전환 시트의 첫 프레임이 달리기 마지막 프레임 뒤에 오도록 달리기 위상을 맞춤 */
  function renderBaked(time) {
    const afterArrival = time - runSec;
    const width = baked.clientWidth;
    let sheet = coreSheet;
    let frame;
    let count = 8;
    if (afterArrival < 0) {
      // 도착 시각에 달리기 프레임이 7번으로 끝나도록 +2 오프셋을 둠(2.5초×12fps=30프레임)
      frame = (Math.floor(time * bakedFps) + 2) % 8;
    } else {
      sheet = coreTransition;
      count = transitionFrames;
      frame = Math.min(transitionFrames - 1, 1 + Math.floor(afterArrival * bakedFps));
    }
    const image = `url("${sheet}")`;
    if (baked.style.backgroundImage !== image) baked.style.backgroundImage = image;
    baked.style.backgroundSize = `${width * count}px 100%`;
    baked.style.backgroundPosition = `${-frame * width}px 0`;
  }

  /** WebGL 실패나 리소스 오류를 B 패널에 표시함 */
  function showGlStatus(message) {
    canvas.hidden = true;
    glStatus.textContent = message;
    glStatus.hidden = false;
    frameMs.textContent = "—";
  }

  /** 비교 전용 캔버스와 모델을 준비하고 GLB를 읽은 바이트 수를 반환함 */
  async function prepareGlb() {
    const start = performance.now();
    let resources;
    try {
      resources = engine.createGl(canvas);
    } catch (error) {
      showGlStatus("이 환경에서는 WebGL을 사용할 수 없어요. A는 재생할 수 있어요.");
      return 0;
    }
    let bytes = 0;
    try {
      const buffer = await loadBytes(coreGlb);
      bytes = buffer.byteLength;
      const model = engine.parseGlb(buffer);
      const run = model.clips.find(clip => clip.name === "run");
      const cheer = model.clips.find(clip => clip.name === "cheer");
      const idle = model.clips.find(clip => clip.name === "idle");
      if (!run || !cheer || !idle) throw new Error("CORE 동작 클립 없음");
      const buffers = engine.buildDrawables(model, resources.gl, []);
      const framing = engine.getCameraFit(model.bounds);
      // 스프라이트와 같은 방향을 바라보게 하고, 점프 머리 위 여백과 두 캐릭터의 표시 크기를 맞춤.
      framing.camera = { yaw: -0.45, pitch: 0.22, zoom: 1.03 };
      framing.centerY += 0.41;
      const firstPose = engine.poseAt(model, run, 0);
      engine.uploadPose(resources.gl, model, buffers, firstPose);
      if (resources.gl.isContextLost()) throw new Error("WebGL 컨텍스트 끊김");
      scene = { resources, model, run, cheer, idle, buffers, framing };
      loadMs.textContent = `${Math.round(performance.now() - start)} ms`;
    } catch (error) {
      showGlStatus("3D CORE를 준비하지 못했어요. A는 재생할 수 있어요.");
    }
    return bytes;
  }

  /** 두 애셋이 준비되면 다운로드 크기 비율을 표시함 */
  async function prepare() {
    const [sheetBytes, glbBytes] = await Promise.all([prepareSprite(), prepareGlb(), prepareBaked()]).then(r => [r[0], r[1]]);
    if (bakedReady) {
      const ratio = sheetBytes ? ` · ${((sheetBytes + bakedBytes) / sheetBytes).toFixed(1)}배` : "";
      bakedSize.textContent = formatKb(sheetBytes + bakedBytes) + ratio;
    }
    if (glbBytes) {
      const ratio = sheetBytes ? ` · ${(glbBytes / sheetBytes).toFixed(1)}배` : "";
      glbSize.textContent = formatKb(glbBytes) + ratio;
    }
  }

  /** 0~1 범위에서 전환의 시작과 끝 속도를 낮춤 */
  function smooth(value) {
    const t = Math.min(1, Math.max(0, value));
    return t * t * (3 - 2 * t);
  }

  /** 관절 이동과 크기에 사용하는 선형 보간 */
  function lerp(a, b, weight) {
    return a + (b - a) * weight;
  }

  /** 두 프레임의 로컬 TRS를 보간함. 회전은 엔진의 최단 경로 slerp를 사용함 */
  function blendPoses(from, to, weight) {
    return from.map((joint, index) => {
      const target = to[index];
      return {
        t: joint.t.map((value, axis) => lerp(value, target.t[axis], weight)),
        q: engine.slerp(joint.q, target.q, weight),
        s: joint.s.map((value, axis) => lerp(value, target.s[axis], weight)),
      };
    });
  }

  /** 도착 후 재생 시간에 맞춰 cheer의 준비, 정점, 착지 키를 샘플링함 */
  function cheerTime(afterArrival) {
    if (afterArrival < liftOffSec) return cheerCrouch * (afterArrival / liftOffSec);
    if (afterArrival < apexSec) {
      return lerp(cheerCrouch, cheerApex, (afterArrival - liftOffSec) / (apexSec - liftOffSec));
    }
    return lerp(cheerApex, cheerLand, (afterArrival - apexSec) / (landSec - apexSec));
  }

  /** 달리기→cheer→idle 순으로 샘플링해 전환 구간에 두 포즈를 합침 */
  function sampleCore(time) {
    const { model, run, cheer, idle } = scene;
    const afterArrival = time - runSec;
    const runTime = time % run.duration;
    if (afterArrival < 0) return engine.poseAt(model, run, runTime);
    if (afterArrival < landSec) {
      const jump = engine.poseAt(model, cheer, cheerTime(afterArrival));
      if (afterArrival >= blendSec) return jump;
      const running = engine.poseAt(model, run, runTime);
      return blendPoses(running, jump, smooth(afterArrival / blendSec));
    }
    const afterLand = afterArrival - landSec;
    const resting = engine.poseAt(model, idle, afterLand % idle.duration);
    if (afterLand >= blendSec) return resting;
    const landing = engine.poseAt(model, cheer, lerp(cheerLand, cheer.duration, afterLand / blendSec));
    return blendPoses(landing, resting, smooth(afterLand / blendSec));
  }

  /** 기존 로딩의 CORE 바운스와 첫 점프 찌그러짐을 제자리 시나리오에 적용함 */
  function renderSprite(time) {
    if (runAnimation) runAnimation.currentTime = time * 1000;
    const afterArrival = time - runSec;
    if (afterArrival >= fadeSec) sprite.classList.add("is-fading");
    // 로딩의 CORE 기준 속도(1.07), 위상(3.7), 바운스 진폭(7px)을 사용함.
    const bob = Math.abs(Math.sin(time * 9.4 * 1.07 + 3.7)) * 7 * (1 - smooth(afterArrival / settleSec));
    const hopTime = Math.max(0, afterArrival - liftOffSec);
    const hop = afterArrival < landSec ? Math.sin(hopTime * hopRate) : 0;
    // 원본의 찌그러짐 진입 0.15초를 착지 뒤 정지 자세 회복에도 적용함.
    const squash = Math.min(1, hopTime / 0.15) * (1 - smooth((afterArrival - landSec) / 0.15));
    const scaleX = 1 + (0.10 - 0.14 * hop) * squash;
    const scaleY = 1 + (-0.12 + 0.20 * hop) * squash;
    sprite.style.transform = `translateY(${-(bob + hop * 26)}px) scale(${scaleX}, ${scaleY})`;
  }

  /** 포즈 샘플링부터 드로 호출까지 걸린 B의 JS 프레임 시간을 집계함 */
  function renderGlb(time, now) {
    const start = performance.now();
    const { resources, model, buffers, framing } = scene;
    engine.uploadPose(resources.gl, model, buffers, sampleCore(time));
    engine.draw(canvas, resources, model, buffers, framing);
    const ms = performance.now() - start;
    sampleTotal += ms - frameSamples[sampleIndex];
    frameSamples[sampleIndex] = ms;
    sampleIndex = (sampleIndex + 1) % frameSamples.length;
    sampleCount = Math.min(sampleCount + 1, frameSamples.length);
    if (now - lastMetricAt >= metricIntervalMs) {
      lastMetricAt = now;
      frameMs.textContent = `${(sampleTotal / sampleCount).toFixed(2)} ms`;
    }
  }

  /** 두 패널에 같은 경과 시간을 전달함 */
  function tick(now) {
    if (lastNow !== undefined) elapsedMs += now - lastNow;
    lastNow = now;
    const time = elapsedMs / 1000;
    const afterArrival = time - runSec;
    let label = "달리는 중";
    if (afterArrival >= landSec) label = "착지 · 정지 자세";
    else if (afterArrival >= liftOffSec) label = "점프";
    else if (afterArrival >= 0) label = "100% 도착 · 점프 준비";
    if (phase.textContent !== label) phase.textContent = label;
    if (spriteReady) renderSprite(time);
    if (bakedReady) renderBaked(time);
    if (scene) renderGlb(time, now);
    frameId = requestAnimationFrame(tick);
  }

  /** 화면을 나가거나 탭을 가릴 때 프레임 요청을 멈춤 */
  function stop() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    lastNow = undefined;
  }

  /** 선택한 블렌드 시간으로 두 패널을 같은 첫 프레임부터 재생함 */
  function replay() {
    stop();
    elapsedMs = 0;
    blendSec = Number(durationInput.value);
    frameSamples.fill(0);
    sampleIndex = sampleCount = sampleTotal = 0;
    lastMetricAt = -Infinity;
    sprite.classList.remove("is-fading");
    if (spriteReady) {
      sprite.hidden = false;
      runAnimation = runLayer.getAnimations().find(animation => animation.animationName === "ld-run");
      renderSprite(0);
    }
    if (bakedReady) {
      baked.hidden = false;
      renderBaked(0);
    }
    if (scene) canvas.hidden = false;
    if (!document.hidden) frameId = requestAnimationFrame(tick);
  }

  /** A와 B가 준비된 뒤 자동 재생함. 준비 중 나간 화면은 갱신하지 않음 */
  async function enter() {
    const currentVisit = ++visit;
    menu.hidden = true;
    screen.hidden = false;
    title.focus();
    readiness ??= prepare();
    await readiness;
    if (currentVisit !== visit) return;
    replayButton.disabled = !spriteReady && !scene && !bakedReady;
    if (replayButton.disabled) phase.textContent = "재생할 수 있는 마스코트가 없어요.";
    else replay();
  }

  /** 비교를 정지하고 시작 메뉴로 돌아감 */
  function leave() {
    visit += 1;
    stop();
    screen.hidden = true;
    menu.hidden = false;
    openButton.focus();
  }

  /** 슬라이더 값을 다음 재생에 사용할 초 단위로 표시함 */
  function showDuration() {
    durationValue.value = `${Number(durationInput.value).toFixed(2)}초`;
  }

  /** WebGL 연결이 끊어지면 A만 계속 재생함 */
  function handleContextLoss() {
    scene = null;
    showGlStatus("WebGL 연결이 끊겼어요. A는 계속 재생돼요.");
  }

  /** 탭이 다시 보이면 같은 시점부터 비교를 이어서 재생함 */
  function handleVisibility() {
    if (document.hidden) stop();
    else if (!screen.hidden && !replayButton.disabled && !frameId) frameId = requestAnimationFrame(tick);
  }

  openButton.addEventListener("click", enter);
  backButton.addEventListener("click", leave);
  replayButton.addEventListener("click", replay);
  durationInput.addEventListener("input", showDuration);
  canvas.addEventListener("webglcontextlost", handleContextLoss);
  document.addEventListener("visibilitychange", handleVisibility);
})();
