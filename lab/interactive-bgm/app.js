"use strict";

const playButton = document.getElementById("play");
const playIcon = document.getElementById("play-icon");
const playLabel = document.getElementById("play-label");
const fileInput = document.getElementById("music-file");
const defaultButton = document.getElementById("default-track");
const trackName = document.getElementById("track-name");
const trackStatus = document.getElementById("track-status");
const effectStatus = document.getElementById("effect-status");
const vibration = document.getElementById("vibration");
const pads = [...document.querySelectorAll("[data-effect]")];
const pressureButton = document.querySelector('[data-effect="pressure"]');
const wave = document.getElementById("wave");
const draw = wave.getContext("2d");
const lowValue = document.getElementById("low-value");
const highValue = document.getElementById("high-value");
const cutoffValue = document.getElementById("cutoff-value");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const samples = new Float32Array(1024);
const { controls, presets, ui } = BGM_SETTINGS;
const settings = {};
const padMotion = {
  heavy: ["translateY(6px) scaleY(.93)", "translateY(2px)", "none"],
  light: ["translateY(2px) scale(.98)", "translateY(-4px) scale(1.02)", "none"],
  elastic: ["translateY(5px) scaleY(.88)", "translateY(-7px) scaleY(1.07)", "translateY(2px) scaleY(.97)", "none"],
  impact: ["translate(-4px, 3px)", "translate(3px, 1px)", "translate(-1px, 0)", "none"],
  glitch: ["translateX(-4px) skewX(-3deg)", "translateX(3px)", "translateX(-2px)", "none"],
  pressure: ["translateY(4px) scaleY(.96)", "none"]
};

let engine;
let mode = "B";
let busy = false;
let customTrack = false;
let transportError = "";
let hold = null;
let restoringUntil = 0;
let activePad;
let padAnimation;
let hadWave = false;

/** 오디오 소스와 컨텍스트가 모두 재생 가능한 상태인지 확인함. */
function isPlaying() {
  return Boolean(engine?.source && engine.context.state === "running");
}

/** 재생 상태와 음원 선택 상태를 표시함. */
function updateTransport() {
  const playing = isPlaying();
  playLabel.textContent = playing ? "일시정지" : "재생";
  playIcon.textContent = playing ? "Ⅱ" : "▶";
  playButton.disabled = busy;
  fileInput.disabled = busy;
  defaultButton.disabled = busy || !customTrack;
  trackStatus.textContent = transportError || (
    busy ? "준비 중…" : playing ? "반복 재생 중" : engine?.source ? "일시정지됨" : "재생 대기"
  );
}

/** 첫 재생 또는 로컬 음원 선택 시에만 엔진을 준비함. */
function getEngine() {
  if (!engine) {
    if (typeof AudioContext !== "function" || typeof OfflineAudioContext !== "function") {
      throw new Error("Web Audio API를 지원하지 않는 브라우저임");
    }
    engine = new BgmEngine();
    engine.effects.setMode(mode);
    engine.effects.setVolume(settings.volume);
    engine.context.addEventListener("statechange", updateTransport);
  }
  return engine;
}

/** 음원 선택과 재생 전환이 동시에 진행되지 않도록 순서를 보장함. */
async function runTransport(action, errorText) {
  if (busy) return;
  finishPressure();
  transportError = "";
  busy = true;
  updateTransport();
  try {
    await action(getEngine());
  } catch (error) {
    transportError = errorText;
    if (typeof AudioContext !== "function" || typeof OfflineAudioContext !== "function") {
      transportError = error.message;
    }
  } finally {
    busy = false;
    updateTransport();
  }
}

/** 사용자 제스처 안에서 첫 AudioContext 재개를 요청함. */
function togglePlayback() {
  return runTransport(bgm => isPlaying() ? bgm.pause() : bgm.play(), "음악을 재생하거나 일시정지할 수 없어요.");
}

/** 선택한 파일을 메모리에 디코딩하고 성공한 뒤에만 재생 음원을 교체함. */
function selectMusic() {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (!file) return;
  return runTransport(async bgm => {
    bgm.setBuffer(await bgm.context.decodeAudioData(await file.arrayBuffer()));
    customTrack = true;
    trackName.textContent = file.name;
  }, "이 파일을 읽을 수 없어요. 브라우저에서 지원하는 MP3 또는 WAV를 선택하세요.");
}

/** 캐시한 기본 루프로 돌아감. */
function selectDefault() {
  return runTransport(async bgm => {
    bgm.setBuffer(await bgm.loadDefault());
    customTrack = false;
    trackName.textContent = "기본 루프";
  }, "기본 루프를 불러올 수 없어요.");
}

/** 슬라이더를 공용 설정값으로 초기화하고 변경된 값을 반영함. */
function setupSlider(name, control) {
  const input = document.getElementById(name);
  const output = document.getElementById(name + "-value");
  input.min = control.min;
  input.max = control.max;
  input.step = control.step;
  input.value = control.initial;

  /** 화면의 백분율과 엔진에서 사용할 값을 동기화함. */
  function syncSlider() {
    settings[name] = input.valueAsNumber;
    output.value = Math.round(100 * settings[name]) + "%";
    if (name === "volume") engine?.effects.setVolume(settings.volume);
  }

  input.addEventListener("input", syncSlider);
  syncSlider();
}

/** A/B/C 전환 시 기존 일시 효과만 해제함. */
function changeMode(event) {
  finishPressure();
  mode = event.target.value;
  engine?.effects.setMode(mode);
}

/** 최근 패드의 강조 표시를 지우고 새 입력에 애니메이션을 시작함. */
function showPad(button, durationMs, holding = false) {
  activePad?.classList.remove("active");
  padAnimation?.cancel();
  activePad = button;
  button.classList.add("active");
  if (!holding && !reducedMotion.matches) {
    const frames = padMotion[button.dataset.effect].map(transform => ({ transform }));
    padAnimation = button.animate(frames, { duration: durationMs, easing: "ease-out" });
  }
  const label = button.querySelector("strong").textContent;
  effectStatus.textContent = holding ? label + " · 누르는 중" : label + (isPlaying() ? " · 반응 중" : " · 음악 재생 대기");
  restoringUntil = holding ? Infinity : performance.now() + durationMs;
}

/** 버튼 입력과 같은 이벤트에서 반응 애니메이션과 오디오 예약을 시작함. */
function triggerPad(button, holding = false) {
  const effect = button.dataset.effect;
  const durationMs = presets[effect].durationMs * settings.duration;
  if (isPlaying()) engine.effects.apply(effect, settings.strength, settings.duration);
  showPad(button, durationMs, holding);
  if (vibration.checked) navigator.vibrate?.(ui.vibrationMs);
}

/** 일반 버튼을 누르면 앞서 잡고 있던 Pressure를 풀고 최신 입력을 적용함. */
function tapPad(event) {
  finishPressure();
  triggerPad(event.currentTarget);
}

/** 누르는 순간(pointerdown)에 바로 한 번 반응시킴. 손을 뗄 때까지 기다리면 눌렀다는 느낌이 늦음. */
function tapPadDown(event) {
  if (event.button !== 0 || !event.isPrimary) return;
  tapPad(event);
}

/** 포인터 없이 전달된 클릭(키보드, 보조 기술)만 처리해 터치 입력이 두 번 적용되지 않게 함. */
function tapPadClick(event) {
  if (event.detail === 0) tapPad(event);
}

/** 포인터, 키 또는 보조 기술의 Pressure 입력을 하나의 홀드로 관리함. */
function beginPressure(input) {
  if (hold) return false;
  hold = { ...input, duration: settings.duration };
  pressureButton.setAttribute("aria-pressed", "true");
  triggerPad(pressureButton, true);
  // 계속 누르고 있어도 효과는 한 번만 나가고 스스로 복귀함(사용자 요청: 누른 순간만 적용)
  hold.timer = setTimeout(finishPressure, presets.pressure.durationMs * settings.duration);
  return true;
}

/** 홀드를 해제하고 포인터 캡처, 오디오, 버튼 표시를 함께 복구함. */
function finishPressure() {
  if (!hold) return;
  const { pointerId, timer, duration } = hold;
  hold = null;
  clearTimeout(timer);
  pressureButton.setAttribute("aria-pressed", "false");
  if (pointerId !== undefined && pressureButton.hasPointerCapture(pointerId)) {
    pressureButton.releasePointerCapture(pointerId);
  }
  engine?.effects.releasePressure();
  showPad(pressureButton, presets.pressure.releaseMs * duration);
  effectStatus.textContent = "길게 누르기 · 복귀 중";
}

/** 기본 입력만 캡처해 화면 밖에서 손을 떼도 해제를 받음. */
function pressurePointerDown(event) {
  if (event.button !== 0 || !event.isPrimary) return;
  if (beginPressure({ pointerId: event.pointerId })) {
    pressureButton.setPointerCapture(event.pointerId);
  }
}

/** 다른 손가락에서 발생한 종료 이벤트가 현재 홀드를 풀지 않도록 함. */
function pressurePointerEnd(event) {
  if (hold?.pointerId === event.pointerId) finishPressure();
}

/** Enter 또는 Space를 누르는 동안 Pressure를 유지함. */
function pressureKeyDown(event) {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  if (!event.repeat) beginPressure({ key: event.key });
}

/** 시작한 키를 뗀 경우에만 키보드 홀드를 해제함. */
function pressureKeyUp(event) {
  if (hold?.key !== event.key) return;
  event.preventDefault();
  finishPressure();
}

/** 포인터 다운 없이 전달된 보조 기술의 클릭은 짧은 홀드로 처리함. */
function pressureClick(event) {
  if (event.detail !== 0 || !beginPressure({})) return;
  clearTimeout(hold.timer);
  hold.timer = setTimeout(finishPressure, ui.accessibleHoldMs);
}

/** 페이지가 숨겨지면 브라우저가 종료 이벤트를 생략해도 홀드를 복구함. */
function onVisibilityChange() {
  if (document.hidden) finishPressure();
}

/** 음량 이후의 실제 재생 신호를 파형으로 그리거나 대기선을 표시함. */
function renderWave(playing) {
  const height = wave.height;
  const width = wave.width;
  draw.clearRect(0, 0, width, height);
  draw.beginPath();
  draw.strokeStyle = playing ? "#b9f2ab" : "#63736e";
  draw.lineWidth = 2;
  if (playing) {
    engine.effects.analyser.getFloatTimeDomainData(samples);
    for (let index = 0; index < samples.length; index++) {
      const x = index * width / (samples.length - 1);
      const y = height * (0.5 - clampBgm(samples[index], -1, 1) * 0.48);
      if (index === 0) draw.moveTo(x, y);
      else draw.lineTo(x, y);
    }
  } else {
    draw.moveTo(0, height / 2);
    draw.lineTo(width, height / 2);
  }
  draw.stroke();
}

/** 표시값이 바뀐 경우에만 DOM을 갱신함. */
function updateReadout(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/** 저역, 고역, 저역통과 설정값과 패드의 복귀 상태를 화면에 반영함. */
function renderFrame(now) {
  requestAnimationFrame(renderFrame);
  if (activePad && now >= restoringUntil) {
    activePad.classList.remove("active");
    activePad = null;
    effectStatus.textContent = "반응 종료";
  }
  const playing = isPlaying();
  const showWave = playing && !reducedMotion.matches;
  if (showWave || hadWave !== showWave) renderWave(showWave);
  hadWave = showWave;
  if (engine) {
    const { low, high, cutoff } = engine.effects.getValues();
    updateReadout(lowValue, (playing ? low : 0).toFixed(1) + " dB");
    updateReadout(highValue, (playing ? high : 0).toFixed(1) + " dB");
    const cutoffText = playing && cutoff < engine.context.sampleRate / 2 - 1 ? Math.round(cutoff) + " Hz" : "열림";
    updateReadout(cutoffValue, cutoffText);
  }
}

for (const [name, control] of Object.entries(controls)) setupSlider(name, control);
for (const radio of document.querySelectorAll('[name="mode"]')) radio.addEventListener("change", changeMode);
for (const pad of pads) {
  if (pad === pressureButton) continue;
  pad.addEventListener("pointerdown", tapPadDown);
  pad.addEventListener("click", tapPadClick);
}
playButton.addEventListener("click", togglePlayback);
fileInput.addEventListener("change", selectMusic);
defaultButton.addEventListener("click", selectDefault);
pressureButton.addEventListener("pointerdown", pressurePointerDown);
pressureButton.addEventListener("lostpointercapture", pressurePointerEnd);
pressureButton.addEventListener("keydown", pressureKeyDown);
pressureButton.addEventListener("click", pressureClick);
pressureButton.addEventListener("blur", finishPressure);
window.addEventListener("pointerup", pressurePointerEnd);
window.addEventListener("pointercancel", pressurePointerEnd);
window.addEventListener("keyup", pressureKeyUp);
window.addEventListener("blur", finishPressure);
window.addEventListener("pagehide", finishPressure);
document.addEventListener("visibilitychange", onVisibilityChange);
renderWave(false);
updateTransport();
requestAnimationFrame(renderFrame);
