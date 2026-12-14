(function () {
  "use strict";

  const settings = {
    maxRobots: 8, // 캔버스 갱신과 길 위 간격을 고려한 동시 표시 상한
    speedPxPerSecond: 24, // 실제 무대 CSS px 기준 순찰 속도
    accelerationPxPerSecond2: 52,
    gapPx: 60, // 가장 좁은 곡선에서도 접지 영역이 겹치지 않는 경로상 간격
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
    waveSeconds: 1.4 // 터치 후 정지해 동작을 기다리는 기본 시간. 실제 동작 길이는 동작마다 다름(robot-motion.js touchActions)
  };

  // camp.svg의 360×600 좌표. 건물 입구를 피해 길과 충전대 바깥을 한 방향으로 순환함.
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
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", route);
    const routeLength = path.getTotalLength();
    const models = new Map();
    const meshes = new Map();
    let snapshot;
    let actors = [];
    let points = [];
    let length = 0;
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

    /** 실제 무대 비율에 맞춘 접선과 이동 거리를 구함. */
    function at(distance) {
      const target = wrap(distance, length);
      const index = points.findIndex(point => point.distance > target);
      const from = points[index - 1];
      const to = points[index];
      const t = (target - from.distance) / (to.distance - from.distance);
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }

    /** 지도 좌표를 CSS px로 환산해 화면 비율이 달라도 같은 보폭을 유지함. */
    function resize() {
      const nextWidth = scene.clientWidth;
      const nextHeight = scene.clientHeight;
      if (nextWidth && nextHeight && (width !== nextWidth || height !== nextHeight)) {
        const oldLength = length;
        width = nextWidth;
        height = nextHeight;
        points = [];
        length = 0;
        // SVG 곡선을 지도에서 약 4 단위마다 나눠 실제 화면상의 누적 거리를 구함.
        const steps = Math.ceil(routeLength / 4);
        for (let index = 0; index <= steps; index++) {
          const p = path.getPointAtLength(routeLength * index / steps);
          const point = { x: p.x * width / 360, y: p.y * height / 600 };
          const previous = points.at(-1);
          if (previous) length += Math.hypot(point.x - previous.x, point.y - previous.y);
          points.push({ ...point, distance: length });
        }
        for (const actor of actors) actor.distance = oldLength ? actor.distance / oldLength * length : 0;
      }
      render();
      syncLoop();
    }

    /** 화면 좌표(scene 기준 CSS px)에서 가장 가까운 순찰로 위치와 그 경로상 거리를 구함. */
    function nearest(x, y) {
      let best = points[0];
      for (const point of points) {
        if (Math.hypot(point.x - x, point.y - y) < Math.hypot(best.x - x, best.y - y)) best = point;
      }
      return best;
    }

    /** 현재 위치를 건물과 같은 지면 깊이로 정렬하고 포즈를 그림. */
    function render() {
      if (!length || !scene.clientWidth) return;
      capturesLeft = reducedMotion.matches ? actors.length : settings.capturesPerFrame;
      for (let index = 0; index < actors.length; index++) {
        const actor = actors[(renderStart + index) % actors.length];
        // 제작소에서 나오는 중인 로봇은 순찰로 대신 문→길 직선 위치를 쓰고, 문이 열리기 전에는 숨김
        const emerge = actor.emerge;
        if (emerge && !emerge.pos) {
          actor.element.style.opacity = 0;
          continue;
        }
        const p = emerge ? emerge.pos : at(actor.distance);
        if (emerge) {
          actor.element.style.opacity = 1;
          // 발밑(배치 기준점)을 중심으로 크기만 바꿈
          actor.element.style.transformOrigin = "0 0";
          actor.element.style.scale = emerge.scale ?? settings.exitStartScale;
        }
        place(actor.element, p.x / width * 100, p.y / height * 100);
        // 문 앞에 서 있는 로봇이 건물에 가려지지 않도록 건물보다 앞 깊이를 줌(건물 지면 y보다 약간 크게)
        if (emerge?.depthY !== undefined) {
          actor.element.style.setProperty("--depth", 1 + Math.round(Math.max(p.y / height * 100, emerge.depthY + .3) * 10));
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

    /** 앞 로봇과 옆 길 로봇의 발밑 공간을 남기고 가감속과 시선을 갱신함. */
    function advance(actor, leader, dt) {
      actor.wait = Math.max(0, actor.wait - dt);
      actor.pauseIn -= dt;
      if (actor.pauseIn <= 0) {
        actor.wait = .8 + Math.random() * .55;
        actor.pauseIn = nextPause();
      }
      const gap = leader === actor ? length : wrap(leader.distance - actor.distance, length);
      const minimumGap = Math.min(settings.gapPx, length / actors.length * .9);
      const room = Math.max(0, gap - minimumGap);
      const brakingSpeed = Math.sqrt(2 * settings.accelerationPxPerSecond2 * room);
      const target = actor.wait ? 0 : Math.min(actor.cruise, brakingSpeed);
      const limit = settings.accelerationPxPerSecond2 * dt;
      actor.speed += Math.max(-limit, Math.min(limit, target - actor.speed));
      let shift = Math.min(room, actor.speed * dt);
      const p = at(actor.distance);
      const candidate = at(actor.distance + shift);
      // 접지점 사이를 타원으로 비교함. 다른 구간에서 옆으로 지나갈 때도 간격을 유지함.
      for (const other of actors) {
        if (other === actor || other.emerge) continue;
        const q = at(other.distance);
        const nextGap = Math.hypot((candidate.x - q.x) / 31, (candidate.y - q.y) / 38);
        if (nextGap < 1 && nextGap < Math.hypot((p.x - q.x) / 31, (p.y - q.y) / 38)) {
          shift = 0;
          actor.speed = 0;
          break;
        }
      }
      actor.distance = wrap(actor.distance + shift, length);
      const behind = at(actor.distance - 3);
      const ahead = at(actor.distance + 3);
      const direction = Math.atan2(behind.x - ahead.x, (ahead.y - behind.y) / Math.sin(settings.pitch));
      const waveTime = actor.waveRequested && actor.speed < 1 && actor.wait > 0;
      actor.wave = waveTime ? Math.min(actor.action.seconds, (actor.wave ?? 0) + dt) : null;
      if (!actor.wait) actor.waveRequested = false;
      // 정지 중에는 정면을 향해 인사하거나 길 주변을 잠시 살핌.
      const look = waveTime ? 0 : direction + (actor.wait ? Math.sin(actor.wait * 5) * .35 : 0);
      const angle = wrap(look - actor.heading + Math.PI, fullTurn) - Math.PI;
      actor.heading += Math.max(-dt * 4, Math.min(dt * 4, angle));
      const projection = Math.hypot(Math.sin(direction), Math.cos(direction) * Math.sin(settings.pitch));
      const travel = shift * assembly.span / (settings.spriteSizePx * projection);
      actor.phase = wrap(actor.phase + travel / (halfStep * 4), 1);
      if (actor.model.rollLength) actor.roll = wrap(actor.roll + travel / actor.model.rollLength, 1);
      const stride = shift > 0 ? 1 : 0;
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
      const total = Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y);
      const shift = Math.min(total - e.travelled, settings.exitSpeedPxPerSecond * dt);
      e.travelled += shift;
      const t = total ? e.travelled / total : 1;
      e.pos = { x: e.from.x + (e.to.x - e.from.x) * t, y: e.from.y + (e.to.y - e.from.y) * t };
      // 문에서 멀어질수록 원래 크기로 커짐(시작과 끝에서 완만하게)
      const grow = Math.min(1, t / settings.exitFullAt);
      e.scale = settings.exitStartScale + (1 - settings.exitStartScale) * grow * grow * (3 - 2 * grow);
      // 가는 방향을 바라보고 걸음 자세를 이어 감(순찰과 같은 환산식)
      const direction = Math.atan2(e.from.x - e.to.x, (e.to.y - e.from.y) / Math.sin(settings.pitch));
      const angle = wrap(direction - actor.heading + Math.PI, fullTurn) - Math.PI;
      actor.heading += Math.max(-dt * 4, Math.min(dt * 4, angle));
      const projection = Math.hypot(Math.sin(direction), Math.cos(direction) * Math.sin(settings.pitch));
      const travel = shift * assembly.span / (settings.spriteSizePx * projection);
      actor.phase = wrap(actor.phase + travel / (halfStep * 4), 1);
      if (actor.model.rollLength) actor.roll = wrap(actor.roll + travel / actor.model.rollLength, 1);
      actor.strideWeight += Math.max(-dt * 6, Math.min(dt * 6, (shift > 0 ? 1 : 0) - actor.strideWeight));
      if (!e.cleared && t >= settings.exitClearAt) {
        e.cleared = true;
        e.onClear?.();
      }
      if (e.travelled >= total) {
        actor.distance = e.target.distance;
        actor.speed = settings.speedPxPerSecond * .5;
        actor.wait = 0;
        actor.pauseIn = nextPause();
        actor.element.style.opacity = "";
        actor.element.style.scale = "";
        actor.element.style.transformOrigin = "";
        if (!e.cleared) e.onClear?.();
        actor.emerge = undefined;
      }
    }

    /**
     * 숨어 있던 로봇을 문 앞에 보이게 함(서서 기다리는 상태). 셔터가 열리기 시작하면 호출함
     *
     * @param {string} id 로봇 id
     * @param {{x:number,y:number}|null} door 문 앞 지면 위치(scene 기준 CSS px). null이면 바로 순찰에 합류
     * @param {number} [depthY] 건물의 지면 y(scene 높이 대비 %). 이보다 앞 깊이로 그려 건물에 가려지지 않게 함
     */
    function reveal(id, door, depthY) {
      const actor = actors.find(item => item.id === id && item.emerge);
      if (!actor) return;
      const from = door ?? at(actor.distance);
      const target = nearest(from.x, from.y);
      Object.assign(actor.emerge, { from, to: target, target, pos: from, travelled: 0, walking: !door, depthY });
      syncLoop();
    }

    /**
     * 서 있던 로봇이 순찰로를 향해 걸어 나오기 시작함
     *
     * @param {string} id 로봇 id
     * @param {Function} onClear 문에서 충분히 벗어났을 때 호출(셔터 닫기용)
     */
    function walk(id, onClear) {
      const actor = actors.find(item => item.id === id && item.emerge);
      if (!actor) {
        onClear?.();
        return;
      }
      actor.emerge.walking = true;
      actor.emerge.onClear = onClear;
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
      const sorted = actors.filter(actor => !actor.emerge).sort((a, b) => a.distance - b.distance);
      for (const [index, actor] of sorted.entries()) advance(actor, sorted[(index + 1) % sorted.length], dt);
      for (const actor of actors) if (actor.emerge) stepEmerge(actor, dt);
      render();
      frameId = requestAnimationFrame(frame);
    }

    /** 빈 캠프·가려진 캠프·움직임 줄이기 상태에서는 순찰을 멈춤. */
    function syncLoop() {
      cancelAnimationFrame(frameId);
      lastTime = undefined;
      if (actors.length && length && scene.clientWidth && !document.hidden && !reducedMotion.matches) {
        frameId = requestAnimationFrame(frame);
      }
    }

    /** 첫 진입은 고르게 배치하고 복귀 중 추가된 로봇은 가장 빈 구간에 배치함. */
    function spawnDistance() {
      const occupied = actors.filter(actor => !actor.emerge).map(actor => actor.distance).sort((a, b) => a - b);
      let widest = 0;
      let middle = 0;
      for (const [index, start] of occupied.entries()) {
        const gap = (occupied[index + 1] ?? occupied[0] + length) - start;
        if (gap > widest) {
          widest = gap;
          middle = wrap(start + gap / 2, length);
        }
      }
      return middle;
    }

    /** 새 로봇을 끼울 자리가 좁으면 캠프 복귀 전에 순찰 간격을 다시 맞춤. */
    function spaceNewActors() {
      const ordered = actors.filter(actor => !actor.emerge).sort((a, b) => a.distance - b.distance);
      if (!ordered.length) return;
      const start = ordered[0].distance;
      const crowded = ordered.some((actor, index) =>
        (ordered[index + 1]?.distance ?? start + length) - actor.distance < settings.gapPx);
      if (!crowded) return;
      for (const [index, actor] of ordered.entries()) {
        actor.distance = wrap(start + length * index / ordered.length, length);
      }
    }

    /** 저장 로봇의 버튼과 대체 실루엣을 만들고, 탭 시 제동 후 왼팔로 인사함. */
    function add(robot, distance) {
      const element = document.createElement("button");
      element.type = "button";
      element.className = "robot camp-patrol-robot depth-item";
      element.setAttribute("aria-label", robot.name || "캠프 로봇");
      element.dataset.render = "silhouette";
      const fallback = icon("buildings.svg?v=robot4#robot", "0 0 40 44");
      fallback.classList.add("robot-sprite");
      const paint = skinPalettes[robot.skin].colors[0].toString(16).padStart(6, "0");
      fallback.style.setProperty("--fallback-paint", "#" + paint);
      element.append(fallback);
      scene.append(element);
      const canvas = document.createElement("canvas");
      canvas.className = "robot-sprite";
      canvas.width = canvas.height = settings.spriteSizePx;
      const actor = {
        id: robot.id, element, canvas, distance, heading: 0, model: loadModel(robot),
        speed: 0, cruise: settings.speedPxPerSecond * (.82 + Math.random() * .36),
        phase: Math.random(), roll: 0, strideWeight: 0, pauseIn: nextPause(), wait: 0, wave: null,
        action: window.PhynicsRobotMotion.touchActions[0]
      };
      element.addEventListener("click", () => {
        // 터치할 때마다 동작을 새로 고름(손 흔들기·만세·몸 돌리기). 팔이 없으면 팔 동작은 제외됨
        actor.action = window.PhynicsRobotMotion.pickTouchAction(actor.model.parts);
        actor.wait = actor.action.seconds + .55; // 가벼운 제동을 마친 뒤 동작할 시간 확보
        actor.wave = null;
        actor.waveRequested = true;
        actor.pauseIn = nextPause();
      });
      return actor;
    }

    /** 보이는 목록의 추가·삭제·조립 변경을 반영하고 그대로인 로봇의 위치를 보존함. */
    function sync(robots, emergeId) {
      const shown = robots.slice(0, settings.maxRobots);
      const saved = new Map(shown.map(robot => [robot.id, robot]));
      actors = actors.filter(actor => {
        if (saved.has(actor.id)) return true;
        actor.element.remove();
        return false;
      });
      const existing = new Map(actors.map(actor => [actor.id, actor]));
      const first = !actors.length;
      for (const [index, robot] of shown.entries()) {
        const actor = existing.get(robot.id);
        if (!actor) {
          const distance = first ? length * (index + .23) / shown.length : spawnDistance();
          const added = add(robot, distance);
          // 방금 제작한 로봇은 움직임 줄이기가 꺼져 있을 때만 제작소 문에서 나오도록 숨겨 둠
          if (robot.id === emergeId && !reducedMotion.matches) added.emerge = { pos: undefined };
          actors.push(added);
        } else {
          actor.model = loadModel(robot);
          actor.element.setAttribute("aria-label", robot.name || "캠프 로봇");
        }
      }
      if (length && actors.length > existing.size) spaceNewActors();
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
