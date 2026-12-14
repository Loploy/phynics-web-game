(() => {
  "use strict";

  const settings = {
    tapsRequired: 5,
    maxTapGapMs: 1500, // 제목 탭 사이의 최대 간격
    storageKey: "phynics-excavation-v1"
  };
  const start = document.querySelector("#start");
  const title = document.querySelector("#test-title");
  const home = document.querySelector("#home-lab");
  const workshop = window.PhynicsHomeWorkshop;
  const acquireOpen = document.querySelector("#acquire-open");
  const gameOpen = document.querySelector("#game-open");
  const buildTab = document.querySelector('#game-tabs [data-tab="build"]');
  const origin = window.location.origin;
  // file:// 페이지는 대상 origin을 지정할 수 없으므로 수신 시 창을 함께 검사함.
  const targetOrigin = origin === "null" ? "*" : origin;
  let taps = 0;
  let lastTap = 0;
  let frame;

  /** 현재 저장에서 캠프에 필요한 값만 읽음. */
  function readCampState() {
    try {
      const { coins, robots } = JSON.parse(localStorage.getItem(settings.storageKey)) ?? {};
      return { coins, robots };
    } catch {
      return {};
    }
  }

  /** 숨김 진입 후 기존 시안 파일을 불러와 현재 저장을 전달함. */
  function openHome() {
    frame = document.createElement("iframe");
    frame.title = "로봇 캠프";
    frame.src = "lab/home-design/index.html?embedded=1&v=home-lab1";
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

  /** 캠프에서 보낸 이동만 처리함. 제작소를 열 때는 캠프 프레임을 보존함. */
  function followCampAction(event) {
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return;
    if (!workshop.element.hidden || event.data?.type !== "home-lab:action") return;
    const { action } = event.data;
    if (action === "workshop") {
      frame.hidden = true;
      workshop.open();
    } else if (["back", "acquire", "game"].includes(action)) {
      leaveCamp(action);
    }
  }

  /** 제작소 메뉴에서 캠프로 복귀하거나 기존 게임 흐름으로 이동함. */
  function followWorkshopAction(event) {
    const action = event.target.closest("[data-camp-action]")?.dataset.campAction;
    if (!frame || !action) return;
    workshop.close();
    if (action === "home") {
      frame.hidden = false;
      frame.contentWindow.postMessage({ type: "home-lab:returned" }, targetOrigin);
    } else {
      leaveCamp(action);
    }
  }

  document.addEventListener("click", countTitleTap);
  window.addEventListener("message", followCampAction);
  workshop.element.addEventListener("click", followWorkshopAction);
})();
