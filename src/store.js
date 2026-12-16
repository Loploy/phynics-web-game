/**
 * 부품 얻기 진행·상자·보관함·완성 로봇이 함께 쓰는 저장소
 * 부품 수량 차감과 완성 로봇 저장이 한 번에 처리되도록 한 키에 모두 저장함
 * 저장 키는 발굴 MVP와 같아 이전 진행의 crates·counts를 그대로 읽음
 *
 * 상태: { run, crates, counts, robots, workbench?, coins?, sale?, idle?, profile? }
 *   run: 진행 중인 부품 얻기. 없으면 null (형식은 acquire-rules.js 참고)
 *   crates: 미개봉 상자. 이전 저장의 { id, label }도 { id }로 읽음
 *   counts: 부품 ID별 보유 수량
 *   robots: 완성 로봇
 *   workbench: 숨김 제작소에서 마지막으로 저장한 조립 상태
 *   idle: 방치 수익의 마지막 정산 시각과 로봇별 소수 잔액
 *   profile: { name?, avatarRobotId?, avatarPreset?, background?, frame? } 닉네임, 아바타로 고른 완성 로봇 ID 또는 기본 아바타 번호(둘 중 하나만)
 * 이전 저장의 발굴 진행(pending, depth)은 임시 보관분이라 복원하지 않음
 *
 * 사용처: acquire.js(부품 얻기·상자·수량), game.js(제작·로봇 목록)
 */
(() => {
  "use strict";

  const key = "phynics-excavation-v1";
  const grades = window.PhynicsGrades;
  const idleRules = window.PhynicsIdleRules;
  const byId = new Map(parts.map(part => [part.id, part]));
  const mountFits = new Map(assembly.slots.map(slot => [slot.id, slot.fits]));
  // 닉네임 최대 글자 수. 홈 상단에서 한 줄로 보이는 폭을 기준으로 한 임시값임
  const profileNameMax = 10;
  let state = { run: null, crates: [], counts: {}, robots: [] };
  let saveFailed = false;
  let stored;

  /** 등급·부위·부품 ID 중 하나라도 올바르게 정해진 상자만 남기고 알려진 값만 복사함 */
  function restoreCrate(box) {
    const crate = {};
    if (byId.has(box?.id)) crate.id = box.id;
    if (grades.gradeIds.includes(box?.grade)) crate.grade = box.grade;
    if (grades.slotIds.includes(box?.slot)) crate.slot = box.slot;
    if (Object.hasOwn(acquireBalance, box?.src)) crate.src = box.src;
    return crate.id || crate.grade || crate.slot ? crate : undefined;
  }

  /** 진행 중인 부품 얻기를 소재별 형식과 최대 단계 수로 검증함. 틀리면 null */
  function restoreRun(run) {
    if (!Object.hasOwn(acquireBalance, run?.theme)) return null;
    const table = acquireBalance[run.theme].breakPercent;
    const stepOk = value => Number.isInteger(value) && value >= 0 && value <= table.length;
    if (run.theme === "spring") {
      const balls = Array.isArray(run.balls) ? run.balls : [];
      if (!stepOk(run.pulls) || balls.length > run.pulls || !balls.every(id => grades.gradeIds.includes(id))) return null;
      return { theme: "spring", pulls: run.pulls, balls: [...balls] };
    }
    if (run.theme === "battery") {
      if (!stepOk(run.charges) || !grades.gradeIds.includes(run.grade)) return null;
      return { theme: "battery", charges: run.charges, grade: run.grade };
    }
    if (!stepOk(run.size) || !grades.slotIds.includes(run.slot)) return null;
    // 이전 저장에는 상자 수가 없으므로 0으로 둠. 크기보다 많을 수 없음
    const crates = Number.isInteger(run.crates) && run.crates >= 0 && run.crates <= run.size ? run.crates : 0;
    // 누른 횟수는 크기 이상이어야 함. 이전 저장에는 없으므로 크기로 대신함
    const clicks = Number.isInteger(run.clicks) && run.clicks >= run.size ? run.clicks : run.size;
    return { theme: "balloon", slot: run.slot, size: run.size, crates, clicks };
  }

  /** 조립 작업대의 장착점과 스킨을 검증함. 몸통이 없으면 빈 작업대로 복원함. */
  function restoreWorkbench(saved) {
    if (!Array.isArray(saved?.parts)) return undefined;
    const mounted = new Map();
    for (const pair of saved.parts) {
      if (!Array.isArray(pair)) continue;
      const [mount, id] = pair;
      const part = byId.get(id);
      if (part && mountFits.get(mount) === part.fits) mounted.set(mount, id);
    }
    const skin = Number.isInteger(saved.skin) && skinPalettes[saved.skin] ? saved.skin : 0;
    return { parts: [...mounted], skin };
  }

  /** 닉네임과 아바타를 검증함. 로봇 아바타는 현재 완성 로봇에 있을 때만 남기고, 아무것도 없으면 undefined */
  function restoreProfile(saved, robots) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return undefined;
    const profile = {};
    const name = typeof saved.name === "string" ? saved.name.trim().slice(0, profileNameMax) : "";
    if (name) profile.name = name;
    if (robots.some(robot => robot.id === saved.avatarRobotId)) profile.avatarRobotId = saved.avatarRobotId;
    // 기본 아바타 번호. 로봇을 아바타로 쓰고 있으면 로봇이 우선이라 번호는 버림
    else if (Number.isInteger(saved.avatarPreset) && saved.avatarPreset >= 0 && saved.avatarPreset < avatarPresets.length) profile.avatarPreset = saved.avatarPreset;
    // 배경·테두리 번호(1 이상). 0이나 범위 밖이면 기본이라 저장하지 않음
    if (Number.isInteger(saved.background) && saved.background > 0 && saved.background < profileBackgrounds.length) profile.background = saved.background;
    if (Number.isInteger(saved.frame) && saved.frame > 0 && saved.frame < profileFrames.length) profile.frame = saved.frame;
    return profile.name || profile.avatarRobotId || "avatarPreset" in profile || "background" in profile || "frame" in profile ? profile : undefined;
  }

  /** 알려진 부품 ID와 양의 정수 수량, 올바른 형식의 로봇만 복원함 */
  function restore(saved) {
    const next = { run: restoreRun(saved?.run), crates: [], counts: {}, robots: [] };
    if (Array.isArray(saved?.crates)) next.crates = saved.crates.map(restoreCrate).filter(Boolean);
    for (const [id, count] of Object.entries(saved?.counts ?? {})) {
      if (byId.has(id) && Number.isSafeInteger(count) && count > 0) next.counts[id] = count;
    }
    if (Array.isArray(saved?.robots)) {
      next.robots = saved.robots.filter(robot => typeof robot?.id === "string"
        && (robot.name == null || typeof robot.name === "string")
        && Number.isInteger(robot.skin) && robot.skin >= 0 && robot.skin < skinPalettes.length
        && Array.isArray(robot.parts)
        && robot.parts.every(pair => Array.isArray(pair) && typeof pair[0] === "string" && byId.has(pair[1])))
        .map(robot => ({ ...robot, name: robot.name ?? "" }));
    }
    const profile = restoreProfile(saved?.profile, next.robots);
    if (profile) next.profile = profile;
    const workbench = restoreWorkbench(saved?.workbench);
    if (workbench) {
      const source = next.robots.find(robot => robot.id === saved.workbench.sourceRobotId);
      if (source && workbench.parts.length) workbench.sourceRobotId = source.id;
      if (typeof saved.workbench.name === "string") workbench.name = saved.workbench.name;
      next.workbench = workbench;
    }
    if (Number.isSafeInteger(saved?.coins) && saved.coins >= 0) next.coins = saved.coins;
    const sale = window.PhynicsSaleRules.restoreSale(saved?.sale);
    if (sale) next.sale = sale;
    const idle = idleRules.restoreIdle(saved?.idle, next.robots, Date.now());
    if (idle) next.idle = idle;
    return next;
  }

  /** 상점에서 판매하는 부품의 단가를 반환함. 기본 지급 부품은 제외함. */
  function shopPrice(id) {
    if (!byId.has(id) || gameBalance.freePartIds.includes(id)) return undefined;
    const price = (Object.hasOwn(shopPartPrices, id) ? shopPartPrices[id] : undefined)
      ?? shopPrices[grades.partGrades[id]];
    return Number.isSafeInteger(price) && price > 0 ? price : undefined;
  }

  /** 부품 1개의 구매 조건을 검사하고 코인·수량을 반영한 새 상태를 반환함. */
  function purchasePart(previous, id) {
    const price = shopPrice(id);
    const coins = previous.coins ?? 0;
    const count = (previous.counts[id] ?? 0) + 1;
    if (price === undefined || coins < price || !Number.isSafeInteger(count)) return undefined;
    return { ...previous, coins: coins - price, counts: { ...previous.counts, [id]: count } };
  }

  try {
    stored = localStorage.getItem(key);
    state = restore(JSON.parse(stored));
  } catch {
    // 저장이 불가능하면 현재 탭에서만 플레이함.
  }

  /** 새 상태를 기록함. 저장에 실패해도 이 탭에서는 유지됨. */
  function write(next) {
    state = next;
    try {
      const serialized = JSON.stringify(next);
      localStorage.setItem(key, serialized);
      stored = serialized;
      saveFailed = false;
    } catch {
      saveFailed = true;
    }
    // 저장이 바뀌었음을 알림. 로그인 중이면 account.js가 곧 서버에 올림
    if (!saveFailed && typeof window.dispatchEvent === "function") window.dispatchEvent(new Event("phynics:saved"));
    return !saveFailed;
  }

  /** 방치 수익에 제작소가 실제로 소비하는 장착 단위를 적용함. */
  function calculateIdle(current, offline) {
    return idleRules.settleIdle(current, Date.now(), window.PhynicsWorkshop.slots, gameBalance.freePartIds, offline);
  }

  /** 로봇 목록이 바뀌기 직전까지 기존 로봇의 수익을 같은 저장에 반영함. */
  function set(next) {
    if (next.robots !== state.robots) {
      const { idle, coins } = calculateIdle(state, false);
      const earned = coins - (state.coins ?? 0);
      const balance = Math.min((next.coins ?? 0) + earned, Number.MAX_SAFE_INTEGER);
      next = { ...next, idle: idleRules.restoreIdle(idle, next.robots, idle.lastSettledAt) };
      if (earned || next.coins !== undefined) next.coins = balance;
    }
    return write(next);
  }

  /** 캠프 거래 직전에 다른 탭이 저장한 최신 상태를 반영함. 저장 실패 시 이 탭의 상태를 유지함. */
  function sync() {
    try {
      const latest = localStorage.getItem(key);
      if (!saveFailed && latest !== stored) {
        state = restore(JSON.parse(latest));
        stored = latest;
      }
    } catch {
      // 읽지 못하면 이미 복원한 상태를 유지함.
    }
    return state;
  }

  /** 캠프의 교환 작업을 같은 저장 키의 다른 캠프 작업과 직렬화함. */
  async function runCampAction(action) {
    let started = false;
    /** 잠금을 받은 직후 소유권과 거래 상태를 다시 읽음. */
    function run() {
      started = true;
      return action(sync());
    }
    if (!navigator.locks) return run();
    try {
      return await navigator.locks.request(key, run);
    } catch (error) {
      if (started) throw error;
      // 잠금 사용을 제한한 환경에서도 현재 탭의 저장 거래는 처리함.
      return run();
    }
  }

  /** 같은 저장을 연 탭들이 겹친 시간에 중복 지급하지 않도록 잠금 안에서 정산함. */
  function settleIdle(offline = false) {
    return runCampAction(current => {
      if (!current.robots.length) return new Map();
      const { idle, coins, payouts } = calculateIdle(current, offline);
      if (idle.lastSettledAt !== current.idle?.lastSettledAt) write({ ...current, idle, coins });
      return payouts;
    });
  }

  /** 저장된 게임 데이터를 모두 지움. 호출 뒤에는 화면을 새로고침해 처음 상태로 시작해야 함 */
  function clear() {
    try {
      localStorage.removeItem(key);
    } catch {
      // 저장소를 쓸 수 없으면 새로고침만으로 초기화됨.
    }
  }

  window.PhynicsStore = {
    get: () => state, set, sync, profileNameMax, runCampAction, settleIdle, failed: () => saveFailed,
    restore, restoreWorkbench, shopPrice, purchasePart, clear
  };
})();
