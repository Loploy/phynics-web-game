/** 캠프 상점의 부품 목록과 구매를 연결함. */
(() => {
  "use strict";

  const element = document.querySelector("#camp-shop");
  const slot = document.querySelector("#camp-shop-slot");
  const list = document.querySelector("#camp-shop-parts");
  const wallet = document.querySelector("#camp-shop-coins");
  const notice = document.querySelector("#camp-shop-notice");
  const tabs = document.querySelector(".camp-shop-tabs");
  const store = window.PhynicsStore;
  const { thumbnail } = window.PhynicsHomeRobots;
  const { slotIds, slotLabels, partGrades, gradeLabels } = window.PhynicsGrades;
  const number = new Intl.NumberFormat("ko-KR");
  let buying = false;

  for (const id of slotIds) slot.add(new Option(slotLabels[id], id));

  /** 판매 부품 하나를 보관함 카드와 같은 형식으로 표시함. */
  function partCard(part) {
    const grade = partGrades[part.id];
    const item = document.createElement("li");
    const name = document.createElement("strong");
    const label = document.createElement("small");
    const button = document.createElement("button");
    item.className = "acquire-part-card grade-" + grade;
    name.textContent = part.label;
    label.textContent = gradeLabels[grade];
    button.type = "button";
    button.className = "camp-primary";
    button.dataset.buyPart = part.id;
    button.textContent = number.format(store.shopPrice(part.id)) + " 코인";
    button.setAttribute("aria-label", part.label + " 구매 · " + button.textContent);
    item.append(thumbnail(part.id), name, label, button);
    return item;
  }

  /** 잔액과 구매 버튼 상태를 갱신함. */
  function refreshWallet(state) {
    const coins = state.coins ?? 0;
    wallet.textContent = number.format(coins) + " 코인";
    for (const button of list.querySelectorAll("[data-buy-part]")) {
      const id = button.dataset.buyPart;
      button.disabled = buying || coins < store.shopPrice(id) || state.counts[id] === Number.MAX_SAFE_INTEGER;
    }
  }

  /** 선택한 부위의 판매 가능 부품을 그림. */
  function renderParts() {
    const items = parts.filter(part => part.fits === slot.value && store.shopPrice(part.id) !== undefined);
    list.replaceChildren(...items.map(partCard));
    list.parentElement.scrollTop = 0;
    refreshWallet(store.sync());
  }

  /** 잠금 안에서 최신 잔액을 검증하고 구매 한 건을 저장함. */
  async function buy(event) {
    const button = event.target.closest("[data-buy-part]");
    if (!button || button.disabled || buying) return;
    buying = true;
    refreshWallet(store.get());
    try {
      await store.runCampAction(state => {
        const next = store.purchasePart(state, button.dataset.buyPart);
        if (!next) {
          notice.textContent = "구매할 수 없습니다.";
        } else {
          const saved = store.set(next);
          notice.textContent = saved ? "구매 완료" : "구매 완료 · 이 탭에만 유지";
          element.dispatchEvent(new Event("camp:purchase-complete"));
        }
        notice.hidden = false;
      });
    } finally {
      buying = false;
      refreshWallet(store.get());
      if (element.open && !button.disabled && button.isConnected) button.focus({ preventScroll: true });
    }
  }

  /** 캠프 위에 부품 구매 팝업을 엶. */
  function open() {
    notice.hidden = true;
    tabs.querySelector("#camp-shop-tab-parts").click();
    element.showModal();
    renderParts();
  }

  /** 다른 탭에서 잔액이 변경되면 구매 가능 여부를 갱신함. */
  function refreshOtherTab(event) {
    if (element.open && event.storageArea === localStorage &&
        (event.key === "phynics-excavation-v1" || event.key === null)) refreshWallet(store.sync());
  }

  /**
   * 상점 탭을 전환함
   * 오프라인 매장은 내용 미정이라 자리만 있음
   */
  function selectTab(event) {
    const tab = event.target.closest("[role=tab]");
    if (!tab) return;
    for (const other of tabs.querySelectorAll("[role=tab]")) {
      const selected = other === tab;
      other.setAttribute("aria-selected", String(selected));
      document.getElementById(other.getAttribute("aria-controls")).hidden = !selected;
    }
  }

  slot.addEventListener("change", renderParts);
  tabs.addEventListener("click", selectTab);
  list.addEventListener("click", buy);
  window.addEventListener("storage", refreshOtherTab);
  window.PhynicsHomeShop = { element, open };
})();
