/** 캠프 로봇의 방치 수익과 정산 주기를 관리함. */
(function (root) {
  "use strict";

  const config = {
    // 부품 하나의 초당 코인. ID별 값이 기본 지급 및 등급별 값보다 우선함.
    coinsPerSecondByPart: {},
    freeCoinsPerSecond: 0.005,
    coinsPerSecondByGrade: { common: 0.01, fine: 0.02, rare: 0.04, legend: 0.08 },

    // 같은 등급 기준을 여럿 충족하면 그 로봇에 가장 큰 등급 보너스 한 번만 적용함.
    sameGradeBonuses: [{ count: 3, rate: 0.10 }, { count: 5, rate: 0.25 }],
    legendBonus: 0.10, // 전설 부품이 하나 이상이면 한 번 적용함.
    pairBonus: 0.05, // 장착한 목록의 짝꿍 한 쌍당 더하는 비율임.
    pairs: [
      ["robot-arm", "claw"],
      ["sensor", "conversation"],
      ["sealed", "underwater"],
      ["low-body", "camera-light"],
      ["loader-body", "loader-arm"],
      ["heavy", "carrier-pack"],
      ["guide-head", "speaker-pack"],
      ["drone", "propeller"],
      ["rex-body", "rex-tail"],
      ["brachio-head", "brachio-body"],
    ],

    offlineCapMinutes: 10, // 접속을 끊은 동안 인정하는 최대 분. null이면 무제한임.
    tickMs: 500, // 접속 중 정수 코인 지급 여부를 확인하는 간격임.
  };

  if (typeof module === "object" && module.exports) module.exports = config;
  else root.PhynicsIdleConfig = config;
})(globalThis);
