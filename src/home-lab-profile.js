/**
 * 캠프 프로필 편집 팝업
 * 위쪽에 아바타(왼쪽)와 닉네임(오른쪽), 아래에 상세 정보 영역을 둠. 상세 정보는 아직 비워 둠
 * 아바타는 완성 로봇 중 하나를 골라 로봇 전체 모습을 3D로 그려 보여 줌
 * 닉네임과 아바타 로봇 ID는 같은 저장(store.js의 profile)에, 캠프 상단용 아바타 그림은 별도 키에 기록함
 * 위쪽 계정 영역에서 닉네임+비밀번호로 가입·로그인함(account.js). 프로필 저장은 아직 이 브라우저에만 됨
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
  const picker = document.querySelector("#camp-profile-picker");
  const grid = document.querySelector("#camp-profile-picker-grid");
  const pickerEmpty = document.querySelector("#camp-profile-picker-empty");
  const status = document.querySelector("#camp-profile-status");
  const saveButton = document.querySelector("#camp-profile-save");
  const store = window.PhynicsStore;
  const account = window.PhynicsAccount;
  const accountForm = document.querySelector("#camp-account-form");
  const accountName = document.querySelector("#camp-account-name");
  const accountPassword = document.querySelector("#camp-account-password");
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
   * @returns {{name: string, avatar?: string}} avatar는 PNG 데이터 주소
   */
  function summary(state) {
    const robot = state.robots.find(item => item.id === state.profile?.avatarRobotId);
    const saved = readImage();
    return { name: state.profile?.name || defaultName, avatar: imageMatches(saved, robot) ? saved.image : undefined };
  }

  /**
   * 아바타 칸을 선택한 로봇의 3D 전체 모습 또는 기본 아이콘으로 바꿈
   * 제작소와 같은 렌더러를 쓰므로 팝업이 열려 칸의 크기가 정해진 뒤에 불러야 함
   */
  function renderAvatar(robots) {
    const robot = robots.find(item => item.id === avatarRobotId);
    avatarCanvas.hidden = !robot;
    // 로봇이 없을 때만 아이콘을 보임. SVG는 hidden 속성이 안 먹어 style로 가림
    avatarIcon.style.display = robot ? "none" : "";
    if (!robot) {
      workshop.preview();
      return;
    }
    const ready = workshop.preview(avatarCanvas, new Map(robot.parts), robot.skin, false);
    if (!ready) {
      avatarCanvas.hidden = true;
      avatarIcon.style.display = "";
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

  /** 아바타 선택 목록의 버튼 하나를 만듦. robot이 없으면 기본 아이콘으로 되돌리는 버튼임 */
  function pickerButton(label, robot) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(robot?.id === avatarRobotId));
    /** 고른 아바타를 칸에 반영하고 목록을 닫음. 저장은 저장 버튼에서 함 */
    button.addEventListener("click", () => {
      avatarRobotId = robot?.id;
      renderAvatar(store.sync().robots);
      closePicker();
      avatarButton.focus({ preventScroll: true });
    });
    return button;
  }

  /** 아바타 선택 목록을 닫음 */
  function closePicker() {
    picker.hidden = true;
    avatarButton.setAttribute("aria-expanded", "false");
  }

  /** 아바타 선택 목록을 열고 만든 로봇을 나열함. 첫 칸은 기본 아이콘으로 되돌리는 버튼임 */
  function openPicker() {
    const robots = store.sync().robots;
    grid.replaceChildren(pickerButton("기본", undefined),
      ...robots.map(robot => pickerButton(robotsView.displayName({ robot, draft: false }), robot)));
    pickerEmpty.hidden = robots.length > 0;
    picker.hidden = false;
    avatarButton.setAttribute("aria-expanded", "true");
  }

  /** 닉네임과 아바타를 저장함. 둘 다 비면 프로필 기록을 지움 */
  function save() {
    const state = store.sync();
    const name = nameInput.value.trim().slice(0, store.profileNameMax);
    const robot = state.robots.find(item => item.id === avatarRobotId);
    const profile = {};
    if (name) profile.name = name;
    if (robot) profile.avatarRobotId = robot.id;
    const next = { ...state };
    if (profile.name || profile.avatarRobotId) next.profile = profile;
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
    accountForm.hidden = Boolean(user);
    accountUser.hidden = !user;
    accountUserName.textContent = user?.nickname ?? "";
    accountPassword.value = "";
  }

  /**
   * 가입 또는 로그인을 요청하고 결과를 계정 영역에 보임
   * 요청 중에는 중복 입력을 막으려고 버튼을 잠금
   */
  async function submitAccount(action) {
    const buttons = accountForm.querySelectorAll("button");
    const nickname = accountName.value.trim();
    accountStatus.textContent = account.configured() ? "" : "서버 연결 전입니다. 아직 가입·로그인할 수 없습니다.";
    if (!account.configured()) return;
    for (const button of buttons) button.disabled = true;
    const result = await account[action](nickname, accountPassword.value);
    for (const button of buttons) button.disabled = false;
    accountStatus.textContent = result.ok ? "" : result.message;
    if (result.ok) renderAccount();
  }

  /** 로그아웃하고 계정 영역을 입력 상태로 되돌림 */
  async function signOutAccount() {
    await account.signOut();
    accountStatus.textContent = "";
    renderAccount();
  }

  /** 저장된 프로필을 팝업에 채우고 캠프 위에 엶. 저장하지 않고 닫으면 변경은 버려짐 */
  function open() {
    const state = store.sync();
    nameInput.value = state.profile?.name ?? "";
    avatarRobotId = state.robots.some(robot => robot.id === state.profile?.avatarRobotId)
      ? state.profile.avatarRobotId : undefined;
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
  }

  nameInput.maxLength = store.profileNameMax;
  nameInput.placeholder = defaultName;
  avatarButton.addEventListener("click", () => (picker.hidden ? openPicker() : closePicker()));
  saveButton.addEventListener("click", save);
  accountForm.addEventListener("submit", event => {
    event.preventDefault();
    submitAccount("signIn");
  });
  document.querySelector("#camp-account-signup").addEventListener("click", () => submitAccount("signUp"));
  document.querySelector("#camp-account-signout").addEventListener("click", signOutAccount);
  element.addEventListener("close", release);
  window.PhynicsHomeProfile = { element, open, summary };
})();
