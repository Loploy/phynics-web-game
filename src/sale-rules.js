/** 판매가·시간 경과·정산을 DOM과 저장소 없이 계산함. */
(function (root) {
  "use strict";

  const node = typeof module === "object" && module.exports;
  const config = node ? require("./sale-config.js") : root.PhynicsSaleConfig;
  const { removeRobot } = node ? require("./craft-rules.js") : root.PhynicsCraftRules;

  /** 부품표의 등급을 임시 코인 가격으로 환산함. */
  function partPrice(id, grades) {
    return config.gradePrice[grades[id]] ?? config.ungradedPrice;
  }

  /** 제작에 소비된 재료만 평가함. 기본 부품만 장착한 로봇은 0코인임. */
  function robotPrice(materials, grades) {
    const total = Object.entries(materials).reduce((sum, [id, count]) => sum + partPrice(id, grades) * count, 0);
    return Math.round(total * config.robotRate);
  }

  /** 가격 배율을 총 판매 수량에 적용해 정수 코인으로 표시함. */
  function totalPrice(unitPrice, quantity, rate = 1) {
    return Math.round(unitPrice * quantity * rate);
  }

  /** 문자열 키의 해시를 0 이상 1 미만의 재현 가능한 난수로 바꿈. */
  function seededRoll(key) {
    let hash = 2166136261;
    for (let index = 0; index < key.length; index++) {
      hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
    }
    hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
    hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
    return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000;
  }

  /** 최근 증감분을 누적한 시세를 반환함. 항목과 시각이 같으면 새로고침해도 같은 값임. */
  function marketRate(key, tick) {
    const { minRate, maxRate, stepRate, memorySteps } = config.market;
    let rate = (minRate + maxRate) / 2;
    // 오래된 증감분이 하나씩 빠지므로 구간 경계에서 시세가 초기화되지 않음.
    for (let offset = 0; offset < memorySteps; offset++) {
      rate += (seededRoll(`market|${key}|${tick - offset}`) * 2 - 1) * stepRate;
    }
    return Math.min(maxRate, Math.max(minRate, rate));
  }

  /** 현재 시세로 끝나는 그래프의 단가 목록을 반환함. */
  function marketHistory(key, unitPrice, now) {
    const tick = Math.floor(now / config.market.periodMs);
    const low = Math.ceil(unitPrice * config.market.minRate);
    const high = Math.max(low, Math.floor(unitPrice * config.market.maxRate));
    const history = [];
    for (let offset = config.market.graphPoints - 1; offset >= 0; offset--) {
      const quote = totalPrice(unitPrice, 1, marketRate(key, tick - offset));
      history.push(Math.max(low, Math.min(high, quote)));
    }
    return history;
  }

  /** 경매 한 단계의 입찰 여부와 상승 직후의 낙찰 여부를 결정함. */
  function auctionStep(previous, step, roll) {
    const rule = config.auction;
    let { rate, rises } = previous;
    let settled = step >= rule.maxSteps;
    if (roll("bid") < rule.riseChance) {
      rate += rule.riseMin + (rule.riseMax - rule.riseMin) * roll("rise");
      rises++;
      const chance = Math.min(rule.maxCloseChance, rule.closeChance + (rises - 1) * rule.closeGrowth);
      settled ||= roll("close") < chance;
    }
    return { rate, rises, phase: settled ? "settled" : "live" };
  }

  /** 도박형 판매 한 단계에서 상승하거나 설정된 하한으로 급락함. */
  function crashStep(previous, step, roll) {
    const rule = config.crash;
    const chance = Math.min(rule.maxFallChance, rule.fallChance + (step - rule.minSteps) * rule.fallGrowth);
    if (step >= rule.maxSteps || (step >= rule.minSteps && roll("fall") < chance)) {
      return { rate: rule.floorRate, phase: "crashed" };
    }
    const rise = rule.riseMin + (rule.riseMax - rule.riseMin) * roll("rise");
    return { rate: previous.rate + rise, phase: "live" };
  }

  /** 저장된 시드와 시작 시각으로 현재 가격과 종료 여부를 재현함. */
  function timedQuote(order, now, random = seededRoll) {
    const { stepMs, maxSteps } = config[order.mode];
    const steps = Math.min(maxSteps, Math.floor(Math.max(0, now - order.startedAt) / stepMs));
    const advance = order.mode === "auction" ? auctionStep : crashStep;
    let progress = { rate: 1, rises: 0, phase: "live" };
    for (let step = 1; step <= steps && progress.phase === "live"; step++) {
      /** 판정 종류마다 독립된 난수를 생성함. */
      const roll = purpose => random(`${order.seed}|${order.mode}|${step}|${purpose}`);
      progress = advance(progress, step, roll);
    }
    const { rate, phase } = progress;
    // 하한에 도달하면 코인 단위로 올림해 실제 지급액이 지정 하한 아래로 내려가지 않게 함.
    const amount = phase === "crashed" ? Math.ceil(order.unitPrice * order.quantity * rate)
      : totalPrice(order.unitPrice, order.quantity, rate);
    return { amount, phase, nextAt: order.startedAt + (steps + 1) * stepMs };
  }

  /** 브라우저의 현지 날짜를 하루 제한에 쓰는 키로 바꿈. */
  function dayKey(now) {
    const date = new Date(now);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
  }

  /** 당일 시험 시작 횟수를 계산함. 날짜가 바뀌면 초기화함. */
  function remainingCrashes(sale, now) {
    const used = sale?.day === dayKey(now) ? sale.crashStarts : 0;
    return Math.max(0, config.crash.dailyLimit - used);
  }

  /** 거래 대상이 현재 보유 목록에 있고 수량이 충분한지 확인함. */
  function canSell(state, { kind, id, quantity }) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return false;
    return kind === "part" ? (state.counts[id] ?? 0) >= quantity
      : kind === "robot" && quantity === 1 && state.robots.some(robot => robot.id === id);
  }

  /** 코인과 보유 목록을 하나의 새 상태로 바꿈. 검증 실패 시 원본을 유지함. */
  function settleSale(state, order, amount) {
    const coins = (state.coins ?? 0) + amount;
    if (!canSell(state, order) || !Number.isSafeInteger(amount) || amount < 1 || !Number.isSafeInteger(coins)) return null;
    if (order.kind === "robot") return { ...removeRobot(state, order.id), coins };
    const counts = { ...state.counts, [order.id]: state.counts[order.id] - order.quantity };
    if (!counts[order.id]) delete counts[order.id];
    return { ...state, coins, counts };
  }

  /** 이전 저장은 그대로 읽고, 새 판매 기록은 정상 형식의 제한과 예약만 복원함. */
  function restoreSale(sale) {
    if (!sale || typeof sale !== "object") return undefined;
    const next = { crashStarts: 0 };
    if (typeof sale.day === "string" && /^\d{4}-\d{1,2}-\d{1,2}$/.test(sale.day)
        && Number.isSafeInteger(sale.crashStarts) && sale.crashStarts >= 0) {
      next.day = sale.day;
      next.crashStarts = sale.crashStarts;
    }
    const active = sale.active;
    if (["auction", "crash"].includes(active?.mode) && ["part", "robot"].includes(active.kind)
        && typeof active.id === "string" && active.id && Number.isSafeInteger(active.quantity) && active.quantity > 0
        && Number.isSafeInteger(active.unitPrice) && active.unitPrice > 0
        && Number.isSafeInteger(active.startedAt) && active.startedAt >= 0
        && Number.isSafeInteger(active.seed) && active.seed >= 0) {
      const { mode, kind, id, quantity, unitPrice, startedAt, seed } = active;
      next.active = { mode, kind, id, quantity, unitPrice, startedAt, seed };
    }
    return next;
  }

  const rules = { partPrice, robotPrice, totalPrice, marketRate, marketHistory, auctionStep, crashStep, timedQuote,
    dayKey, remainingCrashes, canSell, settleSale, restoreSale };
  if (node) module.exports = rules;
  else root.PhynicsSaleRules = rules;
})(globalThis);
