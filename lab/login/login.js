/**
 * 로그인 화면 시안의 동작: 로그인·가입 탭 전환과 입력 검사 문구 확인
 * 서버는 연결하지 않음. 검사는 src/account.js의 규칙을 그대로 써서 문구가 게임과 같음
 * 비회원으로 시작은 게임 첫 화면으로 이동함
 */
(() => {
  "use strict";

  const account = window.PhynicsAccount;
  const tabs = { signin: document.querySelector("#tab-signin"), signup: document.querySelector("#tab-signup") };
  const form = document.querySelector("#login-form");
  const name = document.querySelector("#login-name");
  const password = document.querySelector("#login-password");
  const confirmRow = document.querySelector("#login-confirm-row");
  const confirm = document.querySelector("#login-confirm");
  const note = document.querySelector("#login-note");
  const message = document.querySelector("#login-message");
  const submit = document.querySelector("#login-submit");
  let mode = "signin";

  /** 로그인/가입 모드를 바꿈. 가입에는 비밀번호 확인과 복구 불가 안내가 붙음 */
  function setMode(next) {
    mode = next;
    for (const [key, tab] of Object.entries(tabs)) tab.setAttribute("aria-selected", String(key === mode));
    const signup = mode === "signup";
    confirmRow.hidden = !signup;
    note.hidden = !signup;
    submit.textContent = signup ? "가입하고 시작" : "로그인";
    password.autocomplete = signup ? "new-password" : "current-password";
    message.textContent = "";
    for (const input of [name, password, confirm]) input.removeAttribute("aria-invalid");
  }

  /** 입력 검사 결과를 보임. 틀린 칸에 표시를 달고 문구를 띄움 */
  function check() {
    const text = account.validate(name.value.trim(), password.value);
    name.toggleAttribute("aria-invalid", false);
    password.toggleAttribute("aria-invalid", false);
    confirm.toggleAttribute("aria-invalid", false);
    if (text) {
      (text.startsWith("닉네임") ? name : password).setAttribute("aria-invalid", "true");
      return text;
    }
    if (mode === "signup" && confirm.value !== password.value) {
      confirm.setAttribute("aria-invalid", "true");
      return "비밀번호가 서로 다릅니다.";
    }
    return "";
  }

  tabs.signin.addEventListener("click", () => setMode("signin"));
  tabs.signup.addEventListener("click", () => setMode("signup"));
  form.addEventListener("submit", event => {
    event.preventDefault();
    const text = check();
    message.textContent = text || "시안이라 서버에는 연결하지 않았습니다.";
  });
  document.querySelector("#login-guest").addEventListener("click", () => {
    location.href = "../../index.html";
  });
})();
