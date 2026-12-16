(() => {
  "use strict";

  // 이름과 지면 기준점은 여기서 바꿈. x, y는 무대 너비와 높이의 백분율임.
  const buildings = [
    { id: "shop", name: "상점", x: 26, y: 33 },
    { id: "workshop", name: "제작소", x: 76, y: 47 },
    { id: "market", name: "판매", x: 23, y: 67 },
    { id: "storage", name: "저장소", x: 74, y: 85 }
  ];
  const settings = {
    storageKey: "phynics-excavation-v1",
    demoSkins: [0, 3, 5],
    toastMs: 1550,
    // 제작소 문 연출 타이밍(ms). 사용자 요청: 홈에 도착해 잠시 뒤 천천히 열리고 천천히 나옴
    doorDelayMs: 1600, // 캠프에 돌아온 뒤 문이 열리기 시작하기까지 기다리는 시간
    doorOpenMs: 2600, // 셔터가 완전히 올라가는 시간(home.css --door-ms와 같이 씀)
    doorRevealAt: .3, // 셔터가 이만큼 열리면 문 안에 서 있는 로봇이 보이기 시작함(0~1)
    doorStandMs: 900, // 셔터가 다 열린 뒤 로봇이 서서 기다리는 시간
    doorCloseMs: 1800, // 로봇이 나간 뒤 셔터가 닫히는 시간
    // 저장소는 양쪽으로 열리는 문임. 게임을 열고 홈이 처음 보일 때 만들어 둔 로봇들이 여기서 한 대씩 나옴
    storageDelayMs: 1000, // 홈이 보인 뒤 문이 열리기 시작하기까지 기다리는 시간. 사용자 요청: 1초쯤
    storageOpenMs: 1500, // 문이 완전히 열리는 시간(home.css .door-leaf-layer와 같은 값을 --door-ms로 넘김)
    storageCloseMs: 1500, // 마지막 로봇이 나간 뒤 문이 닫히는 시간
    storageStandHalfWidth: 6, // 문 안에 서는 로봇의 가로 퍼짐 반폭(건물 그림 좌표). 로봇 폭이 문 안쪽(32)의 절반이 넘어 이보다 넓으면 문틀 밖으로 삐져나옴
    storageFirstOutAt: .5, // 문이 이만큼(0~1) 열렸을 때 첫 로봇이 움직임
    storageGapMs: [0, 300], // 앞 로봇이 문에서 조금 벗어난 뒤 다음 로봇이 나오기까지의 간격 범위. 무작위로 정함. 뒤쪽 로봇이 너무 늦게 나오지 않게 짧게 둠
    storageGroupMax: 3, // 한 번에 함께 나오는 로봇 수의 최대값. 1~이 값 사이에서 무작위로 정함
    storageStandMs: [0, 400], // 차례가 된 로봇이 걸어 나오기 전에 서 있는 시간 범위. 무작위로 정함
    entryMs: 520,
    speed: 26, // SVG 지도 좌표 기준 초당 이동 거리
    maxFrameMs: 50, // 백그라운드 탭에서 복귀할 때 순간 이동 방지
    pauseMinMs: 420,
    pauseMaxMs: 1250,
    pauseChance: .42
  };
  // 순환로와 갈림길을 연결함. 경유점마다 직전 방향과 갈 수 있는 방향을 구분함.
  const waypoints = [
    { x: 45, y: 26, links: [1] },
    { x: 47, y: 35, links: [0, 2] },
    { x: 59, y: 42, links: [1, 3, 10] },
    { x: 63, y: 49, links: [2, 4, 12] },
    { x: 58, y: 55, links: [3, 5] },
    { x: 44, y: 63, links: [4, 6, 11, 13] },
    { x: 52, y: 72, links: [5, 7, 12] },
    { x: 62, y: 80, links: [6, 8] },
    { x: 56, y: 89, links: [7, 9] },
    { x: 51, y: 94, links: [8] },
    { x: 40, y: 48, links: [2, 11] },
    { x: 37, y: 55, links: [5, 10] },
    { x: 75, y: 61, links: [3, 6] },
    { x: 35, y: 68, links: [5] }
  ];
  const starts = [1, 12, 6, 10, 8, 3, 11, 0, 4, 7, 13, 9, 2, 5];
  const svgNamespace = "http://www.w3.org/2000/svg";
  const modelsPath = "../../assets/models/";
  const scene = document.querySelector("#scene");
  const toast = document.querySelector("#toast");
  const arrivalLight = document.querySelector("#arrival-light");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const embedded = window.parent !== window && new URLSearchParams(location.search).get("embedded") === "1";
  const origin = window.location.origin;
  const targetOrigin = origin === "null" ? "*" : origin;
  let entryTimer;
  let toastTimer;
  let activeBuilding;
  let campPatrol;
  // 부모가 "홈이 실제로 보임"을 알렸는지, 알리기 전에 만들어 둔 저장소 연출 대상 로봇 id
  let homeShown = false;
  let pendingStorageIds;

  const count = document.querySelector(".camp-count");

  /** SVG 심벌을 표시할 장식 요소를 만듦. */
  function icon(symbol, viewBox) {
    const svg = document.createElementNS(svgNamespace, "svg");
    const use = document.createElementNS(svgNamespace, "use");
    if (viewBox) svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", symbol);
    svg.append(use);
    return svg;
  }

  /** 지면 기준점의 y가 클수록 앞에 그림. */
  function place(element, x, y) {
    element.style.setProperty("--x", `${x}%`);
    element.style.setProperty("--y", `${y}%`);
    element.style.setProperty("--depth", 1 + Math.round(y * 10));
  }

  /** 연결된 캠프의 이동을 부모 게임 화면에 전달함. */
  function requestNavigation(action) {
    window.parent.postMessage({ type: "home-lab:action", action }, targetOrigin);
  }

  /** 마지막으로 누른 버튼의 토스트를 잠시 표시함. */
  function showToast(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("has-message");
    toastTimer = setTimeout(() => {
      toast.classList.remove("has-message");
      toast.textContent = "";
    }, settings.toastMs);
  }

  /** 독립 시안에서는 건물 입구 강조와 이름 토스트를 재생함. */
  function enterBuilding(building, button) {
    clearTimeout(entryTimer);
    activeBuilding?.classList.remove("is-entering");
    arrivalLight.classList.remove("is-lit");
    arrivalLight.style.left = `${building.x}%`;
    arrivalLight.style.top = `${building.y - 1}%`;
    // 같은 건물을 바로 다시 탭해도 CSS 애니메이션을 처음부터 재생함.
    void scene.offsetWidth;
    activeBuilding = button;
    button.classList.add("is-entering");
    arrivalLight.classList.add("is-lit");
    showToast(`${building.name} 입장`);
    entryTimer = setTimeout(() => {
      button.classList.remove("is-entering");
      arrivalLight.classList.remove("is-lit");
    }, settings.entryMs);
  }

  /** 건물 두께와 출입구가 그려진 버튼을 무대에 배치함. */
  function addBuilding(building) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "building depth-item";
    button.dataset.building = building.id;
    const art = icon(`buildings.svg?v=robot5#${building.id}`, "0 0 132 112");
    art.classList.add("building-art");
    // 표지판은 건물 버튼 밖의 별도 요소로 둠: 건물과 다른 깊이(표지판 바닥선 기준)를 가져야 로봇이 표지판 뒤로 가면 가려지고 앞으로 오면 위에 그려짐
    // 버튼 안에 있으면 건물과 같은 깊이로 묶여서 그게 안 됨. 깊이는 patrol.js가 실제 위치를 재서 정함
    button.setAttribute("aria-label", building.name);
    button.append(art);
    const sign = document.createElement("span");
    sign.className = "building-sign depth-item";
    sign.dataset.sign = building.id; // data-building은 건물 버튼을 찾는 코드가 쓰므로 표지판은 따로 부름
    sign.setAttribute("aria-hidden", "true");
    sign.append(building.name);
    sign.addEventListener("click", () => button.click());
    place(sign, building.x, building.y);
    scene.append(sign);
    button.addEventListener("click", () => {
      if (!embedded) enterBuilding(building, button);
      else requestNavigation(building.id);
    });
    if (embedded && building.id === "workshop") {
      document.querySelector("#camp-empty").addEventListener("click", () => button.click());
    }
    place(button, building.x, building.y);
    scene.append(button);
  }

  /** 탭 선택 표시만 갱신함. */
  function selectTab(tabs, selected) {
    for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab === selected));
  }

  /** 독립 시안은 같은 주소의 게임 저장을 직접 읽음. */
  function readState() {
    try {
      return JSON.parse(localStorage.getItem(settings.storageKey));
    } catch {
      // 독립 시안에서는 읽을 수 있는 저장이 없으면 예시 로봇을 사용함.
      return null;
    }
  }

  /** 저장 로봇 수를 유지하고 알려진 장착점과 부품만 렌더에 사용함. */
  function campRobots(saved) {
    if (!Array.isArray(saved) || saved.length === 0) {
      if (embedded) return [];
      const equipment = assembly.slots.filter(slot => slot.initial).map(slot => [slot.id, slot.initial]);
      return settings.demoSkins.map(skin => ({ skin, parts: equipment }));
    }

    const knownParts = new Set(parts.map(part => part.id));
    const knownSlots = new Set(assembly.slots.map(slot => slot.id));
    return saved.filter(robot => robot && (!embedded || typeof robot.id === "string")).map(robot => ({
      id: robot.id,
      name: robot.name,
      skin: Number.isInteger(robot?.skin) && skinPalettes[robot.skin] ? robot.skin : 0,
      parts: Array.isArray(robot?.parts)
        ? robot.parts.filter(pair => Array.isArray(pair) && knownSlots.has(pair[0]) && knownParts.has(pair[1]))
        : []
    }));
  }

  /** 한 로봇의 다음 경로와 예상 도착 시간을 정함. */
  function chooseLeg(actor) {
    const from = waypoints[actor.point];
    const forward = from.links.filter(point => point !== actor.previous);
    const choices = forward.length ? forward : from.links;
    actor.next = choices[Math.floor(Math.random() * choices.length)];
    const to = waypoints[actor.next];
    // 지도의 360×600 좌표로 길이를 계산해 가로와 세로의 체감 속도를 맞춤.
    actor.duration = Math.hypot((to.x - from.x) * 3.6, (to.y - from.y) * 6) / actor.speed * 1000;
    actor.elapsed = 0;
    if (to.x !== from.x) actor.element.style.setProperty("--facing", Math.sign(to.x - from.x));
  }

  /** 모델 로딩 중에도 보이는 2D 실루엣과 로봇별 경로 상태를 만듦. */
  function addRobot(robot, index) {
    const element = document.createElement("div");
    element.className = "robot depth-item";
    element.setAttribute("aria-hidden", "true");
    element.dataset.render = "silhouette";
    const sprite = icon("buildings.svg?v=robot5#robot", "0 0 40 44");
    sprite.classList.add("robot-sprite");
    const paint = skinPalettes[robot.skin].colors[0].toString(16).padStart(6, "0");
    sprite.style.setProperty("--fallback-paint", `#${paint}`);
    element.append(sprite);
    scene.append(element);

    const actor = {
      element, point: starts[index % starts.length], previous: -1, pause: 0,
      speed: settings.speed * (.82 + Math.random() * .36)
    };
    chooseLeg(actor);
    // 같은 경유점에서 시작하는 로봇은 구간 안에서 출발 위치를 분산함.
    actor.elapsed = actor.duration * ((index * .137) % .76);
    drawActor(actor);
    return actor;
  }

  /** 정산과 건물 복귀에서 같은 코인 표시를 갱신함. */
  function updateWallet(value) {
    const coins = Number.isSafeInteger(value) && value >= 0 ? value : 0;
    const wallet = document.querySelector(".wallet");
    wallet.querySelector("strong").textContent = String(coins);
    wallet.setAttribute("aria-label", `코인 ${coins}개`);
  }

  /**
   * 부모가 보낸 닉네임과 아바타를 프로필 영역에 표시함
   * 아바타는 부모가 만든 그림의 데이터 주소임. 만든 로봇은 PNG, 기본 아바타는 SVG
   * 값이 없으면 기본 이름과 로봇 아이콘을 유지함
   */
  function updateProfile(profile) {
    const name = typeof profile?.name === "string" && profile.name ? profile.name : "탐사대원";
    document.querySelector(".profile-name strong").textContent = name;
    const avatar = document.querySelector(".avatar");
    // 부모가 보낸 배경·테두리 CSS를 아바타 칸에 입힘. 빈 값이면 기본 모양(스타일 시트)으로 돌아감
    // 값은 색 이름·숫자·괄호·쉼표 정도만 허용해 엉뚱한 CSS가 들어오지 못하게 함
    const safe = value => typeof value === "string" && /^[#0-9a-zA-Z(),.%\s-]*$/.test(value) ? value : "";
    avatar.style.background = safe(profile?.background);
    avatar.style.border = safe(profile?.frame?.border);
    // 액자 장식 테두리 그림은 부모가 만든 정해진 모양(SVG 데이터 주소 + 칸 크기)일 때만 받음. border 줄임 속성이 지우므로 나중에 씀
    const frameImage = profile?.frame?.image;
    avatar.style.borderImage = typeof frameImage === "string" && /^url\("data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+"\) 12 \/ 6px round$/.test(frameImage) ? frameImage : "";
    avatar.style.borderRadius = profile?.frame?.radius === "4px" ? "4px" : "";
    avatar.style.boxShadow = safe(profile?.frame?.glow);
    const src = typeof profile?.avatar === "string" && /^data:image\/(png|svg\+xml);base64,/.test(profile.avatar) ? profile.avatar : "";
    if (!src) {
      avatar.replaceChildren(icon("#i-robot"));
      return;
    }
    const image = document.createElement("img");
    image.src = src;
    image.alt = "";
    avatar.replaceChildren(image);
  }

  /** 저장 상태에 맞춰 연결 캠프의 보유 로봇과 제작소 안내를 갱신함. */
  function refreshCampState(state, emergeId, fromStorage = false) {
    updateWallet(state?.coins);
    updateProfile(state?.profile);
    const robots = campRobots(state?.robots);
    const shown = Math.min(robots.length, campPatrol.maxRobots);
    const remaining = robots.length - shown;
    count.hidden = shown === 0;
    document.querySelector("#robot-count").textContent = shown;
    document.querySelector("#robot-count-label").textContent = remaining ? "대 활동 중 · 외 " + remaining + "대" : "대 활동 중";
    document.querySelector("#camp-empty").hidden = shown > 0;
    // 처음 열 때는 만들어 둔 로봇 모두를 저장소 문에서, 새로 제작한 로봇은 제작소 문에서 내보냄
    const storageIds = fromStorage ? robots.slice(0, shown).map(robot => robot.id).filter(id => typeof id === "string") : [];
    campPatrol.sync(robots, emergeId ?? storageIds);
    if (emergeId) playEmerge(emergeId);
    else if (storageIds.length && !reducedMotion.matches) {
      // 부모가 "홈이 보임"을 알린 뒤에 시작함. 캠프는 로딩·로그인 화면 뒤에서 먼저 만들어지기 때문
      if (homeShown) playStorageEmerge(storageIds);
      else pendingStorageIds = storageIds;
    }
  }

  /**
   * 게임을 열고 홈이 처음 보일 때 만들어 둔 로봇들이 저장소 문에서 한 대씩 나와 흩어지는 연출
   * 양쪽으로 열리는 문이 열리면 안에 서 있던 로봇들이 무작위 간격으로 걸어 나오고, 마지막 로봇이 나가면 문이 닫힘
   * 문 위치는 건물 그림(viewBox 132×112) 안의 문 좌표(가운데 x 65, 바닥 y 96)에서 화면 좌표로 환산함
   * 제작소 연출(playEmerge)과 같은 방식이지만 문이 셔터가 아니라 두 짝이고, 여러 대가 이어서 나옴
   *
   * @param {string[]} ids 나올 로봇 id. 순찰이 보여 줄 수 있는 수(maxRobots) 안의 앞쪽 로봇
   */
  function playStorageEmerge(ids) {
    const building = scene.querySelector('[data-building="storage"]');
    const art = building?.querySelector(".building-art");
    if (!art) {
      for (const id of ids) campPatrol.reveal(id, null);
      return;
    }
    const symbol = id => {
      const use = document.createElementNS(svgNamespace, "use");
      use.setAttribute("href", "buildings.svg?v=robot5#" + id);
      return use;
    };
    const makeLayer = (className, ...children) => {
      const layer = document.createElementNS(svgNamespace, "svg");
      layer.setAttribute("class", className);
      layer.setAttribute("viewBox", "0 0 132 112");
      layer.setAttribute("aria-hidden", "true");
      layer.style.setProperty("--door-ms", settings.storageOpenMs + "ms");
      layer.append(...children);
      return layer;
    };
    const leaf = (side) => {
      const group = document.createElementNS(svgNamespace, "g");
      group.setAttribute("class", "door-leaf door-leaf-" + side);
      group.append(symbol("storage-door-" + side));
      return group;
    };
    // 문 안쪽 어둠은 건물 안에, 문짝은 scene 위에 따로 둠. 로봇은 둘 사이에 서 있어서 문짝이 열린 만큼 보임
    const inside = makeLayer("door-overlay", symbol("storage-door-inside"));
    const leaves = makeLayer("door-leaf-layer depth-item", leaf("left"), leaf("right"));
    building.append(inside);

    // 장면의 테두리(두께 2px) 안쪽이 절대 위치의 기준이라 테두리만큼 빼야 건물·문 그림과 정확히 겹침(안 빼면 문짝이 2px 어긋남)
    const sceneRect = scene.getBoundingClientRect();
    const sceneBox = { left: sceneRect.left + scene.clientLeft, top: sceneRect.top + scene.clientTop };
    const box = art.getBoundingClientRect();
    const scale = Math.min(box.width / 132, box.height / 112);
    leaves.style.left = box.left - sceneBox.left + "px";
    leaves.style.top = box.top - sceneBox.top + "px";
    leaves.style.width = box.width + "px";
    leaves.style.height = box.height + "px";
    const depthY = parseFloat(building.style.getPropertyValue("--y"));
    const buildingDepth = 1 + Math.round(depthY * 10);
    const standingDepth = 1 + Math.round((depthY + .3) * 10); // patrol.js가 서 있는 로봇에 주는 깊이와 같은 식
    leaves.style.setProperty("--depth", standingDepth + 1);
    scene.append(leaves);
    const doorBase = {
      x: box.left - sceneBox.left + (box.width - 132 * scale) / 2 + 65 * scale,
      y: box.top - sceneBox.top + (box.height - 112 * scale) / 2 + 96 * scale,
    };
    const between = ([min, max]) => min + Math.random() * (max - min);
    const finish = () => {
      for (const layer of [inside, leaves]) {
        layer.classList.remove("is-open");
        layer.style.setProperty("--door-ms", settings.storageCloseMs + "ms");
      }
      setTimeout(() => {
        inside.remove();
        leaves.remove();
      }, settings.storageCloseMs + 100);
    };
    setTimeout(() => leaves.classList.add("is-open"), settings.storageDelayMs);
    // 문이 다 열리면 문짝을 로봇 뒤로 내림(열린 문짝은 양옆에 좁게 붙어 있어 로봇을 가리지 않음)
    setTimeout(() => leaves.style.setProperty("--depth", buildingDepth), settings.storageDelayMs + settings.storageOpenMs);
    // 로봇은 문이 닫혀 있을 때부터 문 안에 서 있고, 문짝 층이 그 위를 덮고 있어 문이 열리는 만큼만 보임(제작소 셔터와 같은 방식)
    // 문 안 가로 폭에 고르게 나눠 세우고(가운데 무리와 양쪽 가장자리 포함) 앞뒤와 좌우를 조금씩 흔들어 모여 있는 느낌을 줌
    // 서는 자리와 나가는 순서는 무작위. 폭보다 많으면 자리가 겹쳐 빽빽해짐
    const order = [...ids].sort(() => Math.random() - .5);
    const slots = order.map((id, index) => (order.length === 1 ? 0 : index / (order.length - 1) - .5)).sort(() => Math.random() - .5);
    order.forEach((id, index) => {
      const x = slots[index] * 2 * settings.storageStandHalfWidth * scale + (Math.random() - .5) * 2 * scale;
      const y = -Math.random() * 2.5 * scale; // 문턱 아래로 발이 삐져나오지 않도록 위쪽으로만 흔듦
      campPatrol.reveal(id, { x: doorBase.x + x, y: doorBase.y + y }, depthY, true);
    });

    /**
     * order의 index번째 로봇을 걸어 나가게 함
     * 다음 로봇은 이 로봇이 문에서 조금 벗어난 뒤 무작위 간격을 두고 움직임. 시계가 아니라 걸음을 기준으로 해서
     * 기기가 느려 걸음이 늦어져도 문 앞에 겹쳐 쌓이지 않음. 마지막 로봇이 문에서 벗어나면 문이 닫힘
     */
    const emergeNext = index => {
      // 한 번에 1~storageGroupMax대가 함께 나와 흩어짐. 한 대씩 나오는 차례도 섞임
      const size = Math.min(order.length - index, 1 + Math.floor(Math.random() * settings.storageGroupMax));
      const end = index + size;
      let released = 0;
      for (let at = index; at < end; at++) {
        const last = at === order.length - 1;
        // 같은 묶음 로봇은 서 있는 시간이 서로 달라 완전히 같은 순간이 아니라 살짝 어긋나서 나옴
        setTimeout(() => campPatrol.walk(order[at], last ? finish : undefined, last ? undefined : () => {
          // 묶음의 모든 로봇이 문에서 벗어나면 다음 묶음이 나옴
          if (++released === size) setTimeout(() => emergeNext(end), between(settings.storageGapMs));
        }), between(settings.storageStandMs));
      }
    };
    // 첫 로봇은 문이 반쯤 열려 안이 보인 뒤에 움직임
    setTimeout(() => emergeNext(0), settings.storageDelayMs + settings.storageOpenMs * settings.storageFirstOutAt);
  }

  /**
   * 방금 제작한 로봇이 제작소 문에서 나오는 연출
   * 캠프에 돌아온 뒤 잠시 기다렸다가 셔터가 천천히 열리고, 열리는 중에 안에 서 있는 로봇이 보이며,
   * 다 열린 뒤 잠시 서 있다가 걸어 나오면 셔터가 다시 닫힘
   * 문 위치는 건물 그림 안의 문 좌표(viewBox 132×112의 x 66.5, 바닥 y 99)에서 화면 좌표로 환산함
   */
  function playEmerge(id) {
    const building = scene.querySelector('[data-building="workshop"]');
    const art = building?.querySelector(".building-art");
    if (!art) {
      campPatrol.reveal(id, null);
      return;
    }
    // 문 안쪽 어둠은 건물 안에, 셔터는 scene 위에 따로 둠. 로봇은 둘 사이에 있어서
    // 셔터가 올라간 만큼(아래쪽부터) 로봇이 보임. 걸어 나오기 시작하면 셔터를 로봇 뒤로 내림
    const makeLayer = (className, ...children) => {
      const layer = document.createElementNS(svgNamespace, "svg");
      layer.setAttribute("class", className);
      layer.setAttribute("viewBox", "0 0 132 112");
      layer.setAttribute("aria-hidden", "true");
      layer.style.setProperty("--door-ms", settings.doorOpenMs + "ms");
      layer.append(...children);
      return layer;
    };
    const symbol = id => {
      const use = document.createElementNS(svgNamespace, "use");
      use.setAttribute("href", "buildings.svg?v=robot5#" + id);
      return use;
    };
    const shutterGroup = document.createElementNS(svgNamespace, "g");
    shutterGroup.setAttribute("class", "door-shutter");
    shutterGroup.append(symbol("workshop-door-shutter"));
    const inside = makeLayer("door-overlay", symbol("workshop-door-inside"));
    const shutterLayer = makeLayer("door-shutter-layer depth-item", shutterGroup);
    building.append(inside);

    // 문 앞 바닥 위치(scene 기준 px). 건물 그림은 가로세로 비율을 유지하며 가운데 정렬되므로 같은 식으로 환산함
    // 장면의 테두리(두께 2px) 안쪽이 절대 위치의 기준이라 테두리만큼 빼야 건물·문 그림과 정확히 겹침(안 빼면 문짝이 2px 어긋남)
    const sceneRect = scene.getBoundingClientRect();
    const sceneBox = { left: sceneRect.left + scene.clientLeft, top: sceneRect.top + scene.clientTop };
    const box = art.getBoundingClientRect();
    const scale = Math.min(box.width / 132, box.height / 112);
    // 셔터 층은 건물 그림과 같은 크기·위치로 scene에 얹음
    shutterLayer.style.left = box.left - sceneBox.left + "px";
    shutterLayer.style.top = box.top - sceneBox.top + "px";
    shutterLayer.style.width = box.width + "px";
    shutterLayer.style.height = box.height + "px";
    const depthY = parseFloat(building.style.getPropertyValue("--y"));
    const buildingDepth = 1 + Math.round(depthY * 10);
    const standingDepth = 1 + Math.round((depthY + .3) * 10); // patrol.js가 서 있는 로봇에 주는 깊이와 같은 식
    shutterLayer.style.setProperty("--depth", standingDepth + 1);
    scene.append(shutterLayer);
    // 문 안쪽 문턱에 서 있는 위치(문 바닥 y 98보다 살짝 위)
    const door = {
      x: box.left - sceneBox.left + (box.width - 132 * scale) / 2 + 66.5 * scale,
      y: box.top - sceneBox.top + (box.height - 112 * scale) / 2 + 96 * scale,
    };
    const finish = () => {
      for (const layer of [inside, shutterLayer]) {
        layer.classList.remove("is-open");
        layer.style.setProperty("--door-ms", settings.doorCloseMs + "ms");
      }
      setTimeout(() => {
        inside.remove();
        shutterLayer.remove();
      }, settings.doorCloseMs + 100);
    };
    setTimeout(() => shutterLayer.classList.add("is-open"), settings.doorDelayMs);
    setTimeout(() => campPatrol.reveal(id, door, depthY), settings.doorDelayMs + settings.doorOpenMs * settings.doorRevealAt);
    setTimeout(() => {
      shutterLayer.style.setProperty("--depth", buildingDepth);
      campPatrol.walk(id, finish);
    }, settings.doorDelayMs + settings.doorOpenMs + settings.doorStandMs);
  }

  /** 현재 경로 위치에 로봇의 접지점과 가벼운 보행 동작을 적용함. */
  function drawActor(actor) {
    const from = waypoints[actor.point];
    const to = waypoints[actor.next];
    const progress = actor.elapsed / actor.duration;
    place(actor.element, from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress);
    actor.element.classList.toggle("is-walking", actor.pause <= 0 && !reducedMotion.matches);
  }

  /** 보행 중에는 경유점을 향하고 도착하면 잠시 쉬거나 다음 갈림길을 선택함. */
  function advanceActor(actor, delta) {
    if (actor.pause > 0) {
      actor.pause = Math.max(0, actor.pause - delta);
      if (actor.pause === 0) chooseLeg(actor);
    } else {
      actor.elapsed = Math.min(actor.duration, actor.elapsed + delta);
      if (actor.elapsed === actor.duration) {
        actor.previous = actor.point;
        actor.point = actor.next;
        if (Math.random() < settings.pauseChance) {
          actor.pause = settings.pauseMinMs + Math.random() * (settings.pauseMaxMs - settings.pauseMinMs);
        } else {
          chooseLeg(actor);
        }
      }
    }
    drawActor(actor);
  }

  /** 무대 전체에 하나의 애니메이션 루프를 사용함. */
  function startPatrol(actors) {
    let frameId;
    let previousTime;

    /** 백그라운드 탭 복귀 시 지난 시간을 한꺼번에 이동하지 않음. */
    function frame(time) {
      const delta = Math.min(settings.maxFrameMs, time - (previousTime ?? time));
      previousTime = time;
      for (const actor of actors) advanceActor(actor, delta);
      frameId = requestAnimationFrame(frame);
    }

    /** 기기의 움직임 줄이기 설정에 따라 순찰을 정지하거나 재개함. */
    function syncMotion() {
      cancelAnimationFrame(frameId);
      previousTime = undefined;
      for (const actor of actors) drawActor(actor);
      if (!reducedMotion.matches) frameId = requestAnimationFrame(frame);
    }

    reducedMotion.addEventListener("change", syncMotion);
    syncMotion();
  }

  /** 기존 부품 메시를 현재 페이지에 읽어 옴. */
  function loadMesh(folder) {
    return new Promise(resolve => {
      const script = document.createElement("script");
      script.src = `${modelsPath}${folder}/mesh.js?v=straight1`;
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", resolve, { once: true });
      document.head.append(script);
    });
  }

  /** WebGL 프레임을 복사하고 투명 여백을 제거해 로봇 실루엣의 발을 맞춤. */
  function captureSprite(source, scratch) {
    scratch.canvas.width = source.width;
    scratch.canvas.height = source.height;
    scratch.drawImage(source, 0, 0);
    const { width, height } = scratch.canvas;
    const { data } = scratch.getImageData(0, 0, width, height);
    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] < 24) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    if (right < left) return null;
    // 일시적인 원본 해상도와 무관하게 작은 2D 스프라이트만 유지함.
    const sprite = document.createElement("canvas");
    const cropWidth = right - left + 1;
    const cropHeight = bottom - top + 1;
    const scale = 88 / Math.max(cropWidth, cropHeight);
    sprite.width = Math.max(1, Math.round(cropWidth * scale));
    sprite.height = Math.max(1, Math.round(cropHeight * scale));
    sprite.getContext("2d").drawImage(scratch.canvas, left, top, cropWidth, cropHeight, 0, 0, sprite.width, sprite.height);
    return sprite;
  }

  /** 필요한 모델만 준비하고 한 WebGL 뷰에서 장착과 캡처를 순서대로 수행함. */
  async function addSnapshots(robots, actors) {
    if (!window.YesRainRover || !window.WebGLRenderingContext) return;
    const humanoidIds = new Set(["torso", "head", "arm", "leg"]);
    const folders = new Set(["humanoid"]);
    for (const robot of robots) {
      for (const [, id] of robot.parts) {
        if (!humanoidIds.has(id)) folders.add(id);
      }
    }
    await Promise.all([...folders].map(loadMesh));
    if (!globalThis.humanoidPose) return;

    const source = document.createElement("canvas");
    // 지원 여부는 렌더에 쓰는 동일 캔버스에서 확인함. 이후 호출에서도 같은 컨텍스트를 돌려받음.
    if (!source.getContext("webgl", { alpha: true, antialias: true })) return;
    source.className = "snapshot-source";
    source.setAttribute("aria-hidden", "true");
    document.body.append(source);
    const equipped = new Map();
    const view = window.YesRainRover.createRoverView(source, document.createElement("span"), equipped);
    const scratch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const sprites = new Map();

    try {
      for (const [index, robot] of robots.entries()) {
        const equipment = robot.parts.filter(([, id]) => globalThis.partModels[id]?.mesh);
        if (!equipment.length) continue;
        const key = JSON.stringify([robot.skin, equipment]);
        if (!sprites.has(key)) {
          equipped.clear();
          for (const [slot, id] of equipment) equipped.set(slot, id);
          view.setSkin(robot.skin);
          // Rover가 먼저 등록한 draw 직후 복사함. 합성 후에는 WebGL 버퍼가 비워질 수 있음.
          const sprite = await new Promise((resolve, reject) => requestAnimationFrame(() => {
            try {
              resolve(captureSprite(source, scratch));
            } catch (error) {
              reject(error);
            }
          }));
          if (sprite) sprites.set(key, sprite);
        }
        const savedSprite = sprites.get(key);
        if (!savedSprite) continue;
        const sprite = savedSprite.cloneNode();
        sprite.getContext("2d").drawImage(savedSprite, 0, 0);
        sprite.className = "robot-sprite";
        actors[index].element.replaceChildren(sprite);
        actors[index].element.dataset.render = "snapshot";
      }
    } finally {
      source.remove();
    }
  }

  /** 시안을 열 때 받은 저장 상태로 캠프를 구성함. */
  function startCamp(state) {
    const tabs = document.querySelectorAll(".tab");
    for (const tab of tabs) tab.addEventListener("click", () => {
      const action = tab.dataset.tab;
      if (embedded && action !== "home") requestNavigation(action);
      else selectTab(tabs, tab);
    });
    if (embedded) {
      const back = document.querySelector(".lab-back");
      // 게임 모드(game=1)에는 돌아갈 메뉴가 없으므로 뒤로가기 화살표를 숨김.
      if (new URLSearchParams(location.search).get("game") === "1") {
        back.hidden = true;
        back.style.display = "none";
        // 화살표 자리로 비워 둔 왼쪽 여백을 없애 프로필을 제목과 같은 왼쪽선에 맞춤
        document.documentElement.dataset.game = "1";
      } else {
        back.addEventListener("click", event => {
          event.preventDefault();
          requestNavigation("back");
        });
        back.focus({ preventScroll: true });
      }
    }
    document.querySelector("#profile-open").addEventListener("click", () => {
      if (embedded) requestNavigation("profile");
      else showToast("프로필은 게임 화면에서 편집할 수 있어요");
    });
    place(document.querySelector("#beacon"), 50.3, 55);
    buildings.forEach(addBuilding);
    if (embedded) {
      campPatrol = window.PhynicsCampPatrol.create(scene, { icon, place, loadMesh, reducedMotion });
      refreshCampState(state, undefined, true);
      return;
    }
    const robots = campRobots(state?.robots);
    const patrolActors = robots.map(addRobot);
    document.querySelector("#robot-count").textContent = robots.length;
    count.hidden = false;
    startPatrol(patrolActors);
    // 스냅샷 준비에 실패해도 이미 배치한 실루엣으로 순찰을 계속함.
    addSnapshots(robots, patrolActors).catch(() => {});
  }

  /** 같은 게임 창에서 보낸 최초 저장 상태만 받음. */
  function receiveCampState(event) {
    if (event.source !== window.parent || event.origin !== origin || event.data?.type !== "home-lab:state") return;
    window.removeEventListener("message", receiveCampState);
    startCamp(event.data.state);
    campPatrol.showPayouts(event.data.payouts);
  }

  /** 건물에서 돌아오면 코인·로봇을 갱신하고 해당 입구에 포커스를 돌려줌. */
  function refreshOnReturn(event) {
    if (event.source !== window.parent || event.origin !== origin || event.data?.type !== "home-lab:returned") return;
    refreshCampState(event.data.state, event.data.emerge);
    campPatrol.showPayouts(event.data.payouts);
    const button = [...scene.querySelectorAll("[data-building]")].find(item => item.dataset.building === event.data.building);
    button?.focus({ preventScroll: true });
  }

  /** 부모가 홈이 실제로 보이게 됐다고 알리면 기다리던 저장소 문 연출을 시작함. */
  function receiveHomeShown(event) {
    if (event.source !== window.parent || event.origin !== origin || event.data?.type !== "home-lab:shown") return;
    window.removeEventListener("message", receiveHomeShown);
    homeShown = true;
    if (!pendingStorageIds) return;
    const ids = pendingStorageIds;
    pendingStorageIds = undefined;
    playStorageEmerge(ids);
  }

  /** 부모에서 확정한 잔액만 표시하고 지급된 로봇에 연출을 띄움. */
  function receivePayouts(event) {
    if (event.source !== window.parent || event.origin !== origin || event.data?.type !== "home-lab:idle" || !campPatrol) return;
    updateWallet(event.data.coins);
    campPatrol.showPayouts(event.data.payouts);
  }

  if (embedded) {
    window.addEventListener("message", receiveCampState);
    window.addEventListener("message", receiveHomeShown);
    window.addEventListener("message", refreshOnReturn);
    window.addEventListener("message", receivePayouts);
  }
  else startCamp(readState());
})();
