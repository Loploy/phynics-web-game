(() => {
  "use strict";

  const byPartId = new Map(parts.map(part => [part.id, part]));
  const byMissionId = new Map(robotSetMissions.map(mission => [mission.id, mission]));
  const humanoidParts = new Set(["torso", "head", "arm", "leg"]);
  const boardSlots = ["back", "neck", "ornament", "left-shoulder", "body", "right-shoulder", "left-hip", "right-hip"];
  const slotLabels = new Map(assembly.slots.map(slot => [slot.id, slot.label]));
  const controls = document.querySelector("#view-controls");
  const missionPanel = document.querySelector("#mission-panel");
  const missionSelect = document.querySelector("#mission-select");
  const missionSummary = document.querySelector("#mission-summary");
  const conceptPanel = document.querySelector("#concept-panel");
  const conceptSelect = document.querySelector("#concept-select");
  const collectionHeading = document.querySelector("#collection-heading");
  const grid = document.querySelector("#set-grid");
  const dialog = document.querySelector("#part-dialog");
  const partPortrait = document.querySelector("#part-portrait");
  const partTitle = document.querySelector("#part-title");
  const partMeta = document.querySelector("#part-meta");
  const partDescription = document.querySelector("#part-description");
  const partMemberships = document.querySelector("#part-memberships");
  const existingFunctions = new Map(robotSets.map(set => [set.id, getRobotSetFunctions(set, false)]));
  const highestSets = new Map(robotSetMissions.map(mission => [mission.id, robotSets.filter(set => set.missions.includes(mission.id))]));
  const previews = new Map();
  const pendingPreviews = new Set();
  const modelLoads = new Map();
  const selectedSkins = new Map();
  const visibilityObserver = new IntersectionObserver(updateVisibility);
  const sizeObserver = new ResizeObserver(updatePreviewSizes);

  let view = "all";
  let workshop;
  let drawing = false;

  /** 화면에 사용할 요소를 만들고 텍스트를 연결함. */
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  /** 게임 제작소와 같은 setPreview 호출을 전시용 공용 WebGL 캔버스에 연결함. */
  function createWorkshop() {
    const rover = window.YesRainRover.createRoverView(element("canvas"), element("span"), new Map());
    return { preview: rover.setPreview, bounds: rover.getBounds, setCamera: rover.setPreviewCamera };
  }

  /** 보이는 세트에 필요한 기존 메시 스크립트를 부품 ID별로 한 번만 읽음. */
  function loadModel(id) {
    if (globalThis.partModels[id]) return Promise.resolve();
    if (!modelLoads.has(id)) modelLoads.set(id, new Promise(loadScript));
    return modelLoads.get(id);

    /** 동적 스크립트가 해당 부품의 메시를 등록했는지 확인함. */
    function loadScript(resolve, reject) {
      const script = element("script");
      script.src = `../../assets/models/${id}/mesh.js`;
      script.onload = finish;
      script.onerror = fail;
      document.head.append(script);

      /** 전역 메시 등록을 확인한 후 로드를 완료함. */
      function finish() {
        if (globalThis.partModels[id]) resolve();
        else fail();
      }

      /** 다시 화면에 들어왔을 때 모델 로드를 재시도할 수 있게 함. */
      function fail() {
        modelLoads.delete(id);
        script.remove();
        reject(new Error(`부품 모델을 불러올 수 없음: ${id}`));
      }
    }
  }

  /** 화면에 들어온 카드만 렌더 대기열에 넣음. */
  function updateVisibility(entries) {
    for (const entry of entries) {
      const state = previews.get(entry.target);
      if (!state) continue;
      state.visible = entry.isIntersecting;
      if (state.visible) queuePreview(state);
    }
  }

  /** 카드 크기가 바뀌면 스킨과 새 크기를 기준으로 다시 그림. */
  function updatePreviewSizes(entries) {
    for (const entry of entries) {
      const state = previews.get(entry.target);
      if (state?.visible) queuePreview(state);
    }
  }

  /** 같은 스킨과 크기로 이미 그린 캔버스는 다시 사용함. */
  function queuePreview(state) {
    if (!state.visible || state.rendered === previewKey(state)) return;
    pendingPreviews.add(state);
    drawPreviews();
  }

  /** 마지막 출력과 현재 캔버스의 스킨·크기를 비교할 값을 반환함. */
  function previewKey({ canvas, skinIndex }) {
    return `${skinIndex}/${canvas.clientWidth}/${canvas.clientHeight}/${window.devicePixelRatio}`;
  }

  /** 같은 WebGL 버퍼를 쓰므로 카드 한 장의 복사를 마친 뒤 다음 카드를 그림. */
  async function drawPreviews() {
    if (drawing) return;
    drawing = true;
    while (pendingPreviews.size) {
      const state = pendingPreviews.values().next().value;
      pendingPreviews.delete(state);
      if (!state.visible || !state.canvas.isConnected || state.rendered === previewKey(state)) continue;
      try {
        await Promise.all([...new Set(state.equipment.values())].map(loadModel));
        if (state.visible && state.canvas.isConnected) await drawPreview(state);
      } catch (error) {
        state.canvas.dataset.preview = "unavailable";
        state.status.hidden = false;
        state.status.textContent = "부품 모델을 불러오지 못했습니다.";
        console.warn(error);
      }
    }
    drawing = false;
  }

  /** 장착 메시 크기에 카메라를 맞추고 WebGL 프레임이 복사되기를 기다림. */
  async function drawPreview(state) {
    const { canvas, equipment, skinIndex, status } = state;
    const key = previewKey(state);
    workshop ??= createWorkshop();
    // 렌더 도중 직전 스킨으로 돌아가도 다시 그릴 수 있게 함.
    state.rendered = undefined;
    try {
      if (!workshop.preview(canvas, equipment, skinIndex, false)) {
        canvas.dataset.preview = "unavailable";
        status.hidden = false;
        status.textContent = "이 브라우저에서 3D 미리보기를 열 수 없습니다.";
        return;
      }
      const { minX, maxX, minZ, maxZ } = workshop.bounds();
      // 비스듬한 시점에서 튀어나오는 보조장비까지 들어오도록 시야에 여유를 둠.
      const span = Math.max(maxX - minX, maxZ - minZ);
      workshop.setCamera({ yaw: -.4, pitch: .23, zoom: Math.min(2.2, assembly.span * .73 / span),
        focus: [(minX + maxX) / 2, 0, (minZ + maxZ) / 2] });
      await new Promise(requestAnimationFrame);
      state.rendered = key;
      canvas.dataset.preview = "ready";
      status.hidden = true;
    } finally {
      workshop.preview();
    }
  }

  /** 3D 캔버스와 모델 제작 대기 슬롯을 그림 영역 아래에 표시함. */
  function createPreview(set, modelSlots, skinIndex) {
    const stage = element("div", "set-preview");
    const frame = element("div", "preview-frame");
    const canvas = element("canvas", "preview-canvas");
    canvas.dataset.preview = "pending";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `${set.name} 3D 미리보기`);
    const status = element("p", "preview-status", "3D 미리보기 준비 중");
    frame.append(canvas, status);
    stage.append(frame);
    const pending = element("ul", "pending-slots");
    pending.setAttribute("aria-label", "모델 제작 대기 슬롯");
    for (const name of set.needsModel) {
      const slots = boardSlots.filter(slot => modelSlots[slot] === name).map(slot => slotLabels.get(slot));
      pending.append(element("li", "", `${name} (${slots.join("·")})`));
    }
    if (pending.childElementCount) stage.append(pending);
    const state = { canvas, status, equipment: new Map(Object.entries(set.slots)), skinIndex, visible: false };
    previews.set(frame, state);
    visibilityObserver.observe(frame);
    sizeObserver.observe(frame);
    return { stage, state };
  }

  /** 숫자형 팔레트 외장색을 CSS 색상으로 변환함. */
  function skinColor(index) {
    return "#" + skinPalettes[index].colors[0].toString(16).padStart(6, "0");
  }

  /** 전체 스킨을 선택할 메뉴를 만들고 카드 미리보기에 연결함. */
  function createSkinControls(set, state, stage) {
    const controls = element("div", "skin-controls");
    const label = element("label", "skin-label", "미리보기 스킨");
    const menu = element("select", "skin-select");
    menu.id = `skin-select-${set.id}`;
    label.htmlFor = menu.id;
    for (const [index, palette] of skinPalettes.entries()) {
      const option = element("option", "", palette.label);
      option.value = index;
      menu.append(option);
    }
    menu.value = String(state.skinIndex);
    stage.style.setProperty("--preview-color", skinColor(state.skinIndex));
    controls.append(label, menu);
    menu.addEventListener("change", chooseSkin);
    return controls;

    /** 고른 스킨으로 다시 그리고 보기 탭을 전환해도 선택을 유지함. */
    function chooseSkin() {
      const index = Number(menu.value);
      state.skinIndex = index;
      selectedSkins.set(set.id, index);
      stage.style.setProperty("--preview-color", skinColor(index));
      queuePreview(state);
    }
  }

  /** 슬롯과 실제 부품 상세 버튼, 모델 대기 부품을 접이식 목록에 배치함. */
  function createPartsList(set, modelSlots) {
    const details = element("details", "part-details");
    const title = set.needsModel.length ? `부품 구성 · 모델 대기 ${set.needsModel.length}종` : "부품 구성";
    const list = element("dl", "slot-list");
    for (const slot of boardSlots) {
      const part = byPartId.get(set.slots[slot]);
      const missingName = modelSlots[slot];
      if (!part && !missingName) continue;
      list.append(element("dt", "", slotLabels.get(slot)));
      const value = element("dd");
      if (part) {
        const button = element("button", "part-link", part.label);
        button.type = "button";
        button.dataset.part = part.id;
        button.setAttribute("aria-haspopup", "dialog");
        value.append(button);
      }
      if (missingName) value.append(element("span", "pending-label", `${missingName} · 모델 필요`));
      list.append(value);
    }
    details.append(element("summary", "", title), list);
    return details;
  }

  /** 부품 설명과 전시 세트 역참조 목록을 게임의 부품 상세와 같은 순서로 표시함. */
  function openPartDetail(event) {
    const button = event.target.closest("button[data-part]");
    if (!button) return;
    const part = byPartId.get(button.dataset.part);
    const folder = humanoidParts.has(part.id) ? "humanoid/" + part.id : part.id;
    const image = element("img");
    image.src = `../../assets/models/${folder}/thumbnail.png`;
    image.alt = "";
    partPortrait.replaceChildren(image);
    partTitle.textContent = part.label;
    partMeta.textContent = button.closest("dd").previousElementSibling.textContent;
    partDescription.textContent = window.PhynicsPartInfo[part.id] ?? part.description ?? "";
    partMemberships.replaceChildren();
    for (const set of robotSetsByPartId.get(part.id)) {
      partMemberships.append(element("li", "chip", set.name));
    }
    dialog.showModal();
  }

  /** 요구 항목 이름을 묶음 단위로 표시함. */
  function requirementName(group) {
    return group.map(id => robotSetFunctions[id].name).join(" + ");
  }

  /** 컨셉과 기능, 전부 맞는 미션을 부품 구성과 함께 표시함. */
  function createCard(set, mission) {
    const card = element("article", "set-card");
    card.dataset.set = set.id;
    const modelSlots = getRobotSetModelSlots(set);
    const sampleSkin = sampleSkinFor.get(set.id) ?? 0;
    const { stage, state } = createPreview(set, modelSlots, selectedSkins.get(set.id) ?? sampleSkin);
    const readyFunctions = existingFunctions.get(set.id);
    const body = element("div", "set-content");
    const name = element("h3", "", set.name);
    name.id = "set-" + set.id;
    card.setAttribute("aria-labelledby", name.id);
    card.style.setProperty("--family-color", skinColor(sampleSkin));
    const heading = element("div", "set-heading");
    const concepts = set.concepts.map(id => robotSetConcepts[id]).join(" · ");
    heading.append(element("p", "set-concepts", concepts), name);
    body.append(heading, createSkinControls(set, state, stage));

    if (mission) {
      const total = mission.needs.length;
      const planned = countRobotSetNeeds(set.functions, mission);
      const current = countRobotSetNeeds(readyFunctions, mission);
      const status = current === planned ? `필요 기능 ${planned}/${total} 충족` : `설계상 ${planned}/${total} · 기존 모델 ${current}/${total}`;
      body.append(element("p", "fit-count", status));
    }

    const functionList = element("ul", "chips function-chips");
    functionList.setAttribute("aria-label", "제공 기능");
    for (const id of set.functions) {
      const label = robotSetFunctions[id].name;
      const chip = element("li", "chip", label);
      if (!readyFunctions.includes(id)) {
        chip.classList.add("pending-chip");
        chip.prepend(element("span", "visually-hidden", "모델 제작 필요 · "));
      }
      functionList.append(chip);
    }
    body.append(functionList);

    if (set.missions.length) {
      const missions = element("ul", "chips mission-chips");
      missions.setAttribute("aria-label", "맞는 미션");
      for (const id of set.missions) {
        const item = element("li");
        const button = element("button", "chip", `미션 ${id}`);
        button.type = "button";
        button.dataset.mission = id;
        button.setAttribute("aria-label", `미션 ${id} ${byMissionId.get(id).name}`);
        button.title = byMissionId.get(id).name;
        if (id === mission?.id) button.setAttribute("aria-current", "true");
        item.append(button);
        missions.append(item);
      }
      body.append(missions);
    }
    body.append(createPartsList(set, modelSlots));
    card.append(stage, body);
    return card;
  }

  /** 미션의 필요 기능과 전부 충족하는 세트 수를 표시함. */
  function renderMission(mission, candidates) {
    const count = candidates.length;
    const readyCount = candidates.filter(hasRequiredModels).length;
    const tally = element("p", "mission-tally", `최고점 가능 세트 ${count}종`);
    const modelTally = element("p", "model-tally", `기존 모델로 요구 기능 충족 ${readyCount}종`);
    const needs = element("ul", "chips required-chips");
    needs.setAttribute("aria-label", "필요 기능");
    for (const group of mission.needs) needs.append(element("li", "chip", requirementName(group)));
    missionSummary.replaceChildren(tally, modelTally, needs);
    if (count < 2) {
      missionSummary.append(element("p", "mission-warning", "최고점 가능 세트가 2종 미만입니다."));
    }
    if (count > readyCount) {
      missionSummary.append(element("p", "model-note", "모델 제작이 필요한 설계도 최고점 가능 세트에 포함됩니다."));
    }

    /** 미션 요구 기능의 모델이 모두 마련된 구성인지 확인함. */
    function hasRequiredModels(set) {
      return countRobotSetNeeds(existingFunctions.get(set.id), mission) === mission.needs.length;
    }
  }

  /** 선택한 보기의 제목과 세트 카드 목록을 갱신함. */
  function render() {
    const mission = view === "mission" ? byMissionId.get(Number(missionSelect.value)) : null;
    const concept = view === "concept" ? conceptSelect.value : null;
    missionPanel.hidden = !mission;
    conceptPanel.hidden = !concept;
    for (const button of controls.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    }
    let visible = robotSets;
    let heading = "전체 세트";
    if (mission) {
      visible = highestSets.get(mission.id);
      heading = "필요 기능을 모두 갖춘 세트";
      renderMission(mission, visible);
    } else if (concept) {
      visible = robotSets.filter(set => set.concepts.includes(concept));
      heading = `${robotSetConcepts[concept]} 세트`;
    }
    collectionHeading.textContent = `${heading} ${visible.length}종`;
    visibilityObserver.disconnect();
    sizeObserver.disconnect();
    previews.clear();
    pendingPreviews.clear();
    grid.replaceChildren(...visible.map(set => createCard(set, mission)));
    if (!visible.length) {
      const message = concept ? "이 컨셉에 해당하는 세트가 없습니다." : "필요 기능을 모두 갖춘 세트가 없습니다.";
      grid.append(element("p", "empty-state", message));
    }
  }

  /** 전체, 미션별, 컨셉별 보기를 전환함. */
  function changeView(event) {
    const button = event.target.closest("button[data-view]");
    if (!button || button.dataset.view === view) return;
    view = button.dataset.view;
    render();
  }

  /** 카드에서 누른 미션을 열고 선택 메뉴로 초점을 옮김. */
  function openMission(event) {
    const button = event.target.closest("button[data-mission]");
    if (!button || button.getAttribute("aria-current") === "true") return;
    missionSelect.value = button.dataset.mission;
    view = "mission";
    render();
    missionSelect.focus();
  }

  for (const mission of robotSetMissions) {
    const option = element("option", "", `${mission.id}. ${mission.name}`);
    option.value = mission.id;
    missionSelect.append(option);
  }
  for (const [id, label] of Object.entries(robotSetConcepts)) {
    const option = element("option", "", label);
    option.value = id;
    conceptSelect.append(option);
  }
  controls.addEventListener("click", changeView);
  missionSelect.addEventListener("change", render);
  conceptSelect.addEventListener("change", render);
  grid.addEventListener("click", openMission);
  grid.addEventListener("click", openPartDetail);
  render();
})();
