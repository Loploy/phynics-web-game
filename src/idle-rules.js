/** 방치 수익 계산과 저장값 복원을 화면 및 저장소 없이 처리함. */
(function (root) {
  "use strict";

  const node = typeof module === "object" && module.exports;
  const config = node ? require("./idle-config.js") : root.PhynicsIdleConfig;
  const { partGrades } = node ? require("./part-grades.js") : root.PhynicsGrades;
  // 코인 1개를 정수 단위로 쪼개어 소수 수익을 여러 번 더해도 경계에서 지급이 밀리지 않게 함.
  const unitsPerCoin = 1_000_000_000;

  /** 제작 슬롯마다 부품 하나를 세고 등급·전설·짝꿍 보너스를 합산함. */
  function robotCoinsPerSecond(robot, slots, freeIds, settings = config) {
    const mounted = new Map(robot.parts);
    const equipped = slots.map(slot => slot.mounts.map(mount => mounted.get(mount)).find(Boolean))
      .filter(id => Object.hasOwn(partGrades, id));
    const gradeCounts = {};
    let base = 0;
    for (const id of equipped) {
      const grade = partGrades[id];
      gradeCounts[grade] = (gradeCounts[grade] ?? 0) + 1;
      const defaultRate = freeIds.includes(id) ? settings.freeCoinsPerSecond : settings.coinsPerSecondByGrade[grade];
      base += settings.coinsPerSecondByPart[id] ?? defaultRate;
    }
    const maxGradeCount = Math.max(0, ...Object.values(gradeCounts));
    const sameGrade = settings.sameGradeBonuses.reduce(
      (best, { count, rate }) => maxGradeCount >= count ? Math.max(best, rate) : best, 0
    );
    const legend = gradeCounts.legend ? settings.legendBonus : 0;
    const pairs = settings.pairs.filter(([left, right]) => equipped.includes(left) && equipped.includes(right)).length;
    return base * (1 + sameGrade + legend + pairs * settings.pairBonus);
  }

  /** 유효한 정산 시각과 현재 보유 로봇의 소수 잔액만 복원함. */
  function restoreIdle(saved, robots, now) {
    if (!Number.isSafeInteger(saved?.lastSettledAt) || saved.lastSettledAt < 0 || saved.lastSettledAt > now) return undefined;
    const entries = Object.entries(saved.remainders ?? {});
    const robotIds = new Set(robots.map(robot => robot.id));
    const remainders = Object.fromEntries(entries.filter(([id, units]) =>
      robotIds.has(id) && Number.isSafeInteger(units) && units > 0 && units < unitsPerCoin));
    return { lastSettledAt: saved.lastSettledAt, remainders };
  }

  /** 경과 시간의 정수 코인을 지급하고 로봇별 남은 소수와 정산 시각을 돌려줌. */
  function settleIdle(state, now, slots, freeIds, offline = false, settings = config) {
    const since = state.idle?.lastSettledAt ?? now;
    const until = Math.max(since, now);
    const capMs = offline && settings.offlineCapMinutes !== null ? settings.offlineCapMinutes * 60_000 : Infinity;
    const elapsedMs = Math.min(until - since, capMs);
    const remainders = new Map();
    const payouts = new Map();
    const seen = new Set();
    let coins = state.coins ?? 0;
    for (const robot of state.robots) {
      if (seen.has(robot.id)) continue;
      seen.add(robot.id);
      // 초당 수익을 밀리초당 정수 단위로 환산함.
      const unitsPerMs = Math.round(robotCoinsPerSecond(robot, slots, freeIds, settings) * unitsPerCoin / 1000);
      const previous = Object.hasOwn(state.idle?.remainders ?? {}, robot.id) ? state.idle.remainders[robot.id] : 0;
      const earned = previous + unitsPerMs * elapsedMs;
      const whole = Math.min(Math.floor(earned / unitsPerCoin), Number.MAX_SAFE_INTEGER - coins);
      if (whole > 0) {
        payouts.set(robot.id, whole);
        coins += whole;
      }
      const remainder = earned % unitsPerCoin;
      if (remainder) remainders.set(robot.id, remainder);
    }
    return { idle: { lastSettledAt: until, remainders: Object.fromEntries(remainders) }, coins, payouts };
  }

  const api = { robotCoinsPerSecond, restoreIdle, settleIdle };
  if (node) module.exports = api;
  else root.PhynicsIdleRules = api;
})(globalThis);
