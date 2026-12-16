/**
 * 조립 로봇 동작 테스트
 *
 * 관절 각도(setJoint)를 시간에 따라 바꿔 걷기·팔 흔들기·만세 같은 간단한 동작을 재생함.
 * 부품이 장착된 슬롯의 관절만 움직이므로 어떤 조합의 로봇에도 적용됨.
 * 미션 장면 연출의 기반으로 쓰기 위한 시험 구현이며, 각도 부호와 크기는 모델을 보며 조정함.
 */
(() => {
  "use strict";

  const fullTurn = Math.PI * 2;
  // 정지 후 중심 자세를 거쳐 다음 동작이 시작되도록 짧은 전환 시간 적용
  const returnToRestMs = 220;
  const fadeInMs = 260;

  // 한쪽 다리의 착지 → 지지 → 뒤로 밀기 → 무릎 굽혀 회수 → 앞으로 펴기
  // 80%의 37°/-76°는 무릎 굽혀 보기와 같은 자세임. 뒤쪽 끝은 보폭이 보이도록 -47°까지 사용함
  const walkLeg = [
    [0, 32, -5], [.16, 14, -11], [.52, -47, -6],
    [.8, 37, -76], [.92, 42, -22], [1, 32, -5],
  ];

  // 뻗기 → 손 모으기 → 들어 올려 당기기 → 잠시 유지 → 놓기. 각도는 어깨, 팔꿈치, 어깨 수평 회전, 집게 순
  const grabArms = [
    [0, 14, 8, 0, 0], [.24, 76, 10, 3, 0], [.4, 79, 10, 28, 29],
    [.62, 34, 85, 20, 29], [.71, 34, 85, 20, 29],
    [.83, 37, 65, 6, 0], [1, 14, 8, 0, 0],
  ];

  // ── 부품별 동작 값 ───────────────────────────────────────────
  // 손 흔들기·만세의 기본 각도(도)와 주기(초). 부품마다 어울리는 값이 달라서
  // 아래 partMotionOverrides에 부품 id로 일부 값만 적어 덮어쓸 수 있음. 적지 않은 값은 기본값을 씀.
  const defaultMotionValues = {
    wave: {
      lift: 22,         // 위팔을 앞으로 드는 각도. 클수록 손이 앞으로 나옴
      side: -78,        // 위팔을 옆으로 벌리는 각도. 0에 가까울수록 몸에 붙음(부호는 왼쪽 기준)
      sway: 3,          // 위팔의 좌우 떨림 폭
      elbow: -90,       // 아래팔을 꺾는 기준 각도
      elbowSwing: 22,   // 아래팔이 좌우로 흔들리는 폭. 클수록 크게 흔듦
      period: .7,       // 한 왕복 시간(초). 작을수록 빠름
    },
    cheer: {
      shoulder: 10,     // 어깨를 앞으로 드는 각도
      spread: -132,     // 팔을 옆으로 올리는 기본 각도(V자). 절댓값이 클수록 높이 듦
      spreadLift: 22,   // 주기마다 더 올라가는 각도
      elbow: 24,        // 팔꿈치 기본 각도
      elbowLift: 14,    // 팔을 올릴 때 펴지는 각도
      period: 1.1,      // 한 번 올렸다 내리는 시간(초)
    },
  };

  // 부품 id별 덮어쓰기. 예: "robot-arm": { wave: { lift: 10, side: -60 }, cheer: { spread: -120 } }
  // 어색한 부품을 화면으로 보고 하나씩 채워 넣음. 지금은 모두 기본값을 씀.
  // 기본 모양이 굽어 있거나 팔꿈치가 짧은 부품은 기본 값으로 흔들면 손이 몸 옆에 뭉쳐 보임.
  // 팔을 위로 곧게 들고 손목만 흔들도록 값을 줌(임시. 모델이 곧게 수정되면 다시 맞춤).
  const raisedWave = { lift: 0, side: -140, sway: 3, elbow: 0, elbowSwing: 25 };
  const partMotionOverrides = {
    "robot-arm": { wave: raisedWave },
    "claw": { wave: raisedWave },
    "rescue-cradle": { wave: raisedWave },
  };

  // 팔이 아니라 센서·장비 부품이라 흔들거나 만세를 하면 어색한 부품. 팔 동작에서 제외함.
  const nonArmParts = new Set([
    "sensor", "lidar", "conversation", "thermal", "airflow", "camera-light", "fluid-pump",
  ]);

  /** 어깨 슬롯에 달린 부품이 팔 동작(흔들기·만세)을 할 수 있는지. */
  function isArm(equipped, slot) {
    return equipped.has(slot) && !nonArmParts.has(equipped.get(slot));
  }

  // 손 흔들기에 어울리는 순서(앞일수록 우선). 손이 길고 눈에 띄는 팔을 앞에 둠.
  // 좌우 어깨에 서로 다른 부품이 달려 있으면 이 목록에서 더 앞선 쪽이 흔듦. 목록에 없으면 가장 뒤.
  // 같은 순위면 왼쪽. 임시 순위이며 직접 보고 바꿈.
  const waveRank = [
    "crane-arm", "robot-arm", "loader-arm", "arm", "soft-grip", "clap-arm",
    "suction-arm", "rex-arm", "brachio-arm", "claw", "rescue-cradle",
  ];

  // 캠프에서 로봇을 터치했을 때(그리고 서로 만나 인사할 때) 재생하는 동작과 길이(초). 길이는 주기의 정수배로 맞춰
  // 끝날 때 자세가 처음과 이어지게 함. 사용자 요청으로 터치 동작은 인사(wave)와 만세(cheer) 두 가지만 씀.
  // 둘 다 팔이 필요해서 팔이 없는 로봇은 호출한 쪽(patrol.js)이 제자리 깡충으로 대신함.
  const touchActions = [
    { name: "wave", seconds: 1.4, needsArm: true },
    { name: "cheer", seconds: 2.2, needsArm: true },
  ];

  /** 부품과 동작에 적용할 값: 기본값 위에 부품별 덮어쓰기를 얹음. */
  function motionValues(part, motion) {
    return { ...defaultMotionValues[motion], ...partMotionOverrides[part]?.[motion] };
  }

  /** 손 흔들기에 쓸 어깨 슬롯. 순위가 높은 부품 쪽을 고르고, 팔이 없으면 undefined. */
  function waveShoulder(equipped) {
    const rank = part => {
      const index = waveRank.indexOf(part);
      return index < 0 ? waveRank.length : index;
    };
    const candidates = ["left-shoulder", "right-shoulder"].filter(slot => isArm(equipped, slot));
    return candidates.reduce((best, slot) =>
      best === undefined || rank(equipped.get(slot)) < rank(equipped.get(best)) ? slot : best, undefined);
  }

  /** 로봇에 팔 동작(흔들기·만세)을 할 수 있는 팔이 있는지. */
  function hasArm(equipped) {
    return ["left-shoulder", "right-shoulder"].some(slot => isArm(equipped, slot));
  }

  /** 터치 때 보여 줄 동작을 무작위로 고름(인사 또는 만세). 팔이 없으면 undefined를 돌려줌. */
  function pickTouchAction(equipped) {
    if (!hasArm(equipped)) return undefined;
    return touchActions[Math.floor(Math.random() * touchActions.length)];
  }

  /** 자세 사이를 보간할 때 시작과 끝에서 속도를 낮춤. */
  function ease(progress) {
    return progress * progress * (3 - 2 * progress);
  }

  /** 한 주기의 진행률에 맞춰 인접한 자세의 관절 각도를 보간함. */
  function samplePose(frames, phase) {
    const next = frames.findIndex(([at]) => phase < at);
    const [start, ...angles] = frames[next - 1];
    const [end, ...target] = frames[next];
    const blend = ease((phase - start) / (end - start));
    return angles.map((angle, index) => angle + (target[index] - angle) * blend);
  }

  /**
   * 동작 정의. pose(t)는 시간(초)을 받아 [슬롯, 축, 각도] 목록을 돌려줌.
   * 걷기는 1.2초에 좌우 한 걸음씩, 손 흔들기는 .7초에 한 왕복으로 설정함.
   */
  const motions = {
    walk: t => {
      const phase = t / 1.2 % 1;
      const [leftHip, leftKnee] = samplePose(walkLeg, phase);
      const [rightHip, rightKnee] = samplePose(walkLeg, (phase + .5) % 1);
      // 상체 흔들림이 과하지 않도록 반대쪽 발에 맞춰 팔을 ±21°로 움직임
      const arm = Math.cos((phase - .04) * fullTurn) * 21;
      return [
        ["left-hip", "base", leftHip], ["right-hip", "base", rightHip],
        ["left-hip", "tip", leftKnee], ["right-hip", "tip", rightKnee],
        ["left-shoulder", "base", -arm], ["right-shoulder", "base", arm],
      ];
    },
    // 위팔은 바깥쪽에 두고 아래팔로 좌우 왕복함. 약간 앞으로 들면 옆에서도 손이 보임
    // 흔드는 팔은 waveShoulder가 고름(순위가 높은 부품 쪽). 값은 부품별로 덮어쓸 수 있음.
    // 좌우 반전은 rover.js의 side/tipSide 처리에서 자동으로 맞춰짐
    wave: (t, equipped) => {
      const slot = waveShoulder(equipped);
      if (!slot) return [];
      const v = motionValues(equipped.get(slot), "wave");
      const swing = Math.sin(t * fullTurn / v.period);
      return [
        [slot, "base", v.lift],
        [slot, "side", v.side + swing * v.sway],
        [slot, "tipSide", v.elbow - swing * v.elbowSwing],
      ];
    },
    cheer: (t, equipped) => {
      // 주기마다 팔을 들어 올림. 위에서도 머리 양쪽에 여유를 두고 V자 유지. 팔마다 자기 부품 값을 씀
      const pose = [];
      for (const slot of ["left-shoulder", "right-shoulder"]) {
        if (!isArm(equipped, slot)) continue;
        const v = motionValues(equipped.get(slot), "cheer");
        const lift = (1 - Math.cos(t * fullTurn / v.period)) * .5;
        pose.push([slot, "base", v.shoulder], [slot, "side", v.spread - lift * v.spreadLift],
          [slot, "tip", v.elbow - lift * v.elbowLift]);
      }
      return pose;
    },
    grab: t => {
      // 뻗기와 놓기가 구분되도록 2초 주기 사용. 집게 축이 없는 부품은 모으는 자세만 적용됨
      const [shoulder, elbow, reach, grip] = samplePose(grabArms, t / 2 % 1);
      return [
        ["left-shoulder", "base", shoulder], ["right-shoulder", "base", shoulder],
        ["left-shoulder", "tip", elbow], ["right-shoulder", "tip", elbow],
        ["left-shoulder", "yaw", reach], ["right-shoulder", "yaw", reach],
        ["left-shoulder", "grip", grip], ["right-shoulder", "grip", grip],
      ];
    },
    turn: t => {
      // 골반 연결부가 다리에서 크게 벗어나지 않게 ±28°로 제한하고 시선은 살짝 남김
      const waist = Math.sin(t * fullTurn / 2.4) * 28;
      return [["body", "yaw", waist], ["neck", "yaw", -waist * .25]];
    },
  };

  /**
   * 동작 재생기 생성
   *
   * @param {object} view createRoverView가 돌려준 객체(setJoint 사용)
   * @param {Map} equipped 슬롯 id → 부품 id. 장착된 슬롯만 움직임
   * @returns {{play: Function, stop: Function}}
   */
  function createMotionPlayer(view, equipped) {
    let frameId;
    const controlled = new Map();

    /** 이번 동작에서 건드린 관절을 서서히 0도로 되돌림. */
    function stop() {
      play();
    }

    /** 현재 자세에서 0도로 복귀한 뒤 다음 동작을 서서히 재생함. */
    function play(name) {
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      frameId = undefined;
      const motion = Object.hasOwn(motions, name) ? motions[name] : undefined;
      const outgoing = [...controlled.values()].map(([slot, axis]) => [slot, axis, view.getJoint(slot, axis)]);
      if (!motion && !outgoing.length) return;
      const returnMs = outgoing.some(([, , angle]) => angle !== 0) ? returnToRestMs : 0;
      const start = performance.now();

      /** 복귀와 진입을 순서대로 계산해 서로 다른 팔 자세가 섞이지 않게 함. */
      function step(now) {
        frameId = undefined;
        const elapsed = Math.max(0, now - start);
        if (elapsed < returnMs) {
          const remaining = 1 - ease(elapsed / returnMs);
          for (const [slot, axis, angle] of outgoing) view.setJoint(slot, axis, angle * remaining);
          frameId = requestAnimationFrame(step);
          return;
        }
        if (outgoing.length) {
          for (const [slot, axis] of outgoing) view.setJoint(slot, axis, 0);
          outgoing.length = 0;
          controlled.clear();
        }
        if (!motion) return;
        const motionTime = elapsed - returnMs;
        const blend = ease(Math.min(1, motionTime / fadeInMs));
        for (const [slot, axis, angle] of motion(motionTime / 1000, equipped)) {
          if (!equipped.has(slot)) continue;
          const key = slot + "|" + axis;
          if (!controlled.has(key)) controlled.set(key, [slot, axis, view.getJoint(slot, axis)]);
          const [, , initial] = controlled.get(key);
          view.setJoint(slot, axis, blend === 1 ? angle : initial + (angle - initial) * blend);
        }
        frameId = requestAnimationFrame(step);
      }

      frameId = requestAnimationFrame(step);
    }

    return { play, stop };
  }

  /** 이름으로 동작 한 장면의 관절 목록을 구함. 캠프 순찰처럼 재생기 없이 자세만 필요할 때 씀. */
  function sampleMotion(name, t, equipped) {
    return Object.hasOwn(motions, name) ? motions[name](t, equipped) : [];
  }

  window.PhynicsRobotMotion = {
    createMotionPlayer, names: Object.keys(motions), sampleMotion, pickTouchAction, touchActions, hasArm,
  };
})();
