/**
 * 부품 얻기 화면
 * 소재 선택(용수철·배터리·풍선) → 진행(단계 올리기) → 멈춤/실패 → 상자 개봉 → 보관함 수량
 * 규칙은 acquire-rules.js, 저장은 store.js, 등급은 part-grades.js를 사용함
 *
 * 소재별 그래픽은 window.PhynicsThemeViews[theme].render(stage, run, info)로 그림
 * 뷰 파일이 없으면 기본 글자 화면을 사용함. 뷰 규칙은 docs/features/integrated-game.md 참고
 *
 * 사용처: 부품 얻기 테스트, 통합 게임의 실험실, 숨김 홈의 부품 획득
 */
/** 화면별 DOM과 진행 연출을 독립적으로 연결함 */
window.PhynicsAcquireScreen = (function createAcquireScreen(prefix, options) {
  "use strict";

  const scene = options?.scene;
  const rules = window.PhynicsAcquire;
  const grades = window.PhynicsGrades;
  const store = window.PhynicsStore;
  const byId = new Map(parts.map(part => [part.id, part]));
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const drawContext = {
    parts, partGrades: grades.partGrades, gradeDrawWeights: grades.gradeDrawWeights,
    excludeIds: gameBalance.freePartIds,
  };
  const screen = document.getElementById(prefix);
  const labTitle = screen.dataset.labTitle;

  /** 같은 역할의 요소를 화면별 ID 접두어로 찾음 */
  function find(role) {
    return document.getElementById(prefix + "-" + role);
  }

  const open = find("open");
  const title = find("title");
  const back = find("back");
  const backText = find("back-label");
  const content = find("content");
  const labControls = find("lab-controls");
  const materials = find("materials");
  const balloonSlots = find("balloon-slots");
  const balloonChips = find("balloon-chips");
  const choice = find("choice");
  const balloonChoice = find("balloon-choice");
  const slotOptions = find("slot-options");
  const play = find("play");
  const stage = find("stage");
  const info = find("info");
  const chances = find("chances");
  const stepButton = find("step");
  const collectButton = find("collect");
  const footer = find("footer");
  const actions = find("actions");
  const status = find("status");
  const cratesLabel = find("crates");
  const openCrate = find("open-crate");
  const showInventory = find("show-inventory");
  const inventoryView = find("inventory-view");
  const inventoryFilter = find("inventory-filter");
  const inventory = find("inventory");
  const inventoryEmpty = find("inventory-empty");
  const reset = find("reset");
  const inventoryStatus = find("inventory-status");
  const cratePicker = find("crate-picker");
  const crateOptions = find("crate-options");
  const crateTitle = find("crate-title");
  const crateClose = find("crate-close");
  const openAll = find("open-all");
  const reward = find("reward");

  // 소재별 화면 문구. 버튼 이름은 행동이 바로 보이도록 짧게 씀.
  const themeInfo = {
    spring: { name: "용수철 당기기", crate: "탱탱볼", step: "당기기", collect: "놓기",
      intro: "당길수록 탱탱볼이 쌓여요. 놓으면 한꺼번에 날아와요. 너무 당기면 끊어져요." },
    battery: { name: "배터리 충전", crate: "배터리", step: "충전하기", collect: "사용하기",
      intro: "충전에 성공할수록 단계가 오르고 등급도 올라요. 사용하면 그 등급 부품을 등급에 따라 여러 개 얻어요. 과충전하면 터져요." },
    balloon: { name: "풍선 불기", crate: "풍선", step: "불기", collect: "묶기",
      intro: "풍선이 커질 때마다 부품이 생길 수 있어요. 클수록 얻기 쉬워요. 너무 불면 터져요." },
  };
  const slotLabels = { ...grades.slotLabels, "": "무작위" };
  // 끝 연출(터짐·놓기)을 보여 주는 시간. 이 동안 버튼을 잠금.
  const endingMs = 1100;
  const reducedEndingMs = 200;
  // 호출할 때마다 Math.random을 읽어 테스트에서 난수를 바꿔 끼울 수 있게 함.
  const rng = () => Math.random();
  let state = store.get();
  // 화면 진입 전에는 복귀 동작이 없음.
  let leave = () => {};
  let returnLabel = "";
  let message = "";
  let selectedTheme = "spring";
  let selectedSlot = "";
  let choosingBalloonSlot = false;
  let viewingInventory = false;
  // 팝업을 열 때마다 버튼 목록을 교체해 이전 개봉 연출이 새 팝업에 닿지 않게 함.
  let crateButtons = new Map();
  let opening = false;
  // 끝 연출 중에는 저장상 진행이 끝났어도 직전 상태를 화면에 계속 보여줌.
  let endingRun = null;
  let endingTimer;
  // 놓기·사용·묶기 뒤 무대에 띄운 개봉 대상. 안 연 것은 화면을 떠나거나 다음 행동을 할 때 자동으로 엶
  let reveal = null;
  // 배터리를 누른 뒤 갈라짐·방전 연출을 보여 주고 부품을 내놓기까지의 시간(ms). CSS 연출 길이와 맞춤
  const batteryDischargeMs = 700;

  /** 소재 선택 바를 쓰는 실험실 또는 숨김 홈인지 확인함 */
  function usesMaterialsBar() {
    return Boolean(labTitle) || document.body.dataset.mode === "game";
  }

  /** 실험실에서는 1단계 이상만 이어받음. 테스트에서 저장한 0단계도 테스트에서는 그대로 열림 */
  function activeRun() {
    const run = state.run;
    return run && (!usesMaterialsBar() || rules.canCollect(run)) ? run : null;
  }

  /** 화면만 그리는 0단계 상태를 만듦. 풍선 부위의 무작위 추첨은 첫 불기까지 미룸 */
  function previewRun() {
    if (selectedTheme === "balloon") return { theme: selectedTheme, slot: selectedSlot, size: 0, crates: 0, clicks: 0 };
    return rules.startRun(selectedTheme, rng);
  }

  /** 한 번에 저장하고 화면용 상태를 갱신함. 저장 실패는 안내 문구에 덧붙임 */
  function commit(next) {
    // 실험대가 열려 있는 동안에도 방치 수익과 판매 상태는 갱신될 수 있음.
    const { run, crates, counts } = next;
    if (!store.set({ ...store.sync(), run, crates, counts })) message += " 이 탭에서만 진행이 유지됩니다.";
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
      gradeIds: grades.gradeIds, gradeLabels: grades.gradeLabels, slotLabels,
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

  /** 진행 상태를 글자로 설명함. 캠프에서는 보상 정보를 다음 줄에 표시함. */
  function describeRun(run) {
    const rewardSeparator = scene ? "\n" : " · ";
    if (run.theme === "spring") {
      return "";
    }
    if (run.theme === "battery") return "충전 " + run.charges + "회 · 현재 등급 " + grades.gradeLabels[run.grade]
      + rewardSeparator + "사용하면 부품 " + acquireBalance.battery.crateCountByGrade[run.grade] + "개";
    return "부위 " + slotLabels[run.slot] + " · 크기 " + run.size + " · 부품 " + run.crates + "개"
      + rewardSeparator + "다음 성공 시 부품 확률 " + rules.acquireChance(run.clicks + 1, acquireBalance) + "%";
  }

  /** 다음 단계의 위험 안내 글. 최대 단계면 멈추라고 알림 */
  function describeNext(run, outcome) {
    if (!outcome) return "더 이상 진행할 수 없어요. " + themeInfo[run.theme].collect + "로 마무리하세요.";
    return "다음 " + themeInfo[run.theme].step + " 성공 " + outcome.success + "% · 유지 " + outcome.keep
      + "% · 파괴 " + outcome.destroy + "%";
  }

  /** 캠프에서는 진행 설명 옆에 다음 단계의 결과별 확률을 한 줄씩 표시함. */
  function renderSceneChances(outcome) {
    chances.replaceChildren();
    if (!outcome) return;

    const heading = document.createElement("span");
    heading.className = "camp-acquire-chance-heading";
    heading.textContent = "다음 단계";
    chances.append(heading);
    const items = [
      ["success", "성공", outcome.success],
      ["keep", "유지", outcome.keep],
      ["destroy", "파괴", outcome.destroy],
    ];
    for (const [kind, name, percent] of items) {
      if (kind === "destroy" && percent === 0) continue;
      const row = document.createElement("span");
      const value = document.createElement("strong");
      row.className = "camp-acquire-chance";
      row.dataset.outcome = kind;
      value.textContent = percent + "%";
      row.append(name + " ", value);
      chances.append(row);
    }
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
    // 뽑은 직후 나오는 부품(수량 없음)은 카드 틀 없이 부품과 이름만 보여 줌
    if (count === undefined) card.classList.add("is-drawn");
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
    if (reset) reset.disabled = entries.length === 0;
    inventoryEmpty.hidden = groups.size > 0;
    inventoryEmpty.textContent = slot && entries.length ? grades.slotLabels[slot] + " 부품이 없어요."
      : "보관함이 비어 있어요. 상자를 열어 부품을 모아 보세요.";
  }

  /** 하단 상자 버튼의 미개봉 수량과 사용 가능 상태를 갱신함 */
  function renderCrateBadge() {
    cratesLabel.textContent = state.crates.length;
    openCrate.setAttribute("aria-label", "상자 열기 · 미개봉 " + state.crates.length + "개");
    openCrate.disabled = Boolean(endingRun) || state.crates.length === 0;
  }

  /** 실험실의 라디오 선택과 진행 중 잠금 상태를 갱신함 */
  function renderLabControls(run, locked) {
    materials.disabled = locked;
    balloonSlots.disabled = locked;
    balloonSlots.hidden = run.theme !== "balloon";
    for (const input of materials.querySelectorAll("input")) input.checked = input.value === run.theme;
    for (const input of balloonChips.querySelectorAll("input")) input.checked = input.value === run.slot;
  }

  /** 모드에 맞는 소재 선택 화면, 무대, 조작부를 갱신함 */
  function render(effect = {}) {
    const game = usesMaterialsBar();
    const busy = Boolean(endingRun);
    const active = activeRun();
    const run = active ?? endingRun ?? (game ? previewRun() : null);
    // 소재별 배경은 캠프 실험대가 보일 때만 적용함.
    if (scene) {
      if (run && !viewingInventory) screen.dataset.material = run.theme;
      else delete screen.dataset.material;
    }
    labControls.hidden = !game || viewingInventory;
    if (choice) choice.hidden = game || Boolean(run) || choosingBalloonSlot || viewingInventory;
    if (balloonChoice) balloonChoice.hidden = game || !choosingBalloonSlot || viewingInventory;
    play.hidden = !run || viewingInventory;
    inventoryView.hidden = !viewingInventory;
    actions.hidden = !run;
    footer.hidden = viewingInventory;
    title.textContent = viewingInventory ? "보관함"
      : game ? labTitle || "실험실" : run ? themeInfo[run.theme].name : choosingBalloonSlot ? themeInfo.balloon.name : "부품 얻기";
    backText.textContent = viewingInventory ? "부품 얻기로 돌아가기"
      : choosingBalloonSlot ? "소재 선택으로 돌아가기" : returnLabel;
    renderCrateBadge();
    showInventory.disabled = game && busy;
    if (viewingInventory) renderInventory();
    if (run && !viewingInventory) {
      const { step, collect } = themeInfo[run.theme];
      if (game) renderLabControls(run, Boolean(active) || busy);
      if (!reveal && (!busy || effect.ending)) draw(run, effect);
      stepButton.textContent = step;
      collectButton.textContent = collect;
      stepButton.disabled = busy || !rules.canStep(run, acquireBalance);
      collectButton.disabled = busy || !rules.canCollect(run);
      const lines = [describeRun(run)].filter(Boolean); // 용수철은 쌓인 탱탱볼이 없으면 빈 줄이 되므로 제외
      const outcome = busy ? undefined : rules.nextOutcome(run, acquireBalance);
      // 용수철은 더 진행할 수 없을 때의 안내 문구도 넣지 않음
      if (!busy && (!scene || !outcome) && (outcome || run.theme !== "spring")) lines.push(describeNext(run, outcome));
      info.textContent = lines.join("\n");
      if (scene) renderSceneChances(outcome);
      info.scrollTop = 0;
    }
    // 용수철은 확률 정보만 보이도록 안내·결과 문구를 비움(사용자 지시). 다른 소재는 기존 문구 유지
    status.textContent = run?.theme === "spring" ? "" : message;
    back.disabled = busy && !labTitle;
    // 맨 위 화면의 뒤로가기 화살표는 숨김(아래 탭으로 이동). 보관함·소재 선택 같은 하위 화면에서는 한 단계 돌아가는 수단이라 남김
    back.hidden = !viewingInventory && !choosingBalloonSlot;
  }

  /** 부품 얻기 테스트에서 선택 직후 0단계부터 시작함 */
  function begin(theme, slot) {
    if (usesMaterialsBar() || state.run || endingRun) return;
    const run = rules.startRun(theme, rng, slot);
    choosingBalloonSlot = false;
    message = themeInfo[theme].intro;
    commit({ ...state, run });
    render();
    content.scrollTop = 0;
    stepButton.focus({ preventScroll: true });
  }

  /** 끝 연출을 보여 준 뒤 실험실은 같은 소재의 대기 화면, 테스트는 소재 선택 화면을 표시함 */
  function finish(lastRun, ending, onDone) {
    endingRun = lastRun;
    render({ ending });
    endingTimer = setTimeout(() => {
      endingRun = null;
      stage.replaceChildren();
      // 다른 탭이나 시작 메뉴로 이동했으면 그 화면에 상자 팝업을 띄우지 않음.
      if (screen.hidden) return;
      render();
      content.scrollTop = 0;
      title.focus({ preventScroll: true });
      onDone?.();
    }, motionPreference.matches ? reducedEndingMs : endingMs);
  }

  /** 소재별 단계 결과를 안내 글로 바꿈 */
  function eventMessage(result) {
    const labels = grades.gradeLabels;
    switch (result.event) {
      case "ball": return "탱탱볼이 쌓였어요! (" + labels[result.grade] + ")";
      case "empty": return "유지! 칸이 오르지 않았어요.";
      case "upgrade": return "충전 성공! 등급이 올랐어요. " + labels[result.grade];
      case "charge": return "충전 성공! 단계 " + result.run.charges;
      case "same": return "유지! 단계가 오르지 않았어요.";
      case "grow": return result.gained ? "풍선이 커졌고 부품이 생겼어요! (" + result.run.crates + "개)" : "풍선이 커졌어요. 부품은 없어요.";
      case "keep": return "유지! 풍선이 커지지 않았어요.";
      default: return "";
    }
  }

  /** 실패 안내 글. 잃은 것을 구체적으로 알려줌 */
  function brokenMessage(run) {
    if (run.theme === "spring") return "용수철이 끊어졌어요! 쌓인 탱탱볼 " + run.balls.length + "개를 잃었어요.";
    if (run.theme === "battery") return "배터리가 터졌어요! " + grades.gradeLabels[run.grade] + " 배터리를 잃었어요.";
    return "풍선이 터졌어요! 부품 " + run.crates + "개를 잃었어요.";
  }

  /** 첫 행동에서 시작해 한 단계 진행함. 실험실에서는 1단계부터 저장함 */
  function doStep() {
    if (endingRun || viewingInventory) return;
    clearReveal();
    const run = activeRun() ?? (usesMaterialsBar() ? rules.startRun(selectedTheme, rng, selectedSlot || undefined) : null);
    if (!run || !rules.canStep(run, acquireBalance)) return;
    const result = rules.step(run, rng, acquireBalance, grades.gradeIds);
    if (result.event === "broken") {
      message = brokenMessage(run);
      commit({ ...state, run: null });
      finish(run, "broken");
      return;
    }
    message = eventMessage(result);
    commit({ ...state, run: result.run });
    render({ event: result.event, grade: result.grade, gained: result.gained });
  }

  /** 멈추고 모은 것을 미개봉 상자로 받음. 상자가 있으면 연출 뒤 개봉 팝업을 엶 */
  function doCollect() {
    const run = activeRun();
    if (!run || endingRun || !rules.canCollect(run)) return;
    const crates = rules.collect(run, acquireBalance);
    if (run.theme === "spring") {
      message = crates.length ? "놓았어요! 탱탱볼 " + crates.length + "개를 얻었어요." : "놓았지만 쌓인 탱탱볼이 없어요.";
    } else if (run.theme === "battery") {
      message = grades.gradeLabels[run.grade] + " 배터리를 사용했어요. 부품 " + crates.length + "개를 얻었어요.";
    } else {
      message = crates.length ? "풍선을 묶었어요. 부품 " + crates.length + "개를 얻었어요." : "풍선을 묶었지만 얻은 부품이 없어요.";
    }
    commit({ ...state, run: null, crates: [...state.crates, ...crates] });
    // 용수철은 탱탱볼을 팝업에서 열고, 풍선·배터리는 무대에서 엶
    finish(run, "collected", usesMaterialsBar() && run.theme !== "spring" ? () => startReveal(run, crates) : showCratePicker);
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
    // 용수철에서 얻은 것만 있으면 상자 대신 탱탱볼로 표시함
    crateTitle.textContent = state.crates.length && state.crates.every(crate => crate.src === "spring") ? "탱탱볼 열기" : "상자 열기";
    for (const crate of state.crates) {
      const button = document.createElement("button");
      button.type = "button";
      const grade = crate.id ? grades.partGrades[crate.id] : crate.grade;
      button.className = "acquire-crate" + (crate.src === "spring" ? " is-ball" : "") + (grade ? " grade-" + grade : "");
      button.textContent = crateLabel(crate);
      // 실제로 누른 상자만 열고 그 칸을 교체함.
      button.addEventListener("click", () => openCrates([button]));
      crateButtons.set(button, crate);
      crateOptions.append(button);
    }
    syncCrateControls();
  }

  /** 목록에서 같은 내용의 상자를 하나씩 찾아 뺌. 저장을 거치면 객체가 복제되므로 내용으로 비교함 */
  function withoutCrates(list, targets) {
    const rest = [...list];
    for (const target of targets) {
      const at = rest.findIndex(crate => JSON.stringify(crate) === JSON.stringify(target));
      if (at >= 0) rest.splice(at, 1);
    }
    return rest;
  }

  /** 한 개봉 대상의 상자를 전부 열어 부품 수량에 반영함. 화면은 따로 갱신함 */
  function openCratesSilently(list) {
    const counts = { ...state.counts };
    const ids = [];
    for (const crate of list) {
      const id = rules.drawPart(crate, drawContext, rng);
      if (!id) continue;
      ids.push(id);
      counts[id] = (counts[id] ?? 0) + 1;
    }
    commit({ ...state, crates: withoutCrates(state.crates, list), counts });
    return ids;
  }

  /** 개봉 대상 하나를 열어 그 자리를 얻은 부품 카드로 바꿈 */
  function openRevealItem(item) {
    if (item.opened) return;
    item.opened = true;
    const ids = openCratesSilently(item.crates);
    const results = document.createElement("div");
    results.className = "acquire-reveal-result";
    for (const id of ids) results.append(makePartCard(id));
    item.element.replaceWith(results);
    item.element = results;
  }

  /** 무대의 개봉 대상을 걷어 냄. 안 연 것은 먼저 열어서 잃지 않게 함 */
  function clearReveal() {
    if (!reveal) return;
    for (const item of reveal.items) openRevealItem(item);
    reveal = null;
    stage.replaceChildren();
    stage.setAttribute("aria-hidden", "true");
  }

  /** 예전 저장에 남은 미개봉 상자를 한꺼번에 엶. 게임 모드에는 상자 팝업이 없음 */
  function openLeftoverCrates() {
    if (state.crates.length) openCratesSilently([...state.crates]);
  }

  /**
   * 마무리한 결과를 무대에 소재별 물체로 띄움
   * 풍선은 크기에 맞는 풍선 하나, 배터리는 배터리 하나가 상자 묶음임. 용수철은 팝업으로 엶
   * 눌러서 열면 안에서 부품이 나옴
   */
  function startReveal(lastRun, crates) {
    if (!crates.length || screen.hidden) return;
    clearReveal();
    const root = document.createElement("div");
    root.className = "acquire-reveal";
    root.dataset.theme = lastRun.theme;
    reveal = { root, items: [] };
    for (const group of [crates]) {
      const button = document.createElement("button");
      button.type = "button";
      const first = group[0];
      button.className = "acquire-reveal-item" + (first.grade ? " grade-" + first.grade : "");
      if (lastRun.theme === "balloon") button.style.setProperty("--reveal-size", String(lastRun.size));
      button.setAttribute("aria-label", themeInfo[lastRun.theme].crate + " 열기");
      const item = { element: button, crates: group, opened: false, opening: false };
      button.addEventListener("click", () => {
        if (item.opening) return;
        // 배터리는 외피가 갈라지며 방전된 뒤 부품이 나옴. 움직임 줄이기 설정이면 바로 엶
        if (lastRun.theme !== "battery" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
          openRevealItem(item);
          return;
        }
        item.opening = true;
        const crack = document.createElement("span");
        crack.className = "acquire-reveal-crack";
        button.append(crack);
        button.classList.add("is-discharging");
        setTimeout(() => openRevealItem(item), batteryDischargeMs);
      });
      reveal.items.push(item);
      root.append(button);
    }
    stage.removeAttribute("aria-hidden");
    stage.replaceChildren(root);
    // 개봉 중에는 직전 진행의 확률·안내 줄을 비움
    info.textContent = "";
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
    state = labTitle ? store.sync() : store.get();
    // 이전 화면에서 시작한 연출과 팝업 예약을 새 진입에 이어 붙이지 않음.
    clearTimeout(endingTimer);
    endingRun = null;
    clearReveal();
    if (usesMaterialsBar()) openLeftoverCrates();
    const run = activeRun();
    message = run ? "이어서 진행합니다." + (usesMaterialsBar() ? "" : " " + describeRun(run)) : "";
    selectedTheme = run?.theme ?? "spring";
    selectedSlot = "";
    returnLabel = backLabel;
    choosingBalloonSlot = false;
    viewingInventory = false;
    screen.hidden = false;
    stage.replaceChildren();
    render();
    content.scrollTop = 0;
    if (usesMaterialsBar() && run?.theme === "balloon") {
      balloonChips.querySelector(":checked")?.parentElement.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    title.focus({ preventScroll: true });
  }

  /** 화면을 떠날 때 예약된 연출과 팝업을 닫음. 저장은 이미 조작 시점에 반영됨 */
  function close() {
    clearTimeout(endingTimer);
    clearReveal();
    if (cratePicker.open) cratePicker.close();
    screen.hidden = true;
  }

  /** 실험실에서 선택한 소재의 대기 화면을 바로 표시함 */
  function chooseGameTheme(event) {
    if (!usesMaterialsBar() || activeRun() || endingRun) return;
    clearReveal();
    selectedTheme = event.target.value;
    selectedSlot = "";
    message = "";
    render();
  }

  /** 첫 불기 전에 고른 부위를 대기 화면에 반영함 */
  function chooseGameSlot(event) {
    if (!usesMaterialsBar() || activeRun() || endingRun) return;
    clearReveal();
    selectedSlot = event.target.value;
    render();
  }

  /** 테스트에서는 용수철·배터리는 시작하고 풍선은 부위 선택 화면을 먼저 엶 */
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

  /** 풍선 시작 버튼·실험실 칩·보관함 필터를 같은 부위 목록으로 채움 */
  function buildSlotOptions() {
    for (const slot of ["", ...grades.slotIds]) {
      if (slotOptions) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = slot ? "close" : "dispatch";
        button.textContent = slotLabels[slot];
        /** 무작위는 인자를 생략해 규칙에서 부위를 뽑음 */
        button.addEventListener("click", () => begin("balloon", slot || undefined));
        slotOptions.append(button);
      }

      const chip = document.createElement("label");
      const input = document.createElement("input");
      const label = document.createElement("span");
      input.type = "radio";
      input.name = prefix + "-balloon-slot";
      input.value = slot;
      input.className = "visually-hidden";
      label.textContent = slotLabels[slot];
      chip.append(input, label);
      balloonChips.append(chip);
      if (slot) inventoryFilter.add(new Option(slotLabels[slot], slot));
    }
  }

  /** 보관함을 열 때 전체 부위부터 표시함 */
  function showInventoryView() {
    viewingInventory = true;
    inventoryFilter.value = "";
    if (inventoryStatus) inventoryStatus.textContent = "";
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
    const menu = document.querySelector("#start");
    menu.hidden = true;
    /** 테스트에서 나올 때 진입 버튼으로 초점을 돌려줌 */
    enter(() => {
      menu.hidden = false;
      open.focus();
    });
  }

  buildSlotOptions();
  materials.addEventListener("change", chooseGameTheme);
  balloonChips.addEventListener("change", chooseGameSlot);
  for (const button of choice?.querySelectorAll("[data-theme]") ?? []) button.addEventListener("click", chooseTheme);
  stepButton.addEventListener("click", doStep);
  collectButton.addEventListener("click", doCollect);
  // 시작한 용수철은 무대를 눌러도 당길 수 있음.
  stage.addEventListener("click", () => {
    if (activeRun()?.theme === "spring") doStep();
  });
  openCrate.addEventListener("click", showCratePicker);
  // 팝업에서 현재 남은 상자를 위에서부터 전부 엶.
  openAll.addEventListener("click", () => openCrates([...crateButtons.keys()]));
  // 게임·캠프에는 보관함이 없으므로 팝업을 닫을 때 안 연 탱탱볼은 자동으로 엶
  cratePicker.addEventListener("close", () => {
    if (!usesMaterialsBar() || !state.crates.length) return;
    openLeftoverCrates();
    render();
  });
  showInventory.addEventListener("click", showInventoryView);
  inventoryFilter.addEventListener("change", renderInventory);
  reset?.addEventListener("click", resetInventory);
  open?.addEventListener("click", enterFromMenu);
  back.addEventListener("click", goBack);
  return { enter, close, create: createAcquireScreen };
})("acquire");
