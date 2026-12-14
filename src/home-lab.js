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
  const sale = window.PhynicsHomeSale;
  const views = { workshop, storage: robotsView, market: sale };
  const acquireOpen = document.querySelector("#acquire-open");
  const gameOpen = document.querySelector("#game-open");
  const buildTab = document.querySelector('#game-tabs [data-tab="build"]');
  const origin = window.location.origin;
  // file:// 페이지는 대상 origin을 지정할 수 없으므로 수신 시 창을 함께 검사함.
  const targetOrigin = origin === "null" ? "*" : origin;
  let taps = 0;
  let lastTap = 0;
  let frame;
  let view;
  let building;

  /** 현재 저장에서 캠프에 필요한 값만 읽음. */
  function readCampState() {
    const { coins, robots } = window.PhynicsStore.sync();
    return { coins, robots };
  }

  /** 숨김 진입 후 기존 시안 파일을 불러와 현재 저장을 전달함. */
  function openHome() {
    frame = document.createElement("iframe");
    frame.title = "로봇 캠프";
    frame.src = "lab/home-design/index.html?embedded=1&v=home-buildings1";
    frame.addEventListener("load", event => {
      event.currentTarget.contentWindow.postMessage({ type: "home-lab:state", state: readCampState() }, targetOrigin);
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

  /** 캠프를 닫고 시작 메뉴의 기존 진입 버튼으로 연결함. */
  function leaveCamp(action) {
    // 프레임을 닫으면 캠프의 순찰과 스냅샷 작업도 끝남.
    frame.remove();
    frame = undefined;
    home.hidden = true;
    start.hidden = false;
    if (action === "acquire") {
      acquireOpen.click();
    } else if (action === "game") {
      // 일반 게임 진입은 실험실부터 열므로 캠프에서만 조립 탭까지 이동함.
      gameOpen.click();
      buildTab.click();
    } else {
      title.focus({ preventScroll: true });
    }
  }

  /** 캠프에서 보낸 건물과 게임 이동만 처리함. */
  function followCampAction(event) {
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return;
    if (view || event.data?.type !== "home-lab:action") return;
    const { action } = event.data;
    if (Object.hasOwn(views, action)) {
      frame.hidden = true;
      building = action;
      view = views[action];
      view.open();
    } else if (["back", "acquire", "game"].includes(action)) {
      leaveCamp(action);
    }
  }

  /** 건물에서 캠프로 복귀하거나 제작소 메뉴의 기존 게임 흐름으로 이동함. */
  function followBuildingAction(event) {
    const action = event.target.closest("[data-camp-action]")?.dataset.campAction;
    if (!frame || !view || !action) return;
    view.close();
    view = undefined;
    if (action === "home") {
      frame.hidden = false;
      frame.contentWindow.postMessage({ type: "home-lab:returned", building, state: readCampState() }, targetOrigin);
    } else {
      leaveCamp(action);
    }
  }

  /** 내 로봇에서 선택한 기록을 제작소로 가져옴. */
  function openRobotInWorkshop(event) {
    if (view !== robotsView) return;
    robotsView.close();
    view = workshop;
    workshop.open(event.detail);
  }

  /** 캠프가 보이는 동안 낙찰되면 건물 포커스 이동 없이 현황만 갱신함. */
  function updateCampWallet() {
    if (!frame || view) return;
    frame.contentWindow.postMessage({ type: "home-lab:returned", state: readCampState() }, targetOrigin);
  }

  document.addEventListener("click", countTitleTap);
  window.addEventListener("message", followCampAction);
  home.addEventListener("click", followBuildingAction);
  robotsView.element.addEventListener("camp:open-robot", openRobotInWorkshop);
  sale.element.addEventListener("camp:sale-complete", updateCampWallet);
})();
