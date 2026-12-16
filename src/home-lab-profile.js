/**
 * 캠프 프로필 편집 팝업
 * 위쪽에 아바타(왼쪽)와 닉네임(오른쪽), 아래에 상세 정보 영역을 둠. 상세 정보는 아직 비워 둠
 * 아바타는 기본 아이콘(catalog.js의 avatarPresets, 로봇 실루엣) 또는 완성 로봇 중 하나를 고름. 로봇은 전체 모습을 3D로 그려 보여 줌
 * 선택 목록은 글씨 대신 실제로 보일 그림을 격자로 보여 줌
 * 닉네임과 아바타(로봇 ID 또는 기본 아이콘 번호)는 같은 저장(store.js의 profile)에, 캠프 상단용 로봇 아바타 그림은 별도 키에 기록함
 * 위쪽 계정 영역의 "로그인 / 가입" 버튼은 첫 화면의 로그인 화면(login-screen.js)을 엶. 프로필 저장은 아직 이 브라우저에만 됨
 *
 * 사용처: home-lab.js(캠프의 프로필 버튼, 캠프로 보내는 프로필 요약)
 */
(() => {
  "use strict";

  const element = document.querySelector("#camp-profile");
  const avatarButton = document.querySelector("#camp-profile-avatar");
  const avatarCanvas = document.querySelector("#camp-profile-avatar-canvas");
  const avatarIcon = avatarButton.querySelector("svg");
  const nameInput = document.querySelector("#camp-profile-name");
  const nameNote = document.querySelector("#camp-profile-name-note");
  const picker = document.querySelector("#camp-profile-picker");
  const grid = document.querySelector("#camp-profile-picker-grid");
  const presetGrid = document.querySelector("#camp-profile-picker-presets");
  const faceGrid = document.querySelector("#camp-profile-picker-faces");
  const backgroundGrid = document.querySelector("#camp-profile-picker-backgrounds");
  const frameGrid = document.querySelector("#camp-profile-picker-frames");
  const pickerTabs = document.querySelectorAll("#camp-profile-tabs [data-tab]");
  const pickerPanels = document.querySelectorAll("#camp-profile-picker [data-panel]");
  const pickerEmpty = document.querySelector("#camp-profile-picker-empty");
  const status = document.querySelector("#camp-profile-status");
  const saveButton = document.querySelector("#camp-profile-save");
  const store = window.PhynicsStore;
  const account = window.PhynicsAccount;
  const accountGuest = document.querySelector("#camp-account-guest");
  const accountUser = document.querySelector("#camp-account-user");
  const accountUserName = document.querySelector("#camp-account-user-name");
  const accountStatus = document.querySelector("#camp-account-status");
  const workshop = window.PhynicsWorkshop;
  const robotsView = window.PhynicsHomeRobots;
  // 닉네임을 정하지 않았을 때 보여 주는 이름. 홈 시안의 기존 문구와 같음
  const defaultName = "탐사대원";
  // 캠프 상단에 쓸 아바타 그림의 저장 키. 형식: { robotId, key, image }
  // 게임 저장에 섞으면 용량이 커지고 복원 검사가 복잡해져 따로 둠
  const imageKey = "phynics-profile-avatar-v1";
  const imagePrefix = "data:image/png;base64,";
  // 제작소 카메라를 바꾸고 돌려놓기 위한 값. 팝업이 열려 있는 동안만 가짐
  let savedCamera;
  // 편집 중이지만 아직 저장하지 않은 아바타 로봇 ID. 없으면 기본 아이콘
  let avatarRobotId;
  // 편집 중이지만 아직 저장하지 않은 기본 아이콘 번호. 로봇을 골랐거나 아직 안 골랐으면 undefined(첫 번째 모양으로 보임)
  let avatarPreset;
  // 고른 배경·테두리 번호. 0은 기본(스타일을 덮어쓰지 않음)
  let profileBackground = 0;
  let profileFrame = 0;
  // 선택 목록의 로봇 썸네일 캐시. 키: 로봇 ID + 모습, 값: PNG 데이터 주소
  const faceCache = new Map();
  // 목록을 새로 열 때마다 올려서 이전 썸네일 그리기를 멈추게 하는 번호
  let pickerRun = 0;
  const svgPrefix = "data:image/svg+xml;base64,";
  const presetCache = [];
  // 목록 썸네일을 그리는 화면 밖 캔버스. 아바타 칸의 캔버스를 쓰면 보이는 아바타가 깜빡여서 따로 둠
  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.className = "camp-avatar-offscreen";
  thumbCanvas.setAttribute("aria-hidden", "true");
  // 아바타 칸에 기본 아이콘 그림을 보이는 이미지
  const avatarImage = document.createElement("img");
  avatarImage.alt = "";
  avatarImage.hidden = true;
  avatarButton.append(avatarImage);

  /**
   * 얼굴만 있는 둥근 로봇 아이콘의 SVG 문자열. 홈 시안의 #i-robot 도형에 배경 그라데이션을 깔았음
   * 배경이 이미 채워져 있어 바깥 칸의 초록 틀은 가려짐
   */
  function faceSvg({ bg, body, visor }) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">`
      + `<stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>`
      + `<rect width="24" height="24" fill="url(#g)"/><g transform="translate(12 12.6) scale(.8) translate(-12 -12)">`
      + `<path d="M12 4v4M10 4h4M4 12H2v4h2m16-4h2v4h-2" fill="none" stroke="${body}" stroke-width="1.7" stroke-linecap="round"/>`
      + `<rect x="4" y="8" width="16" height="12" rx="3.5" fill="${body}"/><rect x="7" y="11" width="10" height="5" rx="2" fill="${visor}"/>`
      + `<path d="M10 13.5h.1m3.8 0h.1" stroke="${body}" stroke-width="1.5" stroke-linecap="round"/></g></svg>`;
  }

  /**
   * 기본 아이콘 한 개의 그림을 SVG 데이터 주소로 만듦. 캠프(iframe)에도 같은 주소로 넘김
   * 캠프에서 걷는 작은 로봇(lab/home-design/buildings.svg의 #robot)과 같은 도형이고, 몸·머리 색만 avatarPresets에서 가져옴
   * 배경은 비워 두어 바깥 아바타 칸의 초록 틀이 비침. 도형을 고치면 buildings.svg와 같이 고쳐야 함
   *
   * @param {number} index avatarPresets 번호. 범위를 벗어나면 0번
   * @returns {string} data:image/svg+xml;base64 주소
   */
  function presetImage(index) {
    const number = Number.isInteger(index) && avatarPresets[index] ? index : 0;
    if (presetCache[number]) return presetCache[number];
    const preset = avatarPresets[number];
    const paint = preset.body;
    const svg = preset.kind === "face" ? faceSvg(preset) : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -1 46 46">`
      + `<path d="M13 31h6v10h-7Zm8 0h6l1 10h-7ZM7 20l6 1-2 13-6-1Zm20 1 6-1 2 13-6 1Z" fill="#466057" stroke="#213c38" stroke-width="1.2"/>`
      + `<path d="M12 22h16l-2 13H14Z" fill="${paint}" stroke="#324745" stroke-width="1.3"/>`
      + `<path d="M16 25h8v5h-8Zm-4 14h7v4h-9Zm9 0h7l2 4h-9Z" fill="#809f8d" stroke="#3f5751" stroke-width="1.3"/>`
      + `<path d="M20 7V3h4" fill="none" stroke="#a5c1a5" stroke-width="1.6" stroke-linecap="round"/>`
      + `<rect x="9" y="7" width="22" height="15" rx="4" fill="${paint}" stroke="#324745" stroke-width="1.4"/>`
      + `<rect x="12" y="11" width="16" height="7" rx="2.5" fill="#294846"/>`
      + `<path d="M17 14v1m6-1v1" stroke="#ecf9c7" stroke-width="1.75" stroke-linecap="round"/></svg>`;
    presetCache[number] = svgPrefix + btoa(svg);
    return presetCache[number];
  }

  /** 로봇의 모습이 바뀌었는지 알아보는 값. 같은 로봇이어도 부품이나 스킨이 다르면 그림을 다시 만듦 */
  function robotKey(robot) {
    return JSON.stringify([robot.skin, robot.parts]);
  }

  /** 저장해 둔 아바타 그림 기록을 읽음. 없거나 형식이 틀리면 undefined */
  function readImage() {
    try {
      const saved = JSON.parse(localStorage.getItem(imageKey));
      return saved && typeof saved.image === "string" && saved.image.startsWith(imagePrefix) ? saved : undefined;
    } catch {
      return undefined;
    }
  }

  /** 아바타 그림이 지금 로봇의 모습과 맞는지 확인함 */
  function imageMatches(saved, robot) {
    return Boolean(robot && saved?.robotId === robot.id && saved.key === robotKey(robot));
  }

  /**
   * 캠프 상단에 표시할 닉네임과 아바타 그림을 만듦
   * 아바타 로봇이 사라졌거나 그림이 로봇과 맞지 않으면 아바타 없이 돌려줌
   *
   * @param {object} state 저장 상태
   * @returns {{name: string, avatar?: string}} avatar는 로봇이면 PNG, 기본 아이콘이면 SVG 데이터 주소
   */
  function summary(state) {
    const robot = state.robots.find(item => item.id === state.profile?.avatarRobotId);
    const saved = readImage();
    // 로그인했으면 로그인한 닉네임을 보임. 아니면 저장된 프로필 닉네임, 그것도 없으면 기본 이름
    const name = account.current()?.nickname || state.profile?.name || defaultName;
    // 배경·테두리는 캠프(iframe)에 CSS 값으로 넘김. 값은 catalog.js의 목록에서만 나옴
    const look = styleOf(state.profile?.background, state.profile?.frame);
    if (!robot && Number.isInteger(state.profile?.avatarPreset)) return { name, avatar: presetImage(state.profile.avatarPreset), ...look };
    return { name, avatar: imageMatches(saved, robot) ? saved.image : undefined, ...look };
  }

  /**
   * 아바타 칸을 선택한 로봇의 3D 전체 모습 또는 기본 아이콘 그림으로 바꿈
   * 로봇은 제작소와 같은 렌더러를 쓰므로 팝업이 열려 칸의 크기가 정해진 뒤에 불러야 함
   * 로봇도 기본 아이콘도 고르지 않았으면 첫 번째 기본 아이콘을 보임
   */
  function renderAvatar(robots) {
    const robot = robots.find(item => item.id === avatarRobotId);
    avatarCanvas.hidden = !robot;
    avatarIcon.style.display = "none";
    avatarImage.hidden = Boolean(robot);
    if (!robot) {
      workshop.preview();
      avatarImage.src = presetImage(avatarPreset ?? 0);
      return;
    }
    const ready = workshop.preview(avatarCanvas, new Map(robot.parts), robot.skin, false);
    if (!ready) {
      // 3D를 쓸 수 없으면 기본 아이콘 그림으로 대신 보임
      avatarCanvas.hidden = true;
      avatarImage.hidden = false;
      avatarImage.src = presetImage(avatarPreset ?? 0);
    }
  }

  /** 지금 아바타 칸에 그려진 모습을 PNG로 저장함. 저장 실패는 무시함(그림만 기본 아이콘으로 보임) */
  function storeImage(robot) {
    try {
      const image = avatarCanvas.toDataURL("image/png");
      if (!image.startsWith(imagePrefix)) return;
      localStorage.setItem(imageKey, JSON.stringify({ robotId: robot.id, key: robotKey(robot), image }));
    } catch {
      // 저장소가 가득 차거나 막혀 있으면 그림 없이 진행함.
    }
  }

  /**
   * 아바타 선택 목록의 그림 버튼 하나를 만듦. 글씨는 없고 접근성 이름만 둠
   *
   * @param {string} label 화면 낭독용 이름
   * @param {boolean} pressed 지금 선택된 아바타인지
   * @param {() => void} choose 눌렀을 때 선택 상태를 바꾸는 함수
   * @param {string} [image] 그림 데이터 주소. 없으면 나중에 채움(로봇 썸네일)
   */
  function pickerButton(label, pressed, choose, image) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(pressed));
    const picture = document.createElement("img");
    picture.alt = "";
    if (image) picture.src = image;
    else button.dataset.loading = "";
    button.append(picture);
    /** 고른 아바타를 칸에 반영하고 목록을 닫음. 저장은 저장 버튼에서 함 */
    button.addEventListener("click", () => {
      choose();
      renderAvatar(store.sync().robots);
      closePicker();
      avatarButton.focus({ preventScroll: true });
    });
    return button;
  }

  /** 아이콘·배경·테두리 중 고른 칸만 보이게 함 */
  function showPickerTab(name) {
    for (const tab of pickerTabs) tab.setAttribute("aria-selected", String(tab.dataset.tab === name));
    for (const panel of pickerPanels) panel.hidden = panel.dataset.panel !== name;
  }

  /** 아바타 선택 목록을 닫음 */
  function closePicker() {
    pickerRun++;
    picker.hidden = true;
    avatarButton.setAttribute("aria-expanded", "false");
  }

  /** 두 번의 화면 갱신을 기다림. 렌더러가 그린 그림이 캔버스에 복사되는 데 걸리는 시간임 */
  function twoFrames() {
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }

  /**
   * 로봇 하나의 전체 모습을 화면 밖 캔버스에 그려 PNG로 돌려줌. 같은 모습이면 캐시를 씀
   * 매번 렌더러를 비운 뒤 그려야 부품이 붙는 연출 중간 모습이 찍히지 않음
   *
   * @returns {Promise<string|undefined>} 그릴 수 없으면 undefined
   */
  async function robotFace(robot) {
    const key = robot.id + robotKey(robot);
    if (faceCache.has(key)) return faceCache.get(key);
    workshop.preview();
    if (!workshop.preview(thumbCanvas, new Map(robot.parts), robot.skin, false)) return undefined;
    await twoFrames();
    const image = thumbCanvas.toDataURL("image/png");
    if (!image.startsWith(imagePrefix)) return undefined;
    faceCache.set(key, image);
    return image;
  }

  /**
   * 선택 목록의 로봇 칸에 얼굴 그림을 하나씩 채움. 칸은 먼저 빈 채로 보이고 그림이 만들어지는 대로 바뀜
   * 끝나면 원래 아바타 칸을 렌더러에 다시 연결함. 그 사이에 목록이 닫히거나 다시 열리면 멈춤
   */
  async function fillFaces(entries, run) {
    for (const { robot, button } of entries) {
      if (run !== pickerRun || !element.open) return;
      const image = await robotFace(robot);
      if (run !== pickerRun || !element.open) return;
      if (image) button.querySelector("img").src = image;
      delete button.dataset.loading;
    }
    workshop.preview();
    renderAvatar(store.sync().robots);
  }

  /**
   * 배경·테두리 번호를 CSS 값으로 바꿈. 번호가 없거나 범위 밖이면 기본(빈 값)이라 스타일을 덮어쓰지 않음
   * @returns {{background: string, frame: {border: string, glow: string}}}
   */
  function styleOf(backgroundIndex, frameIndex) {
    const background = profileBackgrounds[backgroundIndex] ?? profileBackgrounds[0];
    const frame = profileFrames[frameIndex] ?? profileFrames[0];
    const image = frameImage(frame);
    return { background: frameBackground(background.css, frame),
      frame: { border: image ? decoBorder : frame.border, glow: frame.glow, image, radius: image ? "4px" : "" } };
  }

  // 액자 장식 테두리 한 변의 두께(CSS px)와 그림 안의 테두리 칸 크기. 36x36 그림을 12칸씩 9등분해 쓰므로 12가 됨
  const decoBorder = "6px solid transparent";
  const decoSlice = 12;
  const decoCache = new Map();

  /**
   * 액자 장식 테두리의 border-image 값을 만듦. 장식이 없으면 빈 문자열
   * 모서리 조각 1개와 가장자리 조각 1개를 뒤집고 돌려서 36x36 SVG 한 장으로 조립하고 데이터 주소로 만듦
   * 가장자리는 round로 반복해서 칸 크기에 맞게 이어 붙음. 결과는 번호별로 저장해 다시 만들지 않음
   * @param {{deco?: {corner: string, edge: string}}} frame profileFrames 항목
   */
  function frameImage(frame) {
    if (!frame.deco) return "";
    if (decoCache.has(frame)) return decoCache.get(frame);
    const { corner, edge } = frame.deco;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">'
      + `<g transform="translate(12 0)">${edge}</g>`
      + `<g transform="translate(12 36) scale(1 -1)">${edge}</g>`
      // 왼쪽·오른쪽 변은 가장자리 조각의 가로를 세로로 돌려 씀(x,y를 맞바꾸고 오른쪽은 좌우를 뒤집음)
      + `<g transform="matrix(0 1 1 0 0 12)">${edge}</g>`
      + `<g transform="matrix(0 1 -1 0 36 12)">${edge}</g>`
      + `<g>${corner}</g><g transform="translate(36 0) scale(-1 1)">${corner}</g>`
      + `<g transform="translate(0 36) scale(1 -1)">${corner}</g><g transform="translate(36 36) scale(-1 -1)">${corner}</g></svg>`;
    const value = `url("data:image/svg+xml;base64,${btoa(svg)}") ${decoSlice} / 6px round`;
    decoCache.set(frame, value);
    return value;
  }

  /**
   * 배경에 그라데이션 테두리를 겹친 background 값을 만듦
   * 그라데이션 테두리는 배경을 안쪽(padding-box)에, 테두리 그림을 바깥(border-box)에 깔아서 테두리 자리에만 보이게 함
   * 배경이 기본(빈 값)이면 기본 초록 그라데이션을 안쪽에 깖. 그라데이션 테두리가 아니면 배경을 그대로 돌려줌
   * @param {string} base 배경 CSS. 빈 값이면 기본 모양
   * @param {{ring: string}} frame profileFrames 항목
   */
  function frameBackground(base, frame) {
    if (!frame.ring) return base;
    return `${base || defaultAvatarBackground} padding-box, ${frame.ring} border-box`;
  }

  /** 아바타 칸(프로필 팝업의 큰 칸)에 지금 고른 배경·테두리를 입힘. 빈 값이면 스타일 시트의 기본 모양으로 돌아감 */
  function applyAvatarStyle() {
    const look = styleOf(profileBackground, profileFrame);
    avatarButton.style.background = look.background;
    // border 줄임 속성이 border-image를 지우므로 border를 먼저 쓰고 border-image를 나중에 씀
    avatarButton.style.border = look.frame.border;
    avatarButton.style.borderImage = look.frame.image;
    avatarButton.style.borderRadius = look.frame.radius;
    avatarButton.style.boxShadow = look.frame.glow;
  }

  /**
   * 배경·테두리 고르는 칸 한 개. 누르면 바로 아바타 칸에 반영하고 목록은 닫지 않음(둘 다 고르기 쉽게)
   * @param {"background"|"frame"} kind 어느 줄인지
   * @param {number} index 목록 번호
   */
  // 배경이 기본일 때 그라데이션 테두리 안쪽에 깔 색. 프로필 아바타 칸의 기본 초록 그라데이션과 같음
  const defaultAvatarBackground = "linear-gradient(155deg, #336752, #1b3d2f)";

  function swatchButton(kind, index) {
    const item = (kind === "background" ? profileBackgrounds : profileFrames)[index];
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", item.label);
    button.setAttribute("aria-pressed", String((kind === "background" ? profileBackground : profileFrame) === index));
    const sample = document.createElement("span");
    sample.className = "camp-swatch";
    if (kind === "background") sample.style.background = item.css || "";
    else {
      // 견본은 기본 배경 위에 테두리만 입혀 보여 줌
      sample.style.background = frameBackground("", item);
      const image = frameImage(item);
      sample.style.border = image ? decoBorder : item.border || "";
      sample.style.borderImage = image;
      if (image) sample.style.borderRadius = "3px";
      sample.style.boxShadow = item.glow;
    }
    const name = document.createElement("small");
    name.textContent = item.label;
    button.append(sample, name);
    button.addEventListener("click", () => {
      if (kind === "background") profileBackground = index;
      else profileFrame = index;
      for (const other of button.parentElement.children) other.setAttribute("aria-pressed", String(other === button));
      applyAvatarStyle();
    });
    return button;
  }

  /** 아바타 선택 목록을 열고 기본 아이콘과 만든 로봇을 그림으로 나열함 */
  function openPicker() {
    const robots = store.sync().robots;
    const run = ++pickerRun;
    // 전신 로봇 아이콘과 얼굴 아이콘을 각 줄로 나눠 보여 줌. 번호는 avatarPresets 순서 그대로임
    const presetButtons = avatarPresets.map((preset, index) => ({ face: preset.kind === "face", button: pickerButton(
      preset.label, !avatarRobotId && (avatarPreset ?? 0) === index,
      () => { avatarRobotId = undefined; avatarPreset = index; }, presetImage(index)) }));
    presetGrid.replaceChildren(...presetButtons.filter(item => !item.face).map(item => item.button));
    faceGrid.replaceChildren(...presetButtons.filter(item => item.face).map(item => item.button));
    backgroundGrid.replaceChildren(...profileBackgrounds.map((_, index) => swatchButton("background", index)));
    frameGrid.replaceChildren(...profileFrames.map((_, index) => swatchButton("frame", index)));
    const entries = robots.map(robot => ({ robot, button: pickerButton(
      robotsView.displayName({ robot, draft: false }), robot.id === avatarRobotId,
      () => { avatarRobotId = robot.id; avatarPreset = undefined; }, faceCache.get(robot.id + robotKey(robot))) }));
    grid.replaceChildren(...entries.map(entry => entry.button));
    pickerEmpty.hidden = robots.length > 0;
    showPickerTab("icon");
    picker.hidden = false;
    avatarButton.setAttribute("aria-expanded", "true");
    fillFaces(entries.filter(entry => entry.button.dataset.loading !== undefined), run);
  }

  /** 닉네임과 아바타를 저장함. 둘 다 비면 프로필 기록을 지움 */
  function save() {
    const state = store.sync();
    // 로그인 중에는 닉네임이 계정과 같아 바꿀 수 없으므로 저장된 프로필 닉네임을 그대로 둠
    const name = account.current() ? (state.profile?.name ?? "") : nameInput.value.trim().slice(0, store.profileNameMax);
    const robot = state.robots.find(item => item.id === avatarRobotId);
    const profile = {};
    if (name) profile.name = name;
    if (robot) profile.avatarRobotId = robot.id;
    else if (avatarPreset !== undefined) profile.avatarPreset = avatarPreset;
    if (profileBackground > 0) profile.background = profileBackground;
    if (profileFrame > 0) profile.frame = profileFrame;
    const next = { ...state };
    if (Object.keys(profile).length) next.profile = profile;
    else delete next.profile;
    nameInput.value = name;
    if (robot) {
      if (!imageMatches(readImage(), robot)) storeImage(robot);
    } else {
      localStorage.removeItem(imageKey);
    }
    status.textContent = store.set(next) ? "저장했습니다." : "저장하지 못했습니다. 이 탭에서만 유지됩니다.";
    // 뒤에 있는 캠프 상단의 닉네임과 아바타를 바로 갱신하도록 알림
    element.dispatchEvent(new Event("camp:profile-saved"));
  }

  /**
   * 이미 아바타를 정했지만 그림이 없거나 로봇과 맞지 않을 때 팝업을 연 김에 그림을 만들어 둠
   * 렌더는 다음 프레임에 끝나므로 두 프레임 뒤에 읽음
   */
  function ensureImage(robots) {
    const robot = robots.find(item => item.id === avatarRobotId);
    if (!robot || imageMatches(readImage(), robot)) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!element.open || avatarRobotId !== robot.id || imageMatches(readImage(), robot)) return;
      storeImage(robot);
      element.dispatchEvent(new Event("camp:profile-saved"));
    }));
  }

  /** 로그인 상태에 맞게 계정 영역을 바꿈. 로그인 중이면 입력칸 대신 로그인된 닉네임과 로그아웃 버튼을 보임 */
  function renderAccount() {
    const user = account.current();
    accountGuest.hidden = Boolean(user);
    accountUser.hidden = !user;
    accountUserName.textContent = user?.nickname ?? "";
    // 로그인 중에는 프로필 닉네임이 로그인한 닉네임이라 읽기 전용으로 보임. 로그아웃하면 저장된 프로필 닉네임으로 돌아감
    const saved = store.get().profile?.name ?? "";
    nameInput.readOnly = Boolean(user);
    // 로그인한 닉네임은 로그인 아이디라 바꿀 수 없음을 알림. 게스트는 바꿀 수 있어 숨김
    nameNote.hidden = !user;
    nameInput.value = user ? user.nickname : saved;
    if (user && account.syncStatus()) accountStatus.textContent = account.syncStatus();
  }

  /**
   * 첫 화면의 로그인 화면을 열어 로그인·가입하게 함
   * 로그인 화면은 일반 레이어라 최상위 레이어인 이 팝업에 가려지므로 먼저 닫고, "돌아가기"를 누르면 팝업을 다시 엶
   * 로그인·가입에 성공하면 로그인 화면이 닉네임 갱신과 저장 맞춤까지 처리함
   */
  function openLogin() {
    if (!account.configured()) {
      accountStatus.textContent = "서버 연결 전입니다. 아직 가입·로그인할 수 없습니다.";
      return;
    }
    element.close();
    window.PhynicsLoginScreen.open({ onBack: open });
  }

  /** 로그아웃 화면을 거쳐 로그아웃함. 끝나면 새로고침되어 로그인 화면이 뜸. 취소하면 팝업으로 돌아옴 */
  async function signOutAccount() {
    // 팝업은 최상위 레이어에 떠서 로그아웃 화면을 가리므로 먼저 닫음
    element.close();
    const done = await window.PhynicsLoginScreen.logout();
    if (!done) element.showModal();
  }

  /** 저장된 프로필을 팝업에 채우고 캠프 위에 엶. 저장하지 않고 닫으면 변경은 버려짐 */
  function open() {
    const state = store.sync();
    avatarRobotId = state.robots.some(robot => robot.id === state.profile?.avatarRobotId)
      ? state.profile.avatarRobotId : undefined;
    avatarPreset = avatarRobotId ? undefined : state.profile?.avatarPreset;
    profileBackground = state.profile?.background ?? 0;
    profileFrame = state.profile?.frame ?? 0;
    applyAvatarStyle();
    closePicker();
    status.textContent = "";
    accountStatus.textContent = "";
    renderAccount();
    // 제작소에서 돌려 둔 시점과 확대를 쓰지 않도록, 로봇 전체가 정면에 보이는 기본 카메라로 맞춤
    savedCamera = workshop.previewCamera.get();
    // 로봇이 작은 아바타 칸을 채우도록 기본 배율보다 키움. 전체 모습이 잘리지 않는 값으로 정한 임시값임
    workshop.previewCamera.set({ yaw: -.26, pitch: roverMotion.frontPitch, zoom: 1.35, focus: [...assembly.focus] });
    element.showModal();
    renderAvatar(state.robots);
    ensureImage(state.robots);
  }

  /** 팝업을 닫으면 공유 렌더러를 풀고 제작소 카메라를 원래대로 돌려 놓음 */
  function release() {
    workshop.preview();
    if (savedCamera) workshop.previewCamera.set(savedCamera);
    savedCamera = undefined;
    avatarCanvas.hidden = true;
    pickerRun++;
  }

  element.append(thumbCanvas);
  for (const tab of pickerTabs) tab.addEventListener("click", () => showPickerTab(tab.dataset.tab));
  nameInput.maxLength = store.profileNameMax;
  nameInput.placeholder = defaultName;
  avatarButton.addEventListener("click", () => (picker.hidden ? openPicker() : closePicker()));
  saveButton.addEventListener("click", save);
  document.querySelector("#camp-account-open").addEventListener("click", openLogin);
  document.querySelector("#camp-account-signout").addEventListener("click", signOutAccount);
  element.addEventListener("close", release);
  window.PhynicsHomeProfile = { element, open, summary };
})();
