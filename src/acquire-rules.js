/**
 * 부품 얻기 규칙. DOM과 저장소에 의존하지 않는 순수 함수 모음
 * 소재 3종(용수철·배터리·풍선)은 단계가 오를수록 위험이 커지고, 실패하면 모은 것을 전부 잃고,
 * 멈추면 모은 것을 상자로 얻는 같은 로직을 공유함
 *
 * 여기서 무작위는 결과를 뽑는 순간(단계 결과, 상자 개봉)만 뜻함
 * 브라우저에서는 PhynicsAcquire, Node.js에서는 module.exports로 사용
 * 사용처: acquire.js(화면), store.js(저장 검증), test/acquire-rules.test.cjs
 *
 * 진행 상태(run) 형식
 *   spring:  { theme, pulls, balls: [등급 ID...] }   당긴 횟수와 쌓인 탱탱볼 등급
 *   battery: { theme, charges, grade }               충전 횟수와 현재 등급
 *   balloon: { theme, slot, size, crates, clicks }   정해진 부위, 풍선 크기, 얻은 상자 수, 누른 횟수(유지 포함)
 * 상자(crate) 형식: { id? , grade?, slot?, src? }
 *   id가 있으면 그 부품, 없으면 열 때 grade·slot 중 비어 있는 쪽을 무작위로 뽑음
 */
/** 브라우저와 Node.js에서 같은 부위 목록을 사용함 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./part-grades.js").slotIds);
  else root.PhynicsAcquire = factory(root.PhynicsGrades.slotIds);
})(globalThis, /** 소재별 규칙 함수를 구성함 */ function (slotIds) {
  "use strict";

  const themes = ["spring", "battery", "balloon"];

  /** 0 이상 1 미만 난수로 목록에서 하나를 고름 */
  function pick(list, rng) {
    return list[Math.floor(rng() * list.length)];
  }

  /** 가중치 객체나 배열에서 키(또는 인덱스)를 가중치 비율로 하나 고름. 합이 0이면 undefined */
  function pickWeighted(entries, rng) {
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    if (total <= 0) return undefined;
    let cursor = rng() * total;
    for (const [key, weight] of entries) {
      cursor -= weight;
      if (cursor < 0) return key;
    }
    return entries.at(-1)[0];
  }

  /**
   * 새 진행 상태를 만듦
   * @param {string} theme spring | battery | balloon
   * @param {function} rng 0 이상 1 미만 난수 함수
   * @param {string|string[]} [slot] 직접 고른 부위. 생략하면 전체에서 무작위로 정함
   * 이전 호출에서 넘기던 부위 배열도 무작위 선택 목록으로 받음
   */
  function startRun(theme, rng, slot) {
    if (theme === "spring") return { theme, pulls: 0, balls: [] };
    if (theme === "battery") return { theme, charges: 0, grade: "common" };
    if (theme === "balloon") {
      if (Array.isArray(slot)) return { theme, slot: pick(slot, rng), size: 0, crates: 0, clicks: 0 };
      if (slot !== undefined && !slotIds.includes(slot)) throw new RangeError("알 수 없는 부위: " + slot);
      return { theme, slot: slot ?? pick(slotIds, rng), size: 0, crates: 0, clicks: 0 };
    }
    throw new Error("알 수 없는 소재: " + theme);
  }

  /** 지금까지 진행한 단계 수 */
  function stepsDone(run) {
    return run.theme === "spring" ? run.pulls : run.theme === "battery" ? run.charges : run.size;
  }

  /** 소재별 확률 설정에서 실패 확률 배열을 가져옴. 배열 길이가 최대 단계 수임 */
  function breakTable(run, balance) {
    return balance[run.theme].breakPercent;
  }

  /** 더 진행할 수 있는지 확인함 */
  function canStep(run, balance) {
    return stepsDone(run) < breakTable(run, balance).length;
  }

  /** 다음 단계의 파괴 확률(백분율). 더 진행할 수 없으면 undefined */
  function nextBreakPercent(run, balance) {
    return canStep(run, balance) ? breakTable(run, balance)[stepsDone(run)] : undefined;
  }

  /**
   * 다음 단계의 결과 확률(백분율). 성공은 100에서 파괴·유지를 뺀 값이며 소수 첫째 자리로 반올림함
   * 더 진행할 수 없으면 undefined
   */
  function nextOutcome(run, balance) {
    if (!canStep(run, balance)) return undefined;
    const index = stepsDone(run);
    const destroy = balance[run.theme].breakPercent[index];
    const keep = balance[run.theme].keepPercent[index];
    return { success: Math.round((100 - destroy - keep) * 10) / 10, keep, destroy };
  }

  /**
   * 용수철의 다음 탱탱볼 등급 확률(백분율). 다음 당기기가 성공했을 때를 전제로 한 값이며
   * ballGradeWeights의 현재 단계 줄을 합 100으로 환산함. 더 진행할 수 없으면 undefined
   *
   * @returns {Object<string, number>|undefined} 등급 ID → 확률(소수 첫째 자리 반올림)
   * 사용처: acquire.js 용수철 진행 표시
   */
  function nextBallGradeChances(run, balance, gradeIds) {
    if (run.theme !== "spring" || !canStep(run, balance)) return undefined;
    const weights = balance.spring.ballGradeWeights[stepsDone(run)];
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return Object.fromEntries(gradeIds.map((id, i) => [id, Math.round(weights[i] / total * 1000) / 10]));
  }

  /**
   * 풍선 상자 획득 확률(백분율). 누른 횟수(유지 포함) 기준이며 표 끝을 넘으면 마지막 값을 유지함
   *
   * @param {number} clicks 이번 클릭을 포함한 누른 횟수(1부터)
   */
  function acquireChance(clicks, balance) {
    const table = balance.balloon.acquirePercent;
    return table[Math.min(clicks, table.length) - 1];
  }

  /** 배터리 충전 단계에 해당하는 등급 ID. 구간 시작 단계(gradeStartSteps)를 넘길 때마다 한 등급 오름 */
  function batteryGrade(charges, balance, gradeIds) {
    return gradeIds[balance.battery.gradeStartSteps.filter(start => charges >= start).length];
  }

  /** 멈추고 얻을 수 있는 상태인지 확인함. 한 단계도 진행하지 않았으면 얻을 수 없음 */
  function canCollect(run) {
    return stepsDone(run) > 0;
  }

  /**
   * 한 단계를 진행함. 원본 run은 바꾸지 않음
   * 난수 하나로 파괴·유지·성공을 가름: 앞쪽 구간이 파괴, 그다음 유지, 나머지가 성공임
   *
   * @returns {{run: object|null, event: string, grade?: string}}
   *   event: broken(파괴, run은 null) | max(더 진행 불가) |
   *          ball(탱탱볼 쌓임, grade) | empty(유지: 쌓이지 않음) |
   *          upgrade(배터리 등급 상승, grade) | charge(배터리 단계만 상승, grade) | same(배터리 유지, grade) |
   *          grow(풍선이 커짐, gained: 상자를 얻었는지) | keep(풍선 유지)
   */
  function step(run, rng, balance, gradeIds) {
    if (!canStep(run, balance)) return { run, event: "max" };
    const index = stepsDone(run);
    const table = balance[run.theme];
    const roll = rng() * 100;
    if (roll < table.breakPercent[index]) return { run: null, event: "broken" };
    const kept = roll < table.breakPercent[index] + table.keepPercent[index];
    if (run.theme === "spring") {
      if (kept) return { run, event: "empty" };
      const next = { ...run, pulls: run.pulls + 1 };
      const grade = pickWeighted(gradeIds.map((id, i) => [id, table.ballGradeWeights[index][i]]), rng);
      next.balls = [...run.balls, grade];
      return { run: next, event: "ball", grade };
    }
    if (run.theme === "battery") {
      if (kept) return { run, event: "same", grade: run.grade };
      const charges = run.charges + 1;
      const grade = batteryGrade(charges, balance, gradeIds);
      return { run: { ...run, charges, grade }, event: grade === run.grade ? "charge" : "upgrade", grade };
    }
    // 풍선: 누른 횟수는 유지여도 늘어남
    const clicks = run.clicks + 1;
    if (kept) return { run: { ...run, clicks }, event: "keep" };
    // 성공하면 커지고, 누른 횟수 기준의 획득 확률로 상자를 하나 얻음
    const gained = rng() * 100 < acquireChance(clicks, balance);
    return { run: { ...run, size: run.size + 1, crates: run.crates + (gained ? 1 : 0), clicks }, event: "grow", gained };
  }

  /**
   * 멈추고 진행 상태를 상자 목록으로 바꿈
   * 용수철은 쌓인 탱탱볼마다 등급 상자, 배터리는 현재 등급 상자(등급별 개수), 풍선은 진행 중 얻은 만큼의 부위 상자(0개일 수 있음)
   */
  function collect(run, balance) {
    if (run.theme === "spring") return run.balls.map(grade => ({ grade, src: "spring" }));
    if (run.theme === "battery") {
      return Array.from({ length: balance.battery.crateCountByGrade[run.grade] }, () => ({ grade: run.grade, src: "battery" }));
    }
    return Array.from({ length: run.crates }, () => ({ slot: run.slot, src: "balloon" }));
  }

  /**
   * 상자를 열어 부품 ID를 뽑음
   * 등급만 정해졌으면 그 등급 부품이 있는 부위 중 하나를 고른 뒤 모델을 뽑음
   * 부위만 정해졌으면 그 부위에 부품이 있는 등급을 가중치로 고른 뒤 모델을 뽑음
   * 수량 제한 없는 기본 부품은 뽑지 않음
   *
   * @param {object} crate 상자
   * @param {object} ctx { parts, partGrades, gradeDrawWeights, excludeIds }
   * @returns {string|undefined} 부품 ID. 조건에 맞는 부품이 없으면 undefined
   */
  function drawPart(crate, ctx, rng) {
    if (crate.id) return crate.id;
    const pool = ctx.parts.filter(part => !ctx.excludeIds.includes(part.id) && ctx.partGrades[part.id]);
    const byGrade = crate.grade ? pool.filter(part => ctx.partGrades[part.id] === crate.grade) : pool;
    let candidates = crate.slot ? byGrade.filter(part => part.fits === crate.slot) : byGrade;
    if (crate.grade && !crate.slot) {
      const slots = [...new Set(byGrade.map(part => part.fits))];
      const slot = pick(slots, rng);
      candidates = byGrade.filter(part => part.fits === slot);
    } else if (crate.slot && !crate.grade) {
      const grades = [...new Set(candidates.map(part => ctx.partGrades[part.id]))];
      const grade = pickWeighted(grades.map(id => [id, ctx.gradeDrawWeights[id]]), rng);
      candidates = candidates.filter(part => ctx.partGrades[part.id] === grade);
    }
    return candidates.length ? pick(candidates, rng).id : undefined;
  }

  return { themes, startRun, stepsDone, canStep, nextBreakPercent, nextOutcome, nextBallGradeChances, batteryGrade, acquireChance, canCollect, step, collect, drawPart };
});
