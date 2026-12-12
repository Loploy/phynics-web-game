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
(() => {
  "use strict";

  const rules = window.PhynicsAcquire;
  const grades = window.PhynicsGrades;
  const store = window.PhynicsStore;
  const byId = new Map(parts.map(part => [part.id, part]));
  const screen = document.querySelector("#acquire");
  const menu = document.querySelector("#start");
  const open = document.querySelector("#acquire-open");
  const title = document.querySelector("#acquire-title");
  const back = document.querySelector("#acquire-back");
  const choice = document.querySelector("#acquire-choice");
  const play = document.querySelector("#acquire-play");
  const stage = document.querySelector("#acquire-stage");
  const info = document.querySelector("#acquire-info");
  const stepButton = document.querySelector("#acquire-step");
  const collectButton = document.querySelector("#acquire-collect");
  const status = document.querySelector("#acquire-status");
  const cratesLabel = document.querySelector("#acquire-crates");
  const openCrate = document.querySelector("#acquire-open-crate");
  const inventory = document.querySelector("#acquire-inventory");
  const reset = document.querySelector("#acquire-reset");
  const inventoryStatus = document.querySelector("#acquire-inventory-status");
  const cratePicker = document.querySelector("#acquire-crate-picker");
  const crateOptions = document.querySelector("#acquire-crate-options");
  const crateClose = document.querySelector("#acquire-crate-close");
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
  let leave = () => {};
  let message = "";
  let busy = false;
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

  /** 미개봉 상자 수와 보관함 수량 목록을 갱신함 */
  function renderInventory() {
    cratesLabel.textContent = "미개봉 상자: " + state.crates.length + "개";
    openCrate.disabled = state.crates.length === 0;
    reset.disabled = Object.keys(state.counts).length === 0;
    inventory.replaceChildren(...Object.entries(state.counts).map(([id, count]) => {
      const row = document.createElement("li");
      row.textContent = byId.get(id).label + " (" + grades.gradeLabels[grades.partGrades[id]] + ") ×" + count;
      return row;
    }));
  }

  /** 소재 선택 화면과 진행 화면 중 현재 상태에 맞는 쪽을 보여줌 */
  function render() {
    const run = state.run ?? endingRun;
    choice.hidden = Boolean(run);
    play.hidden = !run;
    title.textContent = run ? themeInfo[run.theme].name : "부품 얻기";
    renderInventory();
    if (run) {
      stepButton.textContent = themeInfo[run.theme].step;
      collectButton.textContent = themeInfo[run.theme].collect;
      stepButton.disabled = busy || !rules.canStep(run, acquireBalance);
      collectButton.disabled = busy || !rules.canCollect(run);
      info.textContent = busy ? describeRun(run) : describeRun(run) + "\n" + describeNext(run);
    }
    status.textContent = message;
    back.disabled = busy;
  }

  /** 소재를 골라 새로 시작함. 풍선은 이때 부위가 정해지며 저장되어 새로고침해도 바뀌지 않음 */
  function begin(theme) {
    if (state.run || busy) return;
    const run = rules.startRun(theme, rng, grades.slotIds);
    message = themeInfo[theme].intro;
    commit({ ...state, run });
    draw(run);
    render();
  }

  /** 끝 연출을 보여 준 뒤 소재 선택 화면으로 돌아감. onDone은 연출 뒤에 호출함 */
  function finish(lastRun, ending, onDone) {
    busy = true;
    endingRun = lastRun;
    draw(lastRun, { ending });
    render();
    setTimeout(() => {
      busy = false;
      endingRun = null;
      stage.replaceChildren();
      render();
      onDone?.();
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 200 : endingMs);
  }

  /** 소재별 단계 결과를 안내 글로 바꿈 */
  function eventMessage(run, result) {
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
    message = eventMessage(run, result);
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

  /** 상자를 열어 부품을 뽑고 수량에 더함. 뽑는 순간에 무작위로 결정함 */
  function openOne(crate, button) {
    if (!state.crates.includes(crate)) return;
    const id = rules.drawPart(crate, {
      parts, partGrades: grades.partGrades, gradeDrawWeights: grades.gradeDrawWeights,
      excludeIds: gameBalance.freePartIds,
    }, rng);
    if (!id) {
      reward.textContent = "이 상자에 맞는 부품이 없어요.";
      return;
    }
    const part = byId.get(id);
    commit({
      ...state,
      crates: state.crates.filter(item => item !== crate),
      counts: { ...state.counts, [id]: (state.counts[id] ?? 0) + 1 },
    });
    // 열린 상자를 같은 격자 칸에서 부품 썸네일·이름·등급 카드로 교체함.
    const card = document.createElement("div");
    const image = document.createElement("img");
    const label = document.createElement("span");
    const grade = document.createElement("small");
    const directory = ["torso", "head", "arm", "leg"].includes(id) ? "humanoid/" + id : id;
    card.className = "mission-option acquire-part-card grade-" + grades.partGrades[id];
    card.tabIndex = -1;
    image.src = "assets/models/" + directory + "/thumbnail.png";
    image.alt = "";
    label.textContent = part.label;
    grade.textContent = grades.gradeLabels[grades.partGrades[id]];
    card.append(image, label, grade);
    button.replaceWith(card);
    reward.textContent = part.label + " (" + grades.gradeLabels[grades.partGrades[id]] + ") 획득!";
    renderInventory();
    (crateOptions.querySelector("button") ?? crateClose).focus();
  }

  /** 미개봉 상자를 눌러 열 수 있는 버튼으로 표시함 */
  function renderCrates() {
    crateOptions.replaceChildren(...state.crates.map(crate => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mission-option" + (crate.grade ? " grade-" + crate.grade : "");
      button.textContent = crateLabel(crate);
      button.addEventListener("click", () => openOne(crate, button));
      return button;
    }));
  }

  /** 귀환 직후와 상자 보기 버튼에서 같은 개봉 팝업을 엶 */
  function showCratePicker() {
    if (!state.crates.length) return;
    reward.textContent = "";
    renderCrates();
    cratePicker.showModal();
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
    back.textContent = backLabel;
    screen.hidden = false;
    if (state.run) draw(state.run);
    else stage.replaceChildren();
    render();
    title.focus();
  }

  for (const button of document.querySelectorAll("[data-theme]")) {
    button.addEventListener("click", () => begin(button.dataset.theme));
  }
  stepButton.addEventListener("click", doStep);
  collectButton.addEventListener("click", doCollect);
  // 용수철은 화면을 직접 눌러도 당길 수 있음. 키보드·화면 읽기는 버튼을 사용함.
  stage.addEventListener("click", () => {
    if (state.run?.theme === "spring") doStep();
  });
  openCrate.addEventListener("click", showCratePicker);
  reset.addEventListener("click", () => {
    if (!Object.keys(state.counts).length || !window.confirm("보관함의 부품을 모두 비울까요?")) return;
    inventoryStatus.textContent = "보관함을 초기화했습니다.";
    commit({ ...state, counts: {} });
    render();
  });
  open.addEventListener("click", () => {
    menu.hidden = true;
    enter(() => {
      menu.hidden = false;
      open.focus();
    });
  });
  back.addEventListener("click", () => {
    screen.hidden = true;
    leave();
  });
  window.PhynicsAcquireScreen = { enter };
})();
