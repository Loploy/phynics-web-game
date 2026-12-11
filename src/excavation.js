(() => {
  "use strict";

  const key = "phynics-excavation-v1";
  const byId = new Map(parts.map(part => [part.id, part]));
  const screen = document.querySelector("#excavation");
  const menu = document.querySelector("#start");
  const open = document.querySelector("#excavation-open");
  const status = document.querySelector("#excavation-status");
  const riskLabel = document.querySelector("#excavation-risk");
  const findings = document.querySelector("#excavation-findings");
  const inventory = document.querySelector("#excavation-inventory");
  const dig = document.querySelector("#excavation-dig");
  const retreat = document.querySelector("#excavation-return");
  const labels = {body:"몸통", neck:"머리", shoulder:"팔", hip:"이동장치", back:"보조장비", ornament:"장식"};
  let state = { pending: [], counts: {} };
  let message = "";

  // 저장된 발굴과 보관함은 알려진 부품 ID 및 양의 정수 수량만 복원함.
  try {
    const saved = JSON.parse(localStorage.getItem(key));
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
    status.textContent = [message, depth ? "현재 깊이 " + depth + "층" : "",
      risk === undefined ? "마지막 층입니다. 귀환만 가능합니다." : "",
      depth ? "실패하면 임시 상자 " + depth + "개를 잃습니다." : ""].filter(Boolean).join(" · ");
    riskLabel.hidden = risk === undefined;
    riskLabel.textContent = riskLabel.hidden ? "" : "실패 확률: " + risk + "%";
    showList(findings, state.pending.map(box => box.label));
    showList(inventory, Object.entries(state.counts).map(([id, count]) => byId.get(id).label + " ×" + count));
    dig.disabled = risk === undefined;
    dig.textContent = depth ? "계속 내려가기" : "발굴 시작";
    retreat.disabled = depth === 0;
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
    const counts = { ...state.counts };
    for (const { id } of state.pending) counts[id] = (counts[id] ?? 0) + 1;
    message = "귀환 완료! " + state.pending.map(({ id }) => byId.get(id).label).join(", ") + " 획득";
    commit({ pending: [], counts });
  });
})();
