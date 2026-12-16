/**
 * 게임 전용 계정(닉네임 + 비밀번호) 가입·로그인과 저장 동기화
 *
 * 이 게임 서버(server/)의 /api를 부름. 게임 파일을 내려 주는 서버와 같은 주소라 주소 설정이 필요 없음
 * 이메일이 없어 비밀번호를 잊으면 복구할 수 없음
 * 정적 호스팅(github.io)이나 file:// 로 열었을 때는 서버가 없어 동작하지 않음
 *
 * 저장 동기화: 로그인하면 서버 저장과 이 기기 저장을 맞춘 뒤, 30초마다 바뀐 저장을 서버에 올림
 * 서버는 저장에 버전을 매겨 다른 기기가 먼저 저장했으면 덮어쓰지 않고 거절함
 *
 * 사용처: home-lab-profile.js(프로필 팝업의 가입·로그인 영역)
 */
(() => {
  "use strict";

  // 서버가 없는 환경(github.io, file://)이면 false. 테스트에서는 직접 바꿈
  const config = {
    enabled: typeof location === "undefined"
      || (/^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname))
  };
  // 닉네임: 한글·영문·숫자 2~10자. 서버(server.js)와 같은 규칙임
  const nicknamePattern = /^[가-힣a-zA-Z0-9]{2,10}$/;
  const passwordMin = 6;
  const passwordMax = 72;
  const sessionKey = "phynics-account-v1";
  // 게임 저장이 들어 있는 키(store.js)와 서버 버전을 기억하는 키
  const gameSaveKey = "phynics-excavation-v1";
  const syncKey = "phynics-sync-v1";
  // 로그인 화면에서 "비회원으로 시작"을 누른 기기 표시. 있으면 로그인 화면을 다시 띄우지 않음
  const guestKey = "phynics-guest-v1";
  // 바뀐 저장을 서버에 올리는 주기: 10초(보험용). 평소에는 저장이 바뀐 뒤 changeDelayMs 만에 올림
  const syncIntervalMs = 10000;
  // 저장이 바뀐 뒤 서버에 올리기까지 모으는 시간: 2초. 연속 조작마다 요청이 가지 않게 함
  const changeDelayMs = 2000;
  // store.js가 저장에 성공할 때마다 window로 보내는 신호 이름
  const savedEvent = "phynics:saved";

  let syncTimer;
  let changeTimer;
  let listening = false;
  let syncPaused = false;
  let syncMessage = "";

  /** 서버를 쓸 수 있는 환경인지 */
  function configured() {
    return config.enabled;
  }

  /**
   * 닉네임과 비밀번호가 규칙에 맞는지 검사함
   *
   * @returns {string|undefined} 틀리면 안내 문구, 맞으면 undefined
   */
  function validate(nickname, password) {
    if (!nicknamePattern.test(nickname)) return "닉네임은 한글·영문·숫자 2~10자로 적어 주세요.";
    if (typeof password !== "string" || password.length < passwordMin) return `비밀번호는 ${passwordMin}자 이상 적어 주세요.`;
    if (password.length > passwordMax) return `비밀번호는 ${passwordMax}자 이하로 적어 주세요.`;
    return undefined;
  }

  /** 저장된 로그인 정보를 읽음. 없거나 깨졌으면 undefined */
  function current() {
    try {
      const saved = JSON.parse(localStorage.getItem(sessionKey));
      return saved && typeof saved.nickname === "string" && typeof saved.token === "string" ? saved : undefined;
    } catch {
      return undefined;
    }
  }

  /** 비회원으로 시작하기를 골랐는지 */
  function isGuest() {
    try {
      return localStorage.getItem(guestKey) === "1";
    } catch {
      return false;
    }
  }

  /** 비회원으로 시작하기를 골랐다고 기억함. 로그아웃하면 지워져 다음에 로그인 화면이 다시 뜸 */
  function markGuest() {
    try {
      localStorage.setItem(guestKey, "1");
    } catch {
      // 기억하지 못하면 다음에 로그인 화면이 한 번 더 뜰 뿐임.
    }
  }

  /** 이 기기의 게임 저장을 지움. 로그아웃할 때 다음 사람에게 남지 않게 하며, 호출 뒤에는 새로고침해야 함 */
  function clearLocalSave() {
    try {
      localStorage.removeItem(gameSaveKey);
    } catch {
      // 지우지 못해도 새로고침 뒤 로그인 정보가 없으니 다시 로그인하게 됨.
    }
  }

  /** 이 기기에 저장된 게임 데이터가 있는지. 있으면 로그인하지 않아도 비회원으로 이어서 함 */
  function hasLocalSave() {
    return Boolean(readLocalSave());
  }

  /** 서버 API를 부르고 { ok, status, body } 를 돌려줌. 네트워크 오류는 ok false, network true */
  async function request(method, path, payload, token) {
    try {
      const response = await fetch(`/api/${path}`, {
        method,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: payload === undefined ? undefined : JSON.stringify(payload)
      });
      const body = await response.json().catch(() => ({}));
      return { ok: response.ok, status: response.status, body };
    } catch {
      return { ok: false, status: 0, body: {}, network: true };
    }
  }

  /** 서버 응답을 사용자에게 보여 줄 문구로 바꿈 */
  function errorText(result, action) {
    if (result.network) return "서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.";
    const code = result.body.error;
    if (code === "nickname_taken") return "이미 쓰고 있는 닉네임입니다.";
    if (code === "invalid_credentials") return "닉네임 또는 비밀번호가 맞지 않습니다.";
    if (code === "invalid_nickname") return "닉네임은 한글·영문·숫자 2~10자로 적어 주세요.";
    if (code === "invalid_password") return `비밀번호는 ${passwordMin}~${passwordMax}자로 적어 주세요.`;
    if (code === "too_many_attempts" || result.status === 429) return "시도가 너무 많습니다. 잠시 후 다시 해 주세요.";
    return action === "signup" ? "가입하지 못했습니다." : "로그인하지 못했습니다.";
  }

  /** 서버가 준 토큰을 이 브라우저에 저장함 */
  function remember(body) {
    const session = { nickname: body.nickname, token: body.token };
    try {
      localStorage.setItem(sessionKey, JSON.stringify(session));
    } catch {
      // 저장소가 막혀 있으면 이 탭에서만 로그인이 유지되지 않음. 가입 자체는 성공이므로 진행함.
    }
    return session;
  }

  /** 가입·로그인 공통 처리. 성공하면 로그인 정보를 저장하고 저장 동기화를 시작함 */
  async function authenticate(action, nickname, password) {
    const invalid = validate(nickname, password);
    if (invalid) return { ok: false, message: invalid };
    if (!configured()) return { ok: false, message: "서버 연결 전입니다." };
    const result = await request("POST", action === "signup" ? "signup" : "login", { nickname, password });
    if (!result.ok) return { ok: false, message: errorText(result, action) };
    const session = remember(result.body);
    syncPaused = false;
    return { ok: true, session };
  }

  /**
   * 가입함. 성공하면 바로 로그인된 상태가 됨
   *
   * @returns {Promise<{ok: boolean, message?: string, session?: object}>}
   */
  function signUp(nickname, password) {
    return authenticate("signup", nickname, password);
  }

  /** 로그인함. 결과 형식은 signUp과 같음 */
  function signIn(nickname, password) {
    return authenticate("signin", nickname, password);
  }

  /** 로그아웃함. 이 브라우저의 로그인 정보를 지우고, 서버 쪽 세션 종료는 실패해도 무시함 */
  async function signOut() {
    const saved = current();
    stopSync();
    try {
      localStorage.removeItem(sessionKey);
      localStorage.removeItem(syncKey);
      localStorage.removeItem(guestKey);
    } catch {
      // 지우지 못해도 화면에서는 로그아웃 상태로 보냄.
    }
    if (saved && configured()) await request("POST", "logout", {}, saved.token);
  }

  /**
   * 저장된 로그인이 서버에서 아직 유효한지 확인함
   * 서버가 무효(401)라고 하면 이 기기의 로그인 정보를 지움. 네트워크 오류는 유효한 것으로 봄(오프라인에서도 게임은 계속함)
   *
   * @returns {Promise<boolean>} 로그인 상태를 유지해도 되면 true
   */
  async function verify() {
    const session = current();
    if (!session) return false;
    if (!configured()) return true;
    const result = await request("GET", "save", undefined, session.token);
    if (result.status === 401) {
      stopSync();
      try {
        localStorage.removeItem(sessionKey);
        localStorage.removeItem(syncKey);
      } catch {
        // 지우지 못하면 다음 접속에서 다시 확인함.
      }
      return false;
    }
    return true;
  }

  /** 마지막으로 서버와 맞춘 버전을 읽음. 없으면 0 */
  function readVersion() {
    try {
      const version = JSON.parse(localStorage.getItem(syncKey))?.version;
      return Number.isSafeInteger(version) ? version : 0;
    } catch {
      return 0;
    }
  }

  /** 동기화 기록(버전·저장 원문·운영자 수정 시각)을 읽음. 없거나 깨졌으면 빈 객체 */
  function readSyncRecord() {
    try {
      return JSON.parse(localStorage.getItem(syncKey)) ?? {};
    } catch {
      return {};
    }
  }

  /** 동기화 기록의 일부 항목만 바꿔 저장함. 나머지 항목은 그대로 둠 */
  function updateSyncRecord(patch) {
    try {
      localStorage.setItem(syncKey, JSON.stringify({ ...readSyncRecord(), ...patch }));
    } catch {
      // 기록하지 못하면 다음 동기화에서 한 번 더 올릴 뿐임.
    }
  }

  /** 서버와 맞춘 버전과 그때 올린 저장 원문을 기록함. 원문은 "바뀐 게 있는지" 비교하는 데 씀 */
  function writeVersion(version, raw) {
    updateSyncRecord({ version, raw });
  }

  /** 이 기기가 마지막으로 확인한, 운영자가 저장을 바꾼 시각. 없으면 null */
  function readAdminAt() {
    return readSyncRecord().adminAt ?? null;
  }

  /** 이 기기의 게임 저장 원문. 없으면 null */
  function readLocalSave() {
    try {
      return localStorage.getItem(gameSaveKey);
    } catch {
      return null;
    }
  }

  /**
   * 서버 저장이 운영자 수정으로 바뀌었으면 이 기기 저장을 서버 것으로 바꾸고 새로고침함
   * 운영자 수정 시각(adminAt)이 이 기기가 알던 값과 다를 때만 운영자 수정으로 봄
   *
   * @param {{save?: object|null, version?: number, adminAt?: number|null}} body 서버 응답(충돌 응답 또는 저장 조회 응답)
   * @returns {boolean} 서버 저장을 받아 새로고침했으면 true
   */
  function adoptAdminEdit(body) {
    if (!body?.adminAt || body.adminAt === readAdminAt() || !body.save) return false;
    const raw = JSON.stringify(body.save);
    try {
      localStorage.setItem(gameSaveKey, raw);
    } catch {
      return false;
    }
    updateSyncRecord({ version: body.version, raw, adminAt: body.adminAt });
    location.reload();
    return true;
  }

  // 바뀐 게 없을 때 운영자 수정을 확인하는 간격: 30초. 이 기기에서 아무것도 안 해도 수정이 반영되게 함
  const remoteCheckMs = 30000;
  let lastRemoteCheck = 0;

  /** 서버 저장을 조회해 운영자 수정이 있었는지 확인함. 간격을 두고 부름 */
  async function checkRemote() {
    const session = current();
    if (!session || Date.now() - lastRemoteCheck < remoteCheckMs) return;
    lastRemoteCheck = Date.now();
    const result = await request("GET", "save", undefined, session.token);
    if (result.ok) adoptAdminEdit(result.body);
  }

  /** 주기마다 부름: 바뀐 저장을 올리고, 올릴 게 없으면 운영자 수정 여부를 확인함 */
  async function tick() {
    const pushed = await pushSave();
    if (pushed.ok && pushed.skipped) await checkRemote();
  }

  // 올리는 요청을 한 줄로 세우는 약속. 요청이 겹치면 뒤 요청이 앞 요청이 올린 서버 버전을 모른 채
  // 같은 기준 버전으로 올려 서버가 충돌(409)로 거절하고 동기화가 멈추므로, 앞 요청이 끝난 뒤에 보냄
  let pushQueue = Promise.resolve();

  /**
   * 바뀐 저장이 있으면 서버에 올림. 요청이 겹치지 않게 순서대로 보냄
   * 버전이 어긋나면(다른 기기가 먼저 저장) 올리지 않고 멈춤
   *
   * @returns {Promise<{ok: boolean, skipped?: boolean, conflict?: boolean}>}
   */
  function pushSave() {
    const run = pushQueue.then(pushNow, pushNow);
    pushQueue = run.catch(() => {});
    return run;
  }

  /** 실제로 서버에 올리는 한 번의 요청. pushSave가 순서를 맞춰 부름 */
  async function pushNow() {
    const session = current();
    const raw = readLocalSave();
    if (!session || !raw) return { ok: false, skipped: true };
    // 충돌·만료로 멈춘 뒤에는 올리지 못함. 로그아웃할 때 저장하지 못한 변경이 있다고 알리려고 구분함
    if (syncPaused) return { ok: false, skipped: true, paused: true };
    let last;
    try {
      last = JSON.parse(localStorage.getItem(syncKey));
    } catch {
      last = undefined;
    }
    if (last?.raw === raw) return { ok: true, skipped: true };
    let save;
    try {
      save = JSON.parse(raw);
    } catch {
      return { ok: false, skipped: true };
    }
    const result = await request("PUT", "save", { save, baseVersion: readVersion() }, session.token);
    if (result.ok) {
      writeVersion(result.body.version, raw);
      syncMessage = "";
      return { ok: true };
    }
    if (result.status === 409) {
      // 운영자가 저장을 바꾼 경우: 이 기기 변경보다 운영자 수정이 우선이므로 서버 저장을 받아 감
      if (adoptAdminEdit(result.body)) return { ok: false, adminEdited: true, reloaded: true };
      // 다른 기기가 먼저 저장함. 덮어쓰지 않도록 동기화를 멈추고 다시 로그인하면 고르게 함
      syncPaused = true;
      syncMessage = "다른 기기에서 저장한 데이터가 있어 동기화를 멈췄습니다. 다시 로그인해 주세요.";
      return { ok: false, conflict: true };
    }
    if (result.status === 401) {
      syncPaused = true;
      syncMessage = "로그인이 만료됐습니다. 다시 로그인해 주세요.";
    }
    return { ok: false };
  }

  // 이 기기와 계정에 서로 다른 저장이 있을 때 어느 쪽으로 할지 묻는 함수. login-screen.js가 팝업으로 바꿔 끼움
  // 기본값은 브라우저 확인창이며, 확인이면 계정 데이터, 취소면 이 기기 데이터를 고른 것으로 봄
  let chooser = async () => (window.confirm(
    "이 기기의 게임과 계정의 게임이 다릅니다.\n[확인] 계정 데이터로 시작 (이 기기의 게임은 사라짐)\n[취소] 이어서 하기 (계정의 저장은 사라짐)"
  ) ? "account" : "device");

  /** 어느 쪽 데이터로 할지 묻는 함수를 바꿈. 함수는 { local, server }를 받아 "device" | "account" | "fresh"를 돌려줌 */
  function setChooser(fn) {
    chooser = fn;
  }

  /** 저장 원문을 읽어 객체로 바꿈. 깨졌으면 undefined */
  function parseSave(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  /**
   * 로그인 직후 서버 저장과 이 기기 저장을 맞춤
   * - 이 기기에 저장이 없으면 계정 저장을 받음
   * - 계정에 저장이 없으면(새 계정) 이 기기 저장이 있을 때 이어서 할지(계정에 올림) 새로 시작할지(이 기기 저장 삭제) 고름
   * - 둘이 같으면 아무것도 묻지 않음
   * - 둘 다 있고 다르면 사용자가 고름: 이어서 하기(이 기기 → 계정) / 계정 데이터로 시작 / 새로 시작(둘 다 지움)
   * 이 기기 저장을 바꾸면 화면이 옛 상태를 들고 있으므로 새로고침함
   *
   * @returns {Promise<{ok: boolean, reloaded?: boolean, message?: string}>}
   */
  async function syncAfterLogin() {
    const session = current();
    if (!session || !configured()) return { ok: false };
    const result = await request("GET", "save", undefined, session.token);
    if (!result.ok) return { ok: false, message: "서버 저장을 불러오지 못했습니다." };
    const raw = readLocalSave();
    const server = result.body.save;
    const serverRaw = server ? JSON.stringify(server) : null;
    const version = result.body.version;
    // 로그인 시점의 운영자 수정 시각을 알아 둠. 이후 이 값과 다르면 운영자가 저장을 바꾼 것으로 봄
    updateSyncRecord({ adminAt: result.body.adminAt ?? null });

    // 계정에 저장이 없는 경우(새 가입 등): 이 기기에 게임이 있으면 가져갈지 새로 시작할지 고름
    if (!server) {
      writeVersion(0, null);
      if (raw && (await chooser({ local: parseSave(raw), server: null })) === "fresh") {
        clearLocalSave();
        location.reload();
        return { ok: true, reloaded: true };
      }
      if (raw) await pushSave();
      startSync();
      return { ok: true };
    }
    if (raw && raw === serverRaw) {
      writeVersion(version, serverRaw);
      startSync();
      return { ok: true };
    }

    // 이 기기에 저장이 없으면 계정 저장을 받고, 있으면 사용자가 고름
    const choice = raw ? await chooser({ local: parseSave(raw), server }) : "account";

    if (choice === "device") {
      // 이 기기 저장으로 계정을 덮어씀: 서버의 현재 버전을 기준으로 올림
      writeVersion(version, null);
      await pushSave();
      startSync();
      return { ok: true };
    }
    if (choice === "fresh") {
      // 둘 다 버리고 빈 게임으로 시작함. 서버를 먼저 비워야 새로고침 뒤 옛 계정 저장이 되살아나지 않음
      const cleared = await request("PUT", "save", { save: {}, baseVersion: version }, session.token);
      if (!cleared.ok) return { ok: false, message: "새로 시작하지 못했습니다. 다시 시도해 주세요." };
      clearLocalSave();
      writeVersion(cleared.body.version, null);
      location.reload();
      return { ok: true, reloaded: true };
    }
    try {
      localStorage.setItem(gameSaveKey, serverRaw);
    } catch {
      return { ok: false, message: "이 기기에 저장하지 못했습니다." };
    }
    writeVersion(version, serverRaw);
    location.reload();
    return { ok: true, reloaded: true };
  }

  /**
   * 게임 저장이 바뀔 때마다(2초 모아서), 10초마다, 화면을 숨길 때 바뀐 저장을 서버에 올림. 이미 시작했으면 무시함
   * 바뀔 때마다 올리는 것이 기본이고, 10초 주기는 그 신호를 놓쳤을 때의 보험임
   */
  function startSync() {
    if (syncTimer || !current() || !configured()) return;
    syncTimer = setInterval(tick, syncIntervalMs);
    if (listening || typeof document === "undefined") return;
    // 같은 이벤트 연결이 겹치면 요청이 중복되므로 한 번만 연결함
    listening = true;
    document.addEventListener("visibilitychange", () => { if (document.hidden) pushSave(); });
    window.addEventListener(savedEvent, () => {
      if (!syncTimer) return;
      clearTimeout(changeTimer);
      changeTimer = setTimeout(pushSave, changeDelayMs);
    });
  }

  /** 동기화를 멈춤 */
  function stopSync() {
    clearTimeout(changeTimer);
    clearInterval(syncTimer);
    syncTimer = undefined;
  }

  /** 동기화가 멈춘 이유 문구. 정상이면 빈 문자열 */
  function syncStatus() {
    return syncMessage;
  }

  // 이미 로그인된 상태로 열었으면 저장 동기화를 이어감
  if (typeof document !== "undefined" && configured() && current()) startSync();

  window.PhynicsAccount = {
    configured, validate, current, verify, isGuest, hasLocalSave, clearLocalSave, setChooser, markGuest, signUp, signIn, signOut, syncAfterLogin, pushSave, syncStatus, config
  };
})();
