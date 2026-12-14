/**
 * 통합 게임 모드
 * 작업실(조립 화면)을 중심으로 부품 얻기·보관함·제작·내 로봇 목록을 연결함
 * 흐름: 부품 얻기 → 상자 개봉 → 수량형 보관함 → 조립 미리보기 → 제작 확정 → 완성 로봇 목록
 *
 * 부품은 제작 확정 시에만 소비함. 조립 미리보기와 로봇 불러오기는 수량을 쓰지 않음
 * 화면 구성·저장 규칙은 docs/features/integrated-game.md 참고
 */
(() => {
  "use strict";

  const store = window.PhynicsStore;
  const workshop = window.PhynicsWorkshop;
  const rules = window.PhynicsCraftRules;
  const byId = new Map(parts.map(part => [part.id, part]));
  const start = document.querySelector("#start");
  const gameOpen = document.querySelector("#game-open");
  const robotsButton = document.querySelector("#game-robots");
  const robotCount = document.querySelector("#game-robot-count");
  const craftButton = document.querySelector("#game-craft");
  const menuButton = document.querySelector("#game-menu");
  const message = document.querySelector("#game-message");
  const resetButton = document.querySelector("#game-reset");
  const emptyHint = document.querySelector("#game-empty-hint");
  const hud = {
    crates: document.querySelector("#hud-crates"),
    parts: document.querySelector("#hud-parts"),
    robots: document.querySelector("#hud-robots"),
  };
  const robotList = document.querySelector("#robot-list");
  const robotOptions = document.querySelector("#robot-list-options");
  const robotEmpty = document.querySelector("#robot-list-empty");
  const craftDialog = document.querySelector("#craft-dialog");
  const craftForm = document.querySelector("#craft-form");
  const craftName = document.querySelector("#craft-name");
  const craftUsed = document.querySelector("#craft-used");
  let pendingCraft = null;
  const acquireScreen = document.querySelector("#acquire");
  const minigame = document.querySelector("#minigame");
  const minigameTitle = document.querySelector("#minigame-title");
  const dispatchList = document.querySelector("#dispatch-list");
  const dispatchEmpty = document.querySelector("#dispatch-empty");
  const dispatchDialog = document.querySelector("#dispatch-dialog");
  const dispatchDialogTitle = document.querySelector("#dispatch-dialog-title");
  const dispatchNeed = document.querySelector("#dispatch-dialog-need");
  const dispatchRobots = document.querySelector("#dispatch-robots");
  const dispatchResult = document.querySelector("#dispatch-result");
  const dispatchMissions = document.querySelector("#dispatch-missions");
  const dispatchOpen = document.querySelector("#dispatch-open");
  const dispatchCount = document.querySelector("#dispatch-count");
  let dispatchReturn = dispatchOpen;
  const tabButtons = [...document.querySelectorAll("#game-tabs button")];
  let robotSerial = 0;

  /** 슬롯 묶음(몸통·머리·팔·이동 장치 등)마다 장착된 부품 ID를 반환함 */
  function groupIds() {
    return workshop.slots.map(slot => workshop.equipped.get(slot.mounts[0]));
  }

  /**
   * 부품 선택 목록에 적용할 보유 수량 규칙
   * 같은 부품을 다른 슬롯 묶음에 쓰고 있으면 그만큼 남은 수량에서 뺌
   *
   * @param {object} part 부품
   * @param {object} [slot] 선택 중인 슬롯. 없으면 부품함 보기이므로 현재 사용분을 빼지 않음
   * @returns {null|{left: number, text: string}} null이면 목록에서 숨김
   */
  function partRule(part, slot) {
    if (gameBalance.freePartIds.includes(part.id)) return { left: Infinity, text: "기본 부품" };
    const owned = store.get().counts[part.id] ?? 0;
    if (!owned) return null;
    const usedElsewhere = workshop.slots
      .filter(other => other !== slot && workshop.equipped.get(other.mounts[0]) === part.id).length;
    const left = owned - (slot ? usedElsewhere : 0);
    return { left, text: "보유 " + owned + "개" };
  }

  /** 작업실 하단 버튼 상태와 로봇 개수를 현재 저장 상태에 맞춤 */
  function refreshActions() {
    const state = store.get();
    robotCount.textContent = String(state.robots.length);
    craftButton.disabled = !workshop.equipped.has("body");
    resetButton.disabled = workshop.equipped.size === 0;
    emptyHint.hidden = workshop.equipped.size > 0;
    hud.crates.textContent = String(state.crates.length);
    hud.parts.textContent = String(Object.values(state.counts).reduce((sum, n) => sum + n, 0));
    hud.robots.textContent = String(state.robots.length);
  }

  /**
   * 하단 탭 전환. 탭 이름은 사용자 시안(제작·홈·미니게임)을 두고 AI 회의에서 정한 임시 이름임
   * build=조립(작업실), lab=실험실(부품 얻기, 기본 화면), mini=미니게임(준비 중)
   * 부품 수량이 바뀌어도 조립 미리보기 장착은 그대로 두고 제작 때 다시 검증함
   */
  function showTab(tab) {
    acquireScreen.hidden = true;
    minigame.hidden = true;
    workshop.hide();
    if (tab === "build") {
      workshop.show("game");
      refreshActions();
    } else if (tab === "lab") {
      window.PhynicsAcquireScreen.enter(() => {}, "");
    } else {
      minigame.hidden = false;
      renderDispatchList();
      minigameTitle.focus({ preventScroll: true });
    }
    for (const button of tabButtons) {
      if (button.dataset.tab === tab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
    document.body.dataset.tab = tab;
  }

  /** 시작 화면에서 게임에 들어감. 기본 화면은 실험실임 */
  function enterGame() {
    workshop.setPartRule(partRule);
    workshop.show("game");
    message.textContent = "";
    refreshActions();
    showTab("lab");
  }

  /** 필요한 부품의 이름과 수량을 줄 목록으로 만듦 */
  function describe(required) {
    return Object.entries(required).map(([id, need]) => byId.get(id).label + " ×" + need).join(", ");
  }

  /** 제작 확정. 수량 검증·차감·로봇 저장을 한 번의 저장으로 처리함 */
  function craft() {
    const state = store.get();
    const snapshot = workshop.snapshot();
    const required = rules.requiredParts(groupIds(), gameBalance.freePartIds);
    const missing = rules.missingParts(required, state.counts);
    if (Object.keys(missing).length) {
      message.textContent = "부품이 부족합니다. " + describe(missing) + " 필요";
      return;
    }
    const used = describe(required) || "소비하는 부품 없음";
    craftUsed.textContent = "소비 부품: " + used;
    craftName.value = "로봇 " + (state.robots.length + 1);
    pendingCraft = { snapshot, required };
    craftDialog.showModal();
    craftName.select();
  }

  /** 이름 입력 팝업에서 제작을 누르면 실제 제작함. 검증은 한 번 더 수행함 */
  function confirmCraft() {
    const state = store.get();
    const { snapshot } = pendingCraft;
    const name = craftName.value.trim() || "로봇 " + (state.robots.length + 1);
    robotSerial += 1;
    const result = rules.craftRobot(state, {
      id: "robot-" + Date.now().toString(36) + "-" + robotSerial,
      name,
      parts: snapshot.parts,
      skin: snapshot.skin,
      groupIds: groupIds(),
      freeIds: gameBalance.freePartIds,
    });
    if (!result.ok) {
      message.textContent = result.reason;
      return;
    }
    const saved = store.set(result.state);
    // 만든 로봇은 작업대에 그대로 보여 줌. 비우려면 초기화 버튼을 누름
    message.textContent = "제작 완료! " + result.state.robots.at(-1).name + (saved ? "" : "\n이 탭에서만 진행이 유지됩니다.");
    refreshActions();
  }

  /** 저장된 로봇 목록을 바꾸고 화면의 개수와 목록을 갱신함 */
  function saveRobots(robots) {
    store.set({ ...store.get(), robots });
    refreshActions();
    renderRobotList();
  }

  /**
   * 이름 변경 버튼 동작. 첫 클릭은 이름을 입력창으로 바꾸고, 다음 클릭(또는 Enter)은 저장함
   * 비우면 기존 이름을 유지함
   */
  function toggleRename(robot, nameLabel, renameButton) {
    let input = renameButton.editing;
    if (!input) {
      input = document.createElement("input");
      input.type = "text";
      input.maxLength = 12;
      input.value = robot.name;
      input.setAttribute("aria-label", "로봇 이름");
      input.addEventListener("keydown", event => {
        if (event.key === "Enter") renameButton.click();
      });
      nameLabel.replaceWith(input);
      renameButton.editing = input;
      renameButton.textContent = "저장";
      input.focus();
      input.select();
      return;
    }
    const name = input.value.trim() || robot.name;
    saveRobots(store.get().robots.map(item => item.id === robot.id ? { ...item, name } : item));
  }

  /** 최신 로봇과 최고점을 확인해 점수·보상을 계산하고 팝업에 결과를 표시함. */
  async function dispatchSaved(robotId, mission, button) {
    button.disabled = true;
    try {
      const lines = await store.runCampAction(state => {
        const robot = state.robots.find(item => item.id === robotId);
        if (!robot) return ["파견할 수 없습니다."];
        const { score, detail } = workshop.evaluateRobot(mission, robot.parts);
        const result = store.rewardDispatch(state, robot.id, mission.title, score);
        if (!result) return ["보상을 지급할 수 없습니다."];
        const saved = result.state === state ? !store.failed() : store.set(result.state);
        const summary = robot.name + " · " + score + "점 / " + missionScoring.maxScore + "점"
          + " · +" + result.reward + " 코인" + (saved ? "" : " · 이 탭에만 유지");
        return [summary, ...detail];
      });
      if (dispatchDialog.open && button.isConnected) {
        dispatchResult.hidden = false;
        dispatchResult.textContent = lines.join("\n");
      }
      refreshDispatchBests(store.get());
    } finally {
      button.disabled = false;
    }
  }

  /** 미션 카드를 눌렀을 때 로봇 선택 팝업을 엶 */
  function openDispatchDialog(mission) {
    const robots = store.sync().robots;
    dispatchDialogTitle.textContent = mission.title;
    // 상세 설명과 최대 코인은 balance-config.js의 missionDescriptions, missionCoinRewards에서 가져옴
    const description = document.querySelector("#dispatch-dialog-desc");
    description.textContent = missionDescriptions[mission.title] ?? "";
    description.hidden = !description.textContent;
    dispatchNeed.textContent = "필요: " + mission.checks.map(check => check.label).join(" · ") +
      "\n최대 보상: " + (missionCoinRewards[mission.title] ?? 0) + "코인";
    dispatchResult.hidden = true;
    dispatchEmpty.hidden = robots.length > 0;
    dispatchRobots.replaceChildren(...robots.map(robot => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = robot.name;
      button.addEventListener("click", () => dispatchSaved(robot.id, mission, button));
      return button;
    }));
    dispatchDialog.showModal();
  }

  /** 로봇 한 줄을 만듦: 이름·부품 요약·불러오기·이름 변경·삭제 (파견은 미니게임 탭에서 함) */
  function robotEntry(robot) {
    const entry = document.createElement("div");
    const name = document.createElement("strong");
    const summary = document.createElement("small");
    const row = document.createElement("div");
    entry.className = "robot-entry";
    row.className = "robot-entry-row";
    name.textContent = robot.name;
    summary.textContent = robot.parts.map(([, id]) => byId.get(id).label)
      .filter((label, index, labels) => labels.indexOf(label) === index).join(", ");

    const button = (label, onClick) => {
      const node = document.createElement("button");
      node.type = "button";
      node.textContent = label;
      node.addEventListener("click", onClick);
      return node;
    };
    const load = button("불러오기", () => {
      workshop.applyRobot(robot.parts, robot.skin);
      message.textContent = robot.name + "을 불러왔습니다. 부품은 소비하지 않습니다.";
      refreshActions();
      robotList.close();
    });
    const rename = button("이름 변경", () => toggleRename(robot, name, rename));
    const remove = button("삭제", () => {
      if (!window.confirm(robot.name + "을 삭제할까요? 소비한 부품은 돌아오지 않습니다.")) return;
      saveRobots(store.get().robots.filter(item => item.id !== robot.id));
    });
    row.append(load, rename, remove);
    entry.append(name, summary, row);
    return entry;
  }

  /** 파견 카드를 기억하고 기존 미션 목록을 엶 */
  function openDispatchMissions(opener) {
    dispatchReturn = opener;
    store.sync();
    renderDispatchList();
    dispatchMissions.showModal();
  }

  /** 일반 게임의 파견 카드에서 미션 목록을 엶 */
  function openGameDispatch() {
    openDispatchMissions(dispatchOpen);
  }

  /** 미션 목록을 닫으면 진입한 파견 카드로 초점을 돌려줌 */
  function focusDispatchCard() {
    dispatchReturn.focus();
  }

  /** 제작한 로봇의 저장 최고점 중 미션별로 가장 높은 값을 카드에 표시함. */
  function refreshDispatchBests(state) {
    for (const badge of dispatchList.querySelectorAll("[data-mission-key]")) {
      let best = -1;
      for (const robot of state.robots) {
        const score = store.bestDispatchScore(state, robot.id, badge.dataset.missionKey);
        best = Math.max(best, score ?? -1);
      }
      badge.textContent = best >= 0 ? "최고 " + best + "점" : "미도전";
    }
  }

  /** 파견 미션 카드 목록에 이름, 필요한 능력, 저장된 최고점을 표시함. */
  function renderDispatchList() {
    dispatchCount.textContent = "미션 " + missions.length + "개";
    dispatchList.replaceChildren(...missions.map(mission => {
      const card = document.createElement("button");
      const title = document.createElement("strong");
      const need = document.createElement("small");
      const best = document.createElement("span");
      card.type = "button";
      card.className = "dispatch-card";
      card.setAttribute("aria-haspopup", "dialog");
      title.textContent = mission.title;
      need.textContent = mission.checks.map(check => check.label).join(" · ");
      best.className = "dispatch-best";
      best.dataset.missionKey = mission.title;
      card.append(title, need, best);
      card.addEventListener("click", () => openDispatchDialog(mission));
      return card;
    }));
    refreshDispatchBests(store.get());
  }

  /** 내 로봇 목록을 다시 그림 */
  function renderRobotList() {
    const robots = store.get().robots;
    robotEmpty.hidden = robots.length > 0;
    robotOptions.replaceChildren(...robots.map(robotEntry));
  }

  /** 내 로봇 목록을 열고 각 로봇을 관리할 수 있게 함 */
  function openRobotList() {
    renderRobotList();
    robotList.showModal();
  }

  gameOpen.addEventListener("click", () => {
    start.hidden = true;
    enterGame();
  });
  for (const button of tabButtons) button.addEventListener("click", () => showTab(button.dataset.tab));
  menuButton.addEventListener("click", () => {
    workshop.hide();
    acquireScreen.hidden = true;
    minigame.hidden = true;
    delete document.body.dataset.tab;
    workshop.setPartRule(null);
    document.body.dataset.mode = "test";
    start.hidden = false;
    gameOpen.focus();
  });
  // 테스트용 전체 초기화: 상자·부품·완성 로봇·진행 중인 부품 얻기를 모두 지우고 새로고침함
  document.querySelector("#game-data-reset").addEventListener("click", () => {
    if (!window.confirm("상자·부품·완성 로봇·진행 중인 부품 얻기를 모두 지우고 처음 상태로 돌아갑니다. 계속할까요?")) return;
    store.clear();
    window.location.reload();
  });
  craftButton.addEventListener("click", craft);
  craftForm.addEventListener("submit", confirmCraft);
  document.querySelector("#craft-cancel").addEventListener("click", () => craftDialog.close());
  // 초기화: 작업대를 로봇이 보이지 않는 빈 상태로 되돌림. 부품·로봇 저장은 건드리지 않음
  resetButton.addEventListener("click", () => {
    workshop.clear();
    message.textContent = "작업대를 비웠습니다.";
    refreshActions();
  });
  robotsButton.addEventListener("click", openRobotList);
  robotList.addEventListener("close", () => robotsButton.focus());
  dispatchOpen.addEventListener("click", openGameDispatch);
  dispatchMissions.addEventListener("close", focusDispatchCard);
  window.PhynicsDispatch = { open: openDispatchMissions };
  // 장착이 바뀌면 부품 선택 팝업이 닫히므로 그때 제작 버튼 상태를 갱신함.
  document.querySelector("#part-picker").addEventListener("close", refreshActions);
})();
