/**
 * 조립 로봇 동작 테스트
 *
 * 관절 각도(setJoint)를 시간에 따라 바꿔 걷기·팔 흔들기·만세 같은 간단한 동작을 재생함.
 * 부품이 장착된 슬롯의 관절만 움직이므로 어떤 조합의 로봇에도 적용됨.
 * 미션 장면 연출의 기반으로 쓰기 위한 시험 구현이며, 각도 부호와 크기는 모델을 보며 조정함.
 */
(() => {
  "use strict";

  const rad = Math.PI * 2;

  /**
   * 동작 정의. pose(t)는 시간(초)을 받아 [슬롯, 축, 각도] 목록을 돌려줌.
   * 걷기 보폭은 1.1초, 흔들기는 0.8초 주기임(눈으로 보기 편한 속도로 정한 값).
   */
  const motions = {
    walk: t => {
      const phase = Math.sin(t * rad / 1.1);
      // 한쪽 다리가 앞으로 갈 때 반대쪽 팔이 앞으로 가야 자연스러워 보임. 무릎은 다리가 앞으로 나올 때만 굽힘
      return [
        ["left-hip", "base", phase * 28], ["right-hip", "base", -phase * 28],
        ["left-hip", "tip", Math.max(0, -phase) * 40], ["right-hip", "tip", Math.max(0, phase) * 40],
        ["left-shoulder", "base", -phase * 22], ["right-shoulder", "base", phase * 22],
      ];
    },
    wave: t => [
      ["right-shoulder", "base", 140],
      ["right-shoulder", "tip", Math.sin(t * rad / 0.8) * 35],
    ],
    cheer: t => {
      const up = 135 + Math.sin(t * rad / 0.7) * 12;
      return [
        ["left-shoulder", "base", up], ["right-shoulder", "base", up],
        ["left-shoulder", "tip", 10], ["right-shoulder", "tip", 10],
      ];
    },
    grab: t => {
      // 팔을 뻗었다가 접으며 집게를 오므리는 반복. 집게 축이 없는 부품은 무시됨
      const phase = (Math.sin(t * rad / 1.6) + 1) / 2;
      return [
        ["left-shoulder", "base", 20 + phase * 50], ["right-shoulder", "base", 20 + phase * 50],
        ["left-shoulder", "tip", phase * 40], ["right-shoulder", "tip", phase * 40],
        ["left-shoulder", "grip", phase * 30], ["right-shoulder", "grip", phase * 30],
      ];
    },
    turn: t => [["body", "yaw", Math.sin(t * rad / 2.4) * 40]],
  };

  /**
   * 동작 재생기 생성
   *
   * @param {object} view createRoverView가 돌려준 객체(setJoint 사용)
   * @param {Map} equipped 슬롯 id → 부품 id. 장착된 슬롯만 움직임
   * @returns {{play: Function, stop: Function}}
   */
  function createMotionPlayer(view, equipped) {
    let frameId = 0;
    let used = new Set();

    /** 이번 동작에서 건드린 관절을 0도로 되돌림 */
    function reset() {
      for (const key of used) {
        const [slot, axis] = key.split("|");
        view.setJoint(slot, axis, 0);
      }
      used = new Set();
    }

    function stop() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      reset();
    }

    /** 이름의 동작을 재생함. 재생 중인 동작이 있으면 정지하고 바꿈 */
    function play(name) {
      stop();
      const motion = motions[name];
      if (!motion) return;
      const start = performance.now();
      const step = now => {
        const pose = motion((now - start) / 1000);
        for (const [slot, axis, angle] of pose) {
          if (!equipped.has(slot)) continue;
          used.add(slot + "|" + axis);
          view.setJoint(slot, axis, angle);
        }
        frameId = requestAnimationFrame(step);
      };
      frameId = requestAnimationFrame(step);
    }

    return { play, stop };
  }

  window.PhynicsRobotMotion = { createMotionPlayer, names: Object.keys(motions) };
})();
