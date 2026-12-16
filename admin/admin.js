/**
 * 관리자 페이지 동작
 *
 * 서버의 /api/admin/*를 불러 사용자 목록·상세(코인·부품·로봇)·비밀번호 초기화·삭제·변경 기록을 다룸
 * 관리자 로그인 토큰은 이 탭의 sessionStorage에만 두어 탭을 닫으면 사라짐
 * 화면에 쓰는 글은 모두 textContent로 넣음(닉네임 등이 HTML로 해석되지 않게 함)
 * 부품 이름은 게임의 catalog.js(전역 parts 목록)에서 가져옴
 */
(() => {
  "use strict";

  const tokenKey = "phynics-admin-token";
  const $ = selector => document.querySelector(selector);
  // 부품 ID → 이름. catalog.js가 만든 전역 parts 목록을 씀
  const partList = typeof parts === "undefined" ? [] : parts;
  const partName = new Map(partList.map(part => [part.id, part.label]));

  // 지금 열려 있는 사용자의 저장 상태. { nickname, save, version }
  let detail;
  // 상세 화면에서 로봇을 지운 목록(저장 전까지 화면에서만 바뀜)
  let draftRobots = [];

  /** 관리자 API를 부름. 로그인이 풀렸으면(401) 로그인 화면으로 돌아감 */
  async function api(method, path, body) {
    const token = sessionStorage.getItem(tokenKey);
    let response;
    try {
      response = await fetch(`/api/admin/${path}`, {
        method,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      return { ok: false, status: 0, body: { error: "network" } };
    }
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && path !== "login") showLogin("로그인이 만료됐습니다. 다시 로그인해 주세요.");
    return { ok: response.ok, status: response.status, body: data };
  }

  /** 서버 오류 코드를 사람이 읽는 말로 바꿈 */
  function errorText(result) {
    const code = result.body?.error;
    if (code === "network") return "서버에 연결하지 못했습니다.";
    if (code === "admin_disabled") return "서버에 관리자 비밀번호(ADMIN_PASSWORD)가 설정돼 있지 않습니다.";
    if (code === "invalid_credentials") return "비밀번호가 맞지 않습니다.";
    if (code === "too_many_attempts" || result.status === 429) return "시도가 너무 많습니다. 잠시 후 다시 해 주세요.";
    if (code === "invalid_password") return "비밀번호는 6~72자로 적어 주세요.";
    if (code === "invalid_save") return "저장 형식이 올바르지 않습니다.";
    if (code === "not_found") return "계정을 찾을 수 없습니다.";
    return "요청에 실패했습니다.";
  }

  /** 시각을 '월/일 시:분'으로 보임. 없으면 '-' */
  function when(time) {
    if (!time) return "-";
    return new Date(time).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  /** 글을 가진 요소를 만듦 */
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  /** 메시지 줄에 글을 보임. isError면 붉은색 */
  function say(node, text, isError = false) {
    node.textContent = text;
    node.classList.toggle("ad-error", isError);
  }

  // ───────── 로그인 ─────────

  /** 로그인 화면을 보임 */
  function showLogin(message = "") {
    sessionStorage.removeItem(tokenKey);
    $("#app").hidden = true;
    $("#login").hidden = false;
    say($("#login-message"), message, Boolean(message));
    $("#login-password").value = "";
  }

  /** 본 화면을 보이고 사용자 목록을 불러옴 */
  function showApp() {
    $("#login").hidden = true;
    $("#app").hidden = false;
    openTab("users");
  }

  $("#login-form").addEventListener("submit", async event => {
    event.preventDefault();
    const result = await api("POST", "login", { password: $("#login-password").value });
    if (!result.ok) return say($("#login-message"), errorText(result), true);
    sessionStorage.setItem(tokenKey, result.body.token);
    return showApp();
  });
  $("#logout").addEventListener("click", () => showLogin());

  // ───────── 탭 ─────────

  /** 탭을 바꿈. 사용자 탭은 목록, 기록 탭은 전체 기록을 새로 불러옴 */
  function openTab(name) {
    for (const button of document.querySelectorAll(".ad-tabs button")) {
      button.setAttribute("aria-selected", String(button.dataset.tab === name));
    }
    $("#view-users").hidden = name !== "users";
    $("#view-detail").hidden = true;
    $("#view-balance").hidden = name !== "balance";
    $("#view-audit").hidden = name !== "audit";
    if (name === "users") loadUsers();
    if (name === "balance") loadBalance();
    if (name === "audit") loadAudit($("#audit-filter").value.trim());
  }
  for (const button of document.querySelectorAll(".ad-tabs button")) {
    button.addEventListener("click", () => openTab(button.dataset.tab));
  }

  // ───────── 사용자 목록 ─────────

  /** 검색어에 맞는 사용자 목록을 불러와 그림 */
  async function loadUsers() {
    const q = $("#user-search").value.trim();
    const result = await api("GET", `users?q=${encodeURIComponent(q)}`);
    if (!result.ok) return;
    $("#user-count").textContent = `총 ${result.body.total}명`;
    const list = $("#user-list");
    list.replaceChildren();
    for (const user of result.body.users) {
      const item = el("li");
      const button = el("button");
      button.type = "button";
      const name = el("strong", user.nickname);
      if (user.adminAt) name.append(el("span", "운영자 수정", "ad-badge"));
      button.append(
        name,
        el("span", `코인 ${user.coins.toLocaleString("ko-KR")} · 로봇 ${user.robots}개 · 부품 ${user.parts.toLocaleString("ko-KR")}개`),
        el("span", `마지막 저장 ${when(user.updatedAt)} · 가입 ${when(user.createdAt)}`, "ad-muted")
      );
      button.addEventListener("click", () => openUser(user.nickname));
      item.append(button);
      list.append(item);
    }
  }
  $("#user-refresh").addEventListener("click", loadUsers);
  $("#user-search").addEventListener("input", () => { clearTimeout(loadUsers.timer); loadUsers.timer = setTimeout(loadUsers, 250); });

  // ───────── 사용자 상세 ─────────

  /** 사용자 한 명의 저장을 불러와 상세 화면을 보임 */
  async function openUser(nickname) {
    const result = await api("GET", `users/${encodeURIComponent(nickname)}`);
    if (!result.ok) return;
    detail = { nickname: result.body.nickname, save: result.body.save ?? {}, version: result.body.version };
    draftRobots = Array.isArray(detail.save.robots) ? [...detail.save.robots] : [];
    $("#view-users").hidden = true;
    $("#view-audit").hidden = true;
    $("#view-balance").hidden = true;
    $("#view-detail").hidden = false;
    $("#detail-name").textContent = detail.nickname;
    $("#detail-meta").textContent = `가입 ${when(result.body.createdAt)} · 마지막 저장 ${when(result.body.updatedAt)}`
      + (result.body.adminAt ? ` · 운영자 수정 ${when(result.body.adminAt)}` : "")
      + (result.body.save ? "" : " · 저장된 게임 없음");
    $("#detail-coins").value = Number.isFinite(detail.save.coins) ? detail.save.coins : 0;
    $("#detail-json").value = JSON.stringify(detail.save, null, 2);
    say($("#detail-message"), "");
    renderParts();
    renderRobots();
  }

  /** 부품 목록을 그림. 보유 수량 입력칸은 부품마다 하나이며, '가진 것만'과 검색어로 거름 */
  function renderParts() {
    const ownedOnly = $("#parts-owned-only").checked;
    const filter = $("#parts-filter").value.trim().toLowerCase();
    const counts = detail.save.counts ?? {};
    // 입력칸에 이미 적은 값은 다시 그려도 유지함
    const typed = new Map([...document.querySelectorAll("#parts-list input")].map(input => [input.dataset.id, input.value]));
    const list = $("#parts-list");
    list.replaceChildren();
    // 카탈로그에 없는 부품 ID(예전 저장 등)도 잃지 않도록 함께 보임
    const ids = [...new Set([...partList.map(part => part.id), ...Object.keys(counts)])];
    for (const id of ids) {
      const value = typed.has(id) ? typed.get(id) : String(counts[id] ?? 0);
      const label = partName.get(id) ?? "(알 수 없는 부품)";
      if (ownedOnly && !(Number(value) > 0)) continue;
      if (filter && !`${label} ${id}`.toLowerCase().includes(filter)) continue;
      const item = el("li");
      const text = el("span", label);
      text.append(el("small", id));
      const input = el("input");
      input.type = "number"; input.min = "0"; input.step = "1"; input.inputMode = "numeric";
      input.dataset.id = id; input.value = value;
      item.append(text, input);
      list.append(item);
    }
    const total = ids.reduce((sum, id) => sum + (Number(typed.has(id) ? typed.get(id) : counts[id]) || 0), 0);
    $("#parts-total").textContent = `총 ${total.toLocaleString("ko-KR")}개`;
  }
  $("#parts-owned-only").addEventListener("change", renderParts);
  $("#parts-filter").addEventListener("input", renderParts);

  /** 완성 로봇 목록을 그림. 지우기 버튼은 화면에서만 지우고 저장해야 반영됨 */
  function renderRobots() {
    const list = $("#robots-list");
    list.replaceChildren();
    draftRobots.forEach((robot, index) => {
      const item = el("li");
      item.append(el("span", `${robot.name || "이름 없음"} · 부품 ${Array.isArray(robot.parts) ? robot.parts.length : 0}개 · 스킨 ${robot.skin ?? 0}`));
      const remove = el("button", "삭제", "ad-danger ad-small");
      remove.type = "button";
      remove.addEventListener("click", () => { draftRobots.splice(index, 1); renderRobots(); });
      item.append(remove);
      list.append(item);
    });
    $("#robots-total").textContent = `${draftRobots.length}개`;
  }

  /**
   * 화면에 적힌 값으로 새 저장 객체를 만듦
   * 코인·부품 수량·로봇 목록만 바꾸고 나머지 항목(진행 중 상태, 판매 기록 등)은 그대로 둠
   *
   * @returns {object|undefined} 입력이 올바르지 않으면 undefined
   */
  function collectSave() {
    const coins = Number($("#detail-coins").value);
    if (!Number.isSafeInteger(coins) || coins < 0) { say($("#detail-message"), "코인은 0 이상의 정수여야 합니다.", true); return undefined; }
    const counts = {};
    // 목록에 안 보이는(거른) 부품은 원래 수량을 유지함
    const shown = new Map([...document.querySelectorAll("#parts-list input")].map(input => [input.dataset.id, input.value]));
    for (const id of new Set([...partList.map(part => part.id), ...Object.keys(detail.save.counts ?? {})])) {
      const count = shown.has(id) ? Number(shown.get(id)) : (detail.save.counts?.[id] ?? 0);
      if (!Number.isSafeInteger(count) || count < 0) { say($("#detail-message"), `부품 수량은 0 이상의 정수여야 합니다. (${partName.get(id) ?? id})`, true); return undefined; }
      if (count > 0) counts[id] = count;
    }
    return { ...detail.save, coins, counts, robots: draftRobots };
  }

  /** 새 저장을 서버에 올림 */
  async function saveDetail(save) {
    const names = detail.nickname;
    if (!window.confirm(`${names}의 데이터를 수정할까요?\n플레이 중이면 그 사람의 게임이 수정된 값으로 바뀝니다.`)) return;
    const result = await api("PUT", `users/${encodeURIComponent(names)}/save`, { save });
    if (!result.ok) return say($("#detail-message"), errorText(result), true);
    await openUser(names);
    say($("#detail-message"), "저장했습니다. 변경 기록에 남았습니다.");
  }
  $("#detail-save").addEventListener("click", () => { const save = collectSave(); if (save) saveDetail(save); });
  $("#detail-save-json").addEventListener("click", () => {
    try {
      const save = JSON.parse($("#detail-json").value);
      if (!save || typeof save !== "object" || Array.isArray(save)) throw new Error("not object");
      saveDetail(save);
    } catch {
      say($("#detail-message"), "JSON 형식이 올바르지 않습니다.", true);
    }
  });
  $("#detail-back").addEventListener("click", () => openTab("users"));

  $("#detail-password").addEventListener("click", async () => {
    const password = window.prompt(`${detail.nickname}의 새 비밀번호를 적어 주세요. (6자 이상)\n기존 로그인은 모두 풀립니다.`);
    if (!password) return;
    const result = await api("POST", `users/${encodeURIComponent(detail.nickname)}/password`, { password });
    say($("#detail-message"), result.ok ? "비밀번호를 초기화했습니다. 새 비밀번호를 사용자에게 알려 주세요." : errorText(result), !result.ok);
  });

  $("#detail-delete").addEventListener("click", async () => {
    const typed = window.prompt(`계정과 저장된 게임이 모두 사라집니다.\n지우려면 닉네임 "${detail.nickname}"을 그대로 적어 주세요.`);
    if (typed !== detail.nickname) return;
    const result = await api("DELETE", `users/${encodeURIComponent(detail.nickname)}`);
    if (!result.ok) return say($("#detail-message"), errorText(result), true);
    return openTab("users");
  });

  $("#detail-audit").addEventListener("click", () => {
    $("#audit-filter").value = detail.nickname;
    openTab("audit");
  });

  // ───────── 밸런스 조정 ─────────

  // 서버가 알려 준 편집 항목(경로·이름·허용 범위). 변경 기록에서 이름을 보이는 데도 씀
  let balanceSchema = [];
  const fieldLabel = new Map();

  /**
   * 게임 코드에 적힌 기본값을 읽음. 경로의 첫 단어가 설정 묶음임(sale → sale-config.js, shop → balance-config.js의 shopPrices)
   * @returns {number|undefined}
   */
  function defaultValue(path) {
    const [group, ...rest] = path.split(".");
    let node = group === "sale" ? window.PhynicsSaleConfig : group === "shop" && typeof shopPrices !== "undefined" ? shopPrices : undefined;
    for (const key of rest) node = node?.[key];
    return typeof node === "number" ? node : undefined;
  }

  /** 서버에서 설정 항목과 바꿔 둔 값을 불러와 입력칸을 그림 */
  async function loadBalance() {
    const result = await api("GET", "config");
    if (!result.ok) return;
    balanceSchema = result.body.schema;
    for (const field of balanceSchema) fieldLabel.set(field.path, field.label);
    const box = $("#balance-groups");
    box.replaceChildren();
    const groups = [...new Set(balanceSchema.map(field => field.group))];
    for (const group of groups) {
      const card = el("div", undefined, "ad-card ad-group");
      card.append(el("h3", group));
      for (const field of balanceSchema.filter(item => item.group === group)) {
        const base = defaultValue(field.path);
        const row = el("div", undefined, "ad-field");
        const text = el("span", field.label);
        text.append(el("small", `기본 ${base ?? "?"}${field.unit ? ` ${field.unit}` : ""} · 허용 ${field.min}~${field.max}`));
        const input = el("input");
        input.type = "number"; input.step = field.integer ? "1" : "any"; input.inputMode = "decimal";
        input.dataset.path = field.path;
        input.value = result.body.overrides[field.path] ?? base ?? "";
        const reset = el("button", "↺");
        reset.type = "button"; reset.title = "기본값으로";
        reset.addEventListener("click", () => { input.value = base ?? ""; markChanged(input); });
        input.addEventListener("input", () => markChanged(input));
        markChanged(input);
        row.append(text, input, reset);
        card.append(row);
      }
      box.append(card);
    }
    say($("#balance-message"), result.body.updatedAt ? `마지막 저장 ${when(result.body.updatedAt)}` : "저장된 변경 없음(모두 기본값)");
  }

  /** 입력값이 기본값과 다르면 강조함 */
  function markChanged(input) {
    input.classList.toggle("ad-changed", Number(input.value) !== defaultValue(input.dataset.path));
  }

  /** 서버가 돌려주는 설정 오류를 사람이 읽는 말로 바꿈 */
  function balanceError(result) {
    const { error, path } = result.body ?? {};
    const name = fieldLabel.get(path) ?? path ?? "";
    if (error === "out_of_range") return `허용 범위를 벗어났습니다: ${name}`;
    if (error === "invalid_value") return `올바른 숫자가 아닙니다(정수가 필요한 항목일 수 있음): ${name}`;
    if (error === "min_over_max") return "시세 하한이 상한보다 클 수 없습니다.";
    return errorText(result);
  }

  $("#balance-save").addEventListener("click", async () => {
    // 기본값과 다른 항목만 보냄. 기본값과 같으면 서버에서 빠져 코드의 값을 따름
    const overrides = {};
    for (const input of document.querySelectorAll("#balance-groups input")) {
      if (input.value.trim() === "") return say($("#balance-message"), `빈 칸이 있습니다: ${fieldLabel.get(input.dataset.path)}`, true);
      const value = Number(input.value);
      if (value !== defaultValue(input.dataset.path)) overrides[input.dataset.path] = value;
    }
    if (!window.confirm("밸런스를 저장할까요?\n플레이어는 게임을 새로 열거나 새로고침하면 새 값을 받습니다.")) return;
    const result = await api("PUT", "config", { overrides });
    if (!result.ok) return say($("#balance-message"), balanceError(result), true);
    await loadBalance();
    return say($("#balance-message"), "저장했습니다. 변경 기록에 남았습니다.");
  });

  // ───────── 변경 기록 ─────────

  const actionLabel = {
    "save.update": "데이터 수정", "password.reset": "비밀번호 초기화", "user.delete": "계정 삭제", "config.update": "밸런스 수정"
  };

  /** 밸런스 변경(경로: [이전, 이후])을 한 줄 글로 바꿈. null은 기본값을 뜻함 */
  function describeChanges(changes) {
    return Object.entries(changes ?? {}).map(([path, [from, to]]) =>
      `${fieldLabel.get(path) ?? path} ${from ?? "기본값"} → ${to ?? "기본값"}`).join(" / ");
  }

  /** 바뀐 내용(diff)을 한 줄 글로 바꿈 */
  function describeDiff(diff) {
    if (!diff) return "";
    const lines = [];
    if (diff.coins) lines.push(`코인 ${diff.coins[0]} → ${diff.coins[1]}`);
    for (const [id, [from, to]] of Object.entries(diff.counts ?? {})) lines.push(`${partName.get(id) ?? id} ${from} → ${to}`);
    if (diff.robots) lines.push(`로봇 ${diff.robots[0]}개 → ${diff.robots[1]}개`);
    if (diff.others) lines.push(`그 밖의 항목 변경: ${diff.others.join(", ")}`);
    return lines.join(" / ");
  }

  /** 변경 기록을 불러와 그림. nick이 있으면 그 계정 것만 */
  async function loadAudit(nick = "") {
    // 밸런스 항목 이름을 보이려면 설정 항목 목록이 필요함
    if (!balanceSchema.length) {
      const config = await api("GET", "config");
      if (config.ok) { balanceSchema = config.body.schema; for (const field of balanceSchema) fieldLabel.set(field.path, field.label); }
    }
    const result = await api("GET", `audit?limit=200${nick ? `&nick=${encodeURIComponent(nick)}` : ""}`);
    if (!result.ok) return;
    const list = $("#audit-list");
    list.replaceChildren();
    if (!result.body.entries.length) list.append(el("li", "기록이 없습니다.", "ad-muted"));
    for (const entry of result.body.entries) {
      const item = el("li", undefined, "ad-audit-item");
      item.append(el("strong", `${actionLabel[entry.action] ?? entry.action} · ${entry.nickname}`), el("span", `  ${when(entry.at)}`, "ad-muted"));
      const text = entry.changes ? describeChanges(entry.changes) : describeDiff(entry.diff);
      if (text) item.append(el("p", text));
      list.append(item);
    }
  }
  $("#audit-refresh").addEventListener("click", () => loadAudit($("#audit-filter").value.trim()));
  $("#audit-filter").addEventListener("input", () => { clearTimeout(loadAudit.timer); loadAudit.timer = setTimeout(() => loadAudit($("#audit-filter").value.trim()), 300); });

  // ───────── 시작 ─────────
  if (sessionStorage.getItem(tokenKey)) showApp();
  else showLogin();
})();
