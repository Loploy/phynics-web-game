(function () {
  "use strict";

  const settings = {
    maxRobots: 8, // 캔버스 갱신과 길 위 간격을 고려한 동시 표시 상한
    speedPxPerSecond: 24, // 실제 무대 CSS px 기준 순찰 속도
    accelerationPxPerSecond2: 52,
    gapPx: 60, // 새 목적지·배치 지점이 다른 로봇과 이만큼(CSS px)은 떨어지도록 함
    maxFrameMs: 50, // 백그라운드 복귀 직후 순간 이동 방지
    pitch: .55, // 모델 카메라 기울기(rad). 발을 맞출 때도 같은 값을 사용함.
    headings: 32, // 한 바퀴의 시점 샘플 수
    poseSteps: 32, // 걸음 또는 바퀴 한 주기의 자세 샘플 수
    spriteSizePx: 64,
    cachedFramesPerModel: 140, // 모델당 64×64 RGBA 스프라이트 약 2.2 MiB. 동작이 여러 종류라 늘림
    capturesPerFrame: 3, // 캐시가 비었을 때 한 화면 갱신에서 수행할 합성 횟수
    pauseAfterSeconds: [5, 12],
    exitSpeedPxPerSecond: 16, // 제작소에서 막 나온 로봇은 일반 순찰보다 천천히 걸어 나옴
    exitStartScale: .5, // 문 안에 서 있을 때 로봇 크기 비율(문 안쪽에서 멀리 있는 느낌)
    exitFullAt: .6, // 걸어 나오는 거리의 이만큼에서 원래 크기가 됨(0~1)
    exitClearAt: .4, // 문에서 이만큼 걸어 나오면 셔터를 닫기 시작함(0~1)
    groupExitSpeedPxPerSecond: 30, // 저장소에서 여러 대가 연이어 나올 때의 걷는 속도. 한 대씩 나오는 제작소보다 빠르게 해 길이 막히지 않게 함
    exitReleaseAt: .12, // 걸어 나오는 거리의 이만큼에서 다음 로봇이 나오기 시작함(0~1). 작을수록 뒤쪽 로봇이 빨리 나옴
    exitForwardPx: 16, // 흩어져 나갈 때 문에서 먼저 곧장 앞으로 걸어 나오는 거리(CSS px)
    frontMarginPx: 0, // 흩어져 나갈 때 문보다 이만큼(CSS px)까지는 위쪽 지점도 허용함. 0이면 문보다 앞쪽만 목적지로 삼음
    scatterSkipPx: 48, // 문에서 나올 때 앞 이만큼은 표지판 등 막힌 곳이어도 지나감(CSS px)
    scatterMinPx: 40, // 흩어져 나갈 때 문 앞 경유점에서 목적지까지의 최소 거리(CSS px)
    scatterMaxPx: 140, // 같은 최대 거리
    // ----- 자유 배회 -----
    gridPx: 10, // 갈 수 있는 땅 격자의 한 칸 크기(CSS px). 작을수록 정밀하지만 길찾기가 느려짐
    clearancePx: 7, // 건물·장식 바깥으로 띄우는 여유. 로봇 발 폭이 겹쳐 보이지 않게 함
    // 갈 수 있는 땅의 바깥 경계 [x0, y0, x1, y1] (캠프 장면 대비 %). 가장자리 나무숲과 위쪽 숲을 제외함
    signPostPx: 8, // 표지판 판 아래로 내려오는 기둥 길이(CSS px). 판 아래 끝에 더해 표지판이 땅에 닿는 선으로 씀
    walkBounds: [9, 13, 89, 94],
    // 경계 안에서도 걸을 수 없는 배경 장식(나무 군락) [x0, y0, x1, y1] (%). camp.svg 배경 그림을 보고 정함
    decorBlocks: [[0, 86, 31, 100], [0, 74, 13, 100], [77, 90, 100, 100], [80, 17, 100, 33], [54, 10, 67, 23]],
    // 건물 앞 바닥선(벽)만 얇게 막아 건물을 앞에서 뚫고 지나가지 못하게 함. 몸통 뒤쪽은 열어 둬 로봇이 건물 뒤로 돌아다닐 수 있음(건물에 가려짐)
    // [좌, 우, 벽 위쪽, 벽 아래쪽] — 좌우는 그림 폭 비율, 위아래는 바닥선(그림 높이의 floorAt)에서 그림 높이 비율만큼 떨어진 값
    buildingWall: [.06, .94, -.06, .02],
    floorAt: .857, // 건물 그림 높이 중 바닥선(문 앞 땅이 시작되는 선) 위치 비율. buildings.svg 문 바닥 y 96/112
    beacon: [50.3, 55.5, 13, 6], // 충전대 타원 [중심 x%, 중심 y%, 반지름 x%, 반지름 y%]. 위 수정 기둥은 아래 beaconTower
    beaconBlocked: false, // true면 충전대 타원과 수정 기둥을 걸을 수 없는 곳으로 막음. 사용자 요청으로 일단 끔(위로 걸어 다닐 수 있음)
    beaconTower: [45, 46, 56, 52], // 수정 기둥 사각형 %
    wanderMinPx: 40, // 가까운 곳 어슬렁거릴 때 목적지 거리 범위(CSS px)
    wanderMaxPx: 170,
    idleSeconds: [.3, 5], // 목적지에 도착한 뒤 가만히 있다가 다시 출발하기까지의 시간 범위(초)
    // 목적지 종류별 비율(합 1). road: 옛 순환로 위 지점(길을 따라 다니는 느낌), wander: 가까운 풀밭, landmark: 표지판 옆·충전대 구경, far: 먼 곳
    destinationMix: { road: .14, wander: .2, landmark: .2, far: .46 },
    candidatesPerPick: 14, // 목적지를 고를 때 후보 수. 점수가 가장 높은 후보를 씀
    heatCellPx: 60, // 많이 간 곳을 세는 칸 크기(CSS px). 덜 간 곳을 선호해 로봇이 캠프 전체로 퍼지게 함
    heatDecay: .97, // 목적지를 고를 때마다 방문 기록에 곱해 오래된 기록을 지움
    centerBias: .3, // 목적지 점수에 더하는 중앙 선호값(0이면 없음). 다른 점수 항목(간격 최대 1.5, 신선도 1, 무작위 .7)에 비해 아주 조금만 영향을 줌
    recentMemory: 3, // 로봇이 최근 목적지를 이만큼 기억하고 가까운 곳을 피함
    // ----- 로봇끼리 인사 / 재미있는 행동 -----
    greetRangePx: 70, // 두 로봇의 발 사이가 이 거리 안이면 서로 인사할 수 있음(세로는 1.3배로 쳐 가까이 보이는 쌍만 잡음)
    greetChance: .15, // 처음 가까워졌을 때 실제로 인사할 확률
    greetCooldownSeconds: 90, // 같은 두 로봇이 다시 인사하기까지 최소 시간
    greetGapSeconds: 20, // 캠프 전체에서 인사와 인사 사이 최소 간격. 여러 쌍이 연달아 인사하지 않게 함
    funEverySeconds: [70, 160], // 로봇마다 재미있는 행동을 하는 간격 범위(초). 무작위
    funMix: { lie: .3, spin: .25, hop: .25, crouch: .2 }, // 행동 종류 비율. lie 눕기, spin 제자리 빙글, hop 깡충, crouch 웅크리기
    funSeconds: { lie: [3.5, 6], spin: [1.4, 1.4], hop: [1.6, 1.6], crouch: [2.5, 4] }, // 행동 길이 범위(초)
    spinRadPerSecond: 7, // 빙글 돌 때 방향이 도는 속도(rad/s). 1.4초에 약 1.5바퀴
    // ----- 한곳에 오래 머무는 것 방지 -----
    stayRadiusPx: 100, // 이 반경 안에 머무는 동안 머문 시간을 셈. 벗어나면 0으로 돌아감
    stayRampSeconds: 20, // 머문 시간이 이만큼이면 멀리 가려는 힘이 최대가 됨
    stayBias: 2.5, // 최대일 때 멀리 있는 목적지에 더하는 점수(다른 점수 합이 최대 약 4.7)
    mindChangeChance: .35, // 걷는 중 4~12초마다 목적지를 바꿀 확률
    avoidEachOther: false, // true면 다른 로봇과 가까워질 때 멈춰서 피함. 사용자 요청으로 일단 끔(서로 막히지 않고 겹쳐 지나감). 아래 반지름·우선순위 코드는 남겨 둠
    avoidRadiusX: 24, // 다른 로봇과 겹치지 않으려고 보는 발 영역 타원의 가로 반지름(CSS px). 작을수록 서로 가까이 지나감(전에는 31)
    avoidRadiusY: 30, // 세로 반지름(전에는 38). 화면이 비스듬해서 가로보다 크게 잡음
    blockedSeconds: .7, // 다른 로봇에 막혀 이만큼 멈추면 같은 목적지로 가는 다른 길을 찾음(길이 없을 때만 다른 목적지)
    detourRadiusPx: 46, // 우회 길을 찾을 때 막은 로봇 둘레로 임시로 막는 반지름(CSS px)
    waveSeconds: 1.4 // 터치 후 정지해 동작을 기다리는 기본 시간. 실제 동작 길이는 동작마다 다름(robot-motion.js touchActions)
  };

  // camp.svg의 360×600 좌표. 옛 순찰 순환로. 지금은 이동을 막지 않고 "길 위 목적지" 후보를 뽑는 데만 씀
  const route = "M160 147 C181 143 166 183 183 204 S216 238 221 275 " +
    "C225 301 267 308 267 350 S241 423 216 455 C202 477 213 521 180 532 " +
    "S141 500 148 466 C157 428 129 411 124 378 S111 325 120 296 " +
    "S145 246 140 215 S139 151 160 147 Z";
  const fullTurn = Math.PI * 2;
  const radians = Math.PI / 180;
  const hipSlots = ["left-hip", "right-hip"];
  const walkParts = new Set(["leg", "spider", "rex-leg", "brachio-leg", "spring-leg"]);
  // 기존 구동 렌더러의 바퀴 반지름과 궤도 한 바퀴 길이(모델 단위).
  const rollLengths = { wheel: 10 * fullTurn, terrain: 10 * fullTurn, quiet: 8 * fullTurn,
    "mono-wheel": 10 * fullTurn, "wide-track": 32 + 6.2 * fullTurn,
    // 프로펠러는 날개가 한 주기(poseSteps 샘플) 동안 4바퀴 돎. 렌더러가 driveTime*10 rad로 돌리므로 8π*12/10만큼 이동하면 한 주기임.
    // 날개가 2장이라 π마다 같은 모양이어서 주기 끝에서 끊기지 않고, 샘플 간격은 45°라 거꾸로 도는 것처럼 보이지 않음
    propeller: 9.6 * Math.PI };
  // 기본 다리의 무릎·발목 길이, 발목 높이, 중심에서 앞/뒤 착지점까지 거리(모델 단위).
  const thigh = 13, shin = 19, stanceHeight = 28, halfStep = 12;

  /** 순환값을 양수 범위로 돌림. */
  function wrap(value, period) {
    return (value % period + period) % period;
  }

  /** 보간 구간의 양 끝에서 속도를 낮춤. */
  function ease(t) {
    return t * t * (3 - 2 * t);
  }

  /** 발목이 땅에 닿은 동안 일정한 속도로 뒤로 가도록 두 관절을 역산함. */
  function stance(forward) {
    const bend = -Math.acos((forward ** 2 + stanceHeight ** 2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin));
    const hip = Math.atan2(forward, stanceHeight) - Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend));
    return [hip / radians, bend / radians];
  }

  /** 지지 반 주기와 +37°/-76°로 발을 들어 회수하는 반 주기를 연결함. */
  function walkLeg(phase) {
    if (phase < .5) return stance(halfStep * (1 - 4 * phase));
    const lifting = phase < .75;
    const tucked = [37, -76];
    const from = lifting ? stance(-halfStep) : tucked;
    const to = lifting ? tucked : stance(halfStep);
    const blend = ease(lifting ? (phase - .5) * 4 : (phase - .75) * 4);
    return from.map((angle, axis) => angle + (to[axis] - angle) * blend);
  }

  /** 관절 목록을 스냅샷 렌더러가 읽는 슬롯별 자세로 바꿈. */
  function jointMap(pose) {
    const joints = new Map();
    for (const [slot, axis, value] of pose) {
      if (!joints.has(slot)) joints.set(slot, {});
      joints.get(slot)[axis] = value;
    }
    return joints;
  }

  /** 표시할 로봇의 각도와 발걸음에 맞춰 렌더할 자세를 정함. */
  function samplePose(model, phase, weight, wave, action) {
    const pose = [];
    for (const [index, slot] of hipSlots.entries()) {
      const part = model.parts.get(slot);
      if (!walkParts.has(part)) continue;
      const rest = part === "leg" ? stance(0) : [0, 0];
      const [hip, knee] = walkLeg(wrap(phase + index * .5, 1));
      pose.push([slot, "base", rest[0] + (hip - rest[0]) * weight],
        [slot, "tip", rest[1] + (knee - rest[1]) * weight]);
    }
    if (wave !== null) {
      const blend = ease(Math.min(1, wave / .22, (action.seconds - wave) / .22));
      for (const [slot, axis, angle] of window.PhynicsRobotMotion.sampleMotion(action.name, wave, model.parts)) {
        pose.push([slot, axis, angle * blend]);
      }
    } else if (model.walking) {
      const swing = Math.cos(phase * fullTurn) * 19 * weight; // 좌우 팔은 반대쪽 발에 맞춰 움직임.
      pose.push(["left-shoulder", "base", -swing], ["right-shoulder", "base", swing]);
    }
    return jointMap(pose);
  }

  /** 캠프 순찰과 기존 캔버스 한 개를 이용한 2D 스프라이트 캐시를 연결함. */
  function create(scene, { icon, place, loadMesh, reducedMotion }) {
    const models = new Map();
    const meshes = new Map();
    let snapshot;
    let actors = [];
    let blocked = null; // 걸을 수 없는 격자 칸(1)과 걸을 수 있는 칸(0). 장면 크기를 알 때만 만들어짐
    let cols = 0;
    let rows = 0;
    let ready = false;
    let lastGreetAt = -Infinity; // 마지막 인사를 시작한 시각(clock)
    let clock = 0; // 지금까지 흐른 시간(초). 인사 재시도 제한에 씀
    const greetUntil = new Map(); // 두 로봇 id 쌍 → 이 시각(clock)까지 다시 인사하지 않음
    let apronPx = 0; // 로봇 깊이 보정값: 건물 그림 아래 끝에서 바닥선까지의 높이(CSS px). 바닥선을 기준으로 건물 앞뒤를 가름
    let roadPath = null; // 순환로 SVG 경로(길이 계산용, 화면에 붙이지 않음)
    let roadLength = 0;
    let heat = new Map(); // 칸 번호 → 방문 횟수(감쇠). 목적지가 한곳에 몰리지 않게 함
    let landmarks = []; // 구경하러 갈 만한 지점 만드는 함수 목록(건물 앞·충전대)
    let width = 0;
    let height = 0;
    let frameId;
    let lastTime;
    let renderStart = 0;
    let capturesLeft;

    /** 모델의 첫 포즈가 필요할 때 기존 스냅샷용 WebGL 캔버스를 한 번 열어 둠. */
    function openSnapshot() {
      if (snapshot !== undefined) return snapshot;
      const source = document.createElement("canvas");
      snapshot = null;
      if (!window.YesRainRover || !window.WebGLRenderingContext ||
          !source.getContext("webgl", { alpha: true, antialias: true })) return snapshot;
      source.className = "snapshot-source patrol-source";
      source.setAttribute("aria-hidden", "true");
      document.body.append(source);
      const view = window.YesRainRover.createRoverView(source, document.createElement("span"), new Map());
      snapshot = { source, view };
      return snapshot;
    }

    /** 저장의 조립·스킨이 같으면 메시와 포즈 이미지를 공유함. */
    function loadModel(robot) {
      const key = JSON.stringify([robot.skin, robot.parts]);
      if (models.has(key)) return models.get(key);
      const parts = new Map(robot.parts);
      const legs = hipSlots.map(slot => parts.get(slot));
      const rollLength = legs.map(id => rollLengths[id]).find(Boolean) ?? 0;
      const model = {
        key, parts, skin: robot.skin, frames: new Map(), walking: legs.some(id => walkParts.has(id)), rollLength,
        ground: legs.includes("leg") ? -27 : legs.some(Boolean) ? -15 : -10 // 조립점 기준 스프라이트 접지 높이
      };
      models.set(key, model);
      const humanoid = new Set(["torso", "head", "arm", "leg"]);
      const folders = new Set(["humanoid", ...[...parts.values()].filter(id => !humanoid.has(id))]);
      for (const folder of folders) {
        if (!meshes.has(folder)) meshes.set(folder, loadMesh(folder));
      }
      Promise.all([...folders].map(folder => meshes.get(folder))).then(() => {
        if (!globalThis.humanoidPose || models.get(key) !== model) return;
        const equipment = new Map([...parts].filter(([, id]) => globalThis.partModels[id]?.mesh));
        if (equipment.size && openSnapshot()) {
          model.geometry = snapshot.view.buildGeometry(equipment, model.skin);
          if (reducedMotion.matches) render();
        }
      });
      return model;
    }

    /** 현재 필요한 시점·자세를 처음 그릴 때만 2D로 복사함. */
    function spriteFor(actor) {
      const { model } = actor;
      if (!model.geometry) return null;
      const heading = wrap(Math.round(actor.heading / fullTurn * settings.headings), settings.headings);
      const weight = reducedMotion.matches || !model.walking ? 0 : Math.round(actor.strideWeight * 4) / 4;
      const walk = weight && model.walking ? Math.floor(actor.phase * settings.poseSteps) : 0;
      const roll = model.rollLength ? Math.floor(actor.roll * settings.poseSteps) : 0;
      const wave = actor.wave === null || reducedMotion.matches ? -1 : Math.floor(actor.wave * 20);
      const key = [heading, weight, walk, roll, wave, wave < 0 ? "" : actor.action.name].join("/");
      if (model.frames.has(key)) return model.frames.get(key);
      if (!capturesLeft) return null;
      capturesLeft--;
      const { view, source } = snapshot;
      view.drawSnapshot({
        geometry: model.geometry,
        yaw: heading * fullTurn / settings.headings,
        pitch: settings.pitch,
        focus: [0, 0, model.ground + 24], // 64px 이미지 안에서 지면 기준점을 아래로 내림.
        joints: samplePose(model, walk / settings.poseSteps, weight, wave < 0 ? null : wave / 20, actor.action),
        driveTime: roll / settings.poseSteps * model.rollLength / 12
      });
      const sprite = document.createElement("canvas");
      sprite.width = sprite.height = settings.spriteSizePx;
      sprite.getContext("2d").drawImage(source, 0, 0, sprite.width, sprite.height);
      if (model.frames.size >= settings.cachedFramesPerModel) model.frames.delete(model.frames.keys().next().value);
      model.frames.set(key, sprite);
      return sprite;
    }

    /** 장면 안 좌표 (x,y)가 걸을 수 있는 땅인지 확인함. */
    function isFree(x, y) {
      if (!blocked || x < 0 || y < 0 || x >= width || y >= height) return false;
      return !blocked[Math.floor(y / settings.gridPx) * cols + Math.floor(x / settings.gridPx)];
    }

    /** 두 점 사이를 막힌 칸 없이 직선으로 걸을 수 있는지 확인함(몇 px마다 표본 확인). */
    function lineClear(a, b, skipPx = 0) {
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (settings.gridPx / 2));
      // skipPx: 시작점에서 이만큼은 판정하지 않음(문 앞 표지판 위를 지나며 나오는 구간)
      const first = Math.ceil(skipPx / (settings.gridPx / 2));
      for (let step = Math.min(first, steps); step <= steps; step++) {
        const t = steps ? step / steps : 0;
        if (!isFree(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
      }
      return true;
    }

    /**
     * 장면 크기에 맞춰 걸을 수 있는 땅 격자를 다시 만듦
     * 막는 곳: 경계 밖, 배경 나무 군락, 건물 몸통(실제 DOM 위치), 충전대. 모두 clearancePx만큼 넓혀 판정함
     * 건물 몸통 아래 20%(문 앞 바닥)는 막지 않아 문 앞에서 로봇이 설 수 있음
     */
    function buildGrid() {
      const cell = settings.gridPx;
      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);
      blocked = new Uint8Array(cols * rows);
      const pad = settings.clearancePx;
      const percent = ([x0, y0, x1, y1]) => ({ x0: x0 / 100 * width, y0: y0 / 100 * height, x1: x1 / 100 * width, y1: y1 / 100 * height });
      const boxes = settings.decorBlocks.map(percent);
      // 장면의 테두리(두께 2px) 안쪽이 절대 위치의 기준이라 테두리만큼 빼야 건물·문 그림과 정확히 겹침(안 빼면 문짝이 2px 어긋남)
      const sceneRect = scene.getBoundingClientRect();
      const sceneBox = { left: sceneRect.left + scene.clientLeft, top: sceneRect.top + scene.clientTop };
      landmarks = [];
      for (const button of scene.querySelectorAll("[data-building]")) {
        const box = button.getBoundingClientRect();
        const [l, r, up, down] = settings.buildingWall;
        const w = box.width;
        const art = button.querySelector(".building-art").getBoundingClientRect();
        const h = art.height;
        const left = box.left - sceneBox.left;
        const top = box.top - sceneBox.top;
        const floor = top + h * settings.floorAt;
        apronPx = h * (1 - settings.floorAt); // 건물 깊이 기준(그림 아래 끝)과 바닥선의 차이
        boxes.push({ x0: left + w * l, y0: floor + h * up, x1: left + w * r, y1: floor + h * down });
        // 표지판 상자도 막아 로봇이 글씨를 가리지 않게 함. 구경 지점은 표지판 양옆(문 앞이 아닌 곳)
        const signElement = scene.querySelector(`.building-sign[data-sign="${button.dataset.building}"]`);
        const sign = signElement?.getBoundingClientRect();
        if (sign) {
          // 표지판도 건물처럼 로봇이 뒤로 가면 가려지고 앞으로 오면 위에 그려지게 깊이를 표지판 바닥(기둥 끝)선 기준으로 정함
          // 표지판 앞면 바닥선에 얇은 벽만 둬서 앞에서 표지판을 뚫고 지나가지 못하게 하고 뒤쪽은 열어 둠
          const base = sign.bottom - sceneBox.top + settings.signPostPx;
          signElement.style.setProperty("--depth", 1 + Math.round((base + apronPx) / height * 1000));
          boxes.push({ x0: sign.left - sceneBox.left - 4, y0: base - 12, x1: sign.right - sceneBox.left + 4, y1: base + 2 });
          const centerX = (sign.left + sign.right) / 2 - sceneBox.left;
          landmarks.push(() => ({
            x: centerX + (Math.random() < .5 ? -1 : 1) * (sign.width / 2 + 22 + Math.random() * 30),
            y: sign.top - sceneBox.top + Math.random() * 40 - 6
          }));
        } else {
          landmarks.push(() => ({ x: left + w * (.3 + Math.random() * .4), y: top + h * (.9 + Math.random() * .08) }));
        }
      }
      if (!roadPath) {
        roadPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        roadPath.setAttribute("d", route);
        roadLength = roadPath.getTotalLength();
      }
      if (settings.beaconBlocked) boxes.push(percent(settings.beaconTower));
      const [cx, cy, rx, ry] = settings.beacon;
      const ellipse = { x: cx / 100 * width, y: cy / 100 * height, rx: rx / 100 * width, ry: ry / 100 * height };
      landmarks.push(() => {
        const angle = Math.random() * fullTurn;
        return { x: ellipse.x + Math.cos(angle) * (ellipse.rx + 14), y: ellipse.y + Math.sin(angle) * (ellipse.ry + 14) };
      });
      const [bx0, by0, bx1, by1] = settings.walkBounds;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = (col + .5) * cell;
          const y = (row + .5) * cell;
          const outside = x < bx0 / 100 * width + pad || x > bx1 / 100 * width - pad
            || y < by0 / 100 * height + pad || y > by1 / 100 * height - pad;
          const inBox = boxes.some(box => x > box.x0 - pad && x < box.x1 + pad && y > box.y0 - pad && y < box.y1 + pad);
          const inBeacon = settings.beaconBlocked && ((x - ellipse.x) / (ellipse.rx + pad)) ** 2 + ((y - ellipse.y) / (ellipse.ry + pad)) ** 2 < 1;
          blocked[row * cols + col] = outside || inBox || inBeacon ? 1 : 0;
        }
      }
    }

    /** 막힌 칸이면 가장 가까운 걸을 수 있는 칸의 중심으로 옮긴 점을 돌려줌. 없으면 null. */
    function nearestFree(x, y) {
      if (isFree(x, y)) return { x, y };
      const cell = settings.gridPx;
      const col = Math.floor(x / cell);
      const row = Math.floor(y / cell);
      for (let radius = 1; radius < 12; radius++) {
        let best = null;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
            const px = (col + dx + .5) * cell;
            const py = (row + dy + .5) * cell;
            if (!isFree(px, py)) continue;
            const d = Math.hypot(px - x, py - y);
            if (!best || d < best.d) best = { x: px, y: py, d };
          }
        }
        if (best) return { x: best.x, y: best.y };
      }
      return null;
    }

    /**
     * 격자 위 A*로 두 점 사이 걸어갈 길을 찾고 보이는 직선 구간으로 줄여 돌려줌(시작점 제외의 점 목록)
     * 길이 없으면 null. 곧장 갈 수 있으면 목적지 한 점만 돌려줌
     */
    function findPath(from, to, detour = null) {
      // detour: 막은 로봇 둘레를 임시로 막아 그 둘레를 돌아가는 길을 찾음. 끝나면 원래대로 되돌림
      if (detour) {
        const cell = settings.gridPx;
        const marked = [];
        for (let row = Math.floor((detour.y - detour.r) / cell); row <= Math.floor((detour.y + detour.r) / cell); row++) {
          for (let col = Math.floor((detour.x - detour.r) / cell); col <= Math.floor((detour.x + detour.r) / cell); col++) {
            if (col < 0 || row < 0 || col >= cols || row >= rows || blocked[row * cols + col]) continue;
            if (Math.hypot((col + .5) * cell - detour.x, (row + .5) * cell - detour.y) > detour.r) continue;
            blocked[row * cols + col] = 1;
            marked.push(row * cols + col);
          }
        }
        try { return findPath(from, to, null); } finally { for (const i of marked) blocked[i] = 0; }
      }
      if (lineClear(from, to)) return [to];
      const start = nearestFree(from.x, from.y);
      const goal = nearestFree(to.x, to.y);
      if (!start || !goal) return null;
      const cell = settings.gridPx;
      const index = point => Math.floor(point.y / cell) * cols + Math.floor(point.x / cell);
      const startIndex = index(start);
      const goalIndex = index(goal);
      const cost = new Float32Array(cols * rows).fill(Infinity);
      const parent = new Int32Array(cols * rows).fill(-1);
      const open = [startIndex];
      const done = new Uint8Array(cols * rows);
      cost[startIndex] = 0;
      const heuristic = i => Math.hypot((i % cols) - (goalIndex % cols), Math.floor(i / cols) - Math.floor(goalIndex / cols));
      while (open.length) {
        let best = 0;
        for (let k = 1; k < open.length; k++) {
          if (cost[open[k]] + heuristic(open[k]) < cost[open[best]] + heuristic(open[best])) best = k;
        }
        const current = open.splice(best, 1)[0];
        if (current === goalIndex) break;
        if (done[current]) continue;
        done[current] = 1;
        const col = current % cols;
        const row = Math.floor(current / cols);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nc = col + dx;
            const nr = row + dy;
            if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
            const next = nr * cols + nc;
            if (blocked[next] || done[next]) continue;
            // 대각선은 옆 두 칸이 모두 비어 있어야 모서리를 베어 가지 않음
            if (dx && dy && (blocked[row * cols + nc] || blocked[nr * cols + col])) continue;
            const step = cost[current] + (dx && dy ? 1.414 : 1);
            if (step < cost[next]) {
              cost[next] = step;
              parent[next] = current;
              open.push(next);
            }
          }
        }
      }
      if (parent[goalIndex] < 0 && goalIndex !== startIndex) return null;
      const cells = [];
      for (let i = goalIndex; i >= 0; i = parent[i]) {
        cells.push({ x: (i % cols + .5) * cell, y: (Math.floor(i / cols) + .5) * cell });
        if (i === startIndex) break;
      }
      cells.reverse();
      const points = [from, ...cells.slice(1, -1), to];
      // 보이는 가장 먼 점으로 건너뛰어 지그재그를 없앰
      const result = [];
      let at = 0;
      while (at < points.length - 1) {
        let far = points.length - 1;
        while (far > at + 1 && !lineClear(points[at], points[far])) far--;
        result.push(points[far]);
        at = far;
      }
      return result;
    }

    /** 지도 좌표를 CSS px로 환산해 화면 비율이 달라도 같은 보폭을 유지함. */
    function resize() {
      const nextWidth = scene.clientWidth;
      const nextHeight = scene.clientHeight;
      if (nextWidth && nextHeight && (width !== nextWidth || height !== nextHeight)) {
        const oldWidth = width;
        const oldHeight = height;
        width = nextWidth;
        height = nextHeight;
        buildGrid();
        ready = true;
        for (const actor of actors) {
          // 크기가 바뀌면 위치를 비율대로 옮기고 가던 길은 버려 새로 정함
          if (actor.x !== undefined && oldWidth) {
            actor.x = actor.x / oldWidth * width;
            actor.y = actor.y / oldHeight * height;
          }
          actor.route = [];
        }
        placeNewActors();
      }
      render();
      syncLoop();
    }

    /** 다른 모든 로봇(문에서 나오는 중이면 목적지)의 현재 위치 목록. */
    function othersOf(id) {
      const list = [];
      for (const actor of actors) {
        if (actor.id === id) continue;
        if (actor.emerge) {
          const point = actor.emerge.target ?? actor.emerge.pos;
          if (point) list.push(point);
        } else if (actor.x !== undefined) {
          list.push({ x: actor.x, y: actor.y });
        }
      }
      return list;
    }

    /** 점에서 가장 가까운 다른 로봇까지의 거리. 로봇이 없으면 무한대. */
    function roomAt(point, others) {
      return others.reduce((least, other) => Math.min(least, Math.hypot(point.x - other.x, point.y - other.y)), Infinity);
    }

    /**
     * 처음 배치하거나 새로 끼울 로봇의 자리를 걸을 수 있는 땅 안에서 무작위로 고름
     * 다른 로봇과 gapPx 이상 떨어진 곳을 찾고, 없으면 가장 여유 있는 곳을 씀
     */
    function spawnPoint(id) {
      const others = othersOf(id);
      let best = null;
      for (let tries = 0; tries < 60; tries++) {
        const point = { x: Math.random() * width, y: Math.random() * height };
        if (!isFree(point.x, point.y)) continue;
        const room = roomAt(point, others);
        if (room >= settings.gapPx * 1.3) return point;
        if (!best || room > best.room) best = { ...point, room };
      }
      return best ?? nearestFree(width / 2, height * .8) ?? { x: width / 2, y: height / 2 };
    }

    /** 아직 자리가 없는 로봇(문에서 나오는 중이 아닌)에게 무작위 자리를 줌. */
    function placeNewActors() {
      if (!ready) return;
      for (const actor of actors) {
        if (actor.x !== undefined || actor.emerge) continue;
        const point = spawnPoint(actor.id);
        actor.x = point.x;
        actor.y = point.y;
      }
    }

    /** 순환로 위 무작위 지점(화면 좌표). 길을 따라 다니는 느낌의 목적지 후보. */
    function roadPoint() {
      const p = roadPath.getPointAtLength(Math.random() * roadLength);
      return { x: p.x * width / 360, y: p.y * height / 600 };
    }

    /** 목적지 종류를 비율대로 하나 뽑아 후보 지점을 만듦. */
    function candidatePoint(from, away = 0) {
      // 오래 머문 로봇은 먼 곳 후보를 더 많이 뽑음
      if (Math.random() < away * .4) return { x: Math.random() * width, y: Math.random() * height };
      let roll = Math.random();
      for (const [kind, weight] of Object.entries(settings.destinationMix)) {
        roll -= weight;
        if (roll >= 0) continue;
        if (kind === "road") return roadPoint();
        if (kind === "landmark" && landmarks.length) return landmarks[Math.floor(Math.random() * landmarks.length)]();
        if (kind === "wander") {
          const angle = Math.random() * fullTurn;
          const reach = settings.wanderMinPx + Math.random() * (settings.wanderMaxPx - settings.wanderMinPx);
          return { x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach * .8 };
        }
        break;
      }
      return { x: Math.random() * width, y: Math.random() * height };
    }

    /** 점이 속한 방문 기록 칸의 번호. */
    function heatKey(point) {
      const cell = settings.heatCellPx;
      return Math.floor(point.x / cell) * 1000 + Math.floor(point.y / cell);
    }

    /**
     * 걸어갈 새 목적지를 정함. 길 위·가까운 풀밭·표지판 옆 구경·먼 곳을 섞어 후보 여럿을 만들고 점수가 높은 곳을 씀
     * 점수: 다른 로봇과 멀수록, 로봇들이 덜 간 곳일수록, 이 로봇의 최근 목적지와 멀수록 높음(+무작위). 그래서 한곳에 몰리지 않고 캠프 전체로 퍼짐
     * 길이 없거나 다른 로봇이 너무 가까운 후보는 뺌. 모두 실패하면 잠시 서 있다가 다시 시도함
     */
    function chooseDestination(actor) {
      const others = othersOf(actor.id);
      const from = { x: actor.x, y: actor.y };
      const candidates = [];
      for (let tries = 0; tries < settings.candidatesPerPick; tries++) {
        const point = candidatePoint(from, Math.min(actor.stayTime / settings.stayRampSeconds, 1));
        if (!isFree(point.x, point.y) || Math.hypot(point.x - from.x, point.y - from.y) < 30) continue;
        const room = roomAt(point, others);
        if (room < settings.gapPx / 1.5) continue;
        const fresh = Math.min(...actor.recent.map(old => Math.hypot(point.x - old.x, point.y - old.y)), 200) / 200;
        // 오래 머문 로봇은 머문 자리(anchor)에서 먼 목적지에 점수를 더하고 가까운 곳은 깎음
        const away = Math.min(actor.stayTime / settings.stayRampSeconds, 1);
        const farFromAnchor = actor.anchor ? Math.min(Math.hypot(point.x - actor.anchor.x, point.y - actor.anchor.y) / 220, 1.5) : 0;
        const stay = away * settings.stayBias * (farFromAnchor - .5);
        const score = Math.min(room / (settings.gapPx * 3), 1.5) - (heat.get(heatKey(point)) ?? 0) * .9 + fresh + Math.random() * .7 + stay;
        // 충전대에 가까울수록 조금 가산. 장면 대각선 절반 거리에서 0
        const [cx, cy] = settings.beacon; // 중앙은 가운데 충전대(수정 기둥) 자리
        const middle = 1 - Math.min(Math.hypot(point.x - cx / 100 * width, point.y - cy / 100 * height) / (Math.hypot(width, height) / 2), 1);
        candidates.push({ point, score: score + middle * settings.centerBias });
      }
      candidates.sort((a, b) => b.score - a.score);
      for (const { point } of candidates) {
        const route = findPath(from, point);
        if (!route) continue;
        actor.route = route;
        actor.dest = point;
        actor.recent.push(point);
        if (actor.recent.length > settings.recentMemory) actor.recent.shift();
        for (const [key, value] of heat) heat.set(key, value * settings.heatDecay);
        heat.set(heatKey(point), (heat.get(heatKey(point)) ?? 0) + 1);
        // 목적지마다 걷는 속도를 조금씩 다르게 함(서두르거나 느긋하게)
        actor.legSpeed = actor.cruise * (.8 + Math.random() * .4);
        actor.nextMind = 4 + Math.random() * 8;
        return;
      }
      actor.route = [];
      actor.idle = .5 + Math.random() * 1.5;
    }

    /**
     * 문에서 나온 로봇이 흩어져 갈 땅 위 지점을 고름
     * 문 앞 경유점에서 앞쪽(화면 아래쪽 반원) 무작위 방향·거리의 걸을 수 있는 지점 중 다른 로봇과 간격이 충분한 곳
     * 그런 곳이 없으면 가장 여유 있는 곳을 씀
     */
    function scatterTarget(id, from) {
      const others = othersOf(id);
      const via = { x: from.x, y: from.y + settings.exitForwardPx };
      let best = null;
      for (let tries = 0; tries < 50; tries++) {
        const angle = Math.random() * Math.PI;
        const reach = settings.scatterMinPx + Math.random() * (settings.scatterMaxPx - settings.scatterMinPx);
        const point = { x: via.x + Math.cos(angle) * reach, y: via.y + Math.sin(angle) * reach * .8 };
        if (point.y < from.y - settings.frontMarginPx || !isFree(point.x, point.y) || !lineClear(via, point, settings.scatterSkipPx)) continue;
        const room = roomAt(point, others);
        if (room >= settings.gapPx) return point;
        if (!best || room > best.room) best = { ...point, room };
      }
      return best ?? nearestFree(via.x, via.y) ?? via;
    }

    /** 현재 위치를 건물과 같은 지면 깊이로 정렬하고 포즈를 그림. */
    function render() {
      if (!ready || !scene.clientWidth) return;
      capturesLeft = reducedMotion.matches ? actors.length : settings.capturesPerFrame;
      for (let index = 0; index < actors.length; index++) {
        const actor = actors[(renderStart + index) % actors.length];
        // 제작소에서 나오는 중인 로봇은 순찰로 대신 문→길 직선 위치를 쓰고, 문이 열리기 전에는 숨김
        const emerge = actor.emerge;
        if (emerge && !emerge.pos) {
          actor.element.style.opacity = 0;
          continue;
        }
        if (!emerge && actor.x === undefined) continue;
        const p = emerge ? emerge.pos : { x: actor.x, y: actor.y };
        if (emerge) {
          actor.element.style.opacity = 1;
          // 발밑(배치 기준점)을 중심으로 크기만 바꿈
          actor.element.style.transformOrigin = "0 0";
          actor.element.style.scale = emerge.scale ?? settings.exitStartScale;
        }
        place(actor.element, p.x / width * 100, p.y / height * 100);
        // 건물의 바닥선보다 위(뒤)에 있으면 건물에 가려지고 아래(앞)에 있으면 건물 앞에 그려지도록 깊이를 건물 바닥선 기준으로 맞춤
        actor.element.style.setProperty("--depth", 1 + Math.round((p.y + apronPx) / height * 1000));
        // 문 앞에 서 있는 로봇이 건물에 가려지지 않도록 건물보다 앞 깊이를 줌(건물 지면 y보다 약간 크게)
        if (emerge?.depthY !== undefined) {
          const depth = 1 + Math.round(Math.max(p.y / height * 100, emerge.depthY + .3) * 10);
          actor.element.style.setProperty("--depth", depth);
          // 나오는 동안에는 문 앞 깊이를 따르고, 다 나오면 아래 CSS 기본값(건물 위)으로 돌아감
          actor.element.style.setProperty("--robot-z", depth);
        }
        const sprite = spriteFor(actor);
        if (!sprite || sprite === actor.lastSprite) continue;
        actor.context ??= actor.canvas.getContext("2d");
        actor.context.clearRect(0, 0, actor.canvas.width, actor.canvas.height);
        actor.context.drawImage(sprite, 0, 0);
        if (!actor.lastSprite) {
          actor.element.querySelector(".robot-sprite").replaceWith(actor.canvas);
          actor.element.dataset.render = "snapshot";
        }
        actor.lastSprite = sprite;
      }
      // 새 스냅샷 예산이 부족할 때 다음 프레임의 갱신 순서를 바꿈.
      renderStart = (renderStart + 1) % (actors.length || 1);
    }

    /** 다음 재미있는 행동까지의 시간(초). */
    function nextFunDelay() {
      const [min, max] = settings.funEverySeconds;
      return min + Math.random() * (max - min);
    }

    /**
     * 재미있는 행동 시작: 서서 하는 동작. wait로 걸음을 멈추고 data-fun으로 CSS 효과를 켬
     * lie는 쓰러지는 방향(좌우)을 무작위로 정함. 팔이 있으면 hop은 만세 자세를 같이 씀
     */
    function beginFun(actor, name, seconds) {
      actor.fun = { name, t: 0, seconds };
      actor.wait = Math.max(actor.wait, seconds + .25);
      actor.route = actor.route.length ? [] : actor.route;
      // 눕는 쪽 바닥이 표지판·건물 벽 등 막힌 곳이면 반대쪽으로 눕고, 양쪽 다 막혔으면 웅크리기로 바꿈(눕기는 옆으로 약 36px 차지함)
      if (name === "lie") {
        const side = Math.random() < .5 ? 1 : -1;
        const dir = [side, -side].find(d => isFree(actor.x + d * 36, actor.y));
        if (dir === undefined) {
          beginFun(actor, "crouch", seconds);
          return;
        }
        actor.element.style.setProperty("--lie-dir", dir);
      }
      actor.element.dataset.fun = name;
      if (name === "hop" && window.PhynicsRobotMotion.hasArm(actor.model.parts)) {
        actor.action = window.PhynicsRobotMotion.touchActions.find(action => action.name === "cheer");
        actor.wave = null;
        actor.waveRequested = true;
      }
    }

    /** 재미있는 행동 종료(끝났거나 터치로 중단). */
    function endFun(actor) {
      if (!actor.fun) return;
      actor.fun = null;
      delete actor.element.dataset.fun;
      actor.funIn = nextFunDelay();
    }

    /** 비율(funMix)대로 행동 하나를 뽑아 시작함. */
    function startFun(actor) {
      let roll = Math.random();
      let name = "hop";
      for (const [kind, weight] of Object.entries(settings.funMix)) {
        roll -= weight;
        if (roll < 0) {
          name = kind;
          break;
        }
      }
      const [min, max] = settings.funSeconds[name];
      beginFun(actor, name, min + Math.random() * (max - min));
    }

    /**
     * 가까이 지나가는 두 로봇이 서로 마주 보고 인사하게 함
     * 같은 쌍은 greetCooldownSeconds 동안 다시 인사하지 않고, 가까워질 때마다 greetChance 확률로만 인사함
     * 팔이 있으면 손 흔들기, 없으면 깡충. 둘 다 멈추고 서로를 바라봄
     */
    function checkGreetings() {
      const free = actors.filter(actor => !actor.emerge && actor.x !== undefined && !actor.wait && !actor.fun);
      for (let i = 0; i < free.length; i++) {
        for (let j = i + 1; j < free.length; j++) {
          const a = free[i];
          const b = free[j];
          if (Math.hypot(a.x - b.x, (a.y - b.y) * 1.3) > settings.greetRangePx) continue;
          const key = a.id < b.id ? a.id + "|" + b.id : b.id + "|" + a.id;
          if ((greetUntil.get(key) ?? 0) > clock) continue;
          greetUntil.set(key, clock + settings.greetCooldownSeconds);
          if (clock - lastGreetAt < settings.greetGapSeconds || Math.random() > settings.greetChance) continue;
          lastGreetAt = clock;
          greet(a, b);
          greet(b, a);
        }
      }
    }

    /** actor가 other를 바라보며 인사함. */
    function greet(actor, other) {
      actor.element.dataset.greeting = ""; // 인사 중 표시(roam이 끝나면 지움). 테스트와 이후 효과용
      actor.lookAt = Math.atan2(actor.x - other.x, (other.y - actor.y) / Math.sin(settings.pitch));
      actor.route = [];
      actor.idle = 1 + Math.random();
      actor.wave = null;
      const arm = window.PhynicsRobotMotion.hasArm(actor.model.parts);
      if (!arm) {
        beginFun(actor, "hop", 1.6);
        return;
      }
      actor.action = window.PhynicsRobotMotion.touchActions.find(action => action.name === "wave");
      actor.wait = actor.action.seconds + .55 + Math.random() * .4;
      actor.waveRequested = true;
    }

    /**
     * 자유 배회 한 프레임: 쉬는 중이면 서 있고, 아니면 목적지로 난 길을 따라 걸으며 다른 로봇을 피함
     * 도착하면 잠시 서 있다가 새 목적지를 정함. 걷는 중에도 가끔 마음을 바꿔 새 목적지를 정함
     */
    function roam(actor, dt) {
      if (actor.x === undefined) return;
      actor.wait = Math.max(0, actor.wait - dt);
      actor.pauseIn -= dt;
      if (actor.pauseIn <= 0) {
        // 인사·재미있는 행동 중에는 짧은 쉬는 시간으로 덮어쓰지 않음
        if (!actor.wait && !actor.fun) actor.wait = .8 + Math.random() * .55;
        actor.pauseIn = nextPause();
      }
      // 한곳(stayRadiusPx 안)에 머문 시간을 셈. 오래될수록 멀리 가려는 힘이 커져 한곳에 눌러앉지 않음
      if (!actor.anchor || Math.hypot(actor.x - actor.anchor.x, actor.y - actor.anchor.y) > settings.stayRadiusPx) {
        actor.anchor = { x: actor.x, y: actor.y };
        actor.stayTime = 0;
      } else {
        actor.stayTime += dt;
      }
      const away = Math.min(actor.stayTime / settings.stayRampSeconds, 1);
      if (actor.fun) {
        actor.fun.t += dt;
        if (actor.fun.name === "spin") actor.heading += settings.spinRadPerSecond * dt;
        if (actor.fun.t >= actor.fun.seconds) endFun(actor);
      } else if (!actor.wait) {
        actor.funIn -= dt;
        if (actor.funIn <= 0) startFun(actor);
      }
      if (!actor.wait) {
        if (!actor.route.length) {
          actor.idle -= dt * (1 + away * 2); // 오래 머물수록 서 있는 시간이 짧아짐
          if (actor.idle <= 0) chooseDestination(actor);
        } else {
          actor.nextMind -= dt;
          if (actor.nextMind <= 0) {
            actor.nextMind = 4 + Math.random() * 8;
            if (Math.random() < Math.min(1, settings.mindChangeChance + away * .4)) chooseDestination(actor);
          }
        }
      }
      const moving = actor.route.length > 0 && !actor.wait;
      let step = 0;
      let dx = 0;
      let dy = 0;
      if (moving) {
        const waypoint = actor.route[0];
        dx = waypoint.x - actor.x;
        dy = waypoint.y - actor.y;
        const distance = Math.hypot(dx, dy);
        // 마지막 점에서는 부드럽게 멈추도록 남은 거리로 속도를 제한함
        const remaining = actor.route.length === 1 ? distance : Infinity;
        const braking = Math.sqrt(2 * settings.accelerationPxPerSecond2 * remaining) + 4;
        const target = Math.min(actor.legSpeed, braking);
        const limit = settings.accelerationPxPerSecond2 * dt;
        actor.speed += Math.max(-limit, Math.min(limit, target - actor.speed));
        step = Math.min(distance, actor.speed * dt);
        const next = { x: actor.x + dx / (distance || 1) * step, y: actor.y + dy / (distance || 1) * step };
        // 접지점 사이를 타원으로 비교함. 다가가는 중에 다른 로봇과 가까워지면 멈춤
        for (const other of actors) {
          if (!settings.avoidEachOther || other === actor || other.emerge || other.x === undefined) continue;
          // 서로 움직이는 중이면 id 순으로 우선순위가 높은 쪽은 그대로 가고 낮은 쪽만 멈춤(둘 다 멈추면 어색함). 서 있는 로봇은 항상 피함
          // 길이 있어도 양보하느라 멈춰 선 로봇(속도 거의 0)은 서 있는 것으로 보고 피함
          const otherMoving = other.route.length > 0 && !other.wait && !other.fun && other.speed > 3;
          if (otherMoving && actor.id < other.id) continue;
          const nextGap = Math.hypot((next.x - other.x) / settings.avoidRadiusX, (next.y - other.y) / settings.avoidRadiusY);
          const nowGap = Math.hypot((actor.x - other.x) / settings.avoidRadiusX, (actor.y - other.y) / settings.avoidRadiusY);
          // 양보하는 쪽은 우선순위 로봇이 영역 근처(1.35배 안)에 있으면 방향과 상관없이 멈춤. 지나가는 쪽이 뒤에서 와도 부딪히지 않게 함
          if ((nextGap < 1 && nextGap < nowGap) || (otherMoving && nowGap < 1.35)) {
            step = 0;
            actor.speed = 0;
            actor.blocker = other;
            break;
          }
        }
        if (step > 0) {
          actor.blockedFor = 0;
          actor.x = next.x;
          actor.y = next.y;
          actor.facing = Math.atan2(-dx, dy / Math.sin(settings.pitch));
          if (distance - step < .5) {
            actor.route.shift();
            if (!actor.route.length) actor.idle = settings.idleSeconds[0] + Math.random() * (settings.idleSeconds[1] - settings.idleSeconds[0]);
          }
        } else {
          actor.blockedFor += dt;
          // 오래 막혀 있으면 막은 로봇을 돌아가는 길을 먼저 찾고, 길이 없을 때만 다른 곳으로 가기로 함
          if (actor.blockedFor > settings.blockedSeconds) {
            actor.blockedFor = 0;
            const blocker = actor.blocker;
            const detour = actor.dest && blocker?.x !== undefined
              ? findPath({ x: actor.x, y: actor.y }, actor.dest, { x: blocker.x, y: blocker.y, r: settings.detourRadiusPx })
              : null;
            if (detour) actor.route = detour;
            else chooseDestination(actor);
          }
        }
      } else {
        const limit = settings.accelerationPxPerSecond2 * dt;
        actor.speed += Math.max(-limit, Math.min(limit, -actor.speed));
      }
      const waveTime = actor.waveRequested && actor.speed < 1 && actor.wait > 0;
      actor.wave = waveTime ? Math.min(actor.action.seconds, (actor.wave ?? 0) + dt) : null;
      if (!actor.wait) actor.waveRequested = false;
      // 정지 중에는 정면을 향해 인사하거나 주변을 잠시 살핌.
      if (!actor.wait) {
        actor.lookAt = undefined;
        delete actor.element.dataset.greeting;
      }
      // 인사 중에는 서로를 바라봄(손 흔드는 방향도 상대쪽). 그 외 인사·터치 동작은 정면
      let look = waveTime ? 0 : actor.facing + (actor.wait ? Math.sin(actor.wait * 5) * .35 : 0);
      if (actor.lookAt !== undefined) look = actor.lookAt;
      if (actor.fun?.name !== "spin") {
        const angle = wrap(look - actor.heading + Math.PI, fullTurn) - Math.PI;
        actor.heading += Math.max(-dt * 4, Math.min(dt * 4, angle));
      }
      const direction = actor.facing;
      const projection = Math.hypot(Math.sin(direction), Math.cos(direction) * Math.sin(settings.pitch));
      const travel = step * assembly.span / (settings.spriteSizePx * projection);
      actor.phase = wrap(actor.phase + travel / (halfStep * 4), 1);
      if (actor.model.rollLength) actor.roll = wrap(actor.roll + travel / actor.model.rollLength, 1);
      const stride = step > 0 ? 1 : 0;
      actor.strideWeight += Math.max(-dt * 6, Math.min(dt * 6, stride - actor.strideWeight));
    }

    /**
     * 제작소 문에서 나오는 로봇을 한 프레임 진행함. reveal 전에는 숨어 있고, reveal 뒤 walk 전까지는
     * 문 앞에 정면을 보고 서 있음. walk가 시작되면 가장 가까운 순찰로까지 천천히 걸어가 일반 순찰로 합류함.
     */
    function stepEmerge(actor, dt) {
      const e = actor.emerge;
      if (!e.pos) return;
      if (!e.walking) {
        // 서서 기다리는 중: 정면을 보고 걸음을 멈춤
        const front = wrap(0 - actor.heading + Math.PI, fullTurn) - Math.PI;
        actor.heading += Math.max(-dt * 4, Math.min(dt * 4, front));
        actor.strideWeight += Math.max(-dt * 6, Math.min(dt * 6, -actor.strideWeight));
        return;
      }
      // 경유점이 있으면 문 → 경유점 → 목적지 두 구간으로 걸음. 없으면 문 → 목적지 직선
      const via = e.via;
      const first = via ? Math.hypot(via.x - e.from.x, via.y - e.from.y) : 0;
      const total = first + (via ? Math.hypot(e.to.x - via.x, e.to.y - via.y) : Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y));
      const shift = Math.min(total - e.travelled, (e.speed ?? settings.exitSpeedPxPerSecond) * dt);
      e.travelled += shift;
      const t = total ? e.travelled / total : 1;
      const onFirst = via && e.travelled < first;
      const a = onFirst || !via ? e.from : via;
      const b = onFirst ? via : e.to;
      const along = onFirst ? e.travelled / first : via ? (e.travelled - first) / (total - first || 1) : t;
      e.pos = { x: a.x + (b.x - a.x) * along, y: a.y + (b.y - a.y) * along };
      // 문에서 멀어질수록 원래 크기로 커짐(시작과 끝에서 완만하게)
      const grow = Math.min(1, t / settings.exitFullAt);
      e.scale = settings.exitStartScale + (1 - settings.exitStartScale) * grow * grow * (3 - 2 * grow);
      // 가는 방향을 바라보고 걸음 자세를 이어 감(순찰과 같은 환산식)
      const direction = Math.atan2(a.x - b.x, (b.y - a.y) / Math.sin(settings.pitch));
      const angle = wrap(direction - actor.heading + Math.PI, fullTurn) - Math.PI;
      actor.heading += Math.max(-dt * 4, Math.min(dt * 4, angle));
      const projection = Math.hypot(Math.sin(direction), Math.cos(direction) * Math.sin(settings.pitch));
      const travel = shift * assembly.span / (settings.spriteSizePx * projection);
      actor.phase = wrap(actor.phase + travel / (halfStep * 4), 1);
      if (actor.model.rollLength) actor.roll = wrap(actor.roll + travel / actor.model.rollLength, 1);
      actor.strideWeight += Math.max(-dt * 6, Math.min(dt * 6, (shift > 0 ? 1 : 0) - actor.strideWeight));
      if (!e.released && t >= settings.exitReleaseAt) {
        e.released = true;
        e.onRelease?.();
      }
      if (!e.cleared && t >= settings.exitClearAt) {
        e.cleared = true;
        e.onClear?.();
      }
      if (e.travelled >= total) {
        // 도착한 자리에서 일반 배회를 시작함
        actor.x = e.target.x;
        actor.y = e.target.y;
        actor.route = [];
        actor.facing = Math.atan2(a.x - b.x, (b.y - a.y) / Math.sin(settings.pitch));
        actor.idle = .2 + Math.random() * 2;
        actor.speed = 0;
        actor.wait = 0;
        actor.pauseIn = nextPause();
        actor.element.style.opacity = "";
        actor.element.style.scale = "";
        actor.element.style.transformOrigin = "";
        if (!e.released) e.onRelease?.();
        if (!e.cleared) e.onClear?.();
        actor.emerge = undefined;
        actor.element.style.removeProperty("--robot-z");
      }
    }

    /**
     * 숨어 있던 로봇을 문 앞에 보이게 함(서서 기다리는 상태). 셔터가 열리기 시작하면 호출함
     *
     * @param {string} id 로봇 id
     * @param {{x:number,y:number}|null} door 문 앞 지면 위치(scene 기준 CSS px). null이면 바로 순찰에 합류
     * @param {number} [depthY] 건물의 지면 y(scene 높이 대비 %). 이보다 앞 깊이로 그려 건물에 가려지지 않게 함
     * @param {boolean} [scatter] true이면 가장 가까운 길 대신 문 근처 길 위의 서로 떨어진 지점으로 흩어져 나감(여러 대가 연이어 나올 때)
     */
    function reveal(id, door, depthY, scatter = false) {
      const actor = actors.find(item => item.id === id && item.emerge);
      if (!actor) return;
      // door가 null이면 이미 자리에 있는 로봇이므로 제자리에서 바로 배회에 합류함
      const from = door ?? (actor.x !== undefined ? { x: actor.x, y: actor.y } : spawnPoint(id));
      const target = door ? scatterTarget(id, from) : from;
      // 여러 대가 나올 때는 문에서 곧장 앞(화면 아래)으로 먼저 걸어 나온 뒤 목적지로 꺾음. 바로 비스듬히 가면 건물 벽 옆에서 나오는 것처럼 보임
      const via = scatter ? { x: from.x, y: from.y + settings.exitForwardPx } : undefined;
      Object.assign(actor.emerge, { from, via, to: target, target, pos: from, travelled: 0, walking: !door, depthY,
        speed: scatter ? settings.groupExitSpeedPxPerSecond : undefined });
      syncLoop();
    }

    /**
     * 서 있던 로봇이 순찰로를 향해 걸어 나오기 시작함
     *
     * @param {string} id 로봇 id
     * @param {Function} onClear 문에서 충분히 벗어났을 때 호출(셔터 닫기용)
     * @param {Function} [onRelease] 문에서 조금 벗어나 다음 로봇이 나와도 될 때 호출(여러 대가 연이어 나올 때)
     */
    function walk(id, onClear, onRelease) {
      const actor = actors.find(item => item.id === id && item.emerge);
      if (!actor) {
        onRelease?.();
        onClear?.();
        return;
      }
      actor.emerge.walking = true;
      actor.emerge.onClear = onClear;
      actor.emerge.onRelease = onRelease;
      syncLoop();
    }

    /** 로봇마다 순찰 중 쉬는 간격을 다르게 정함. */
    function nextPause() {
      const [min, max] = settings.pauseAfterSeconds;
      return min + Math.random() * (max - min);
    }

    /** 보이는 캠프의 로봇만 하나의 루프로 갱신함. */
    function frame(time) {
      const dt = Math.min(settings.maxFrameMs, time - (lastTime ?? time)) / 1000;
      lastTime = time;
      clock += dt;
      for (const actor of actors) {
        if (actor.emerge) stepEmerge(actor, dt);
        else roam(actor, dt);
      }
      checkGreetings();
      render();
      frameId = requestAnimationFrame(frame);
    }

    /** 빈 캠프·가려진 캠프·움직임 줄이기 상태에서는 순찰을 멈춤. */
    function syncLoop() {
      cancelAnimationFrame(frameId);
      lastTime = undefined;
      if (actors.length && ready && scene.clientWidth && !document.hidden && !reducedMotion.matches) {
        frameId = requestAnimationFrame(frame);
      }
    }

    /** 저장 로봇의 버튼과 대체 실루엣을 만들고, 탭 시 제동 후 왼팔로 인사함. */
    function add(robot) {
      const element = document.createElement("button");
      element.type = "button";
      element.className = "robot camp-patrol-robot depth-item";
      element.setAttribute("aria-label", robot.name || "캠프 로봇");
      element.dataset.render = "silhouette";
      const fallback = icon("buildings.svg?v=robot5#robot", "0 0 40 44");
      fallback.classList.add("robot-sprite");
      const paint = skinPalettes[robot.skin].colors[0].toString(16).padStart(6, "0");
      fallback.style.setProperty("--fallback-paint", "#" + paint);
      element.append(fallback);
      scene.append(element);
      const canvas = document.createElement("canvas");
      canvas.className = "robot-sprite";
      canvas.width = canvas.height = settings.spriteSizePx;
      const actor = {
        id: robot.id, element, canvas, x: undefined, y: undefined, route: [], dest: undefined, recent: [], fun: null, funIn: 0, lookAt: undefined, anchor: undefined, stayTime: 0, facing: 0, idle: Math.random() * 3,
        blockedFor: 0, nextMind: 4 + Math.random() * 8, legSpeed: 0, heading: 0, model: loadModel(robot),
        speed: 0, cruise: settings.speedPxPerSecond * (.75 + Math.random() * .5), // 로봇마다 걷는 속도가 꽤 다름
        phase: Math.random(), roll: 0, strideWeight: 0, pauseIn: nextPause(), wait: 0, wave: null,
        action: window.PhynicsRobotMotion.touchActions[0]
      };
      actor.funIn = nextFunDelay();
      element.addEventListener("click", () => {
        // 눕거나 웅크린 중이면 터치에 놀라 바로 일어남
        endFun(actor);
        // 터치 동작은 인사 또는 만세 두 가지만. 팔이 없는 로봇은 제자리 깡충으로 대신함
        const action = window.PhynicsRobotMotion.pickTouchAction(actor.model.parts);
        actor.wave = null;
        actor.pauseIn = nextPause();
        if (!action) {
          beginFun(actor, "hop", 1.6);
          return;
        }
        actor.action = action;
        actor.wait = action.seconds + .55; // 가벼운 제동을 마친 뒤 동작할 시간 확보
        actor.waveRequested = true;
      });
      return actor;
    }

    /** 보이는 목록의 추가·삭제·조립 변경을 반영하고 그대로인 로봇의 위치를 보존함. emerge는 건물 문에서 나오게 할 로봇 id(들). */
    function sync(robots, emerge) {
      // 문에서 나올 로봇 id. 하나(문자열)나 여러 개(배열)를 받음
      const emergeIds = new Set([emerge].flat().filter(Boolean));
      const shown = robots.slice(0, settings.maxRobots);
      const saved = new Map(shown.map(robot => [robot.id, robot]));
      actors = actors.filter(actor => {
        if (saved.has(actor.id)) return true;
        actor.element.remove();
        return false;
      });
      const existing = new Map(actors.map(actor => [actor.id, actor]));
      for (const [index, robot] of shown.entries()) {
        const actor = existing.get(robot.id);
        if (!actor) {
          const added = add(robot);
          // 방금 제작한 로봇은 움직임 줄이기가 꺼져 있을 때만 제작소 문에서 나오도록 숨겨 둠
          if (emergeIds.has(robot.id) && !reducedMotion.matches) added.emerge = { pos: undefined };
          actors.push(added);
        } else {
          actor.model = loadModel(robot);
          actor.element.setAttribute("aria-label", robot.name || "캠프 로봇");
        }
      }
      placeNewActors();
      const active = new Set(actors.map(actor => actor.model));
      for (const [key, model] of models) {
        if (!active.has(model)) models.delete(key);
      }
      render();
      syncLoop();
    }

    /** 이번 정산에서 지급된 코인을 해당 순찰 로봇 머리 위로 띄움. */
    function showPayouts(entries = []) {
      if (reducedMotion.matches || !entries.length) return;
      const payouts = new Map(entries);
      for (const actor of actors) {
        const coins = payouts.get(actor.id);
        if (!coins || (actor.emerge && !actor.emerge.pos)) continue;
        const popup = document.createElement("span");
        popup.className = "camp-coin-pop";
        popup.setAttribute("aria-hidden", "true");
        popup.append(icon("#i-coin", "0 0 24 24"), `+${coins}`);
        /** 연출이 끝나거나 움직임 줄이기로 취소되면 표시를 치움. */
        function removePopup() {
          popup.remove();
        }
        popup.addEventListener("animationend", removePopup, { once: true });
        popup.addEventListener("animationcancel", removePopup, { once: true });
        actor.element.append(popup);
      }
    }

    resize();
    new ResizeObserver(resize).observe(scene);
    document.addEventListener("visibilitychange", syncLoop);
    reducedMotion.addEventListener("change", () => {
      render();
      syncLoop();
    });
    return { sync, reveal, walk, showPayouts, maxRobots: settings.maxRobots };
  }

  window.PhynicsCampPatrol = { create };
})();
