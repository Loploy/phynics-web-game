(() => {
  "use strict";

  const start = document.querySelector("#start");
  const workshop = document.querySelector("#workshop");
  const title = document.querySelector("#workshop-title");
  const inventory = document.querySelector("#inventory");
  const kneeCheck = document.querySelector("#knee-check");
  const slotPanel = document.querySelector("#slots");
  const picker = document.querySelector("#part-picker");
  const pickerTitle = document.querySelector("#part-picker-title");
  const options = document.querySelector("#part-options");
  const announcement = document.querySelector("#announcement");

  const missionTitle = document.querySelector("#mission-title");
  const missionCondition = document.querySelector("#mission-condition");
  const missionResult = document.querySelector("#mission-result");
  const coinBalance = document.querySelector("#coins");
  const dispatch = document.querySelector("#dispatch");
  const changeMission = document.querySelector("#change-mission");
  const missionPicker = document.querySelector("#mission-picker");
  const missionOptions = document.querySelector("#mission-options");
  let missionIndex = 0;
  let coins = 0;
  let dispatched = false;

  let view;
  let motionPlayer;
  // 통합 게임에서 부품 목록을 보유 수량으로 제한할 때 사용하는 규칙. 테스트 화면은 null이라 전체 부품을 씀.
  let partRule = null;
  const modelOpen = document.querySelector("#model-open");
  modelOpen.addEventListener("click", () => enterWorkshop("test"));
  document.querySelector("#model-back").addEventListener("click", () => {
    motionPlayer?.stop();
    view?.setIdleRotation(false);
    workshop.hidden = true;
    start.hidden = false;
    modelOpen.focus();
  });

  // 모델 테스트가 시작할 때 끼워 두는 기본 장착. 통합 게임은 빈 작업대로 시작함.
  const initialEquipment = assembly.slots.filter(slot => slot.initial).map(slot => [slot.id, slot.initial]);
  const equipped = new Map(initialEquipment);
  // 마지막으로 보여 준 모드. 모드가 바뀔 때만 장착을 초기화해 부품 얻기에서 돌아와도 조립 중인 상태가 유지됨.
  let shownMode = null;
  let appliedWorkbench;
  const slotButtons = new Map();
  const byId = new Map(parts.map(part => [part.id, part]));
  // 조작 슬롯 하나를 모델의 좌우 장착점에 연결함.
  const slots = [
    { id: "body", label: "몸통", fits: "body", mounts: ["body"] },
    { id: "neck", label: "머리", fits: "neck", mounts: ["neck"] },
    { id: "arms", label: "팔", fits: "shoulder", mounts: ["right-shoulder", "left-shoulder"] },
    { id: "drive", label: "이동 장치", fits: "hip", mounts: ["left-hip", "right-hip"] },
    { id: "back", label: "보조장비", fits: "back", mounts: ["back"] },
    { id: "ornament", label: "장식", fits: "ornament", mounts: ["ornament"] },
  ];
  view = window.YesRainRover.createRoverView(
    document.querySelector("#robot"),
    document.querySelector("#view-status"),
    equipped,
  );
  kneeCheck.addEventListener("click", () => view.playKneeCheck());
  // 모델 테스트의 동작 버튼. 선택한 동작을 장착된 부품의 관절로 재생함
  motionPlayer = window.PhynicsRobotMotion.createMotionPlayer(view, equipped);
  document.querySelector("#motion-bar").addEventListener("click", event => {
    const name = event.target.closest("button[data-motion]")?.dataset.motion;
    if (!name) return;
    if (name === "stop") motionPlayer.stop();
    else motionPlayer.play(name);
  });
  const skinPicker = document.querySelector("#skin");
  let selectedSkin = 0;
  /** 화면에 선택지가 없는 저장 스킨도 렌더와 작업대 상태에 유지함. */
  function setWorkshopSkin(skin) {
    selectedSkin = skin;
    skinPicker.value = String(skin);
    view.setSkin(skin);
  }
  // 통합 게임에서 보유한 스킨 번호. 스킨을 얻는 방법이 아직 없어서 비어 있음(스킨 획득 요소가 생기면 채움)
  const ownedSkins = new Set();
  /** 스킨 선택 목록을 모드에 맞게 채움. 테스트는 전체, 통합 게임은 보유한 스킨만(없으면 "스킨 없음") */
  function fillSkinPicker(mode) {
    skinPicker.replaceChildren();
    const available = skinPalettes.map(({ label }, index) => ({ label, index }))
      .filter(({ index }) => mode !== "game" || ownedSkins.has(index));
    for (const { label, index } of available) skinPicker.append(new Option(label, String(index)));
    if (!available.length) {
      const none = new Option("스킨 없음", "0");
      none.disabled = true;
      skinPicker.append(none);
    }
    skinPicker.disabled = !available.length;
    if (!available.length) skinPicker.value = "0";
    setWorkshopSkin(Number(skinPicker.value));
  }
  skinPicker.addEventListener("change", () => setWorkshopSkin(Number(skinPicker.value)));
  const posePanel = document.querySelector("#pose-panel");
  const jointPanel = document.querySelector("#joint-controls");
  document.querySelector("#pose-open").addEventListener("click", () => {
    jointPanel.replaceChildren();
    for (const [slot, part] of equipped) {
      const model = byId.get(part);
      const arm = ["arm","robot-arm","claw"].includes(part) || model?.articulated && model.fits === "shoulder";
      const leg = ["leg","spider"].includes(part) || model?.articulated && model.fits === "hip";
      const side = slot.startsWith("left") ? "왼쪽" : "오른쪽";
      const controls = slot === "body" ? [["yaw", "허리"]]
        : part === "rex-head" ? [["yaw","목"],["tip","턱"]]
        : part === "brachio-head" ? [["yaw","목"],["tip","목 굽힘"]]
        : slot === "neck" ? [["yaw", "목"]]
        : part.endsWith("-tail") ? [["tip","꼬리"]]
        : part === "solar-pack" ? [["fold","태양광판 접기",0,90]]
        : part === "loader-arm" ? [["base",side+" 어깨"],["tip",side+" 팔꿈치"],["grip","집게 오므리기",0,35]]
        : arm ? [["base", side + " 어깨"], ["side", side + " 어깨 옆으로", -30, 150], ["tip", side + " 팔꿈치"]]
        : leg ? [["base", side + " 골반"], ["tip", side + " 무릎"]]
        : [];
      for (const [axis, label, min = -180, max = 180] of controls) {
        const row = document.createElement("label");
        const slider = document.createElement("input");
        const value = document.createElement("output");
        slider.type = "range";
        slider.min = min;
        slider.max = max;
        slider.value = view.getJoint(slot, axis);
        value.textContent = slider.value + "°";
        slider.addEventListener("input", () => {
          value.textContent = slider.value + "°";
          view.setJoint(slot, axis, Number(slider.value));
        });
        row.append(label, slider, value);
        jointPanel.append(row);
      }
    }
    posePanel.showModal();
  });
  const autoRotate = document.querySelector("#auto-rotate");
  autoRotate.addEventListener("change", () => view.setIdleRotation(autoRotate.checked));
  // 게임 화면의 자동회전 버튼. 모델 테스트 패널의 같은 체크박스를 켜고 끔
  const rotateButton = document.querySelector("#game-rotate");
  rotateButton.addEventListener("click", () => {
    autoRotate.checked = !autoRotate.checked;
    rotateButton.setAttribute("aria-pressed", String(autoRotate.checked));
    view.setIdleRotation(autoRotate.checked);
  });
  const driveToggle = document.querySelector("#drive-on");
  document.querySelector("#drive-on").addEventListener("change", event => view.setDrive(event.target.checked));
  let returnFocus;

  /**
   * 시작 화면에서 조립 화면으로 이동하고 3D 캔버스를 표시함
   * @param {"test"|"game"} mode test는 미션 파견 테스트, game은 통합 게임 작업실
   */
  function enterWorkshop(mode) {
    document.body.dataset.mode = mode;
    if (mode !== shownMode) {
      fillSkinPicker(mode);
      resetEquipment(mode);
      appliedWorkbench = undefined;
      shownMode = mode;
    }
    const savedWorkbench = window.PhynicsStore.get().workbench;
    if (mode === "game" && savedWorkbench && savedWorkbench !== appliedWorkbench) {
      applyRobot(savedWorkbench.parts, savedWorkbench.skin);
      appliedWorkbench = savedWorkbench;
    }
    // 게임 화면에는 구동부 회전이 없음. 모델 테스트에서 켜 둔 구동을 끔
    if (mode === "game" && driveToggle.checked) {
      driveToggle.checked = false;
      view?.setDrive(false);
    }
    rotateButton.setAttribute("aria-pressed", String(autoRotate.checked));
    start.hidden = true;
    workshop.hidden = false;
    view?.setIdleRotation(autoRotate.checked);
    title.focus();
  }

  /** 모드에 맞는 시작 장착으로 되돌림. 게임은 아무것도 끼우지 않고 테스트는 기본 장착을 끼움 */
  function resetEquipment(mode) {
    equipped.clear();
    if (mode === "test") for (const [mount, id] of initialEquipment) equipped.set(mount, id);
    refreshAssembly();
  }

  /** 장착 상태와 슬롯 잠금 상태를 화면과 로봇 모델에 반영함. */
  function refreshAssembly(message = "") {
    const hasBody = equipped.has("body");
    for (const [slot, button] of slotButtons) {
      const attached = byId.get(equipped.get(slot.mounts[0]));
      button.disabled = slot.id !== "body" && !hasBody;
      button.querySelector("strong").textContent = attached?.label ?? (button.disabled ? "몸통 필요" : "미장착");
    }
    kneeCheck.hidden = !view.assemble();
    announcement.textContent = message;
  }

  /** 원본 회전 이미지의 첫 프레임으로 부품 썸네일을 표시함. */
  function addPartThumbnail(row, part) {
    const thumb = document.createElement("span");
    const directory = ["torso", "head", "arm", "leg"].includes(part.id)
      ? "humanoid/" + part.id
      : part.id;
    thumb.className = "part-thumbnail";
    thumb.setAttribute("aria-hidden", "true");
    const image = document.createElement("img");
    const file = globalThis.partModels[part.id].mesh ? "thumbnail.png?v=drive-1" : "turntable.png?v=full-parts";
    image.src = "assets/models/" + directory + "/" + file;
    image.alt = "";
    thumb.append(image);
    row.append(thumb);
  }

  /** 부품 목록 또는 장착 목록에 공통 부품 행을 추가함. */
  function addPartRow(part, detail, onSelect) {
    const row = document.createElement(onSelect ? "button" : "div");
    const title = document.createElement("strong");
    const hint = document.createElement("small");
    row.className = "part-option";
    addPartThumbnail(row, part);
    title.textContent = part.label;
    hint.textContent = detail;
    row.append(title, hint);
    if (part.description) {
      const description = document.createElement("small");
      description.className = "part-description";
      description.textContent = part.description;
      row.append(description);
    }
    if (onSelect) {
      row.type = "button";
      row.addEventListener("click", onSelect);
    }
    options.append(row);
    return row;
  }

  /** 센서와 도구는 오른쪽 장비와 왼쪽 기본 팔을 한 조합으로 장착함. */
  function usesSupportArm(part) {
    return part.fits === "shoulder" && !part.paired && !["arm", "robot-arm"].includes(part.id);
  }

  /** 슬롯 묶음과 보조 팔 규칙을 현재 화면의 장착 상태에 적용함. */
  function attachToSlot(equipment, slot, part) {
    for (const mount of slot.mounts) {
      const supportArm = usesSupportArm(part) && mount === "left-shoulder";
      equipment.set(mount, supportArm ? "arm" : part.id);
    }
  }

  /** 지정 슬롯에 해당 부품을 장착하고 선택창을 닫음. */
  function equipPart(slot, part) {
    attachToSlot(equipped, slot, part);
    refreshAssembly(slot.label + "에 " + part.label + " 장착 완료");
    picker.close();
  }

  /** 몸통을 분리하면 몸통에 연결된 부품도 함께 해제함. */
  function removeFromSlot(equipment, slot) {
    if (slot.id === "body") {
      equipment.clear();
    } else {
      for (const mount of slot.mounts) equipment.delete(mount);
    }
  }

  /** 슬롯 묶음을 해제하고 선택창을 닫음. */
  function detachPart(slot) {
    removeFromSlot(equipped, slot);
    refreshAssembly(slot.label + " 장착 해제");
    picker.close();
  }

  /** 해당 슬롯 규격과 호환되는 장착 선택지만 보여줌. */
  function openSlot(slot, button) {
    returnFocus = button;
    pickerTitle.textContent = slot.label + " 선택";
    options.replaceChildren();
    const current = equipped.get(slot.mounts[0]);
    let active;
    for (const part of parts.filter(part => part.fits === slot.fits)) {
      const rule = partRule?.(part, slot);
      if (rule === null) continue;
      // 보유 수량이 남지 않은 부품은 현재 장착 중인 것을 제외하고 선택할 수 없음.
      const selectable = !rule || rule.left > 0 || part.id === current;
      const detail = [part.id === current ? "장착 중" : selectable ? "장착" : "수량 부족",
        rule?.text, usesSupportArm(part) ? "왼쪽 기본 팔" : ""].filter(Boolean).join(" · ");
      const row = addPartRow(part, detail, selectable ? () => equipPart(slot, part) : undefined);
      if (part.id === current) active = row;
    }
    if (current) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "detach";
      remove.textContent = slot.id === "body" ? "몸통과 연결된 부품 분리" : "부품 분리";
      remove.addEventListener("click", () => detachPart(slot));
      options.append(remove);
    }
    picker.showModal();
    (active ?? options.querySelector("button")).focus();
  }

  /** 보유 부품과 각 부품의 장착 수를 표시함. */
  function openInventory() {
    returnFocus = inventory;
    pickerTitle.textContent = "부품함";
    options.replaceChildren();
    for (const part of parts) {
      const rule = partRule?.(part);
      if (rule === null) continue;
      const count = [...equipped.values()].filter(id => id === part.id).length;
      addPartRow(part, [rule?.text ?? "보유", count ? count + "개 장착" : ""].filter(Boolean).join(" · "));
    }
    picker.showModal();
  }

  /** 모델의 슬롯마다 장착 이름이 표시되는 버튼을 생성함. */
  function addSlotButton(slot) {
    const button = document.createElement("button");
    const name = document.createElement("span");
    button.type = "button";
    button.className = "slot";
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", picker.id);
    name.textContent = slot.label;
    button.append(name, document.createElement("strong"));
    button.addEventListener("click", () => openSlot(slot, button));
    slotPanel.append(button);
    slotButtons.set(slot, button);
  }

  /** 팝업을 연 버튼으로 키보드 포커스를 되돌림. */
  function restoreFocus() {
    returnFocus?.focus();
  }

  /** 미션 정보를 표시하고 새 파견을 열어 둠. */
  function showMission() {
    const mission = missions[missionIndex];
    missionTitle.textContent = mission.title;
    missionCondition.textContent = mission.checks.map(check => check.label).join(" · ");
    missionResult.hidden = true;
    missionResult.textContent = "";
    dispatched = false;
    dispatch.disabled = false;
  }

  /** 전체 미션을 표시하고 현재 선택을 목록에 반영함. */
  function openMissionPicker() {
    missionOptions.replaceChildren();
    let current;
    missions.forEach((mission, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = mission.title;
      button.setAttribute("aria-pressed", String(index === missionIndex));
      button.addEventListener("click", () => {
        // 같은 미션을 다시 눌러도 이미 받은 파견 보상은 유지함.
        if (missionIndex !== index) {
          missionIndex = index;
          showMission();
        }
        missionPicker.close();
      });
      if (index === missionIndex) current = button;
      missionOptions.append(button);
    });
    missionPicker.showModal();
    current?.focus();
  }

  /** 팔 조건은 조립된 양쪽 중 어느 쪽에서든 충족할 수 있음. */
  function matchesPart(slot, ids, parts = equipped) {
    return ids.includes(parts.get(slot))
      || (slot === "left-shoulder" && ids.includes(parts.get("right-shoulder")));
  }

  /** 장착 상태와 미션 조건을 비교해 항목별 점수와 감점을 계산함. */
  function evaluateMission(mission, parts = equipped) {
    let score = 0;
    const detail = [];
    for (const check of mission.checks) {
      const matchedPart = matchesPart(check.slot, check.parts, parts);
      const matchedHead = check.headAlternative && parts.get("neck") === check.headAlternative;
      const points = matchedPart || matchedHead ? check.points : 0;
      score += points;
      detail.push(check.label + " +" + points + "/" + check.points);
    }
    for (const penalty of mission.penalties ?? []) {
      if (!matchesPart(penalty.slot, penalty.parts, parts)) continue;
      score -= penalty.points;
      detail.push(penalty.label + " −" + penalty.points);
    }
    if (!parts.has("neck")) {
      score -= missionScoring.noHeadPenalty;
      detail.push("머리 미장착 · 시야 확보 어려움 −" + missionScoring.noHeadPenalty);
    }
    return { score: Math.max(0, Math.min(missionScoring.maxScore, score)), detail };
  }

  /** 점수 비율만큼 코인을 지급하고 항목별 판정 결과를 표시함. */
  function dispatchRobot() {
    if (dispatched) return;
    const mission = missions[missionIndex];
    const { score, detail } = evaluateMission(mission);
    const reward = Math.floor(missionCoinRewards[mission.title] * score / missionScoring.maxScore);
    coins += reward;
    dispatched = true;
    dispatch.disabled = true;
    coinBalance.textContent = String(coins);
    missionResult.hidden = false;
    missionResult.textContent = [score + "점 / " + missionScoring.maxScore + "점 · +" + reward + " 코인", ...detail].join("\n");
  }

  showMission();
  changeMission.addEventListener("click", openMissionPicker);
  missionPicker.addEventListener("close", () => changeMission.focus());
  dispatch.addEventListener("click", dispatchRobot);
  slots.forEach(addSlotButton);
  refreshAssembly();
  inventory.addEventListener("click", openInventory);
  // 팝업 안쪽에서 시작한 드래그나 팝업 여백 클릭으로는 닫히지 않음.
  for (const dialog of [picker, missionPicker, posePanel]) {
    const isBackdrop = event => {
      const rect = dialog.getBoundingClientRect();
      return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom);
    };
    let startedOutside = false;
    dialog.addEventListener("pointerdown", event => { startedOutside = isBackdrop(event); });
    dialog.addEventListener("click", event => {
      if (startedOutside && isBackdrop(event)) dialog.close();
      startedOutside = false;
    });
  }
  picker.addEventListener("close", restoreFocus);

  /** 저장된 장착점·부품·스킨을 작업대에 불러옴. 부품 수량은 소비하지 않음. */
  function applyRobot(pairs, skin) {
    equipped.clear();
    for (const [mount, id] of pairs) equipped.set(mount, id);
    setWorkshopSkin(skin);
    refreshAssembly();
  }

  /** 통합 게임과 숨김 제작소가 작업실 규칙과 렌더러를 공유하는 연결부임. */
  window.PhynicsWorkshop = {
    equipped,
    slots,
    attachToSlot,
    removeFromSlot,
    applyRobot,
    /** 기존 렌더러를 제작소 미리보기에 연결하거나 작업실로 복귀시킴. */
    preview: (canvas, equipment, skin) => view.setPreview(canvas, equipment, skin),
    /** 제작소 미리보기 카메라(시점 각도·배율·바라보는 점)를 바꾸거나 읽음. */
    previewCamera: { set: next => view.setPreviewCamera(next), get: () => view.getPreviewCamera() },
    show: enterWorkshop,
    /** 작업실을 숨기고 회전 연출을 멈춤 */
    hide() {
      view.setIdleRotation(false);
      workshop.hidden = true;
    },
    /** 부품 목록 제한 규칙을 지정함. 함수는 (part, slot)을 받아 null 또는 {left, text}를 반환함 */
    setPartRule(rule) { partRule = rule; },
    /** 현재 작업대 상태를 저장 가능한 형태로 반환함 */
    snapshot: () => ({ parts: [...equipped], skin: selectedSkin }),
    /** 작업대를 비움. 제작을 마친 뒤 다음 조립을 빈 상태에서 시작하게 함 */
    clear() {
      equipped.clear();
      refreshAssembly();
    },
    /** 저장된 로봇의 부품 목록([[장착 위치, 부품 ID]...])으로 미션 점수를 계산함. 작업대 상태는 바꾸지 않음 */
    evaluateRobot: (mission, pairs) => evaluateMission(mission, new Map(pairs)),
    /** 부품 목록 제한이 바뀐 뒤 슬롯 표시를 갱신함 */
    refresh: refreshAssembly,
  };
})();
