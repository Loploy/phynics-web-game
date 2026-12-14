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
  const status = document.querySelector("#camp-workshop-status");
  const store = window.PhynicsStore;
  const workshop = window.PhynicsWorkshop;
  const { partGrades, gradeLabels } = window.PhynicsGrades;
  const byId = new Map(parts.map(part => [part.id, part]));
  const mountSlots = new Map(workshop.slots.flatMap(slot => slot.mounts.map(mount => [mount, slot])));
  const mountLabels = {
    body: "몸통", neck: "머리", "left-shoulder": "왼쪽 어깨", "right-shoulder": "오른쪽 어깨",
    "left-hip": "왼쪽 골반", "right-hip": "오른쪽 골반", back: "보조장비", ornament: "장식"
  };
  const slotButtons = new Map();
  let equipment;
  let skin;
  let mount;
  let showingSkins;

  /** 기존 모델 썸네일을 표시함. */
  function thumbnail(id) {
    const image = document.createElement("img");
    const folder = ["torso", "head", "arm", "leg"].includes(id) ? "humanoid/" + id : id;
    image.src = "assets/models/" + folder + "/thumbnail.png";
    image.alt = "";
    return image;
  }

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
    const workbench = { parts: [...equipment], skin };
    const saved = store.set({ ...store.get(), workbench });
    renderRobot();
    renderSelection(true);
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

  /** 마지막 작업대를 우선 복원하고, 첫 방문에는 최근 완성 로봇을 불러옴. */
  function open() {
    const state = store.get();
    const draft = state.workbench ?? store.restoreWorkbench(state.robots.at(-1));
    equipment = new Map(draft?.parts);
    skin = draft?.skin ?? 0;
    mount = undefined;
    showingSkins = false;
    document.querySelector("#camp-workshop-coins").textContent = state.coins ?? 0;
    element.hidden = false;
    renderRobot();
    renderSelection();
    status.textContent = equipment.has("body") ? "부품을 눌러 장착하거나 해제하세요." : "몸통을 장착해 조립을 시작하세요.";
    document.querySelector("#camp-workshop-title").focus({ preventScroll: true });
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
  window.PhynicsHomeWorkshop = { element, open, close };
})();
