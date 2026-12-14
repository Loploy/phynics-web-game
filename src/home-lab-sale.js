(() => {
  "use strict";

  const element = document.querySelector("#camp-sale");
  const store = window.PhynicsStore;
  const workshop = window.PhynicsWorkshop;
  const { displayName, thumbnail } = window.PhynicsHomeRobots;
  const { partGrades } = window.PhynicsGrades;
  const rules = window.PhynicsSaleRules;
  const config = window.PhynicsSaleConfig;
  const craft = window.PhynicsCraftRules;
  const target = element.querySelector("#camp-sale-target");
  const quantity = element.querySelector("#camp-sale-quantity");
  const stock = element.querySelector("#camp-sale-stock");
  const less = element.querySelector("#camp-sale-less");
  const more = element.querySelector("#camp-sale-more");
  const modeButtons = [...element.querySelectorAll("[data-sale-mode]")];
  const kindButtons = [...element.querySelectorAll("[data-sale-kind]")];
  const submit = element.querySelector("#camp-sale-submit");
  const price = element.querySelector("#camp-sale-price");
  const priceLabel = element.querySelector("#camp-sale-price-label");
  const unit = element.querySelector("#camp-sale-unit");
  const guide = element.querySelector("#camp-sale-guide");
  const chart = element.querySelector("#camp-sale-chart");
  const line = element.querySelector("#camp-sale-line");
  const countdown = element.querySelector("#camp-sale-countdown");
  const preview = element.querySelector("#camp-sale-preview");
  const modelImage = element.querySelector("#camp-sale-thumbnail");
  const notice = element.querySelector("#camp-sale-notice");
  const wallet = element.querySelector("#camp-sale-coins");
  const number = new Intl.NumberFormat("ko-KR");
  let mode = "fixed";
  let kind = "part";
  let items = [];
  let previewing = false;
  let timer;
  let processing = false;

  /** 현재 보유하고 판매가가 있는 항목을 공통 선택지로 만듦. */
  function saleItems(state, type) {
    if (type === "robot") {
      return state.robots.map(robot => ({
        id: robot.id, name: displayName({ robot }), robot, owned: 1,
        unitPrice: rules.robotPrice(craft.robotMaterials(robot, workshop.slots, gameBalance.freePartIds), partGrades)
      })).filter(item => item.unitPrice > 0);
    }
    return parts.filter(part => state.counts[part.id] > 0 && !gameBalance.freePartIds.includes(part.id))
      .map(part => ({ id: part.id, name: part.label, owned: state.counts[part.id], unitPrice: rules.partPrice(part.id, partGrades) }));
  }

  /** 재고와 이전 선택을 기준으로 품목 메뉴와 모델 표시를 갱신함. */
  function refreshSelection(state) {
    if (element.hidden) return;
    const order = state.sale?.active;
    if (order) {
      mode = order.mode;
      kind = order.kind;
    }
    const previous = order?.id ?? target.value;
    items = saleItems(state, kind);
    target.replaceChildren(...items.map(item => new Option(item.name, item.id)));
    if (!items.length) target.add(new Option(kind === "robot" ? "판매할 완성 로봇 없음" : "판매할 보유 부품 없음", ""));
    if (items.some(item => item.id === previous)) target.value = previous;
    quantity.value = order?.quantity ?? Math.min(Number(quantity.value) || 1, selectedItem()?.owned ?? 1);
    wallet.textContent = number.format(state.coins ?? 0) + " 코인";
    drawModel();
  }

  /** 목록에서 선택한 항목을 반환함. */
  function selectedItem() {
    return items.find(item => item.id === target.value);
  }

  /** 로봇은 작업실 렌더러를 공유하고 부품은 기존 모델 썸네일을 표시함. */
  function drawModel() {
    const item = selectedItem();
    const mounted = item?.robot && new Map(store.restoreWorkbench(item.robot)?.parts);
    modelImage.replaceChildren();
    preview.hidden = !mounted?.has("body");
    if (!preview.hidden) {
      previewing = workshop.preview(preview, mounted, item.robot.skin);
      preview.hidden = !previewing;
      if (previewing) return;
      workshop.preview();
    }
    if (previewing) workshop.preview();
    previewing = false;
    const imageId = kind === "robot" ? mounted?.get("body") : item?.id;
    if (imageId) modelImage.append(thumbnail(imageId));
  }

  /** 현재 단가로 끝나는 그래프와 다음 갱신까지 남은 시간을 표시함. */
  function drawChart(history, now) {
    const low = Math.min(...history);
    const high = Math.max(...history);
    const points = history.map((value, index) => {
      const x = index * 240 / Math.max(1, history.length - 1);
      const y = high === low ? 20 : 32 - (value - low) * 26 / (high - low);
      return x + "," + y;
    });
    line.setAttribute("points", points.join(" "));
    const wait = config.market.periodMs - now % config.market.periodMs;
    countdown.textContent = "다음 시세 " + Math.ceil(wait / 1000) + "초";
  }

  /** 선택 방식·수량·실시간 진행 상태를 같은 가격 영역과 조작부에 표시함. */
  function renderQuote(state, now) {
    if (element.hidden) return;
    const order = state.sale?.active;
    const item = selectedItem();
    const amount = order?.quantity ?? quantity.valueAsNumber;
    const validQuantity = Number.isSafeInteger(amount) && amount >= 1 && amount <= item?.owned;
    const history = mode === "market" && item ? rules.marketHistory(kind + "|" + item.id, item.unitPrice, now) : null;
    const quote = order && rules.timedQuote(order, now);
    const currentUnit = history?.at(-1) ?? item?.unitPrice;
    const total = quote?.amount ?? (validQuantity ? rules.totalPrice(currentUnit, amount) : undefined);
    const remaining = rules.remainingCrashes(state.sale, now);
    const descriptions = {
      fixed: "정해진 가격으로 바로 판매합니다.",
      auction: order ? "입찰가가 오를 때마다 낙찰될 수 있습니다." : "무작위 입찰로 가격이 오릅니다. 낙찰 전에 직접 확정할 수 있습니다.",
      market: "가격이 오르거나 내립니다. 판매를 누른 시점의 시세가 적용됩니다.",
      crash: quote?.phase === "crashed" ? "가격이 하한으로 떨어졌습니다. 이 가격으로 판매할 수 있습니다."
        : "가격이 오르다가 급락할 수 있습니다. 보유 코인은 걸지 않습니다."
    };
    const labels = { fixed: "기본 판매가", auction: "현재 입찰가", market: "현재 시세", crash: "현재 판매가" };
    const actions = { fixed: "판매", market: "시세로 판매", auction: order ? "지금 확정" : "경매 시작",
      crash: order ? "판매" : "시험 시작" };

    for (const button of modeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.saleMode === mode));
      button.disabled = Boolean(order) && button.dataset.saleMode !== mode;
    }
    for (const button of kindButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.saleKind === kind));
      button.disabled = Boolean(order);
    }
    target.disabled = Boolean(order) || !item;
    quantity.disabled = Boolean(order) || !item || kind === "robot";
    quantity.max = item?.owned ?? 1;
    less.disabled = quantity.disabled || !(amount > 1);
    more.disabled = quantity.disabled || !(amount < item?.owned);
    stock.textContent = item ? "보유 " + number.format(item.owned) + "개" : "";
    submit.textContent = actions[mode];
    submit.disabled = processing || !(Number.isSafeInteger(total) && total > 0)
      || (!order && mode === "crash" && remaining === 0);
    priceLabel.textContent = labels[mode];
    price.textContent = Number.isSafeInteger(total) ? number.format(total) + " 코인" : "—";
    unit.textContent = item && !order ? "개당 " + number.format(currentUnit) + " 코인" : "";
    const limited = mode === "crash" && !order ? " 오늘 " + remaining + "회 남음." : "";
    const noMaterials = kind === "robot" && !item && state.robots.length ? " 기본 부품만 장착한 로봇은 판매할 수 없습니다." : "";
    guide.textContent = descriptions[mode] + limited + noMaterials;
    chart.hidden = !history;
    if (history) drawChart(history, now);
  }

  /** 다음 판정 또는 시세 초 단위 표시가 필요할 때만 타이머를 둠. */
  function schedule(state) {
    clearTimeout(timer);
    const now = Date.now();
    const order = state.sale?.active;
    const quote = order && rules.timedQuote(order, now);
    if (quote && (quote.phase === "live" || quote.phase === "settled")) {
      const due = quote.phase === "settled" ? now : quote.nextAt;
      timer = setTimeout(tick, Math.max(0, due - now));
    } else if (!element.hidden && (mode === "market" || (mode === "crash" && !order))) {
      // 남은 초와 날짜 제한을 갱신함. 가격은 설정 주기 경계에서만 바뀜.
      const second = 1000 - now % 1000;
      const market = config.market.periodMs - now % config.market.periodMs;
      timer = setTimeout(tick, mode === "market" ? Math.min(second, market) : second);
    }
  }

  /** 공지 영역을 거래 결과와 실패 안내에 사용함. */
  function showNotice(message) {
    notice.hidden = !message;
    notice.textContent = message;
  }

  /** 같은 저장에 보유 차감·코인 적립·진행 종료를 반영함. */
  function finish(state, order, amount, label) {
    const result = rules.settleSale(state, order, amount);
    const active = state.sale?.active;
    if (!result && !active) {
      showNotice("판매할 수 없습니다. 보유 수량과 코인을 확인하세요.");
      return;
    }
    const next = result ?? state;
    const saved = store.set(active ? { ...next, sale: { ...state.sale, active: undefined } } : next);
    if (result) {
      showNotice(label + " · +" + number.format(amount) + " 코인" + (saved ? "" : " · 이 탭에만 유지"));
      element.dispatchEvent(new Event("camp:sale-complete"));
    } else {
      showNotice("품목이나 수량이 변경되어 거래를 종료했습니다.");
    }
  }

  /** 경매 낙찰 시간이 지나면 화면과 관계없이 현재 거래를 한 번만 정산함. */
  async function tick() {
    const previous = store.get();
    const before = store.sync();
    if (before !== previous) refreshSelection(before);
    const order = before.sale?.active;
    if (order?.mode === "auction" && rules.timedQuote(order, Date.now()).phase === "settled") {
      await store.runCampAction(state => {
        const active = state.sale?.active;
        if (!active || active.mode !== "auction") return;
        const quote = rules.timedQuote(active, Date.now());
        if (quote.phase === "settled") finish(state, active, quote.amount, "경매 낙찰");
      });
      refreshSelection(store.get());
    }
    const state = store.get();
    renderQuote(state, Date.now());
    schedule(state);
  }

  /** 현재 선택의 최신 소유 상태와 가격을 읽어 즉시 정산하거나 진행을 저장함. */
  function sell(state, request) {
    const active = state.sale?.active;
    const now = Date.now();
    if (request.active) {
      if (!active || active.seed !== request.active.seed || active.startedAt !== request.active.startedAt) return;
      const quote = rules.timedQuote(active, now);
      finish(state, active, quote.amount, active.mode === "auction" ? "경매 낙찰" : "시험 판매 완료");
      return;
    }
    if (active) return;
    const item = saleItems(state, request.kind).find(entry => entry.id === request.id);
    if (!item || !rules.canSell(state, request)) {
      showNotice("품목이나 수량이 변경되었습니다. 다시 선택하세요.");
      return;
    }
    const order = { ...request, unitPrice: item.unitPrice };
    if (order.mode === "fixed" || order.mode === "market") {
      const unitPrice = order.mode === "market"
        ? rules.marketHistory(order.kind + "|" + order.id, order.unitPrice, now).at(-1) : order.unitPrice;
      finish(state, order, rules.totalPrice(unitPrice, order.quantity), "판매 완료");
      return;
    }
    const sale = { crashStarts: 0, ...state.sale };
    if (order.mode === "crash") {
      const remaining = rules.remainingCrashes(sale, now);
      if (!remaining) return;
      sale.day = rules.dayKey(now);
      sale.crashStarts = config.crash.dailyLimit - remaining + 1;
    }
    // 거래 하나의 모든 가격 변화를 같은 32비트 난수 시드로 재현함.
    sale.active = { ...order, startedAt: now, seed: Math.floor(Math.random() * 0x100000000) };
    store.set({ ...state, sale });
    showNotice("");
  }

  /** 판매 버튼과 키 입력을 직렬화하고 처리 뒤 최신 보유 목록을 표시함. */
  async function submitSale() {
    if (processing || submit.disabled) return;
    const request = { mode, kind, id: target.value, quantity: quantity.valueAsNumber, active: store.get().sale?.active };
    processing = true;
    submit.disabled = true;
    try {
      await store.runCampAction(state => sell(state, request));
    } finally {
      processing = false;
      refreshSelection(store.get());
      void tick();
    }
  }

  /** 진행 중인 거래가 있으면 그 방식·품목을 우선 복원함. */
  function open() {
    const state = store.sync();
    element.hidden = false;
    refreshSelection(state);
    void tick();
    element.querySelector("#camp-sale-title").focus({ preventScroll: true });
  }

  /** 다른 탭이 기존 저장 키에 거래나 재고 변경을 기록하면 판매 상태를 갱신함. */
  function refreshOtherTab(event) {
    if ((!element.hidden || store.get().sale?.active)
        && event.storageArea === localStorage && event.key === "phynics-excavation-v1") void tick();
  }

  /** 화면을 닫되 이미 시작한 거래는 저장하고 시간 판정을 유지함. */
  function close() {
    if (previewing) workshop.preview();
    previewing = false;
    element.hidden = true;
    schedule(store.get());
  }

  /** 판매 방식, 유형 또는 품목 변경을 한 곳에서 처리함. */
  function changeSelection(event) {
    const button = event.target.closest("button");
    const nextMode = button?.dataset.saleMode;
    const nextKind = button?.dataset.saleKind;
    if (!nextMode && !nextKind && event.target !== target) return;
    if (nextMode) mode = nextMode;
    if (nextKind) kind = nextKind;
    if (!nextMode) quantity.value = 1;
    showNotice("");
    if (nextKind) refreshSelection(store.sync());
    if (event.target === target) drawModel();
    void tick();
  }

  /** 수량을 한 개씩 조절하고 입력값 기준으로 가격을 계산함. */
  function changeQuantity(event) {
    if (event.currentTarget === less || event.currentTarget === more) {
      const current = quantity.valueAsNumber;
      const step = event.currentTarget === less ? -1 : 1;
      quantity.value = Math.max(1, Math.min(selectedItem()?.owned ?? 1, Math.trunc(current || 1) + step));
    }
    renderQuote(store.get(), Date.now());
  }

  element.addEventListener("click", changeSelection);
  target.addEventListener("change", changeSelection);
  quantity.addEventListener("input", changeQuantity);
  less.addEventListener("click", changeQuantity);
  more.addEventListener("click", changeQuantity);
  submit.addEventListener("click", submitSale);
  window.addEventListener("storage", refreshOtherTab);
  window.PhynicsHomeSale = { element, open, close };
  void tick();
})();
