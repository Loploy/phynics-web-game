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
    // 단일 장비는 오른쪽 어깨에 장착되고 왼쪽은 기본 팔이 남으므로(app.js equipPart) 왼팔로 흔듦.
    // 좌우 반전은 rover.js의 side/tipSide 처리에서 자동으로 맞춰짐
    wave: t => [
      ["left-shoulder", "base", 22],
      ["left-shoulder", "side", -78 + Math.sin(t * fullTurn / .7) * 3],
      ["left-shoulder", "tipSide", -90 - Math.sin(t * fullTurn / .7) * 22],
    ],
    cheer: t => {
      // 1.1초 주기로 팔을 들어 올림. 위에서도 머리 양쪽에 여유를 두고 V자 유지
      const lift = (1 - Math.cos(t * fullTurn / 1.1)) * .5;
      const spread = -132 - lift * 22;
      const elbow = 24 - lift * 14;
      return [
        ["left-shoulder", "base", 10], ["right-shoulder", "base", 10],
        ["left-shoulder", "side", spread], ["right-shoulder", "side", spread],
        ["left-shoulder", "tip", elbow], ["right-shoulder", "tip", elbow],
      ];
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
        for (const [slot, axis, angle] of motion(motionTime / 1000)) {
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

  window.PhynicsRobotMotion = { createMotionPlayer, names: Object.keys(motions), sampleWave: motions.wave };
})();
