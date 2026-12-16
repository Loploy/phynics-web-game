/**
 * 첫 화면 로그인
 *
 * 처음 접속했을 때 가입·로그인 화면을 먼저 보여 줌. 로그인하거나 "비회원으로 시작"을 누르면 캠프로 들어감
 * 아래 경우에는 화면을 띄우지 않음
 * - 이미 로그인했거나(저장된 로그인 정보가 있으면 바로 들어감), 이 기기에서 비회원으로 시작을 한 번 골랐을 때
 * - 로그인은 안 했어도 이 기기에 게임 데이터가 있을 때(비회원으로 이어서 함)
 * 저장된 로그인이 서버에서 만료·삭제됐으면(401) 그때 로그인 화면을 보임
 * - 서버가 없는 환경(file://, github.io)이라 가입할 수 없을 때
 * - 개발용 테스트 메뉴(?menu=1)로 열었을 때
 * 로그아웃하면 비회원 표시가 지워져 다음 접속에 다시 뜸(account.js)
 *
 * 마크업은 index.html의 #login-screen, 계정 처리는 account.js를 사용함
 */
(() => {
  "use strict";

  const account = window.PhynicsAccount;
  const screen = document.querySelector("#login-screen");
  const logoutScreen = document.querySelector("#logout-screen");
  if (!account || !screen) return;

  const choice = document.querySelector("#sync-choice");
  if (choice) account.setChooser(askDataChoice);

  /** 저장 하나를 한 줄로 설명함. 팝업에서 어느 쪽이 어느 쪽인지 알아보게 하기 위함 */
  function describeSave(save) {
    const coins = Number.isFinite(save?.coins) ? save.coins : 0;
    const robots = Array.isArray(save?.robots) ? save.robots.length : 0;
    // counts는 부품 ID별 보유 수량이라 값을 모두 더하면 가지고 있는 부품 개수임. 어떤 부품인지는 보이지 않음
    const parts = Object.values(save?.counts ?? {}).reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0), 0);
    return `코인 ${coins.toLocaleString("ko-KR")} · 로봇 ${robots}개 · 부품 ${parts.toLocaleString("ko-KR")}개`;
  }

  /**
   * 이 기기와 계정에 서로 다른 저장이 있을 때 고르는 팝업
   * 이어서 하기(이 기기 → 계정) / 계정 데이터로 시작 / 새로 시작(양쪽 모두 지움)
   * 새로 시작은 되돌릴 수 없어 한 번 더 눌러야 실행됨. 다른 선택은 한 번에 실행됨
   * 바깥을 누르거나 Esc로는 닫히지 않음(고르지 않으면 어느 데이터도 바뀌지 않아야 하므로 반드시 고르게 함)
   *
   * @returns {Promise<"device"|"account"|"fresh">}
   */
  function askDataChoice({ local, server }) {
    return new Promise(resolve => {
      const deviceButton = choice.querySelector("#sc-device");
      const accountButton = choice.querySelector("#sc-account");
      const fresh = choice.querySelector("#sc-fresh");
      choice.querySelector("#sc-local").textContent = describeSave(local);
      // 계정에 저장이 없으면(새 계정) 계정 쪽 칸과 "계정 데이터로 시작"을 숨기고 설명을 바꿈
      const hasAccount = Boolean(server);
      choice.querySelector("#sc-server-box").hidden = !hasAccount;
      choice.querySelector("#sc-account").hidden = !hasAccount;
      choice.querySelector("#sc-sub-account").hidden = !hasAccount;
      choice.querySelector("#sc-compare").classList.toggle("sc-single", !hasAccount);
      choice.querySelector("#sc-lead").textContent = hasAccount
        ? "이 기기의 게임과 계정의 게임이 서로 달라요." : "이 기기에서 하던 게임이 있어요.";
      choice.querySelector("#sc-sub-device").textContent = hasAccount
        ? "이 기기의 게임을 계정에 저장해요. 계정에 있던 저장은 사라져요." : "하던 게임을 이 계정에 저장해요.";
      choice.querySelector("#sc-sub-fresh").textContent = hasAccount
        ? "이 기기와 계정의 게임이 모두 사라지고 처음부터 시작해요." : "하던 게임이 사라지고 처음부터 시작해요.";
      if (hasAccount) choice.querySelector("#sc-server").textContent = describeSave(server);
      fresh.textContent = "새로 시작";
      let armed = false;
      /** 고른 뒤 팝업을 닫고 결과를 돌려줌 */
      function done(value) {
        choice.close();
        deviceButton.onclick = accountButton.onclick = fresh.onclick = null;
        resolve(value);
      }
      deviceButton.onclick = () => done("device");
      accountButton.onclick = () => done("account");
      fresh.onclick = () => {
        if (!armed) {
          armed = true;
          fresh.textContent = "정말 새로 시작할까요? 한 번 더 누르세요";
          return;
        }
        done("fresh");
      };
      choice.oncancel = event => event.preventDefault();
      choice.showModal();
    });
  }

  // 로그아웃 화면을 최소한 이만큼은 보여 줌(너무 빨리 지나가면 무슨 일인지 알 수 없음)
  const logoutMinMs = 1200;
  let loggingOut = false;

  /**
   * 로그아웃함: 로그아웃 로딩 화면을 보이고 저장을 서버에 올린 뒤 로그인 정보와 이 기기의 게임 저장을 지우고 새로고침함
   * 새로고침하면 로그인 화면이 다시 뜸. 이 기기의 저장을 지우는 건 서버에 올라간 데이터라 안전하고, 다음 사용자에게 남지 않게 하기 위함
   * 서버에 올리지 못한 변경이 있으면 확인을 받고, 취소하면 로그인 상태로 되돌아감
   *
   * @returns {Promise<boolean>} 로그아웃을 진행했으면 true(곧 새로고침됨), 취소했으면 false
   */
  async function logout() {
    if (loggingOut || !logoutScreen) return false;
    loggingOut = true;
    logoutScreen.hidden = false;
    const started = Date.now();
    const pushed = await account.pushSave();
    const unsaved = !pushed.ok && (!pushed.skipped || pushed.paused);
    if (unsaved && !window.confirm("서버에 저장하지 못한 변경이 있습니다.\n그래도 로그아웃하면 이 기기의 변경이 사라집니다.\n로그아웃할까요?")) {
      logoutScreen.hidden = true;
      loggingOut = false;
      return false;
    }
    await account.signOut();
    const remaining = logoutMinMs - (Date.now() - started);
    if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
    account.clearLocalSave();
    window.location.reload();
    return true;
  }

  window.PhynicsLoginScreen = { logout };

  const testMenu = new URLSearchParams(window.location.search).has("menu");
  if (!account.configured()) return;

  const form = screen.querySelector("#ls-form");
  const tabs = screen.querySelectorAll(".ls-tab");
  const nameInput = screen.querySelector("#ls-name");
  const passwordInput = screen.querySelector("#ls-password");
  const confirmRow = screen.querySelector("#ls-confirm-row");
  const confirmInput = screen.querySelector("#ls-confirm");
  const hint = screen.querySelector("#ls-hint");
  const message = screen.querySelector("#ls-message");
  const submit = screen.querySelector("#ls-submit");
  const guest = screen.querySelector("#ls-guest");
  let mode = "signin";
  let busy = false;
  // 게임 안(프로필 팝업)에서 열었을 때 "돌아가기"를 누르면 부를 함수. 첫 화면에서 열었으면 없음
  let onBack;

  /** 가입 모드면 비밀번호 확인칸과 안내 문구를 보임. 오타로 계정을 잃지 않게 확인칸을 둠 */
  function setMode(next) {
    mode = next;
    for (const tab of tabs) tab.setAttribute("aria-selected", String(tab.dataset.mode === mode));
    const signup = mode === "signup";
    confirmRow.hidden = !signup;
    hint.hidden = !signup;
    submit.textContent = signup ? "가입하고 시작" : "로그인";
    passwordInput.autocomplete = signup ? "new-password" : "current-password";
    message.textContent = "";
  }

  /** 화면을 닫고 캠프로 넘어감 */
  function close() {
    screen.hidden = true;
    document.documentElement.style.removeProperty("overflow");
  }

  /** 요청 중에는 버튼을 잠가 중복 전송을 막음 */
  function setBusy(value) {
    busy = value;
    submit.disabled = value;
    guest.disabled = value;
  }

  /**
   * 가입 또는 로그인을 요청함
   * 성공하면 서버 저장과 이 기기 저장을 맞춘 뒤 닫음. 서버 저장을 받으면 새로고침되므로 그때는 닫지 않음
   */
  async function onSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const signup = mode === "signup";
    if (signup && passwordInput.value !== confirmInput.value) {
      message.textContent = "비밀번호가 서로 다릅니다.";
      return;
    }
    message.textContent = "";
    setBusy(true);
    const result = await account[signup ? "signUp" : "signIn"](nameInput.value.trim(), passwordInput.value);
    if (!result.ok) {
      message.textContent = result.message;
      setBusy(false);
      return;
    }
    const synced = await account.syncAfterLogin();
    if (synced.reloaded) return;
    // 캠프 상단의 닉네임을 로그인한 닉네임으로 바꿈
    document.querySelector("#camp-profile")?.dispatchEvent(new Event("camp:profile-saved"));
    setBusy(false);
    close();
  }

  for (const tab of tabs) tab.addEventListener("click", () => setMode(tab.dataset.mode));
  form.addEventListener("submit", onSubmit);
  guest.addEventListener("click", () => {
    if (onBack) {
      // 게임 안에서 연 경우: 비회원으로 정하는 게 아니라 하던 화면으로 돌아감
      const back = onBack;
      close();
      back();
      return;
    }
    account.markGuest();
    close();
  });

  /**
   * 로그인 화면을 보임
   * @param {{onBack?: Function}} [options] 게임 안에서 열 때 넘김. 비회원 버튼이 "돌아가기"로 바뀌고 누르면 onBack을 부름
   */
  function open(options = {}) {
    onBack = options.onBack;
    guest.textContent = onBack ? "돌아가기" : "비회원으로 시작";
    setMode("signin");
    screen.hidden = false;
    document.documentElement.style.overflow = "hidden";
    nameInput.focus({ preventScroll: true });
  }

  // 프로필 팝업의 "로그인 / 가입" 버튼이 부름
  window.PhynicsLoginScreen.open = open;

  // 시험 메뉴(?menu=1)에서는 첫 화면 로그인을 자동으로 띄우지 않음
  if (testMenu) return;

  if (account.current()) {
    // 로그인 정보가 저장돼 있으면 화면 없이 바로 들어가고, 서버에서 무효로 확인되면 그때 로그인 화면을 보임
    account.verify().then(valid => { if (!valid && !account.isGuest() && !account.hasLocalSave()) open(); });
  } else if (!account.isGuest() && !account.hasLocalSave()) {
    // 로그인은 안 했어도 이 기기에 게임 데이터가 있으면 비회원으로 바로 이어서 함
    open();
  }
})();
