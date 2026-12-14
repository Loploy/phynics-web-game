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
  const resetButton = document.querySelector("#camp-workshop-reset");
  const dismantleButton = document.querySelector("#camp-workshop-dismantle");
  const status = document.querySelector("#camp-workshop-status");
  const dismantleDialog = document.querySelector("#camp-dismantle-dialog");
  const dismantleTarget = document.querySelector("#camp-dismantle-target");
  const dismantleReturn = document.querySelector("#camp-dismantle-return");
  const overviewButton = document.querySelector("#camp-workshop-overview");
  const craftButton = document.querySelector("#camp-workshop-craft");
  const craftDialog = document.querySelector("#camp-craft-dialog");
  const craftName = document.querySelector("#camp-craft-name");
  const craftUsed = document.querySelector("#camp-craft-used");
  const partDialog = document.querySelector("#camp-part-dialog");
  const partCanvas = document.querySelector("#camp-part-canvas");
  const partTitle = document.querySelector("#camp-part-title");
  const partMeta = document.querySelector("#camp-part-meta");
  const partDesc = document.querySelector("#camp-part-desc");
  const partAction = document.querySelector("#camp-part-action");
  const partDetach = document.querySelector("#camp-part-detach");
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
  let robotSerial = 0;
  let cameraFrame = 0;
  let drag;
  // 상세 팝업에서 장착을 누른 뒤 칸을 고르는 중인 부품. 팔처럼 들어갈 칸이 둘 이상일 때만 사용함.
  let pendingPart;
  // 장착 중인 부품의 교체 버튼을 누른 상태. 그 칸의 부품 목록에서 다른 부품을 누르면 바로 교체됨.
  let replaceMode = false;
  // 상세 팝업의 해제 버튼이 비울 슬롯
  let detachTarget;
  // 상세 팝업을 열기 직전의 작업대 카메라. 팝업은 같은 카메라를 빌려 쓰므로 닫을 때 그대로 되돌림.
  let savedCamera;
  let detailOpen = false;
  let detailPart;

  // 미리보기 시점. yaw 0은 정면, ±π/2는 옆, π는 뒤. focus는 장착점 좌표(catalog assembly 기준)
  // zoom은 전체 보기를 1로 본 배율. 장착한 부위가 한눈에 보이도록 부위마다 방향을 돌려 둠
  const views = {
    overview: { yaw: -.26, zoom: 1, focus: assembly.focus },
    body: { yaw: -.26, zoom: 1.35, focus: [0, 0, 12] },
    neck: { yaw: -.3, zoom: 2.1, focus: [0, 0, 29] },
    "left-shoulder": { yaw: -.95, zoom: 2, focus: [-20.5, 0, 21] },
    "right-shoulder": { yaw: .95, zoom: 2, focus: [20.5, 0, 21] },
    "left-arm": { yaw: -.95, zoom: 2, focus: [-20.5, 0, 21] },
    "right-arm": { yaw: .95, zoom: 2, focus: [20.5, 0, 21] },
    drive: { yaw: -.26, zoom: 1.5, focus: [0, 0, 3] },
    "left-hip": { yaw: -.26, zoom: 1.5, focus: [0, 0, 3] },
    "right-hip": { yaw: .85, zoom: 1.9, focus: [9, 0, 3] },
    back: { yaw: Math.PI + .35, zoom: 1.9, focus: [0, -9, 16] },
    ornament: { yaw: Math.PI + .5, zoom: 1.8, focus: [0, -10, 9] }
  };

  /** 캔버스가 작업대 전체를 쓰므로, 예전 로봇 영역(가로 66%, 세로 76%)과 같은 크기로 보이게 하는 배율 */
  function baseZoom() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return .76;
    return Math.min(w * .66, h * .76) / Math.min(w, h);
  }

  /** 카메라를 부드럽게 옮김. 사용자가 끌기 시작하면 그 자리에서 멈춤. */
  function flyTo(view, immediate = false) {
    cancelAnimationFrame(cameraFrame);
    const from = workshop.previewCamera.get();
    // 몸통 없이 부품만 바닥에 흩어진 상태면 위에서 내려다보고 조금 멀리서 봄
    const scattered = equipment.size > 0 && !equipment.has("body");
    const to = scattered
      ? { yaw: -.15, pitch: 1.0, zoom: baseZoom() * .85, focus: [0, -4, -8] }
      : { yaw: view.yaw, pitch: roverMotion.frontPitch, zoom: baseZoom() * view.zoom, focus: view.focus };
    // 전체 보기에서는 로봇이 커서 화면 밖으로 잘리면 그만큼 줄여 한눈에 다 보이게 함
    if (!scattered && view === views.overview) {
      const fit = fitOverview();
      to.zoom *= fit.scale;
      to.focus = [view.focus[0], view.focus[1], view.focus[2] + fit.shiftZ];
    }
    // 가까운 방향으로 돌도록 각도 차이를 -π~π로 맞춤
    const turn = ((to.yaw - from.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const duration = immediate || matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 520;
    const start = performance.now();
    /** 시간에 맞춰 시점을 보간함. */
    function step(now) {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      const e = 1 - (1 - t) ** 3;
      workshop.previewCamera.set({
        yaw: from.yaw + turn * e,
        pitch: from.pitch + (to.pitch - from.pitch) * e,
        zoom: from.zoom + (to.zoom - from.zoom) * e,
        focus: from.focus.map((value, index) => value + (to.focus[index] - value) * e)
      });
      if (t < 1) cameraFrame = requestAnimationFrame(step);
    }
    step(start);
  }

  /**
   * 전체 보기에서 로봇이 화면에 다 들어오게 하는 보정값.
   * 기준 로봇(휴머노이드 기본형)의 키보다 크면 그 비율만큼 줄이고, 키가 달라진 만큼 중심을 위아래로 옮김.
   * 기준보다 작아도 확대하지는 않음(scale 최대 1).
   */
  function fitOverview() {
    const bounds = workshop.bounds?.();
    if (!bounds) return { scale: 1, shiftZ: 0 };
    const referenceHeight = 62;   // 기본 로봇이 화면에 여유 있게 들어가는 높이(모델 좌표)
    const referenceCenterZ = 16;  // 기본 로봇의 높이 중심
    const height = bounds.maxZ - bounds.minZ;
    return {
      scale: Math.min(1, referenceHeight / Math.max(height, 1)),
      shiftZ: (bounds.minZ + bounds.maxZ) / 2 - referenceCenterZ
    };
  }

  /** 선택·장착·해제한 슬롯 쪽으로 카메라를 돌려 무엇이 바뀌는지 보여줌. */
  function showMount(id) {
    flyTo(views[id] ?? views.overview);
  }

  /** 끌어서 자유롭게 돌려 봄. 위아래는 시야가 뒤집히지 않도록 제한함. */
  function rotateBy(dx, dy) {
    const camera = workshop.previewCamera.get();
    workshop.previewCamera.set({
      yaw: camera.yaw - dx,
      pitch: Math.max(-.2, Math.min(1.2, camera.pitch + dy))
    });
  }

  /** 물리 장착점마다 슬롯 버튼을 만듦. 양쪽 팔과 골반은 기존 슬롯 묶음으로 편집함. */
  function createSlotButton(id) {
    const button = document.createElement("button");
    const label = document.createElement("span");
    const graphic = document.createElement("span");
    button.type = "button";
    button.dataset.mount = id;
    if (id === "back" || id === "ornament") button.dataset.optional = "";
    graphic.className = "camp-slot-graphic";
    label.textContent = id === "left-hip" ? "이동 장치" : mountLabels[id];
    button.append(graphic, label);
    button.addEventListener("click", () => {
      if (pendingPart && mountSlots.get(id)?.fits === pendingPart.fits) {
        // 칸 선택 단계에서는 부품 목록으로 가지 않고 장착만 한 뒤 전체 보기로 돌아감
        const part = pendingPart;
        showingSkins = false;
        const done = equipPart(part, mountSlots.get(id));
        if (!done) return;
        mount = undefined;
        renderSelection();
        flyTo(views.overview);
        return;
      }
      setPending();
      // 부품이 있는 칸은 다시 눌러도 선택을 풀지 않고 상세 정보를 보여 줌
      mount = mount === id && !showingSkins && !equipment.has(id) ? undefined : id;
      showingSkins = false;
      showMount(mount ?? "overview");
      renderSelection();
      const part = byId.get(equipment.get(id));
      status.textContent = mount
        ? (id === "left-hip" ? "이동 장치" : mountLabels[id]) + (part ? " · " + part.label : " · 미장착")
        : "부품을 눌러 장착하세요.";
      // 장착된 부품이 있는 칸을 누르면 그 부품의 상세 정보를 보여 줌
      if (part) openPartDetail(part, mountSlots.get(id));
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
    button.addEventListener("click", () => {
      // 빈 칸(+)을 골라 둔 상태에서는 상세 팝업 없이 바로 그 칸에 장착하고 전체 보기로 돌아감
      if (mount && !equipped && (replaceMode || !equipment.has(mount)) && mountSlots.get(mount) === slot) {
        if (equipPart(part, slot)) {
          mount = undefined;
          renderSelection();
          flyTo(views.overview);
        }
        return;
      }
      openPartDetail(part, slot);
    });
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
        // 팔처럼 같은 규격 슬롯이 여럿이면 선택한 슬롯을 쓰고, 선택이 없으면 첫 슬롯에 장착함
        const slot = selected?.fits === part.fits ? selected : workshop.slots.find(item => item.fits === part.fits);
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
      button.setAttribute("aria-label", (id === "left-hip" ? "이동 장치" : mountLabels[id]) + " · " + (part?.label ?? "미장착"));
      button.title = button.getAttribute("aria-label");
      button.classList.toggle("has-part", Boolean(part));
      graphic.replaceChildren(part ? thumbnail(part.id) : "+");
    }
    const hasBody = equipment.has("body");
    const ready = workshop.preview(canvas, equipment, skin);
    // 몸통이 없어도 장착한 부품이 있으면 바닥에 흩어 놓아 보여 줌
    const hasParts = equipment.size > 0;
    canvas.hidden = !hasParts || !ready;
    craftButton.disabled = !hasBody;
    resetButton.disabled = equipment.size === 0 && skin === 0;
    stage.dataset.preview = hasParts ? (ready ? "ready" : "unavailable") : "empty";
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

  /** 부품을 슬롯에 장착함. 이미 있던 부품은 자동으로 교체됨. */
  function equipPart(part, slot) {
    setPending();
    if (remaining(part, slot) <= 0) {
      status.textContent = part.label + "은(는) 보유한 수량을 모두 사용 중이에요.";
      return false;
    }
    const replaced = equipment.has(slot.mounts[0]);
    workshop.attachToSlot(equipment, slot, part);
    save(slot.label + " · " + part.label + (replaced ? " 교체" : " 장착"));
    // 장착 뒤 로봇이 커졌으면 전체 보기를 다시 맞춤. 키가 같으면 카메라는 움직이지 않아
    // 기존 부품은 그대로 두고 새로 끼운 부품만 떨어지게 보임.
    if (!mount) flyTo(views.overview);
    return true;
  }

  /**
   * 부품을 이 슬롯에 더 끼울 수 있는 수량. 기본 부품은 무제한.
   * 다른 슬롯에서 이미 쓰는 만큼 보유 수량에서 뺌. 같은 슬롯의 부품을 바꾸는 것은 사용량에 넣지 않음.
   */
  function remaining(part, slot) {
    if (gameBalance.freePartIds.includes(part.id)) return Infinity;
    const used = workshop.slots.filter(other => other !== slot && equipment.get(other.mounts[0]) === part.id).length;
    return (store.get().counts[part.id] ?? 0) - used;
  }

  /** 장착 대기 상태를 바꾸고 들어갈 수 있는 칸을 강조함. 인자가 없으면 해제. */
  function setPending(part) {
    pendingPart = part;
    if (!part) replaceMode = false;
    for (const [id, { button }] of slotButtons) {
      button.classList.toggle("can-equip", Boolean(part) && mountSlots.get(id)?.fits === part.fits);
    }
  }

  /** 부품이 들어갈 수 있는 슬롯 목록. 선택한 칸이 맞으면 그 칸만 반환함. */
  function slotsFor(part) {
    const selected = mountSlots.get(mount);
    if (selected?.fits === part.fits) return [selected];
    return workshop.slots.filter(item => item.fits === part.fits);
  }

  /** 부품 미리보기 시점. 부위마다 보기 좋은 확대와 방향을 정함. */
  const partViews = {
    body: { zoom: 1.5, focus: [0, 0, 12] },
    neck: { zoom: 2.4, focus: [0, 0, 29] },
    shoulder: { zoom: 2.2, focus: [20.5, 0, 21] },
    hip: { zoom: 2.6, focus: [0, 0, 0] },
    back: { zoom: 2.1, focus: [0, -9, 16] },
    ornament: { zoom: 2, focus: [0, -10, 9] }
  };

  /** 부품 상세 팝업을 열고 3D 모델·설명·장착 버튼을 채움. 팝업 동안 미리보기 캔버스를 빌려 씀. */
  function openPartDetail(part, slot) {
    detailPart = part;
    savedCamera = workshop.previewCamera.get();
    detailOpen = true;
    const candidates = slotsFor(part);
    const owned = store.get().counts[part.id] ?? 0;
    const free = gameBalance.freePartIds.includes(part.id);
    const equippedAt = candidates.filter(item => equipment.get(item.mounts[0]) === part.id);
    const occupied = candidates.some(item => equipment.has(item.mounts[0]));
    const grade = partGrades[part.id];
    partTitle.textContent = part.label;
    // 장착 중이라는 표시는 버튼이 아니라 설명 줄에 보여 줌
    partMeta.textContent = [equippedAt.length ? "장착 중" : "", gradeLabels[grade], candidates.length > 1 ? "팔" : slot.label,
      free ? "기본 부품" : "보유 ×" + owned].filter(Boolean).join(" · ");
    partDesc.textContent = window.PhynicsPartInfo?.[part.id] ?? part.description ?? "";
    // 이 부품을 더 끼울 수 있는 칸이 하나도 없으면(이미 다 쓴 경우) 버튼을 막음
    const usable = candidates.some(item => equipment.get(item.mounts[0]) === part.id ? false : remaining(part, item) > 0);
    // 이미 그 칸에 끼워진 부품이면 버튼은 '교체'. 누르면 그 칸의 다른 부품을 고르는 목록으로 감
    const replaceable = candidates.length === 1 && equippedAt.length === 1;
    // 해제는 이 부품이 끼워진 칸이 하나로 정해질 때만 보여 줌
    detachTarget = equippedAt.length === 1 ? equippedAt[0] : undefined;
    partDetach.hidden = !detachTarget;
    partAction.disabled = !usable && !replaceable;
    const empty = candidates.filter(item => !equipment.has(item.mounts[0])).length;
    // 빈 칸이 있으면 장착, 찬 칸만 있으면 교체, 둘 다 있으면 장착/교체로 표시함
    partAction.textContent = replaceable ? "교체" : partAction.disabled ? (equippedAt.length ? "장착 중" : "모두 사용 중") : !occupied ? "장착" : empty ? "장착/교체" : "교체";
    const shown = new Map();
    // 팔은 한쪽씩 장착하므로 한 개만, 이동 장치는 좌우 한 쌍으로 보여 줌
    const mounts = part.fits === "shoulder" ? ["right-shoulder"] : candidates[0].mounts;
    for (const id of mounts) shown.set(id, part.id);
    const ready = workshop.preview(partCanvas, shown, skin, false);
    partCanvas.hidden = !ready;
    const view = partViews[part.fits] ?? partViews.body;
    const side = part.fits === "shoulder" ? 1 : 0;
    workshop.previewCamera.set({ yaw: part.fits === "back" || part.fits === "ornament" ? Math.PI + .5 : -.5 + side * .1,
      pitch: roverMotion.frontPitch, zoom: view.zoom * .8, focus: view.focus });
    partDialog.showModal();
  }

  /**
   * 상세 팝업을 닫고 작업대 미리보기와 카메라를 열기 전 상태로 즉시 되돌림.
   * 카메라를 애니메이션으로 되돌리면 로봇 전체가 줌 아웃되며 움직여 보이므로 즉시 복원함.
   * 장착 상태를 바꾸기 전에 호출해야 새로 끼운 부품만 떨어지는 연출이 정확히 나옴.
   */
  function closePartDialog() {
    if (partDialog.open) partDialog.close();
    if (!detailOpen) return;
    detailOpen = false;
    renderRobot();
    if (savedCamera) workshop.previewCamera.set(savedCamera);
  }

  /** 팝업의 장착·교체 버튼. 들어갈 칸이 여럿이면 칸을 고르도록 안내하고, 하나면 바로 장착함. */
  function applyDetail() {
    const part = detailPart;
    const candidates = slotsFor(part);
    closePartDialog();
    if (candidates.length === 1 && equipment.get(candidates[0].mounts[0]) === part.id) {
      // 교체: 그 칸을 고른 상태로 부품 목록을 보여 주고, 다음에 누르는 부품으로 바로 바꿈
      mount = candidates[0].mounts[0];
      showingSkins = false;
      replaceMode = true;
      renderSelection();
      showMount(mount);
      status.textContent = candidates[0].label + " · 바꿀 부품을 누르세요.";
      return;
    }
    if (candidates.length > 1) {
      setPending(part);
      const replacing = candidates.every(item => equipment.has(item.mounts[0]));
      status.textContent = (replacing ? "교체할 칸을 누르세요. (" : "장착할 칸을 누르세요. (") +
        candidates.map(item => item.label).join(" / ") + ")";
      return;
    }
    equipPart(part, candidates[0]);
  }

  /** 작업대를 아무것도 없는 처음 상태로 되돌림. 보유 부품과 완성 로봇은 건드리지 않음. */
  function resetBench() {
    equipment = new Map();
    skin = 0;
    benchName = undefined;
    mount = undefined;
    showingSkins = false;
    setPending();
    save("작업대를 초기화했어요.");
    flyTo(views.overview, true);
  }

  /** 현재 부품이 장착된 칸이면 분리함. */
  function detach(slot) {
    workshop.removeFromSlot(equipment, slot);
    save(slot.label + " 해제");
    showMount(mount ?? slot.id);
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
    status.textContent = equipment.has("body") ? "부품을 눌러 장착하거나 해제하세요. 로봇은 끌어서 돌려 볼 수 있어요." : "아무 부품이나 장착하세요. 몸통을 달면 부품이 붙어요.";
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
    flyTo(views.overview, true);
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

  /** 필요한 부품의 이름과 수량을 줄 목록으로 만듦. */
  function describe(required) {
    return Object.entries(required).map(([id, need]) => byId.get(id).label + " ×" + need).join(", ");
  }

  /** 슬롯 묶음별 장착 부품 ID. 제작 규칙의 입력임. */
  function groupIds() {
    return workshop.slots.map(slot => equipment.get(slot.mounts[0]));
  }

  /** 제작 가능 여부를 확인하고 이름 입력 팝업을 엶. 부품이 모자라면 부족한 목록을 알림. */
  function askCraft() {
    if (!equipment.has("body")) {
      status.textContent = "로봇이 되려면 몸통이 필요해요.";
      return;
    }
    const state = store.sync();
    const required = craftRules.requiredParts(groupIds(), gameBalance.freePartIds);
    const missing = craftRules.missingParts(required, state.counts);
    if (Object.keys(missing).length) {
      status.textContent = "부품이 부족합니다. " + describe(missing) + " 필요";
      return;
    }
    craftName.value = "로봇 " + (state.robots.length + 1);
    craftUsed.textContent = "소비 부품: " + (describe(required) || "소비하는 부품 없음");
    craftDialog.showModal();
    craftName.select();
  }

  /** 확인 시점에 수량을 다시 검증해 부품 차감과 로봇 등록을 한 번에 저장함. 제작 뒤 작업대는 비움. */
  async function confirmCraft() {
    const name = craftName.value.trim();
    craftDialog.close();
    await store.runCampAction(state => {
      robotSerial += 1;
      const result = craftRules.craftRobot(state, {
        id: "robot-" + Date.now().toString(36) + "-" + robotSerial,
        name: name || "로봇 " + (state.robots.length + 1),
        parts: [...equipment],
        skin,
        groupIds: groupIds(),
        freeIds: gameBalance.freePartIds
      });
      if (!result.ok) {
        const lack = describe(result.missing);
        status.textContent = result.reason + (lack ? " " + lack + " 필요" : "");
        return;
      }
      // 캠프로 돌아갈 때 제작소 문에서 나오는 연출을 하도록 새 로봇 id를 남김(home-lab.js returnToCamp가 소비함)
      window.PhynicsCampEmerge = result.state.robots.at(-1).id;
      const next = { ...result.state, workbench: { parts: [], skin: 0 } };
      const saved = store.set(next);
      loadBench(next);
      flyTo(views.overview, true);
      status.textContent = "제작 완료! " + result.state.robots.at(-1).name + " · 내 로봇에서 볼 수 있어요" + (saved ? "" : " · 이 탭에만 유지");
    });
  }

  // 이동 장치는 부품 1개가 좌우 한 쌍이라 칸을 하나만 둠. 왼쪽 골반 칸이 한 쌍 전체를 대표함
  for (const id of Object.keys(mountLabels)) if (id !== "right-hip") createSlotButton(id);
  partAction.addEventListener("click", applyDetail);
  resetButton.addEventListener("click", resetBench);
  partDetach.addEventListener("click", () => {
    const slot = detachTarget;
    closePartDialog();
    if (slot) detach(slot);
  });
  document.querySelector("#camp-part-close").addEventListener("click", () => partDialog.close());
  // 팝업을 닫으면 작업대 미리보기와 시점을 되돌림
  partDialog.addEventListener("close", closePartDialog);
  // 상세 3D 모델을 손가락으로 돌려 볼 수 있게 함
  let partDrag;
  partCanvas.addEventListener("pointerdown", event => {
    partCanvas.setPointerCapture(event.pointerId);
    partDrag = { x: event.clientX, y: event.clientY };
  });
  partCanvas.addEventListener("pointermove", event => {
    if (!partDrag || !partCanvas.hasPointerCapture(event.pointerId)) return;
    rotateBy((event.clientX - partDrag.x) * .012, (event.clientY - partDrag.y) * .008);
    partDrag = { x: event.clientX, y: event.clientY };
  });
  partCanvas.addEventListener("pointerup", () => { partDrag = undefined; });
  partCanvas.addEventListener("pointercancel", () => { partDrag = undefined; });
  craftButton.addEventListener("click", askCraft);
  document.querySelector("#camp-craft-confirm").addEventListener("click", confirmCraft);
  overviewButton.addEventListener("click", () => {
    mount = undefined;
    replaceMode = false;
    renderSelection();
    flyTo(views.overview);
  });
  stage.addEventListener("pointerdown", event => {
    // 슬롯 버튼을 누르는 동작은 회전 끌기로 보지 않음
    if (drag || event.button !== 0 || event.target.closest("button")) return;
    cancelAnimationFrame(cameraFrame);
    stage.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  stage.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    // 손가락 한 픽셀당 약 0.6도. 화면 폭을 가로지르면 한 바퀴 가까이 돎
    rotateBy((event.clientX - drag.x) * .011, (event.clientY - drag.y) * .008);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  stage.addEventListener("lostpointercapture", () => { drag = undefined; });
  stage.addEventListener("wheel", event => {
    event.preventDefault();
    const camera = workshop.previewCamera.get();
    const zoom = camera.zoom * (event.deltaY < 0 ? 1.1 : .9);
    workshop.previewCamera.set({ zoom: Math.max(baseZoom() * .8, Math.min(baseZoom() * 3, zoom)) });
  }, { passive: false });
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
