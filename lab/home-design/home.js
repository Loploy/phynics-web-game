(() => {
  "use strict";

  // 이름과 지면 기준점은 여기서 바꿈. x, y는 무대 너비와 높이의 백분율임.
  const buildings = [
    { id: "shop", name: "상점", x: 26, y: 33 },
    { id: "workshop", name: "제작소", x: 76, y: 47 },
    { id: "market", name: "판매", x: 23, y: 67 },
    { id: "storage", name: "내 로봇", x: 74, y: 85 }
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
    const art = icon(`buildings.svg?v=robot4#${building.id}`, "0 0 132 112");
    art.classList.add("building-art");
    const label = document.createElement("span");
    label.className = "building-label";
    label.append(building.name, icon("#i-door"));
    button.append(art, label);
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
    const sprite = icon("buildings.svg?v=robot4#robot", "0 0 40 44");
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
   * 아바타는 부모가 로봇 전체 모습을 렌더해 만든 PNG 데이터 주소임
   * 값이 없으면 기본 이름과 로봇 아이콘을 유지함
   */
  function updateProfile(profile) {
    const name = typeof profile?.name === "string" && profile.name ? profile.name : "탐사대원";
    document.querySelector(".profile-name strong").textContent = name;
    const avatar = document.querySelector(".avatar");
    const src = typeof profile?.avatar === "string" && profile.avatar.startsWith("data:image/png;base64,") ? profile.avatar : "";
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
  function refreshCampState(state, emergeId) {
    updateWallet(state?.coins);
    updateProfile(state?.profile);
    const robots = campRobots(state?.robots);
    const shown = Math.min(robots.length, campPatrol.maxRobots);
    const remaining = robots.length - shown;
    count.hidden = shown === 0;
    document.querySelector("#robot-count").textContent = shown;
    document.querySelector("#robot-count-label").textContent = remaining ? "대 활동 중 · 외 " + remaining + "대" : "대 활동 중";
    document.querySelector("#camp-empty").hidden = shown > 0;
    campPatrol.sync(robots, emergeId);
    if (emergeId) playEmerge(emergeId);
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
      use.setAttribute("href", "buildings.svg?v=robot4#" + id);
      return use;
    };
    const shutterGroup = document.createElementNS(svgNamespace, "g");
    shutterGroup.setAttribute("class", "door-shutter");
    shutterGroup.append(symbol("workshop-door-shutter"));
    const inside = makeLayer("door-overlay", symbol("workshop-door-inside"));
    const shutterLayer = makeLayer("door-shutter-layer depth-item", shutterGroup);
    building.append(inside);

    // 문 앞 바닥 위치(scene 기준 px). 건물 그림은 가로세로 비율을 유지하며 가운데 정렬되므로 같은 식으로 환산함
    const sceneBox = scene.getBoundingClientRect();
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
      refreshCampState(state);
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

  /** 부모에서 확정한 잔액만 표시하고 지급된 로봇에 연출을 띄움. */
  function receivePayouts(event) {
    if (event.source !== window.parent || event.origin !== origin || event.data?.type !== "home-lab:idle" || !campPatrol) return;
    updateWallet(event.data.coins);
    campPatrol.showPayouts(event.data.payouts);
  }

  if (embedded) {
    window.addEventListener("message", receiveCampState);
    window.addEventListener("message", refreshOnReturn);
    window.addEventListener("message", receivePayouts);
  }
  else startCamp(readState());
})();
