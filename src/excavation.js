(() => {
  "use strict";

  const key = "phynics-excavation-v1";
  const byId = new Map(parts.map(part => [part.id, part]));
  const screen = document.querySelector("#excavation");
  const menu = document.querySelector("#start");
  const open = document.querySelector("#excavation-open");
  const status = document.querySelector("#excavation-status");
  const riskLabel = document.querySelector("#excavation-risk");
  const depthLabel = document.querySelector("#excavation-depth");
  const findings = document.querySelector("#excavation-findings");
  const inventory = document.querySelector("#excavation-inventory");
  const dig = document.querySelector("#excavation-dig");
  const retreat = document.querySelector("#excavation-return");
  const reset = document.querySelector("#excavation-reset");
  const openCrate = document.querySelector("#excavation-open-crate");
  const cratesLabel = document.querySelector("#excavation-crates");
  const cratePicker = document.querySelector("#excavation-crate-picker");
  const crateOptions = document.querySelector("#excavation-crate-options");
  const crateClose = document.querySelector("#excavation-crate-close");
  const reward = document.querySelector("#excavation-reward");
  const inventoryStatus = document.querySelector("#excavation-inventory-status");
  const labels = {body:"몸통", neck:"머리", shoulder:"팔", hip:"이동장치", back:"보조장비", ornament:"장식"};
  let state = { pending: [], crates: [], counts: {} };
  let message = "";

  // 저장된 발굴과 보관함은 알려진 부품 ID 및 양의 정수 수량만 복원함.
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved?.crates)) {
      state.crates = saved.crates.filter(box => byId.has(box?.id) && typeof box.label === "string");
    }
    if (Array.isArray(saved?.pending) && saved.pending.length <= excavationBalance.failurePercent.length) {
      const pending = saved.pending.filter(box => byId.has(box?.id) && typeof box.label === "string");
      if (pending.length === saved.pending.length) state.pending = pending;
    }
    for (const [id, count] of Object.entries(saved?.counts ?? {})) {
      if (byId.has(id) && Number.isSafeInteger(count) && count > 0) state.counts[id] = count;
    }
  } catch {
    // 저장이 불가능하면 현재 탭에서만 플레이함.
  }

  /** 한 번에 저장하여 귀환 시 보관함과 임시 상자가 같이 갱신되도록 함. */
  function commit(next) {
    state = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      message += " 이 탭에서만 진행이 유지됩니다.";
    }
    render();
  }

  /** 문자열 목록을 텍스트 노드로 출력함. */
  function showList(list, items) {
    list.replaceChildren(...items.map(text => {
      const row = document.createElement("li");
      row.textContent = text;
      return row;
    }));
  }

  /** 현재 깊이와 다음 선택의 위험을 표시함. */
  function render() {
    const depth = state.pending.length;
    const risk = excavationBalance.failurePercent[depth];
    depthLabel.textContent = depth ? "지하 " + depth + "층" : "지상";
    status.textContent = [message,
      risk === undefined ? "마지막 층입니다. 귀환만 가능합니다." : "",
      depth ? "실패하면 임시 상자 " + depth + "개를 잃습니다." : ""].filter(Boolean).join(" · ");
    riskLabel.hidden = risk === undefined;
    riskLabel.textContent = riskLabel.hidden ? "" : "실패 확률: " + risk + "%";
    showList(findings, state.pending.map(box => box.label));
    showList(inventory, Object.entries(state.counts).map(([id, count]) => byId.get(id).label + " ×" + count));
    dig.disabled = risk === undefined;
    dig.textContent = depth ? "계속 내려가기" : "발굴 시작";
    retreat.disabled = depth === 0;
    reset.disabled = Object.keys(state.counts).length === 0;
    cratesLabel.textContent = "미개봉 상자: " + state.crates.length + "개";
    openCrate.disabled = state.crates.length === 0;
  }

  open.addEventListener("click", () => {
    menu.hidden = true;
    screen.hidden = false;
    render();
    document.querySelector("#excavation-title").focus();
  });
  document.querySelector("#excavation-back").addEventListener("click", () => {
    screen.hidden = true;
    menu.hidden = false;
    open.focus();
  });

  dig.addEventListener("click", () => {
    const depth = state.pending.length;
    const risk = excavationBalance.failurePercent[depth];
    if (risk === undefined) return;
    if (Math.random() * 100 < risk) {
      message = "발굴 실패. 이번에 찾은 상자 " + depth + "개를 잃었습니다.";
      commit({ ...state, pending: [] });
      return;
    }
    const rare = Math.random() * 100 < excavationBalance.rarePercent[depth];
    const pool = parts.filter(part => excavationBalance.rarePartIds.includes(part.id) === rare);
    const part = pool[Math.floor(Math.random() * pool.length)];
    const slotCrate = Math.random() * 100 < excavationBalance.slotCratePercent[depth];
    const label = slotCrate ? labels[part.fits] + " 상자" : (rare ? "희귀" : "기본") + " 부품 상자";
    message = label + " 발견!";
    commit({ ...state, pending: [...state.pending, { id: part.id, label }] });
  });

  retreat.addEventListener("click", () => {
    if (!state.pending.length) return;
    message = "귀환 완료! 상자 " + state.pending.length + "개를 가져왔습니다.";
    commit({ ...state, pending: [], crates: [...state.crates, ...state.pending] });
    showCratePicker();
  });

  reset.addEventListener("click", () => {
    if (!Object.keys(state.counts).length || !window.confirm("발굴 보관함의 부품을 모두 비울까요?")) return;
    inventoryStatus.textContent = "발굴 보관함을 초기화했습니다.";
    commit({ ...state, counts: {} });
  });

  /** 각 상자를 열 수 있는 버튼으로 표시함. */
  function renderCrates() {
    crateOptions.replaceChildren(...state.crates.map(crate => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mission-option";
      button.textContent = crate.label;
      button.addEventListener("click", () => {
        if (!state.crates.includes(crate)) return;
        const { id } = crate;
        const part = byId.get(id);
        const crates = state.crates.filter(item => item !== crate);
        const counts = { ...state.counts, [id]: (state.counts[id] ?? 0) + 1 };
        commit({ ...state, crates, counts });
        // 열린 카드를 같은 격자 칸에서 실제 모델 썸네일로 교체함.
        const card = document.createElement("div");
        const image = document.createElement("img");
        const label = document.createElement("span");
        const directory = ["torso", "head", "arm", "leg"].includes(id) ? "humanoid/" + id : id;
        card.className = "mission-option excavation-part-card";
        card.tabIndex = -1;
        image.src = "assets/models/" + directory + "/thumbnail.png";
        image.alt = "";
        label.textContent = part.label;
        card.append(image, label);
        button.replaceWith(card);
        reward.textContent = part.label + " 획득!";
        (crateOptions.querySelector("button") ?? crateClose).focus();
      });
      return button;
    }));
  }

  /** 귀환 직후와 상자 보기 버튼에서 같은 개봉 팝업을 엶. */
  function showCratePicker() {
    if (!state.crates.length) return;
    reward.textContent = "";
    renderCrates();
    cratePicker.showModal();
  }

  openCrate.addEventListener("click", showCratePicker);
})();
