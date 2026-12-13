"use strict";

/** 프리셋과 조절값을 허용 범위 안으로 제한함. */
function clampBgm(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** 짧은 어택과 감쇠가 있는 음표를 오프라인 컨텍스트에 예약함. */
function addLoopNote(context, type, midi, start, length, peak, attack = 0.012) {
  const voice = context.createOscillator();
  const envelope = context.createGain();
  voice.type = type;
  voice.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length - 0.01);
  envelope.gain.linearRampToValueAtTime(0, start + length);
  voice.connect(envelope).connect(context.destination);
  voice.start(start);
  voice.stop(start + length);
}

/** 피치가 내려가는 킥을 생성함. 50Hz 부근에 Heavy 비교용 저역을 확보함. */
function addLoopKick(context, start, peak) {
  const voice = context.createOscillator();
  const envelope = context.createGain();
  voice.frequency.setValueAtTime(126, start);
  voice.frequency.exponentialRampToValueAtTime(49, start + 0.065);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
  envelope.gain.linearRampToValueAtTime(0, start + 0.19);
  voice.connect(envelope).connect(context.destination);
  voice.start(start);
  voice.stop(start + 0.19);
}

/** 같은 시드에서 같은 하이햇 샘플이 나오도록 짧은 백색 잡음을 생성함. */
function makeLoopNoise(context) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.075), context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 42;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }
  return buffer;
}

/** 하이햇의 저역을 제거하고 열린 정도에 맞춰 감쇠시킴. */
function addLoopHat(context, noise, start, open) {
  const voice = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const envelope = context.createGain();
  const length = open ? 0.07 : 0.035;
  voice.buffer = noise;
  filter.type = "highpass";
  filter.frequency.value = 5800;
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(open ? 0.145 : 0.085, start + 0.003);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length - 0.005);
  envelope.gain.linearRampToValueAtTime(0, start + length);
  voice.connect(filter).connect(envelope).connect(context.destination);
  voice.start(start);
  voice.stop(start + length);
}

/** 4마디 오리지널 루프를 AudioBuffer 하나로 렌더함. 모든 음을 루프 경계 전에 감쇠시킴. */
function renderDefaultBgm() {
  const { bpm, bars, sampleRate } = BGM_SETTINGS.loop;
  const length = Math.round(sampleRate * bars * 4 * 60 / bpm);
  const context = new OfflineAudioContext(1, length, sampleRate);
  const beat = length / sampleRate / (bars * 4);
  const noise = makeLoopNoise(context);
  // 베이스는 D–B♭–F–C, 멜로디 배열은 8분음표 위치와 MIDI 음 번호임.
  const roots = [38, 34, 41, 36];
  const melody = [
    [[0, 69], [2, 74], [3, 72], [5, 69], [7, 65]],
    [[0, 65], [2, 70], [4, 74], [6, 72]],
    [[0, 69], [1, 72], [3, 77], [5, 76], [6, 72]],
    [[0, 67], [2, 72], [4, 76], [6, 74], [7, 72]]
  ];
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4 * beat;
    for (const [offset, peak] of [[0, 0.57], [1.5, 0.4], [2, 0.52], [3.5, 0.3]]) {
      addLoopKick(context, start + offset * beat, peak);
    }
    for (const [offset, interval, lengthInBeats] of [[0, 0, 0.72], [1, 0, 0.36], [1.75, 7, 0.34], [2.5, 0, 0.6], [3.25, 12, 0.5]]) {
      const time = start + offset * beat;
      addLoopNote(context, "triangle", roots[bar] + interval, time, lengthInBeats * beat, 0.235, 0.018);
    }
    for (let eighth = 0; eighth < 8; eighth++) {
      addLoopHat(context, noise, start + eighth * beat / 2, eighth % 2 === 1);
    }
    for (const [eighth, midi] of melody[bar]) {
      const time = start + eighth * beat / 2;
      addLoopNote(context, "triangle", midi, time, beat * 0.38, 0.11);
      addLoopNote(context, "sine", midi + 12, time, beat * 0.27, 0.027);
    }
  }
  return context.startRendering();
}

class BgmEffectController {
  /** 재생 또는 오프라인 컨텍스트에 연결할 오디오 그래프와 자동화 상태를 구성함. */
  constructor(context, destination = context.destination) {
    const { mix, lanes, controls } = BGM_SETTINGS;
    this.context = context;
    this.mode = "B";
    const low = context.createBiquadFilter();
    const high = context.createBiquadFilter();
    const cutoff = context.createBiquadFilter();
    const level = context.createGain();
    const dry = context.createGain();
    const elastic = context.createDelay();
    const elasticWet = context.createGain();
    const impact = context.createDelay();
    const impactWet = context.createGain();
    const dirt = context.createWaveShaper();
    const dirtWet = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const limiter = context.createWaveShaper();
    this.master = context.createGain();
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.input = low;
    low.type = "lowshelf";
    low.frequency.value = mix.lowHz;
    high.type = "highshelf";
    high.frequency.value = mix.highHz;
    cutoff.type = "lowpass";
    cutoff.Q.value = 0;
    impact.delayTime.value = mix.impactDelaySeconds;
    dirt.curve = this.makeCurve(sample => Math.tanh(sample * mix.dirtDrive) / mix.dirtDrive);
    dirt.oversample = "2x";
    // 컴프레서 뒤에서 큰 피크만 부드럽게 제한함. 평상시 레벨은 선형 통과함.
    limiter.curve = this.makeCurve(sample => {
      const magnitude = Math.abs(sample);
      if (magnitude <= mix.ceilingKnee) return sample;
      const progress = (magnitude - mix.ceilingKnee) / (1 - mix.ceilingKnee);
      const limited = mix.ceilingKnee + (mix.ceiling - mix.ceilingKnee) * progress * (2 - progress);
      return Math.sign(sample) * limited;
    });
    for (const [name, value] of Object.entries(mix.compressor)) compressor[name].value = value;
    this.master.gain.value = controls.volume.initial;
    low.connect(high).connect(cutoff).connect(level);
    level.connect(dry).connect(compressor);
    level.connect(elastic).connect(elasticWet).connect(compressor);
    level.connect(impact).connect(impactWet).connect(compressor);
    level.connect(dirt).connect(dirtWet).connect(compressor);
    compressor.connect(limiter).connect(this.master).connect(this.analyser).connect(destination);
    // Nyquist에서 저역통과 필터가 원본을 통과시킴. Pressure에서만 cutoff를 내림.
    const nyquist = context.sampleRate / 2;
    this.lanes = {
      low: this.makeLane(low.gain, lanes.low),
      high: this.makeLane(high.gain, lanes.high),
      level: this.makeLane(level.gain, lanes.level),
      cutoff: this.makeLane(cutoff.frequency, { ...lanes.cutoff, base: nyquist, max: nyquist }, true),
      elasticDelay: this.makeLane(elastic.delayTime, lanes.elasticDelay),
      elasticWet: this.makeLane(elasticWet.gain, lanes.elasticWet),
      impactWet: this.makeLane(impactWet.gain, lanes.impactWet),
      dirtWet: this.makeLane(dirtWet.gain, lanes.dirtWet),
      dry: this.makeLane(dry.gain, { base: 1, min: 0, max: 1 }),
      volume: this.makeLane(this.master.gain, { ...controls.volume, base: controls.volume.initial })
    };
    this.neutral = {};
    for (const [name, lane] of Object.entries(this.lanes)) {
      if (name !== "volume") this.neutral[name] = lane.base;
    }
    this.compressor = compressor;
    this.accentVoice = null;
    this.pressureDuration = null;
  }

  /** WaveShaperNode가 사용할 전달 곡선을 생성함. */
  makeCurve(transform) {
    const curve = new Float32Array(2049);
    for (let index = 0; index < curve.length; index++) {
      curve[index] = transform(2 * index / (curve.length - 1) - 1);
    }
    return curve;
  }

  /** AudioParam의 범위와 현재 자동화 구간을 보관함. */
  makeLane(param, { base, min, max }, exponential = false) {
    param.value = base;
    return { param, base, min, max, exponential, points: [[0, base]] };
  }

  /** 지원하지 않는 브라우저에서도 진행 중 램프의 값을 이어받도록 예약 시각의 값을 계산함. */
  laneValue(lane, time) {
    const { points, exponential } = lane;
    for (let index = 1; index < points.length; index++) {
      const [end, target] = points[index];
      if (time >= end) continue;
      const [start, value] = points[index - 1];
      const progress = clampBgm((time - start) / (end - start), 0, 1);
      return exponential ? value * (target / value) ** progress : value + (target - value) * progress;
    }
    return points.at(-1)[1];
  }

  /** 이전 램프를 현재 값에서 끊고 새 램프를 예약함. */
  automate(lane, time, points) {
    const { param, exponential } = lane;
    const value = this.laneValue(lane, time);
    if (typeof param.cancelAndHoldAtTime === "function") {
      param.cancelAndHoldAtTime(time);
    } else {
      param.cancelScheduledValues(time);
    }
    // 직전 예약이 이미 끝났을 때도 새 램프의 시작 시각을 명시함.
    param.setValueAtTime(value, time);
    for (const [end, target] of points) {
      if (exponential) param.exponentialRampToValueAtTime(target, end);
      else param.linearRampToValueAtTime(target, end);
    }
    lane.points = [[time, value], ...points];
  }

  /** 최신 효과만 사용하고 dry/wet 합을 1로 유지함. */
  schedule(time, frames) {
    for (const [, values] of frames) {
      values.dry = 1 - values.elasticWet - values.impactWet - values.dirtWet;
    }
    for (const name of Object.keys(this.neutral)) {
      this.automate(this.lanes[name], time, frames.map(([end, values]) => [end, values[name]]));
    }
  }

  /** 프리셋 변화량을 강도와 감쇠 비율에 맞춰 절대값으로 변환함. */
  effectValues(preset, strength, factor) {
    const values = { ...this.neutral };
    for (const [name, delta] of Object.entries(preset.values)) {
      const lane = this.lanes[name];
      const weight = typeof factor === "number" ? factor : factor[name];
      values[name] = clampBgm(lane.base + delta * strength * weight, lane.min, lane.max);
    }
    return values;
  }

  /** 모드 B/C에서 즉시 효과를 예약함. UI가 사용할 예상 지속시간(ms)을 반환함. */
  apply(effect, strength, duration, time = this.context.currentTime) {
    const preset = BGM_SETTINGS.presets[effect];
    const durationMs = preset.durationMs * duration;
    if (this.mode === "A") return durationMs;
    this.pressureDuration = null;
    if (effect === "pressure") {
      const lane = this.lanes.cutoff;
      // cutoff는 비율로 내려야 홀드 구간 전체에 걸쳐 변화가 들림.
      const cutoff = clampBgm(lane.base * (preset.floorHz / lane.base) ** strength, lane.min, lane.max);
      this.pressureDuration = duration;
      const settle = time + BGM_SETTINGS.mix.rampMs / 1000;
      this.schedule(time, [
        [settle, { ...this.neutral, cutoff: this.laneValue(lane, time) }],
        [time + durationMs / 1000, { ...this.neutral, cutoff }]
      ]);
    } else {
      const attack = time + preset.attackMs / 1000;
      const tail = (durationMs - preset.attackMs) / 1000;
      const frames = [[attack, this.effectValues(preset, strength, 1)]];
      for (const [position, factor] of preset.shape) {
        frames.push([attack + position * tail, this.effectValues(preset, strength, factor)]);
      }
      this.schedule(time, frames);
    }
    if (this.mode === "C") this.playAccent(preset.accent * strength, time);
    return durationMs;
  }

  /** Pressure가 적용되었을 때만 현재 cutoff에서 평상시 값으로 복귀함. */
  releasePressure(time = this.context.currentTime) {
    if (this.pressureDuration === null) return;
    const releaseMs = BGM_SETTINGS.presets.pressure.releaseMs * this.pressureDuration;
    this.pressureDuration = null;
    this.schedule(time, [[time + releaseMs / 1000, { ...this.neutral }]]);
  }

  /** 효과 예약과 보강음을 짧게 감쇠시킴. 컨텍스트나 BGM 소스는 건드리지 않음. */
  reset(time = this.context.currentTime) {
    this.pressureDuration = null;
    this.schedule(time, [[time + BGM_SETTINGS.mix.rampMs / 1000, { ...this.neutral }]]);
    this.stopAccent(time);
  }

  /** 비교 모드를 바꾸면서 직전 모드의 오디오 효과를 해제함. */
  setMode(mode) {
    if (mode === this.mode) return;
    this.reset();
    this.mode = mode;
  }

  /** 마스터 음량을 짧은 램프로 변경함. */
  setVolume(volume) {
    const time = this.context.currentTime;
    const lane = this.lanes.volume;
    this.automate(lane, time, [[time + BGM_SETTINGS.mix.rampMs / 1000, clampBgm(volume, lane.min, lane.max)]]);
  }

  /** C 모드에서만 재생할 짧은 저주파 보강음을 생성함. */
  playAccent(strength, time) {
    this.stopAccent(time);
    if (strength <= 0) return;
    const { fromHz, toHz, attackMs, durationMs, gain } = BGM_SETTINGS.accent;
    const voice = this.context.createOscillator();
    const envelope = this.context.createGain();
    const lane = this.makeLane(envelope.gain, { base: 0, min: 0, max: 1 });
    const end = time + durationMs / 1000;
    voice.frequency.setValueAtTime(fromHz, time);
    voice.frequency.exponentialRampToValueAtTime(toHz, end);
    this.automate(lane, time, [[time + attackMs / 1000, gain * strength], [end, 0]]);
    voice.connect(envelope).connect(this.compressor);
    voice.start(time);
    voice.stop(end);
    this.accentVoice = { voice, lane, end };
  }

  /** 빠른 연속 클릭이나 모드 전환 시 직전 보강음을 짧게 줄임. */
  stopAccent(time) {
    const accent = this.accentVoice;
    this.accentVoice = null;
    if (!accent || time >= accent.end) return;
    const end = Math.min(accent.end, time + BGM_SETTINGS.mix.rampMs / 1000);
    this.automate(accent.lane, time, [[end, 0]]);
    accent.voice.stop(end);
  }

  /** 표시 시점에 해당하는 EQ, 레벨, cutoff 등 파라미터의 예정값을 반환함. */
  getValues(time = this.context.currentTime) {
    const values = {};
    for (const [name, lane] of Object.entries(this.lanes)) values[name] = this.laneValue(lane, time);
    return values;
  }
}

class BgmEngine {
  /** UI와 독립적으로 컨텍스트, 루프, 효과 그래프를 관리함. */
  constructor() {
    this.context = new AudioContext();
    this.effects = new BgmEffectController(this.context);
    this.buffer = null;
    this.defaultLoop = null;
    this.source = null;
  }

  /** 기본 루프를 한 번만 렌더하고 음원 전환 시에도 버퍼를 재사용함. */
  loadDefault() {
    this.defaultLoop ??= renderDefaultBgm();
    return this.defaultLoop;
  }

  /** 첫 사용자 제스처에서 컨텍스트를 재개하고 소스가 없을 때만 재생을 시작함. */
  async play() {
    const resumed = this.context.resume();
    const [buffer] = await Promise.all([this.buffer || this.loadDefault(), resumed]);
    if (!this.source) this.startSource(this.buffer || buffer);
  }

  /** 소스의 위치를 보존한 채 컨텍스트를 일시정지함. */
  pause() {
    this.effects.reset();
    return this.context.suspend();
  }

  /** 디코딩된 음원으로 교체함. 첫 재생 전이면 버퍼만 지정함. */
  setBuffer(buffer) {
    this.buffer = buffer;
    if (!this.source || this.source.buffer === buffer) return;
    this.effects.reset();
    this.source.stop();
    this.source.disconnect();
    this.startSource(buffer);
  }

  /** 첫 재생과 명시적인 음원 교체에서만 반복 소스를 생성함. */
  startSource(buffer) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.effects.input);
    source.start();
    this.buffer = buffer;
    this.source = source;
  }
}
