(() => {
  "use strict";

  const element = document.querySelector("#camp-workshop");
  const canvas = document.querySelector("#camp-workshop-robot");
  const stage = element.querySelector(".camp-workshop-bench");
  const slotPanel = document.querySelector("#camp-workshop-slots");
  const grid = document.querySelector("#camp-workshop-inventory");
  const partsButton = document.querySelector("#camp-workshop-parts");
  const skinsButton = document.querySelector("#camp-workshop-skins");
  const detachButton = document.querySelector("#camp-workshop-detach");
  const dismantleButton = document.querySelector("#camp-workshop-dismantle");
  const status = document.querySelector("#camp-workshop-status");
  const dismantleDialog = document.querySelector("#camp-dismantle-dialog");
  const dismantleTarget = document.querySelector("#camp-dismantle-target");
  const dismantleReturn = document.querySelector("#camp-dismantle-return");
  const store = window.PhynicsStore;
  const workshop = window.PhynicsWorkshop;
  const craftRules = window.PhynicsCraftRules;
  const { entries, displayName, thumbnail, mountLabels } = window.PhynicsHomeRobots;
  const { partGrades, gradeLabels } = window.PhynicsGrades;
  const byId = new Map(parts.map(part => [part.id, part]));
  const mountSlots = new Map(workshop.slots.flatMap(slot => slot.mounts.map(mount => [mount, slot])));
  const slotButtons = new Map();
  let equipment;
  let skin;
  let benchName;
  let mount;
  let showingSkins;
  let dismantleEntries;

  /** 물리 장착점마다 슬롯 버튼을 만듦. 양쪽 팔과 골반은 기존 슬롯 묶음으로 편집함. */
  function createSlotButton(id) {
    const button = document.createElement("button");
    const label = document.createElement("span");
    const graphic = document.createElement("span");
    button.type = "button";
    button.dataset.mount = id;
    graphic.className = "camp-slot-graphic";
    label.textContent = mountLabels[id];
    button.append(graphic, label);
    button.addEventListener("click", () => {
      mount = mount === id && !showingSkins ? undefined : id;
      showingSkins = false;
      renderSelection();
      const part = byId.get(equipment.get(id));
      status.textContent = mount
        ? mountLabels[id] + (part ? " · " + part.label : " · 미장착")
        : "부품을 눌러 장착하세요.";
    });
    slotPanel.append(button);
    slotButtons.set(id, { button, graphic });
  }

  /** 소유하거나 현재 장착 중인 부품으로 카드 한 칸을 만듦. */
  function partCard(part, slot, owned, equipped) {
    const button = document.createElement("button");
    const name = document.createElement("span");
    const count = document.createElement("small");
    const grade = partGrades[part.id];
    const available = owned === undefined ? "기본" : "×" + owned;
    button.type = "button";
    button.dataset.part = part.id;
    button.dataset.grade = grade;
    button.setAttribute("aria-pressed", String(equipped));
    button.title = [part.label, gradeLabels[grade], available, equipped ? "장착 중" : ""].filter(Boolean).join(" · ");
    button.setAttribute("aria-label", button.title);
    name.textContent = part.label;
    count.textContent = available;
    button.append(thumbnail(part.id), name, count);
    button.addEventListener("click", () => editPart(part, slot, equipped));
    return button;
  }

  /** 카탈로그 팔레트를 몸통 색 두 가지와 이름으로 표시함. */
  function skinCard(palette, index) {
    const button = document.createElement("button");
    const swatch = document.createElement("span");
    button.type = "button";
    button.dataset.skin = index;
    button.setAttribute("aria-pressed", String(index === skin));
    swatch.className = "camp-skin-swatch";
    swatch.style.setProperty("--paint", "#" + palette.colors[0].toString(16).padStart(6, "0"));
    swatch.style.setProperty("--trim", "#" + palette.colors[1].toString(16).padStart(6, "0"));
    button.append(swatch, palette.label);
    button.addEventListener("click", () => {
      skin = index;
      save(palette.label + " 스킨 적용");
    });
    return button;
  }

  /** 선택한 슬롯 기준으로 부품함을 갱신함. 편집 뒤에는 그리드 위치와 키보드 포커스를 유지함. */
  function renderSelection(preservePosition = false) {
    const active = grid.contains(document.activeElement) ? document.activeElement : null;
    const scroll = preservePosition ? grid.scrollTop : 0;
    const selected = mountSlots.get(mount);
    const cards = [];
    const { counts } = store.get();
    if (showingSkins) {
      cards.push(...skinPalettes.map(skinCard));
    } else {
      for (const part of parts) {
        const slot = workshop.slots.find(item => item.fits === part.fits);
        if (!slot || (selected && selected !== slot)) continue;
        const equipped = equipment.get(slot.mounts[0]) === part.id;
        const free = gameBalance.freePartIds.includes(part.id);
        const owned = counts[part.id] ?? 0;
        if (free || owned > 0 || equipped) cards.push(partCard(part, slot, free ? undefined : owned, equipped));
      }
    }
    if (cards.length) {
      grid.replaceChildren(...cards);
    } else {
      const empty = document.createElement("p");
      empty.className = "camp-workshop-empty";
      empty.textContent = "이 슬롯에 끼울 수 있는 부품이 없습니다.";
      grid.replaceChildren(empty);
    }
    grid.scrollTop = scroll;
    if (active) {
      const next = cards.find(card => active.dataset.part
        ? card.dataset.part === active.dataset.part
        : card.dataset.skin === active.dataset.skin);
      (next ?? partsButton).focus({ preventScroll: true });
    }
    partsButton.textContent = selected && !showingSkins ? "전체 부품" : "부품";
    partsButton.setAttribute("aria-pressed", String(!showingSkins));
    skinsButton.setAttribute("aria-pressed", String(showingSkins));
    const canDetach = !showingSkins && selected?.mounts.some(id => equipment.has(id));
    if (!canDetach && detachButton === document.activeElement) partsButton.focus({ preventScroll: true });
    detachButton.hidden = !canDetach;
    detachButton.textContent = selected?.id === "body" ? "몸통 분리" : "해제";
    for (const [id, { button }] of slotButtons) {
      button.setAttribute("aria-pressed", String(!showingSkins && mount === id));
    }
  }

  /** 로봇과 슬롯의 실제 장착 내용을 갱신함. */
  function renderRobot() {
    for (const [id, { button, graphic }] of slotButtons) {
      const part = byId.get(equipment.get(id));
      button.setAttribute("aria-label", mountLabels[id] + " · " + (part?.label ?? "미장착"));
      button.title = button.getAttribute("aria-label");
      button.classList.toggle("has-part", Boolean(part));
      graphic.replaceChildren(part ? thumbnail(part.id) : "+");
    }
    const hasBody = equipment.has("body");
    const ready = workshop.preview(canvas, equipment, skin);
    canvas.hidden = !hasBody || !ready;
    stage.dataset.preview = hasBody ? (ready ? "ready" : "unavailable") : "empty";
  }

  /** 장착 상태를 작업대에 저장함. 수량과 완성 로봇은 제작 확정 절차에서만 변경함. */
  function save(message) {
    // 편집하면 완성 기록과 독립된 작업대가 됨. 편집만으로 부품은 소비되지 않음.
    const workbench = { parts: [...equipment], skin, name: benchName };
    const saved = store.set({ ...store.sync(), workbench });
    renderRobot();
    renderSelection(true);
    renderDismantleButton();
    status.textContent = saved ? message : message + " · 이 탭에만 유지";
  }

  /** 현재 부품을 다시 누르면 분리하고 다른 부품은 기존 장착 규칙으로 교체함. */
  function editPart(part, slot, equipped) {
    if (equipped) {
      detach(slot);
    } else if (slot.id !== "body" && !equipment.has("body")) {
      status.textContent = "먼저 몸통을 장착하세요.";
    } else {
      workshop.attachToSlot(equipment, slot, part);
      save(part.label + " 장착");
    }
  }

  /** 몸통을 분리하면 기존 작업실과 동일하게 연결된 부품도 분리함. */
  function detach(slot) {
    workshop.removeFromSlot(equipment, slot);
    save(slot.id === "body" ? "몸통과 연결된 부품 분리" : slot.label + " 해제");
  }

  /** 분해할 저장 기록이 있을 때만 버튼을 활성화함. */
  function renderDismantleButton() {
    dismantleButton.disabled = entries(store.get()).length === 0;
  }

  /** 작업대에 로봇을 표시하고 현재 보관함을 읽음. */
  function loadBench(state) {
    const recent = state.robots.at(-1);
    const draft = state.workbench ?? store.restoreWorkbench(recent);
    equipment = new Map(draft?.parts);
    skin = draft?.skin ?? 0;
    benchName = state.workbench ? state.workbench.name : recent?.name;
    mount = undefined;
    showingSkins = false;
    document.querySelector("#camp-workshop-coins").textContent = state.coins ?? 0;
    renderRobot();
    renderSelection();
    renderDismantleButton();
    status.textContent = equipment.has("body") ? "부품을 눌러 장착하거나 해제하세요." : "몸통을 장착해 조립을 시작하세요.";
  }

  /** 선택한 완성 로봇을 작업대에 저장하거나 이전 작업대를 복원함. */
  function open(entry) {
    let state = store.sync();
    if (entry && !entry.draft) {
      const robot = state.robots.find(item => item.id === entry.robot.id);
      if (robot) {
        const workbench = { ...store.restoreWorkbench(robot), sourceRobotId: robot.id, name: robot.name };
        state = { ...state, workbench };
        store.set(state);
      }
    }
    element.hidden = false;
    loadBench(state);
    document.querySelector("#camp-workshop-title").focus({ preventScroll: true });
  }

  /** 완성 로봇에서 돌려받을 부품과 미완성 작업대 처리 내용을 표시함. */
  function showDismantleReturns() {
    const entry = dismantleEntries[dismantleTarget.value];
    if (entry.draft) {
      dismantleReturn.textContent = "작업대 장착을 모두 해제합니다. 사용하던 부품은 이미 보관함에 있습니다.";
      return;
    }
    const materials = craftRules.robotMaterials(entry.robot, workshop.slots, gameBalance.freePartIds);
    const names = Object.entries(materials).map(([id, amount]) => byId.get(id).label + " ×" + amount);
    dismantleReturn.textContent = names.length ? "보관함으로 반환 · " + names.join(", ") : "반환할 보유 부품이 없습니다.";
  }

  /** 분해 대상과 반환 내역을 확인하는 팝업을 엶. */
  function askDismantle() {
    const state = store.sync();
    dismantleEntries = entries(state);
    if (!dismantleEntries.length) return;
    dismantleTarget.replaceChildren(...dismantleEntries.map((entry, index) =>
      new Option(displayName(entry) + (entry.draft ? " (작업대)" : " (완성)"), index)));
    const focused = state.workbench?.sourceRobotId ?? (!state.workbench ? state.robots.at(-1)?.id : undefined);
    const index = dismantleEntries.findIndex(entry => entry.robot.id === focused && !entry.draft);
    if (index >= 0) dismantleTarget.selectedIndex = index;
    showDismantleReturns();
    dismantleDialog.showModal();
  }

  /** 확인 시점에 대상을 다시 검증해 기록 제거와 부품 반환을 한 번에 저장함. */
  async function confirmDismantle() {
    const entry = dismantleEntries[dismantleTarget.value];
    dismantleDialog.close();
    await store.runCampAction(state => dismantle(state, entry));
  }

  /** 보유 목록에 남은 기록만 분해하고 판매 예약 중인 로봇을 보호함. */
  function dismantle(state, entry) {
    const active = state.sale?.active;
    const onSale = !entry.draft && active?.kind === "robot" && active.id === entry.robot.id;
    let next;
    if (entry.draft && state.workbench === entry.robot) {
      next = { ...state, workbench: { parts: [], skin: 0 } };
    } else if (!entry.draft && !onSale) {
      const result = craftRules.dismantleRobot(state, entry.robot.id, workshop.slots, gameBalance.freePartIds);
      next = result?.state;
      // 마지막 완성품을 미리 보던 작업대도 분해 직후 빈 상태로 둠.
      if (next && !state.workbench && state.robots.at(-1)?.id === entry.robot.id) {
        next.workbench = { parts: [], skin: 0 };
      }
    }
    if (!next) {
      status.textContent = onSale ? "판매 진행 중인 로봇입니다." : "분해할 수 없는 로봇입니다. 목록을 확인하세요.";
      return;
    }
    const saved = store.set(next);
    loadBench(next);
    status.textContent = displayName(entry) + " 분해 완료" + (saved ? "" : " · 이 탭에만 유지");
    if (dismantleButton.disabled) partsButton.focus({ preventScroll: true });
  }

  /** 공유 렌더러의 출력을 기존 작업실 캔버스로 복귀시킴. */
  function close() {
    workshop.preview();
    element.hidden = true;
  }

  for (const id of Object.keys(mountLabels)) createSlotButton(id);
  partsButton.addEventListener("click", () => {
    showingSkins = false;
    mount = undefined;
    renderSelection();
    status.textContent = "부품을 눌러 장착하세요.";
  });
  skinsButton.addEventListener("click", () => {
    showingSkins = true;
    mount = undefined;
    renderSelection();
    status.textContent = "적용할 스킨을 선택하세요.";
  });
  detachButton.addEventListener("click", () => detach(mountSlots.get(mount)));
  dismantleButton.addEventListener("click", askDismantle);
  dismantleTarget.addEventListener("change", showDismantleReturns);
  document.querySelector("#camp-dismantle-confirm").addEventListener("click", confirmDismantle);
  window.PhynicsHomeWorkshop = { element, open, close };
})();
