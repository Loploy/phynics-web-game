/** 캠프와 건물·하단 탭 사이의 이동을 연결함. */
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
  const activities = document.querySelector("#camp-activities");
  const acquire = window.PhynicsAcquireScreen.create("camp-acquire", { scene: true });
  const game = document.querySelector("#camp-game");
  const gameTitle = document.querySelector("#camp-game-title");
  const dispatch = document.querySelector("#camp-dispatch-open");
  const views = {
    workshop, storage: robotsView, market: sale,
    acquire: { open: openAcquisition, close: acquire.close },
    game: { open: openGames, close: closeGames }
  };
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
    frame.src = "lab/home-design/index.html?embedded=1&v=camp-emerge1";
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

  /** 홈 시안을 닫고 시작 메뉴로 복귀함. */
  function leaveCamp() {
    // 프레임을 닫으면 캠프의 순찰과 스냅샷 작업도 끝남.
    frame.remove();
    frame = undefined;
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
    if (view || event.data?.type !== "home-lab:action") return;
    const { action } = event.data;
    if (Object.hasOwn(views, action)) {
      building = action;
      openView(action);
    } else if (action === "back") {
      leaveCamp();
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
    frame.contentWindow.postMessage({ type: "home-lab:returned", building, state: readCampState(), emerge }, targetOrigin);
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

  /** 캠프 위에 기존 미션 목록과 로봇 선택 팝업을 연결함. */
  function openDispatch() {
    window.PhynicsStore.sync();
    window.PhynicsDispatch.open(dispatch);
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
  dispatch.addEventListener("click", openDispatch);
  robotsView.element.addEventListener("camp:open-robot", openRobotInWorkshop);
  sale.element.addEventListener("camp:sale-complete", updateCampWallet);
})();
