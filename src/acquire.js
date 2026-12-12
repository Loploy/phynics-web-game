/**
 * 부품 얻기 화면
 * 소재 선택(용수철·배터리·풍선) → 진행(단계 올리기) → 멈춤/실패 → 상자 개봉 → 보관함 수량
 * 규칙은 acquire-rules.js, 저장은 store.js, 등급은 part-grades.js를 사용함
 *
 * 소재별 그래픽은 window.PhynicsThemeViews[theme].render(stage, run, info)로 그림
 * 뷰 파일이 없으면 기본 글자 화면을 사용함. 뷰 규칙은 docs/features/integrated-game.md 참고
 *
 * 사용처: 테스트 목록의 부품 얻기 테스트, 통합 게임의 부품 얻기 버튼
 */
/** 부품 얻기 화면의 요소와 이벤트를 연결함 */
(() => {
  "use strict";

  const rules = window.PhynicsAcquire;
  const grades = window.PhynicsGrades;
  const store = window.PhynicsStore;
  const byId = new Map(parts.map(part => [part.id, part]));
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const drawContext = {
    parts, partGrades: grades.partGrades, gradeDrawWeights: grades.gradeDrawWeights,
    excludeIds: gameBalance.freePartIds,
  };
  const screen = document.querySelector("#acquire");
  const menu = document.querySelector("#start");
  const open = document.querySelector("#acquire-open");
  const title = document.querySelector("#acquire-title");
  const back = document.querySelector("#acquire-back");
  const backText = document.querySelector("#acquire-back-label");
  const content = document.querySelector("#acquire-content");
  const choice = document.querySelector("#acquire-choice");
  const balloonChoice = document.querySelector("#acquire-balloon-choice");
  const slotOptions = document.querySelector("#acquire-slot-options");
  const play = document.querySelector("#acquire-play");
  const stage = document.querySelector("#acquire-stage");
  const info = document.querySelector("#acquire-info");
  const stepButton = document.querySelector("#acquire-step");
  const collectButton = document.querySelector("#acquire-collect");
  const footer = document.querySelector("#acquire-footer");
  const actions = document.querySelector("#acquire-actions");
  const status = document.querySelector("#acquire-status");
  const cratesLabel = document.querySelector("#acquire-crates");
  const openCrate = document.querySelector("#acquire-open-crate");
  const showInventory = document.querySelector("#acquire-show-inventory");
  const inventoryView = document.querySelector("#acquire-inventory-view");
  const inventoryFilter = document.querySelector("#acquire-inventory-filter");
  const inventory = document.querySelector("#acquire-inventory");
  const inventoryEmpty = document.querySelector("#acquire-inventory-empty");
  const reset = document.querySelector("#acquire-reset");
  const inventoryStatus = document.querySelector("#acquire-inventory-status");
  const cratePicker = document.querySelector("#acquire-crate-picker");
  const crateOptions = document.querySelector("#acquire-crate-options");
  const crateClose = document.querySelector("#acquire-crate-close");
  const openAll = document.querySelector("#acquire-open-all");
  const reward = document.querySelector("#acquire-reward");

  // 소재별 화면 문구. 버튼 이름은 행동이 바로 보이도록 짧게 씀.
  const themeInfo = {
    spring: { name: "용수철 당기기", crate: "탱탱볼", step: "당기기", collect: "놓기",
      intro: "당길수록 탱탱볼이 쌓여요. 놓으면 한꺼번에 날아와요. 너무 당기면 끊어져요." },
    battery: { name: "배터리 충전", crate: "배터리", step: "충전하기", collect: "사용하기",
      intro: "충전할수록 등급이 올라갈 수 있어요. 사용하면 그 등급 상자를 얻어요. 과충전하면 터져요." },
    balloon: { name: "풍선 불기", crate: "풍선", step: "불기", collect: "묶기",
      intro: "풍선이 클수록 상자를 많이 얻어요. 정해진 부위의 상자가 나와요. 너무 불면 터져요." },
  };
  // 끝 연출(터짐·놓기)을 보여 주는 시간. 이 동안 버튼을 잠금.
  const endingMs = 1100;
  // 호출할 때마다 Math.random을 읽어 테스트에서 난수를 바꿔 끼울 수 있게 함.
  const rng = () => Math.random();
  let state = store.get();
  // 화면 진입 전에는 복귀 동작이 없음.
  let leave = () => {};
  let returnLabel = "";
  let message = "";
  let busy = false;
  let choosingBalloonSlot = false;
  let viewingInventory = false;
  // 팝업을 열 때마다 버튼 목록을 교체해 이전 개봉 연출이 새 팝업에 닿지 않게 함.
  let crateButtons = new Map();
  let opening = false;
  // 끝 연출 중에는 저장상 진행이 끝났어도 직전 상태를 화면에 계속 보여줌.
  let endingRun = null;

  /** 한 번에 저장하고 화면용 상태를 갱신함. 저장 실패는 안내 문구에 덧붙임 */
  function commit(next) {
    if (!store.set(next)) message += " 이 탭에서만 진행이 유지됩니다.";
    state = store.get();
  }

  /** 상자 이름. 등급이나 부위가 정해진 만큼 앞에 붙임 (예: 희귀 탱탱볼, 머리 풍선) */
  function crateLabel(crate) {
    if (crate.id) return byId.get(crate.id).label + " 상자";
    const kind = themeInfo[crate.src]?.crate ?? "상자";
    return [crate.grade && grades.gradeLabels[crate.grade], crate.slot && grades.slotLabels[crate.slot], kind]
      .filter(Boolean).join(" ");
  }

  /** 소재별 그래픽 뷰를 호출함. 뷰가 없으면 글자 화면으로 대신함 */
  function draw(run, extra = {}) {
    const view = window.PhynicsThemeViews?.[run.theme];
    const context = { event: null, grade: undefined, ending: null, balance: acquireBalance[run.theme],
      gradeIds: grades.gradeIds, gradeLabels: grades.gradeLabels, slotLabels: grades.slotLabels,
      maxSteps: acquireBalance[run.theme].breakPercent.length, steps: rules.stepsDone(run), ...extra };
    if (view) {
      view.render(stage, run, context);
      return;
    }
    const text = document.createElement("p");
    text.className = "acquire-fallback";
    text.textContent = describeRun(run);
    stage.replaceChildren(text);
  }

  /** 진행 상태를 한 줄 글자로 설명함. 그래픽이 없을 때와 화면 읽기용으로 사용함 */
  function describeRun(run) {
    if (run.theme === "spring") {
      // 칸이 늘어도 한 줄에 들어가도록 등급별 개수로 요약함
      const balls = grades.gradeIds.filter(id => run.balls.includes(id))
        .map(id => grades.gradeLabels[id] + " " + run.balls.filter(grade => grade === id).length).join(" · ");
      return "늘어난 길이 " + run.pulls + "칸 · 탱탱볼 " + run.balls.length + "개" + (balls ? " (" + balls + ")" : "");
    }
    if (run.theme === "battery") return "충전 " + run.charges + "회 · 현재 등급 " + grades.gradeLabels[run.grade];
    return "부위 " + grades.slotLabels[run.slot] + " · 크기 " + run.size + " · 얻을 상자 " + run.size + "개";
  }

  /** 다음 단계의 위험 안내 글. 최대 단계면 멈추라고 알림 */
  function describeNext(run) {
    const risk = rules.nextBreakPercent(run, acquireBalance);
    if (risk === undefined) return "더 이상 진행할 수 없어요. " + themeInfo[run.theme].collect + "로 마무리하세요.";
    const lines = ["다음 " + themeInfo[run.theme].step + " 실패 확률 " + risk + "%"];
    if (run.theme === "battery") {
      const up = acquireBalance.battery.upgradePercent[rules.stepsDone(run)];
      lines.push(run.grade === grades.gradeIds.at(-1) ? "최고 등급이에요" : "등급 상승 확률 " + up + "%");
    }
    return lines.join(" · ");
  }

  /** 획득 결과와 보관함에서 같은 썸네일 경로와 부품 카드 구조를 사용함 */
  function makePartCard(id, count) {
    const grade = grades.partGrades[id];
    const card = document.createElement(count === undefined ? "div" : "li");
    const image = document.createElement("img");
    const label = document.createElement("strong");
    const gradeLabel = document.createElement("small");
    const directory = ["torso", "head", "arm", "leg"].includes(id)
      ? "humanoid/" + id : id;
    card.className = "acquire-part-card grade-" + grade;
    image.src = "assets/models/" + directory + "/thumbnail.png";
    image.alt = "";
    label.textContent = byId.get(id).label;
    gradeLabel.textContent = grades.gradeLabels[grade];
    card.append(image, label, gradeLabel);
    if (count !== undefined) {
      const quantity = document.createElement("span");
      quantity.className = "acquire-quantity";
      quantity.textContent = count + "개";
      image.loading = "lazy";
      card.append(quantity);
    }
    return card;
  }

  /** 보유 부품을 부위로 거르고 높은 등급부터 묶어서 표시함 */
  function renderInventory() {
    const slot = inventoryFilter.value;
    const entries = Object.entries(state.counts);
    const groups = new Map();
    for (const [id, count] of entries) {
      if (slot && byId.get(id).fits !== slot) continue;
      const grade = grades.partGrades[id];
      if (!groups.has(grade)) groups.set(grade, document.createElement("ul"));
      groups.get(grade).append(makePartCard(id, count));
    }

    inventory.replaceChildren();
    for (const grade of [...grades.gradeIds].reverse()) {
      const items = groups.get(grade);
      if (!items) continue;
      const section = document.createElement("section");
      const heading = document.createElement("h3");
      section.className = "acquire-inventory-group grade-" + grade;
      items.className = "acquire-inventory-grid";
      heading.textContent = grades.gradeLabels[grade];
      section.append(heading, items);
      inventory.append(section);
    }
    reset.disabled = entries.length === 0;
    inventoryEmpty.hidden = groups.size > 0;
    inventoryEmpty.textContent = slot && entries.length ? grades.slotLabels[slot] + " 부품이 없어요."
      : "보관함이 비어 있어요. 상자를 열어 부품을 모아 보세요.";
  }

  /** 하단 상자 버튼의 미개봉 수량과 사용 가능 상태를 갱신함 */
  function renderCrateBadge() {
    cratesLabel.textContent = state.crates.length;
    openCrate.setAttribute("aria-label", "상자 열기 · 미개봉 " + state.crates.length + "개");
    openCrate.disabled = busy || state.crates.length === 0;
  }

  /** 소재 선택 화면과 진행 화면 중 현재 상태에 맞는 쪽을 보여줌 */
  function render() {
    const run = state.run ?? endingRun;
    choice.hidden = Boolean(run) || choosingBalloonSlot || viewingInventory;
    balloonChoice.hidden = !choosingBalloonSlot || viewingInventory;
    play.hidden = !run || viewingInventory;
    inventoryView.hidden = !viewingInventory;
    actions.hidden = !run;
    footer.hidden = viewingInventory;
    title.textContent = viewingInventory ? "보관함"
      : run ? themeInfo[run.theme].name : choosingBalloonSlot ? themeInfo.balloon.name : "부품 얻기";
    backText.textContent = viewingInventory ? "부품 얻기로 돌아가기"
      : choosingBalloonSlot ? "소재 선택으로 돌아가기" : returnLabel;
    renderCrateBadge();
    if (viewingInventory) renderInventory();
    if (run && !viewingInventory) {
      stepButton.textContent = themeInfo[run.theme].step;
      collectButton.textContent = themeInfo[run.theme].collect;
      stepButton.disabled = busy || !rules.canStep(run, acquireBalance);
      collectButton.disabled = busy || !rules.canCollect(run);
      info.textContent = busy ? describeRun(run) : describeRun(run) + "\n" + describeNext(run);
      info.scrollTop = 0;
    }
    status.textContent = message;
    back.disabled = busy;
  }

  /** 소재를 골라 새로 시작함. 풍선은 이때 부위가 정해지며 저장되어 새로고침해도 바뀌지 않음 */
  function begin(theme, slot) {
    if (state.run || busy) return;
    const run = rules.startRun(theme, rng, slot);
    choosingBalloonSlot = false;
    message = themeInfo[theme].intro;
    commit({ ...state, run });
    draw(run);
    render();
    content.scrollTop = 0;
    stepButton.focus({ preventScroll: true });
  }

  /** 끝 연출을 보여 준 뒤 소재 선택 화면으로 돌아감. onDone은 연출 뒤에 호출함 */
  function finish(lastRun, ending, onDone) {
    busy = true;
    endingRun = lastRun;
    draw(lastRun, { ending });
    render();
    // 저장을 마친 뒤 연출 무대를 비우고 선택 화면으로 돌아감.
    setTimeout(() => {
      busy = false;
      endingRun = null;
      stage.replaceChildren();
      render();
      content.scrollTop = 0;
      title.focus({ preventScroll: true });
      onDone?.();
    }, motionPreference.matches ? 200 : endingMs);
  }

  /** 소재별 단계 결과를 안내 글로 바꿈 */
  function eventMessage(result) {
    const labels = grades.gradeLabels;
    switch (result.event) {
      case "ball": return "탱탱볼이 쌓였어요! (" + labels[result.grade] + ")";
      case "empty": return "당겼지만 탱탱볼이 쌓이지 않았어요.";
      case "upgrade": return "등급이 올랐어요! " + labels[result.grade];
      case "same": return "충전했지만 등급은 그대로예요.";
      case "grow": return "풍선이 커졌어요. 얻을 상자 " + result.run.size + "개";
      default: return "";
    }
  }

  /** 실패 안내 글. 잃은 것을 구체적으로 알려줌 */
  function brokenMessage(run) {
    if (run.theme === "spring") return "용수철이 끊어졌어요! 쌓인 탱탱볼 " + run.balls.length + "개를 잃었어요.";
    if (run.theme === "battery") return "배터리가 터졌어요! " + grades.gradeLabels[run.grade] + " 배터리를 잃었어요.";
    return "풍선이 터졌어요! 상자 " + run.size + "개를 잃었어요.";
  }

  /** 한 단계 진행. 실패하면 모은 것을 전부 잃고 소재 선택으로 돌아감 */
  function doStep() {
    const run = state.run;
    if (!run || busy || !rules.canStep(run, acquireBalance)) return;
    const result = rules.step(run, rng, acquireBalance, grades.gradeIds);
    if (result.event === "broken") {
      message = brokenMessage(run);
      commit({ ...state, run: null });
      finish(run, "broken");
      return;
    }
    message = eventMessage(result);
    commit({ ...state, run: result.run });
    draw(result.run, { event: result.event, grade: result.grade });
    render();
  }

  /** 멈추고 모은 것을 미개봉 상자로 받음. 상자가 있으면 연출 뒤 개봉 팝업을 엶 */
  function doCollect() {
    const run = state.run;
    if (!run || busy || !rules.canCollect(run)) return;
    const crates = rules.collect(run);
    if (run.theme === "spring") {
      message = crates.length ? "놓았어요! 탱탱볼 " + crates.length + "개를 얻었어요." : "놓았지만 쌓인 탱탱볼이 없어요.";
    } else if (run.theme === "battery") {
      message = grades.gradeLabels[run.grade] + " 배터리를 사용했어요.";
    } else {
      message = "풍선을 묶었어요. 상자 " + crates.length + "개를 얻었어요.";
    }
    commit({ ...state, run: null, crates: [...state.crates, ...crates] });
    finish(run, "collected", showCratePicker);
  }

  /** 연출 중에는 상자와 모두 열기 입력을 잠금. 닫기는 언제든 가능함 */
  function syncCrateControls() {
    openAll.disabled = opening || !crateButtons.size;
    for (const button of crateButtons.keys()) button.disabled = opening;
  }

  /** 선택한 상자의 보상을 한 번에 저장한 뒤 같은 칸에서 순서대로 보여 줌 */
  async function openCrates(buttons) {
    if (opening || !cratePicker.open) return;
    const session = crateButtons;
    const opened = new Set();
    const results = [];
    const counts = { ...state.counts };
    for (const button of buttons) {
      const crate = session.get(button);
      if (!crate) continue;
      const id = rules.drawPart(crate, drawContext, rng);
      if (!id) continue;
      results.push({ button, id });
      opened.add(crate);
      counts[id] = (counts[id] ?? 0) + 1;
    }
    const missed = buttons.length - results.length;
    const unavailable = missed ? " 맞는 부품이 없는 상자 " + missed + "개는 그대로 두었어요." : "";
    if (!results.length) {
      reward.textContent = unavailable;
      return;
    }

    opening = true;
    syncCrateControls();
    crateClose.focus({ preventScroll: true });
    commit({ ...state, crates: state.crates.filter(crate => !opened.has(crate)), counts });
    renderCrateBadge();
    const saveNote = store.failed() ? " 이번 획득은 이 탭에서만 유지돼요." : "";

    for (const [index, { button, id }] of results.entries()) {
      const grade = grades.partGrades[id];
      button.dataset.revealGrade = grade;
      if (!motionPreference.matches) {
        button.scrollIntoView({ block: "nearest", inline: "nearest" });
        // CSS의 연출 시간과 모션 감소 설정을 그대로 따름.
        const animations = button.getAnimations();
        await Promise.allSettled(animations.map(animation => animation.finished));
        if (!cratePicker.open || crateButtons !== session) return;
      }
      button.replaceWith(makePartCard(id));
      session.delete(button);
      reward.textContent = (results.length > 1 ? (index + 1) + "/" + results.length + " · " : "")
        + byId.get(id).label + " (" + grades.gradeLabels[grade] + ") 획득!" + saveNote;
    }

    opening = false;
    syncCrateControls();
    if (missed) reward.textContent += unavailable;
  }

  /** 미개봉 상자를 눌러 열 수 있는 버튼으로 표시함 */
  function renderCrates() {
    crateButtons = new Map();
    opening = false;
    crateOptions.replaceChildren();
    for (const crate of state.crates) {
      const button = document.createElement("button");
      button.type = "button";
      const grade = crate.id ? grades.partGrades[crate.id] : crate.grade;
      button.className = "acquire-crate" + (grade ? " grade-" + grade : "");
      button.textContent = crateLabel(crate);
      // 실제로 누른 상자만 열고 그 칸을 교체함.
      button.addEventListener("click", () => openCrates([button]));
      crateButtons.set(button, crate);
      crateOptions.append(button);
    }
    syncCrateControls();
  }

  /** 귀환 직후와 상자 보기 버튼에서 같은 개봉 팝업을 엶 */
  function showCratePicker() {
    if (!state.crates.length || cratePicker.open) return;
    reward.textContent = "";
    renderCrates();
    cratePicker.showModal();
    crateOptions.scrollTop = 0;
  }

  /**
   * 부품 얻기 화면을 열고 최신 저장 상태를 표시함
   * 진행 중이던 소재가 있으면 선택 화면 없이 그 소재로 이어감
   * @param {Function} onBack 뒤로 가기 버튼을 누르면 호출할 복귀 동작
   * @param {string} backLabel 뒤로 가기 버튼 문구
   */
  function enter(onBack, backLabel = "테스트 목록으로") {
    leave = onBack;
    state = store.get();
    message = state.run ? "이어서 진행합니다. " + describeRun(state.run) : "";
    returnLabel = backLabel;
    choosingBalloonSlot = false;
    viewingInventory = false;
    screen.hidden = false;
    if (state.run) draw(state.run);
    else stage.replaceChildren();
    render();
    content.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  /** 용수철·배터리는 시작하고 풍선은 부위 선택 화면을 먼저 엶 */
  function chooseTheme(event) {
    const button = event.currentTarget;
    if (button.dataset.theme !== "balloon") {
      begin(button.dataset.theme);
      return;
    }
    choosingBalloonSlot = true;
    render();
    content.scrollTop = 0;
    slotOptions.firstElementChild.focus({ preventScroll: true });
  }

  /** 풍선 시작 버튼과 보관함 필터를 같은 부위 목록으로 채움 */
  function buildSlotOptions() {
    for (const slot of ["", ...grades.slotIds]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = slot ? "close" : "dispatch";
      button.textContent = grades.slotLabels[slot] ?? "무작위";
      // 무작위는 선택 인자를 생략해 규칙 함수에서 뽑음.
      button.addEventListener("click", () => begin("balloon", slot || undefined));
      slotOptions.append(button);
      if (slot) inventoryFilter.add(new Option(grades.slotLabels[slot], slot));
    }
  }

  /** 보관함을 열 때 전체 부위부터 표시함 */
  function showInventoryView() {
    viewingInventory = true;
    inventoryFilter.value = "";
    inventoryStatus.textContent = "";
    render();
    content.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  /** 현재 하위 화면에서는 한 단계 되돌아가고 소재 화면에서는 원래 화면으로 복귀함 */
  function goBack() {
    if (viewingInventory || choosingBalloonSlot) {
      const target = viewingInventory ? showInventory : choice.querySelector('[data-theme="balloon"]');
      if (viewingInventory) viewingInventory = false;
      else choosingBalloonSlot = false;
      render();
      content.scrollTop = 0;
      target.focus({ preventScroll: true });
      return;
    }
    screen.hidden = true;
    leave();
  }

  /** 확인을 받아 획득 부품 수량을 비움 */
  function resetInventory() {
    if (!Object.keys(state.counts).length || !window.confirm("보관함의 부품을 모두 비울까요?")) return;
    commit({ ...state, counts: {} });
    inventoryStatus.textContent = store.failed()
      ? "이 탭에서만 보관함을 초기화했어요." : "보관함을 초기화했어요.";
    renderInventory();
  }

  /** 테스트 목록에서 부품 얻기 화면으로 진입함 */
  function enterFromMenu() {
    menu.hidden = true;
    // 테스트에서 나올 때 진입 버튼으로 초점을 돌려줌.
    enter(() => {
      menu.hidden = false;
      open.focus();
    });
  }

  buildSlotOptions();
  for (const button of choice.querySelectorAll("[data-theme]")) button.addEventListener("click", chooseTheme);
  stepButton.addEventListener("click", doStep);
  collectButton.addEventListener("click", doCollect);
  // 용수철은 무대를 눌러도 당길 수 있음.
  stage.addEventListener("click", () => {
    if (state.run?.theme === "spring") doStep();
  });
  openCrate.addEventListener("click", showCratePicker);
  // 팝업에서 현재 남은 상자를 위에서부터 전부 엶.
  openAll.addEventListener("click", () => openCrates([...crateButtons.keys()]));
  showInventory.addEventListener("click", showInventoryView);
  inventoryFilter.addEventListener("change", renderInventory);
  reset.addEventListener("click", resetInventory);
  open.addEventListener("click", enterFromMenu);
  back.addEventListener("click", goBack);
  window.PhynicsAcquireScreen = { enter };
})();
