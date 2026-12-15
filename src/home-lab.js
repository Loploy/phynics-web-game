/** 캠프 이동과 공유 저장의 방치 수익 정산을 연결함. */
(() => {
  "use strict";

  const settings = {
    tapsRequired: 5,
    maxTapGapMs: 1500 // 제목 탭 사이의 최대 간격
  };
  const start = document.querySelector("#start");
  const title = document.querySelector("#test-title");
  const home = document.querySelector("#home-lab");
  const workshop = window.PhynicsHomeWorkshop;
  const robotsView = window.PhynicsHomeRobots;
  const profile = window.PhynicsHomeProfile;
  const sale = window.PhynicsHomeSale;
  const store = window.PhynicsStore;
  const idleConfig = window.PhynicsIdleConfig;
  const workshopWallet = document.querySelector("#camp-workshop-coins");
  const saleWallet = document.querySelector("#camp-sale-coins");
  const number = new Intl.NumberFormat("ko-KR");
  const shop = window.PhynicsHomeShop;
  const activities = document.querySelector("#camp-activities");
  const acquire = window.PhynicsAcquireScreen.create("camp-acquire", { scene: true });
  const game = document.querySelector("#camp-game");
  const gameTitle = document.querySelector("#camp-game-title");
  const views = {
    workshop, storage: robotsView, market: sale,
    acquire: { open: openAcquisition, close: acquire.close },
    game: { open: openGames, close: closeGames }
  };
  const origin = window.location.origin;
  // 기본 주소는 바로 게임(캠프)으로 들어감. 개발용 테스트 메뉴는 ?menu=1로만 보임.
  const testMenu = new URLSearchParams(window.location.search).has("menu");
  // file:// 페이지는 대상 origin을 지정할 수 없으므로 수신 시 창을 함께 검사함.
  const targetOrigin = origin === "null" ? "*" : origin;
  let taps = 0;
  let lastTap = 0;
  let frame;
  let view;
  let building;
  let frameReady = false;
  let idlePending = false;
  let lastCoins;
  const offlinePayouts = new Map();

  /** 현재 저장에서 캠프에 필요한 값만 읽음. */
  function readCampState() {
    const state = store.sync();
    return { coins: state.coins, robots: state.robots, profile: profile.summary(state) };
  }

  /** 접속 중에는 한도 없이 정산하고, 복귀 보상은 캠프가 열릴 때까지 모음. */
  async function tickIdle(offline = false) {
    if (idlePending) return;
    idlePending = true;
    try {
      const payouts = await store.settleIdle(offline);
      const coins = store.get().coins ?? 0;
      if (coins !== lastCoins) {
        workshopWallet.textContent = coins;
        saleWallet.textContent = number.format(coins) + " 코인";
      }
      if (offline) {
        for (const [id, amount] of payouts) offlinePayouts.set(id, (offlinePayouts.get(id) ?? 0) + amount);
      }
      if (frameReady && !view) {
        const visiblePayouts = new Map();
        if (!document.hidden) {
          if (!offline) for (const [id, amount] of payouts) visiblePayouts.set(id, amount);
          for (const [id, amount] of offlinePayouts) visiblePayouts.set(id, (visiblePayouts.get(id) ?? 0) + amount);
          offlinePayouts.clear();
        }
        if (visiblePayouts.size || coins !== lastCoins) {
          frame.contentWindow.postMessage({ type: "home-lab:idle", coins, payouts: [...visiblePayouts] }, targetOrigin);
        }
      }
      lastCoins = coins;
    } finally {
      idlePending = false;
    }
  }

  /** 숨김 진입 후 기존 시안 파일을 불러와 현재 저장을 전달함. */
  function openHome() {
    frame = document.createElement("iframe");
    frame.title = "로봇 캠프";
    frame.src = `lab/home-design/index.html?embedded=1${testMenu ? "" : "&game=1"}&v=gemini6`;
    const openingFrame = frame;
    frame.addEventListener("load", async () => {
      await idleReady;
      if (frame !== openingFrame) return;
      frame.contentWindow.postMessage({
        type: "home-lab:state", state: readCampState(), payouts: [...offlinePayouts]
      }, targetOrigin);
      offlinePayouts.clear();
      frameReady = true;
    }, { once: true });
    start.hidden = true;
    home.hidden = false;
    home.append(frame);
  }

  /** 연속 탭을 세고 다른 곳을 누르거나 탭 간격이 길면 다시 셈. */
  function countTitleTap(event) {
    if (start.hidden || !title.contains(event.target)) {
      taps = 0;
      return;
    }
    const now = performance.now();
    taps = now - lastTap <= settings.maxTapGapMs ? taps + 1 : 1;
    lastTap = now;
    if (taps !== settings.tapsRequired) return;
    taps = 0;
    openHome();
  }

  /** 홈 시안을 닫고 시작 메뉴로 복귀함. */
  function leaveCamp() {
    // 프레임을 닫으면 캠프의 순찰과 스냅샷 작업도 끝남.
    frame.remove();
    frame = undefined;
    frameReady = false;
    home.hidden = true;
    start.hidden = false;
    title.focus({ preventScroll: true });
  }

  /** 캠프의 현재 화면을 닫고 지정한 건물 또는 하단 탭을 엶. */
  function openView(action) {
    const next = views[action];
    if (view === next) return;
    view?.close();
    frame.hidden = true;
    view = next;
    activities.hidden = action !== "acquire" && action !== "game";
    if (!activities.hidden) {
      for (const button of activities.querySelectorAll(".camp-activity-nav button")) {
        if (button.dataset.campAction === action) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      }
    }
    view.open();
  }

  /** 캠프에서 보낸 건물·하단 탭 진입과 시작 메뉴 복귀를 처리함. */
  function followCampAction(event) {
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return;
    if (view || shop.element.open || profile.element.open || event.data?.type !== "home-lab:action") return;
    const { action } = event.data;
    if (Object.hasOwn(views, action)) {
      building = action;
      openView(action);
    } else if (action === "back") {
      // 게임 모드에서는 돌아갈 시작 메뉴가 없으므로 캠프에 머무름.
      if (testMenu) leaveCamp();
    } else if (action === "shop") {
      shop.open();
    } else if (action === "profile") {
      profile.open();
    }
  }

  /** 시안 안에서 캠프로 복귀하거나 하단 탭으로 이동함. */
  function followBuildingAction(event) {
    const action = event.target.closest("[data-camp-action]")?.dataset.campAction;
    if (!frame || !view || !action) return;
    if (action === "home") returnToCamp();
    else if (Object.hasOwn(views, action)) openView(action);
  }

  /** 캠프를 다시 보이고 저장 상태와 진입 지점을 프레임에 전달함. */
  function returnToCamp() {
    view.close();
    view = undefined;
    activities.hidden = true;
    frame.hidden = false;
    frame.focus({ preventScroll: true });
    // 방금 제작한 로봇이 있으면 캠프가 제작소 문에서 나오는 연출을 하도록 id를 함께 보냄(한 번만 사용)
    const emerge = window.PhynicsCampEmerge;
    window.PhynicsCampEmerge = undefined;
    frame.contentWindow.postMessage({
      type: "home-lab:returned", building, state: readCampState(), emerge, payouts: [...offlinePayouts]
    }, targetOrigin);
    offlinePayouts.clear();
  }

  /** 캠프 전용 실험대에 공유 획득 화면을 엶. */
  function openAcquisition() {
    acquire.enter(returnToCamp, "캠프로 돌아가기");
  }

  /** 게임 카드를 처음부터 표시함. */
  function openGames() {
    game.hidden = false;
    game.querySelector(".camp-game-list").scrollTop = 0;
    gameTitle.focus({ preventScroll: true });
  }

  /** 캠프의 게임 카드 목록을 숨김. */
  function closeGames() {
    game.hidden = true;
  }

  /** 내 로봇에서 선택한 기록을 제작소로 가져옴. */
  function openRobotInWorkshop(event) {
    if (view !== robotsView) return;
    robotsView.close();
    view = workshop;
    workshop.open(event.detail);
  }

  /** 캠프가 보이는 동안 거래가 끝나면 건물 초점 이동 없이 현황만 갱신함. */
  function updateCampWallet() {
    if (!frame || view) return;
    frame.contentWindow.postMessage({ type: "home-lab:returned", state: readCampState() }, targetOrigin);
  }

  /** 상점에서 캠프로 돌아올 때 잔액을 갱신하고 상점 입구에 초점을 돌려줌. */
  function returnFromShop() {
    if (!frame) return;
    frame.focus({ preventScroll: true });
    frame.contentWindow.postMessage({
      type: "home-lab:returned", building: "shop", state: readCampState()
    }, targetOrigin);
  }

  document.addEventListener("click", countTitleTap);
  window.addEventListener("message", followCampAction);
  home.addEventListener("click", followBuildingAction);
  robotsView.element.addEventListener("camp:open-robot", openRobotInWorkshop);
  sale.element.addEventListener("camp:sale-complete", updateCampWallet);
  const idleReady = tickIdle(true);
  if (!testMenu) openHome();
  setInterval(() => tickIdle(), idleConfig.tickMs);
  // 브라우저가 유지한 페이지를 뒤로 가기로 복원하면 끊겼던 구간을 오프라인으로 정산함.
  window.addEventListener("pageshow", event => {
    if (event.persisted) tickIdle(true);
  });
  shop.element.addEventListener("camp:purchase-complete", updateCampWallet);
  profile.element.addEventListener("camp:profile-saved", updateCampWallet);
  shop.element.addEventListener("close", returnFromShop);
})();
