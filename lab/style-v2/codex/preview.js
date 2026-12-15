"use strict";

const screens = new Map([...document.querySelectorAll(".phone")].map((screen) => [screen.id.slice(7), screen]));
const previewButtons = [...document.querySelectorAll("[data-preview]")];
const profileScreen = screens.get("profile");
const profileOverlay = profileScreen.querySelector(".profile-overlay");
const profileName = document.querySelector("#profile-name");
const campTemplate = document.querySelector("#camp-template");
const bottomTemplate = document.querySelector("#bottom-template");
const compactGallery = window.matchMedia("(max-width: 1160px)");
const defaultNickname = "탐사대원";
let nickname = defaultNickname;

// 팝업 뒤에도 같은 캠프를 배치해 프로필의 배경을 유지함.
for (const name of ["camp", "profile"]) {
  screens.get(name).prepend(campTemplate.content.cloneNode(true));
}
for (const slot of document.querySelectorAll(".nav-slot")) {
  const current = slot.closest(".phone").id === "screen-acquire" ? "acquire" : "camp";
  slot.append(bottomTemplate.content.cloneNode(true));
  slot.querySelector(`[data-go="${current}"]`).setAttribute("aria-pressed", "true");
}
const profileBackdrop = profileScreen.querySelector(".camp-content");
profileBackdrop.inert = true;

/** 선택 표시를 갱신하고 해당 시안으로 초점을 옮김. */
function selectPreview(name) {
  if (name === "profile") {
    profileName.value = nickname;
    profileOverlay.hidden = false;
    profileBackdrop.inert = true;
  }
  for (const [key, screen] of screens) {
    screen.classList.toggle("is-selected", key === name);
  }
  for (const button of previewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.preview === name));
  }
  const next = screens.get(name);
  next.focus({ preventScroll: true });
  if (compactGallery.matches) window.scrollTo(0, 0);
}

/** 로그인과 프로필에 입력한 표시 이름을 시안 안에서만 공유함. */
function setNickname(value) {
  nickname = value.trim() || defaultNickname;
  profileName.value = nickname;
  for (const label of document.querySelectorAll("[data-nickname]")) label.textContent = nickname;
}

/** 프로필을 닫고 다시 프로필을 열 수 있는 위치로 초점을 돌림. */
function closeProfile() {
  profileOverlay.hidden = true;
  profileBackdrop.inert = false;
  if (compactGallery.matches) selectPreview("camp");
  const target = compactGallery.matches ? screens.get("camp") : profileScreen;
  target.querySelector(".camp-profile").focus({ preventScroll: true });
}

/** 건물 선택 시 지도 위에 선택한 건물 이름을 표시함. */
function showBuilding(control) {
  const map = control.closest(".camp-map");
  for (const building of map.querySelectorAll(".building")) {
    building.classList.toggle("is-visited", building.dataset.building === control.dataset.building);
  }
  const status = map.querySelector(".camp-status");
  status.hidden = false;
  status.textContent = `${control.dataset.building} 입장`;
}

// 갤러리 탭과 하단 탭이 같은 프레임으로 이동함.
document.addEventListener("click", (event) => {
  const preview = event.target.closest("[data-preview], [data-go]");
  if (preview) selectPreview(preview.dataset.preview || preview.dataset.go);
  const building = event.target.closest("[data-building]");
  if (building) showBuilding(building);
});

const loginForm = document.querySelector("#login-form");
const authButtons = [...document.querySelectorAll(".auth-switch button")];
for (const button of authButtons) {
  button.addEventListener("click", () => {
    for (const tab of authButtons) {
      tab.classList.toggle("is-active", tab === button);
      tab.setAttribute("aria-pressed", String(tab === button));
    }
    document.querySelector("#auth-action").textContent = button.textContent;
    loginForm.elements.password.autocomplete = button === authButtons[0] ? "current-password" : "new-password";
  });
}

// 계정과 비밀번호를 전송하거나 저장하지 않는 화면 전환용 폼임.
loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  setNickname(loginForm.elements.nickname.value);
  loginForm.elements.password.value = "";
  selectPreview("camp");
});
document.querySelector("#guest").addEventListener("click", () => {
  setNickname(defaultNickname);
  loginForm.elements.password.value = "";
  selectPreview("camp");
});
document.querySelector("#profile-form").addEventListener("submit", (event) => {
  event.preventDefault();
  setNickname(profileName.value);
  closeProfile();
});
document.querySelector("#profile-close").addEventListener("click", closeProfile);
document.querySelector("#profile-form").addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeProfile();
});

const svgNamespace = "http://www.w3.org/2000/svg";
const ruler = document.querySelector("#ruler");
const coil = document.querySelector("#coil");
const coilShadow = document.querySelector("#coil-shadow");
const coilFront = document.querySelector("#coil-front");
const carriage = document.querySelector("#carriage");
const rulerPointer = document.querySelector("#ruler-pointer");
const pull = document.querySelector("#pull");
const release = document.querySelector("#release");
const experimentStatus = document.querySelector("#experiment-status");
// 원본 장치와 같은 0~20칸. 눈금과 고정대는 서로 다른 SVG 이동 폭을 사용함.
const maxStage = 20;
const rulerStep = 8.2;
const pullDistance = 5;
let stage = 0;

/** 정지 상태 위치부터 다섯 칸 단위의 긴 눈금과 숫자를 그림. */
function drawRuler() {
  for (let mark = 0; mark <= maxStage; mark += 1) {
    const y = 100 + mark * rulerStep;
    const major = mark % 5 === 0;
    const tick = document.createElementNS(svgNamespace, "line");
    tick.setAttribute("x1", major ? "65" : "73");
    tick.setAttribute("x2", "82");
    tick.setAttribute("y1", y);
    tick.setAttribute("y2", y);
    if (major) {
      tick.classList.add("major");
      const number = document.createElementNS(svgNamespace, "text");
      number.setAttribute("x", "59");
      number.setAttribute("y", y + 3.5);
      number.textContent = mark;
      ruler.append(number);
    }
    ruler.append(tick);
  }
}

/** 아래 고정대에 맞춰 용수철 길이를 바꾸고 앞쪽 감김에 빛을 더함. */
function drawSpring() {
  const displacement = stage * pullDistance;
  const turns = 6;
  const samples = turns * 40;
  const springHeight = 91 + displacement;
  const points = [];
  const front = [];
  let wasInFront = false;
  for (let index = 0; index <= samples; index += 1) {
    const fraction = index / samples;
    const angle = fraction * turns * Math.PI * 2;
    const taper = Math.min(1, index / 20, (samples - index) / 20);
    const x = 211 + Math.sin(angle) * 54 * taper;
    const depth = Math.cos(angle);
    const y = 62 + fraction * springHeight + (1 - depth) * 2.2;
    const point = `${x.toFixed(2)} ${y.toFixed(2)}`;
    points.push(point);
    const inFront = depth <= 0;
    if (inFront) front.push(`${wasInFront ? "L" : "M"}${point}`);
    wasInFront = inFront;
  }
  const path = `M${points.join(" L")}`;
  coil.setAttribute("d", path);
  coilShadow.setAttribute("d", path);
  coilFront.setAttribute("d", front.join(" "));
  // 넓어진 초기 감김 간격만큼 아래 고정대의 시작점을 내림.
  carriage.setAttribute("transform", `translate(0 ${22 + displacement})`);
  rulerPointer.setAttribute("transform", `translate(0 ${stage * rulerStep})`);
  pull.disabled = stage >= maxStage;
  release.disabled = stage === 0;
  experimentStatus.textContent = `용수철 ${stage}칸`;
}

drawRuler();
drawSpring();
pull.addEventListener("click", () => {
  stage += 1;
  drawSpring();
});
release.addEventListener("click", () => {
  stage = 0;
  drawSpring();
});
