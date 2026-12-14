(() => {
  "use strict";

  const element = document.querySelector("#camp-robots");
  const grid = document.querySelector("#camp-robot-grid");
  const list = document.querySelector("#camp-robot-list");
  const detail = document.querySelector("#camp-robot-detail");
  const preview = document.querySelector("#camp-robot-preview");
  const fallback = document.querySelector("#camp-robot-fallback");
  const openButton = document.querySelector("#camp-robot-workshop");
  const heading = document.querySelector("#camp-robot-name");
  const workshop = window.PhynicsWorkshop;
  const store = window.PhynicsStore;
  const byId = new Map(parts.map(part => [part.id, part]));
  const mountLabels = {
    body: "몸통", neck: "머리", "left-shoulder": "왼쪽 어깨", "right-shoulder": "오른쪽 어깨",
    "left-hip": "왼쪽 골반", "right-hip": "오른쪽 골반", back: "보조장비", ornament: "장식"
  };
  let selected;
  let returnFocus;

  /**
   * 기존 3D 모델을 렌더한 썸네일을 부품과 로봇 카드에 사용함.
   * 다리·바퀴 같은 이동 장치는 부품 1개가 좌우 한 쌍으로 붙으므로 같은 그림을 좌우 반전해 두 개 보여 줌.
   */
  function thumbnail(id) {
    const folder = gameBalance.freePartIds.includes(id) ? "humanoid/" + id : id;
    /** 썸네일 이미지 한 장을 만듦. */
    function image() {
      const element = document.createElement("img");
      element.src = "assets/models/" + folder + "/thumbnail.png";
      element.alt = "";
      return element;
    }
    if (parts.find(part => part.id === id)?.fits !== "hip") return image();
    const pair = document.createElement("span");
    pair.className = "camp-pair-thumb";
    pair.title = "한 쌍";
    pair.append(image(), image());
    return pair;
  }

  /** 완성 로봇과 독립적인 작업대 기록을 목록으로 반환함. */
  function entries(state) {
    const records = state.robots.map(robot => ({ robot, draft: false }));
    // 완성 로봇을 불러온 사본은 같은 로봇을 가리키므로 카드가 하나만 표시됨.
    if (state.workbench?.parts.length && !state.workbench.sourceRobotId) {
      records.unshift({ robot: state.workbench, draft: true });
    }
    return records;
  }

  /** 저장 이름이 비어 있으면 완성 여부에 맞는 기본 이름을 사용함. */
  function displayName(entry) {
    return entry.robot.name?.trim() || (entry.draft ? "작업대 로봇" : "이름 없는 로봇");
  }

  /** 장착점과 부품 이름을 줄바꿈 가능한 읽기 전용 목록으로 만듦. */
  function partRow([mount, id]) {
    const row = document.createElement("li");
    const name = document.createElement("strong");
    const slot = document.createElement("span");
    name.textContent = byId.get(id).label;
    slot.textContent = mountLabels[mount];
    row.append(thumbnail(id), name, slot);
    return row;
  }

  /** 선택한 로봇을 기존 작업실 렌더러로 미리 보고 장착 내역을 표시함. */
  function showDetail(entry, button) {
    selected = entry;
    returnFocus = button;
    list.hidden = true;
    detail.hidden = false;
    openButton.hidden = false;
    heading.textContent = displayName(entry);
    const equipment = new Map(store.restoreWorkbench(entry.robot)?.parts);
    document.querySelector("#camp-robot-parts").replaceChildren(...[...equipment].map(partRow));
    preview.hidden = false;
    const ready = equipment.has("body") && workshop.preview(preview, equipment, entry.robot.skin);
    preview.hidden = !ready;
    fallback.hidden = ready;
    document.querySelector("#camp-robots-scroll").scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  /** 로봇 이름과 몸통 썸네일로 격납고 카드 하나를 만듦. */
  function robotCard(entry) {
    const card = document.createElement("button");
    const name = document.createElement("strong");
    const type = document.createElement("small");
    const body = new Map(entry.robot.parts).get("body");
    card.type = "button";
    card.dataset.robot = entry.draft ? "workbench" : entry.robot.id;
    name.textContent = displayName(entry);
    type.textContent = entry.draft ? "작업대" : "완성";
    if (body) card.append(thumbnail(body));
    card.append(name, type);
    /** 이 카드의 상세 기록을 열고 복귀할 버튼을 기억함. */
    card.addEventListener("click", () => showDetail(entry, card));
    return card;
  }

  /** 렌더 출력을 기존 캔버스로 되돌리고 목록을 표시함. */
  function showList() {
    if (selected) workshop.preview();
    selected = undefined;
    detail.hidden = true;
    list.hidden = false;
    openButton.hidden = true;
    returnFocus?.focus({ preventScroll: true });
    returnFocus = undefined;
  }

  /** 현재 보유 중인 저장 로봇으로 목록을 갱신함. */
  function open() {
    const records = entries(store.sync());
    grid.replaceChildren(...records.map(robotCard));
    document.querySelector("#camp-robot-empty").hidden = records.length > 0;
    element.hidden = false;
    document.querySelector("#camp-robots-title").focus({ preventScroll: true });
  }

  /** 로봇 상세와 미리보기 상태를 닫음. */
  function close() {
    element.hidden = true;
    showList();
  }

  /** 선택한 기록을 제작소에서 열도록 부모 캠프에 알림. */
  function openInWorkshop() {
    if (!selected) return;
    const current = store.sync().workbench;
    if (!selected.draft && current?.parts.length && !current.sourceRobotId &&
        !window.confirm("지금 작업대에 있는 조립 기록을 선택한 로봇으로 바꿀까요?")) return;
    element.dispatchEvent(new CustomEvent("camp:open-robot", { detail: selected }));
  }

  document.querySelector("#camp-robot-list-back").addEventListener("click", showList);
  openButton.addEventListener("click", openInWorkshop);
  window.PhynicsHomeRobots = { element, open, close, entries, displayName, thumbnail, mountLabels };
})();
