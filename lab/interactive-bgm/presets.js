"use strict";

const BGM_SETTINGS = {
  controls: {
    strength: { min: 0, max: 2.5, step: 0.05, initial: 1.4 },
    duration: { min: 0.5, max: 2, step: 0.05, initial: 1 },
    volume: { min: 0, max: 1, step: 0.01, initial: 0.72 }
  },
  // 파라미터별 평상시 값과 변화 범위. 세 wet 경로의 합은 최대 0.72임.
  lanes: {
    low: { base: 0, min: -10, max: 20 },
    high: { base: 0, min: -26, max: 14 },
    level: { base: 1, min: 0.04, max: 1.3 },
    cutoff: { min: 200 },
    elasticDelay: { base: 0.011, min: 0.005, max: 0.017 },
    elasticWet: { base: 0, min: 0, max: 0.75 },
    impactWet: { base: 0, min: 0, max: 0.35 },
    dirtWet: { base: 0, min: 0, max: 0.4 }
  },
  mix: {
    lowHz: 155,
    highHz: 2800,
    impactDelaySeconds: 0.031,
    rampMs: 12,
    compressor: { threshold: -12, knee: 12, ratio: 10, attack: 0.003, release: 0.16 },
    ceiling: 0.98,
    ceilingKnee: 0.8,
    dirtDrive: 2.6
  },
  loop: { bpm: 112, bars: 4, sampleRate: 44100 },
  accent: { fromHz: 110, toHz: 40, attackMs: 4, durationMs: 150, gain: 0.55 },
  ui: { accessibleHoldMs: 650, vibrationMs: 16 },
  presets: {
    // values는 평상시 값과의 차이임. shape는 어택 이후 복귀 구간의 [진행률, 변화량 배율]임.
    // 사용자 피드백으로 변화량을 크게 키움: 눌림(볼륨 하강+고역 감쇠+저역 상승) 뒤 튀어 오르며 복귀함.
    heavy: {
      attackMs: 4, durationMs: 460, accent: 1,
      values: { low: 15, high: -20, level: -0.6 },
      shape: [
        [0.16, { low: 1, high: 1, level: 1 }],
        [0.42, { low: 0.7, high: 0.55, level: -0.35 }],
        [0.7, { low: 0.3, high: 0.2, level: 0.12 }],
        [1, 0]
      ]
    },
    light: {
      attackMs: 3, durationMs: 150, accent: 0.5,
      values: { high: 11, level: -0.3 },
      shape: [
        [0.3, { high: 0.7, level: -0.6 }],
        [0.62, { high: 0.25, level: 0.45 }],
        [1, 0]
      ]
    },
    // 딜레이 시간 변화로 wet 신호의 피치를 흔듦. 배율이 바뀌어도 원본 재생 위치는 유지됨.
    elastic: {
      attackMs: 22, durationMs: 520, accent: 0.6,
      values: { elasticDelay: 0.006, elasticWet: 0.6, level: -0.25 },
      shape: [
        [0.2, { elasticDelay: -0.9, elasticWet: 1, level: 1 }],
        [0.42, { elasticDelay: 0.7, elasticWet: 0.85, level: -0.5 }],
        [0.66, { elasticDelay: -0.4, elasticWet: 0.5, level: 0.3 }],
        [1, 0]
      ]
    },
    impact: {
      attackMs: 3, durationMs: 340, accent: 1,
      values: { low: 14, level: -0.4, dirtWet: 0.3, impactWet: 0.3 },
      shape: [
        [0.2, { low: 1, level: 1, dirtWet: 1, impactWet: 1 }],
        [0.45, { low: 0.6, level: -0.5, dirtWet: 0.6, impactWet: 0.85 }],
        [0.75, { low: 0.2, level: 0.2, dirtWet: 0.2, impactWet: 0.4 }],
        [1, 0]
      ]
    },
    glitch: {
      attackMs: 4, durationMs: 230, accent: 0.4,
      values: { level: -1, high: -10 },
      shape: [
        [0.16, 1], [0.2, 0], [0.38, 0], [0.42, 0.9], [0.6, 0.9], [0.64, 0], [0.8, 0], [0.84, 0.65], [1, 0]
      ]
    },
    pressure: { durationMs: 700, floorHz: 260, releaseMs: 260, accent: 0.6 }
  }
};
