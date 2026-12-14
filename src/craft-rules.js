/**
 * 제작 확정 규칙. DOM과 저장소에 의존하지 않는 순수 함수 모음
 * 브라우저에서는 PhynicsCraftRules, Node.js에서는 module.exports로 사용
 * 사용처: game.js(제작 확정), test/craft-rules.test.cjs
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PhynicsCraftRules = api;
})(globalThis, function () {
  "use strict";

  /**
   * 슬롯 묶음마다 장착한 부품을 1개씩 세어 필요한 수량을 계산함
   * 양쪽 다리·양쪽 팔처럼 한 묶음에 속한 좌우 장착점은 부품 1개로 취급함
   *
   * @param {string[]} groupIds 슬롯 묶음별 장착 부품 ID. 비어 있으면 빈 칸 처리
   * @param {string[]} freeIds 수량 제한 없이 쓰는 기본 부품 ID
   * @returns {Object<string, number>} 부품 ID별 필요 수량
   */
  function requiredParts(groupIds, freeIds) {
    const required = {};
    for (const id of groupIds) {
      if (!id || freeIds.includes(id)) continue;
      required[id] = (required[id] ?? 0) + 1;
    }
    return required;
  }

  /** 저장 로봇에서 제작 때 차감한 슬롯 묶음별 부품 수량을 재현함. */
  function robotMaterials(robot, slots, freeIds) {
    const mounted = new Map(robot.parts);
    return requiredParts(slots.map(slot => mounted.get(slot.mounts[0])), freeIds);
  }

  /** 완성 로봇과 그 로봇을 가리키는 작업대의 사본을 함께 치움. */
  function removeRobot(state, id) {
    const robots = state.robots.filter(robot => robot.id !== id);
    const workbench = state.workbench?.sourceRobotId === id ? { parts: [], skin: 0 } : state.workbench;
    return workbench ? { ...state, robots, workbench } : { ...state, robots };
  }

  /** 완성 로봇을 분해하고 실제로 소비했던 부품만 돌려줌. */
  function dismantleRobot(state, id, slots, freeIds) {
    const robot = state.robots.find(item => item.id === id);
    if (!robot) return null;
    const returned = robotMaterials(robot, slots, freeIds);
    const counts = { ...state.counts };
    for (const [partId, amount] of Object.entries(returned)) {
      const count = (counts[partId] ?? 0) + amount;
      if (!Number.isSafeInteger(count)) return null;
      counts[partId] = count;
    }
    return { state: { ...removeRobot(state, id), counts }, returned };
  }

  /** 보유 수량이 모자란 부품과 부족 수량을 반환함. 모두 충분하면 빈 객체 */
  function missingParts(required, counts) {
    const missing = {};
    for (const [id, need] of Object.entries(required)) {
      const short = need - (counts[id] ?? 0);
      if (short > 0) missing[id] = short;
    }
    return missing;
  }

  /**
   * 완성 로봇을 만들고 부품 수량 차감과 로봇 추가를 같은 상태 객체로 반환함
   * 호출한 쪽이 반환된 상태를 한 번에 저장하면 차감과 저장이 함께 처리됨
   *
   * @param {object} state 저장 상태. counts와 robots를 사용하며 원본은 수정하지 않음
   * @param {object} order 제작 요청
   * @param {string} order.id 새 로봇 ID
   * @param {string} order.name 로봇 이름
   * @param {Array<[string, string]>} order.parts 장착점과 부품 ID 쌍
   * @param {number} order.skin 스킨 번호
   * @param {string[]} order.groupIds 슬롯 묶음별 장착 부품 ID
   * @param {string[]} order.freeIds 기본 부품 ID
   * @returns {{ok: boolean, state: object, missing: object, reason?: string}}
   */
  function craftRobot(state, order) {
    const hasBody = order.parts.some(([mount]) => mount === "body");
    if (!hasBody) return { ok: false, state, missing: {}, reason: "몸통이 필요합니다." };
    const required = requiredParts(order.groupIds, order.freeIds);
    const missing = missingParts(required, state.counts);
    if (Object.keys(missing).length) {
      return { ok: false, state, missing, reason: "부품이 부족합니다." };
    }
    const counts = { ...state.counts };
    for (const [id, need] of Object.entries(required)) {
      counts[id] -= need;
      if (counts[id] === 0) delete counts[id];
    }
    const robot = { id: order.id, name: order.name, parts: order.parts, skin: order.skin };
    return { ok: true, state: { ...state, counts, robots: [...state.robots, robot] }, missing: {} };
  }

  return { requiredParts, missingParts, craftRobot, robotMaterials, removeRobot, dismantleRobot };
});
