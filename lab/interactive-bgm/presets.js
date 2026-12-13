"use strict";

const BGM_SETTINGS = {
  controls: {
    strength: { min: 0, max: 1.5, step: 0.05, initial: 1 },
    duration: { min: 0.5, max: 2, step: 0.05, initial: 1 },
    volume: { min: 0, max: 1, step: 0.01, initial: 0.72 }
  },
  // 파라미터별 평상시 값과 변화 범위. 세 wet 경로의 합은 최대 0.72임.
  lanes: {
    low: { base: 0, min: -8, max: 9 },
    high: { base: 0, min: -12, max: 7 },
    level: { base: 1, min: 0.2, max: 1.12 },
    cutoff: { min: 320 },
    elasticDelay: { base: 0.011, min: 0.005, max: 0.017 },
    elasticWet: { base: 0, min: 0, max: 0.44 },
    impactWet: { base: 0, min: 0, max: 0.13 },
    dirtWet: { base: 0, min: 0, max: 0.15 }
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
  accent: { fromHz: 94, toHz: 44, attackMs: 6, durationMs: 85, gain: 0.15 },
  ui: { accessibleHoldMs: 650, vibrationMs: 16 },
  presets: {
    // values는 평상시 값과의 차이임. shape는 어택 이후 복귀 구간의 [진행률, 변화량 배율]임.
    heavy: {
      attackMs: 9, durationMs: 285, accent: 1,
      values: { low: 6, high: -4.5, level: -0.09 },
      shape: [[0.36, 0.46], [0.74, 0.1], [1, 0]]
    },
    light: {
      attackMs: 6, durationMs: 115, accent: 0.35,
      values: { high: 3.8, level: 0.065 },
      shape: [[0.32, -0.36], [0.65, 0.16], [1, 0]]
    },
    // 딜레이 시간 변화로 wet 신호의 피치를 흔듦. 배율이 바뀌어도 원본 재생 위치는 유지됨.
    elastic: {
      attackMs: 29, durationMs: 320, accent: 0.45,
      values: { elasticDelay: 0.0035, elasticWet: 0.38 },
      shape: [
        [0.2, { elasticDelay: -0.75, elasticWet: 0.85 }],
        [0.42, { elasticDelay: 0.4, elasticWet: 0.6 }],
        [0.68, { elasticDelay: -0.18, elasticWet: 0.3 }],
        [1, 0]
      ]
    },
    impact: {
      attackMs: 7, durationMs: 215, accent: 0.85,
      values: { low: 4, level: -0.15, dirtWet: 0.12, impactWet: 0.1 },
      shape: [[0.36, 0.46], [0.74, 0.1], [1, 0]]
    },
    glitch: {
      attackMs: 5, durationMs: 175, accent: 0.35,
      values: { level: -0.68 },
      shape: [[0.16, 1], [0.2, 0], [0.38, 0], [0.42, 0.86], [0.6, 0.86], [0.64, 0], [0.8, 0], [0.84, 0.58], [1, 0]]
    },
    pressure: { durationMs: 820, floorHz: 620, releaseMs: 220, accent: 0.45 }
  }
};
