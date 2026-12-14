(function (root) {
  "use strict";

  // 등급은 part-grades.js, 부품 여부는 catalog.js 기준임. 코인 환산표와 아래 조정값은 모두 임시임.
  const config = {
    gradePrice: { common: 10, fine: 20, rare: 35, legend: 60 }, // 유료 부품 1개당 코인
    ungradedPrice: 10, // 카탈로그에 추가된 뒤 아직 등급이 배정되지 않은 부품의 임시 코인
    robotRate: 1.15, // 기본 부품을 뺀 재료값에 적용하는 제작 가산 배율
    market: {
      periodMs: 60_000, // 품목마다 같은 시각 구간에서 60초마다 갱신
      minRate: 0.70, maxRate: 1.35, // 기본가 대비 시세 범위
      stepRate: 0.06, // 누적에 쓰는 무작위 상승·하락 폭의 최댓값
      memorySteps: 10, // 오래된 변동이 빠져나가는 랜덤 워크 구간
      graphPoints: 12 // 꺾은선에 표시할 현재·과거 시세 개수
    },
    auction: {
      stepMs: 1_100, maxSteps: 12, // 입찰 판정 주기와 최대 판정 횟수
      riseChance: 0.80, // 이번 판정에서 입찰가가 오를 확률
      riseMin: 0.04, riseMax: 0.10, // 입찰이 오를 때 기본가 대비 추가 배율
      closeChance: 0.18, closeGrowth: 0.07, maxCloseChance: 0.70 // 첫 상승 낙찰 확률, 이후 상승당 증가폭, 확률 상한
    },
    crash: {
      stepMs: 800, minSteps: 2, maxSteps: 11, // 주기와 하락 판정을 시작·강제하는 단계
      riseMin: 0.08, riseMax: 0.16, // 상승 시 기본가 대비 추가 배율
      fallChance: 0.14, fallGrowth: 0.055, maxFallChance: 0.66, // 첫 하락 확률과 이후 증가폭·상한
      floorRate: 0.60, // 급락 후 기본 판매가 대비 가격 하한
      dailyLimit: 3 // 이 브라우저 저장 기준 현지 날짜당 시험 시작 횟수
    }
  };
  if (typeof module === "object" && module.exports) module.exports = config;
  else root.PhynicsSaleConfig = config;
})(globalThis);
