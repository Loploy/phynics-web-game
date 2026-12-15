/**
 * 게임 전용 계정(닉네임 + 비밀번호) 가입·로그인
 *
 * 서버는 Supabase 인증(REST)만 보관함으로 쓰고 화면과 규칙은 이 게임이 직접 정함
 * Supabase 인증은 이메일을 요구하므로 닉네임을 가짜 이메일로 바꿔 보냄(사용자에게는 보이지 않음)
 * 이메일이 없어 비밀번호를 잊으면 복구할 수 없음. 이메일 인증은 Supabase 설정에서 꺼 둬야 함
 * 서버 주소와 공개 키가 비어 있으면 서버 연결 전 상태로 동작하지 않음
 *
 * 사용처: home-lab-profile.js(프로필 팝업의 가입·로그인 영역)
 */
(() => {
  "use strict";

  // Supabase 프로젝트 설정. 프로젝트를 만든 뒤 채움. 공개 키(anon)는 공개돼도 되는 값임
  const config = {
    url: "",
    anonKey: ""
  };
  // 닉네임 → 이메일 변환에 쓰는 가짜 도메인. 서버가 도메인 형식을 거부하면 바꿈
  const emailDomain = "yesrain.game";
  // 닉네임: 한글·영문·숫자 2~10자. 공백과 기호는 막아 이메일 변환과 도배를 단순하게 함
  const nicknamePattern = /^[가-힣a-zA-Z0-9]{2,10}$/;
  // 비밀번호 최소 길이. Supabase 기본 최소값(6)과 맞춤
  const passwordMin = 6;
  const passwordMax = 72;
  const sessionKey = "phynics-account-v1";

  /** 서버 주소와 공개 키가 채워져 있는지 */
  function configured() {
    return Boolean(config.url && config.anonKey);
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

  /**
   * 닉네임을 서버용 가짜 이메일로 바꿈
   * 한글은 이메일에 쓸 수 없어 UTF-8 바이트를 16진수로 바꿔 씀. 영문은 대소문자를 구분하지 않음
   * 10자 한글이면 앞 글자 u 포함 61자로 이메일 앞부분 한도(64자) 안에 들어옴
   */
  function toEmail(nickname) {
    const bytes = new TextEncoder().encode(nickname.toLowerCase());
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
    return `u${hex}@${emailDomain}`;
  }

  /** 저장된 로그인 정보를 읽음. 없거나 깨졌으면 undefined */
  function current() {
    try {
      const saved = JSON.parse(localStorage.getItem(sessionKey));
      return saved && typeof saved.nickname === "string" && typeof saved.accessToken === "string" ? saved : undefined;
    } catch {
      return undefined;
    }
  }

  /** 서버 인증 API를 부르고 { ok, body } 를 돌려줌. 네트워크 오류는 ok false */
  async function request(path, payload) {
    try {
      const response = await fetch(`${config.url}/auth/v1/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: config.anonKey },
        body: JSON.stringify(payload)
      });
      const body = await response.json().catch(() => ({}));
      return { ok: response.ok, body };
    } catch {
      return { ok: false, body: {}, network: true };
    }
  }

  /** 서버 응답을 사용자에게 보여 줄 문구로 바꿈 */
  function errorText(result, action) {
    if (result.network) return "서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.";
    const code = result.body.error_code ?? result.body.code ?? "";
    const message = String(result.body.msg ?? result.body.error_description ?? result.body.message ?? "");
    if (action === "signup" && (code === "user_already_exists" || /already registered/i.test(message))) {
      return "이미 쓰고 있는 닉네임입니다.";
    }
    if (action === "signin" && (code === "invalid_credentials" || /invalid login/i.test(message))) {
      return "닉네임 또는 비밀번호가 맞지 않습니다.";
    }
    if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit") return "잠시 후 다시 시도해 주세요.";
    return action === "signup" ? "가입하지 못했습니다." : "로그인하지 못했습니다.";
  }

  /** 서버가 준 토큰을 이 브라우저에 저장함 */
  function remember(nickname, body) {
    const session = {
      nickname, userId: body.user?.id, accessToken: body.access_token, refreshToken: body.refresh_token
    };
    try {
      localStorage.setItem(sessionKey, JSON.stringify(session));
    } catch {
      // 저장소가 막혀 있으면 이 탭에서만 로그인이 유지되지 않음. 가입 자체는 성공이므로 진행함.
    }
    return session;
  }

  /**
   * 가입함. 이메일 인증을 끈 서버면 토큰이 바로 와서 로그인까지 됨
   *
   * @returns {Promise<{ok: boolean, message?: string, session?: object}>}
   */
  async function signUp(nickname, password) {
    const invalid = validate(nickname, password);
    if (invalid) return { ok: false, message: invalid };
    if (!configured()) return { ok: false, message: "서버 연결 전입니다." };
    const result = await request("signup", { email: toEmail(nickname), password, data: { nickname } });
    if (!result.ok) return { ok: false, message: errorText(result, "signup") };
    // 토큰이 없으면 서버가 이메일 인증을 켜 둔 것. 가짜 이메일로는 인증할 수 없어 로그인 불가
    if (!result.body.access_token) return { ok: false, message: "서버 설정에서 이메일 인증을 꺼야 합니다." };
    return { ok: true, session: remember(nickname, result.body) };
  }

  /** 로그인함. 결과 형식은 signUp과 같음 */
  async function signIn(nickname, password) {
    const invalid = validate(nickname, password);
    if (invalid) return { ok: false, message: invalid };
    if (!configured()) return { ok: false, message: "서버 연결 전입니다." };
    const result = await request("token?grant_type=password", { email: toEmail(nickname), password });
    if (!result.ok) return { ok: false, message: errorText(result, "signin") };
    return { ok: true, session: remember(nickname, result.body) };
  }

  /** 로그아웃함. 이 브라우저의 로그인 정보를 지우고, 서버 쪽 세션 종료는 실패해도 무시함 */
  async function signOut() {
    const saved = current();
    try {
      localStorage.removeItem(sessionKey);
    } catch {
      // 지우지 못해도 화면에서는 로그아웃 상태로 보냄.
    }
    if (!saved || !configured()) return;
    try {
      await fetch(`${config.url}/auth/v1/logout`, {
        method: "POST", headers: { apikey: config.anonKey, Authorization: `Bearer ${saved.accessToken}` }
      });
    } catch {
      // 서버 세션은 만료되면 사라지므로 무시함.
    }
  }

  window.PhynicsAccount = { configured, validate, toEmail, current, signUp, signIn, signOut, config };
})();
