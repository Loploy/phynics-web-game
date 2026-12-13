/** 네 마스코트의 로딩용 관절 애니메이션과 공용 WebGL 캔버스를 관리함 */
(() => {
  "use strict";

  // 압축 응답의 스트림은 브라우저가 푼 바이트를 내보내므로 원본 GLB 크기를 사용함.
  const glbSizes = { core: 506180, pulse: 1106108, nutty: 522132, spani: 726576 };
  const clipNames = new Set(["run", "cheer", "idle"]);
  // 스프라이트 제작에 쓰인 Blender 평행 카메라와 512px 원본의 크롭 영역을 적용함.
  const spriteCamera = { yaw: Math.atan2(-4, 8.2), pitch: Math.atan2(3.2 - 1.57, Math.hypot(4, 8.2)), zoom: 1 };
  const spriteFraming = { camera: spriteCamera, centerY: 0, fitRadius: Math.hypot(4, 8.2, 3.2 - 1.57) };
  const cropWidth = 400;
  const originX = 256 - 52;
  const sourceScale = 512 / 3.62;
  const originAboveBottom = 489 - (256 + 1.57 * Math.cos(spriteCamera.pitch) * sourceScale);
  // GLB의 달리기 32프레임 중 스프라이트와 동일한 중앙 16프레임을 반복함.
  const runStartSec = 8 / 24;
  const runLoopSec = 16 / 24;
  // 비교 화면 B와 같은 0.3초 블렌드. cheer의 24fps 준비·정점·착지 키를 사용함.
  const blendSec = 0.3;
  const crouchSec = 6 / 24;
  const apexSec = 13 / 24;
  const hangSec = 18 / 24;
  const landSec = 25 / 24;
  // 60fps의 16.7ms 중 합성과 입력 처리를 위한 여유를 둠. 60프레임 평균이 0.5초간 초과할 때 전환함.
  const frameWindow = 60;
  const frameBudgetMs = 14;
  const overBudgetMs = 500;

  /** 두 수 사이를 선형 보간함 */
  function lerp(from, to, weight) {
    return from + (to - from) * weight;
  }

  /** 전환의 양 끝에서 가중치 변화가 부드러워지도록 보간함 */
  function smooth(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  /** 로컬 이동과 크기는 선형으로, 회전은 최단 경로 slerp로 블렌드함 */
  function blendPoses(engine, from, to, weight) {
    return from.map((joint, index) => {
      const target = to[index];
      return {
        t: joint.t.map((value, axis) => lerp(value, target.t[axis], weight)),
        q: engine.slerp(joint.q, target.q, weight),
        s: joint.s.map((value, axis) => lerp(value, target.s[axis], weight)),
      };
    });
  }

  /** GLB를 읽으면서 브라우저가 해제한 바이트를 진행률에 반영함 */
  async function fetchModel(id, signal, downloads) {
    const response = await fetch(`assets/mascots/${id}/${id}.glb`, { signal });
    if (!response.ok) throw new Error(`${id} GLB: HTTP ${response.status}`);
    let body = response;
    if (response.body && typeof TransformStream === "function") {
      body = new Response(response.body.pipeThrough(new TransformStream({
        /** 읽은 청크를 그대로 전달함 */
        transform(chunk, controller) {
          downloads[id] += chunk.byteLength;
          controller.enqueue(chunk);
        },
      })));
    }
    const buffer = await body.arrayBuffer();
    downloads[id] = glbSizes[id];
    return buffer;
  }

  /** 지연 스크립트의 엔진을 기다리는 동안 GLB는 병렬로 읽음 */
  function waitForEngine() {
    if (document.readyState === "loading") {
      return new Promise(resolve => {
        document.addEventListener("DOMContentLoaded", () => resolve(window.PhynicsMascotEngine), { once: true });
      });
    }
    return Promise.resolve(window.PhynicsMascotEngine);
  }

  const engineReady = waitForEngine();

  /** 점프 한 번의 진행(0~1)을 cheer의 도약·착지 시각으로 옮김. 반복 점프에서 착지가 다음 준비로 끊기지 않게 끝 구간에서 준비 자세로 되돌림 */
  function loopCheerPose(engine, scene, progress) {
    const time = progress < 0.5
      ? lerp(crouchSec, apexSec, progress * 2)
      : lerp(apexSec, landSec, progress * 2 - 1);
    const pose = sampleCheer(engine, scene, time);
    // 마지막 15%는 착지 자세에서 다음 점프의 웅크린 준비 자세로 부드럽게 이어 붙임
    const returnStart = 0.85;
    if (progress <= returnStart) return pose;
    const ready = sampleCheer(engine, scene, crouchSec);
    return blendPoses(engine, pose, ready, smooth((progress - returnStart) / (1 - returnStart)));
  }

  /** 로딩의 첫 점프 시각을 cheer의 준비·도약·착지 시각으로 옮김 */
  function cheerTime(afterArrival, liftOff, hopSec) {
    if (afterArrival < liftOff) return crouchSec * (afterArrival / liftOff);
    const progress = (afterArrival - liftOff) / hopSec;
    return progress < 0.5
      ? lerp(crouchSec, apexSec, progress * 2)
      : lerp(apexSec, landSec, progress * 2 - 1);
  }

  /** GLB의 도약 이동만 빼서 기존 26px 화면 점프와 중복되지 않게 함 */
  function sampleCheer(engine, scene, time) {
    const pose = engine.poseAt(scene.model, scene.cheer, time);
    // Blender cheer의 lift 키. PULSE의 wave 관절도 body와 같은 높이만큼 이동함.
    let lift = 0;
    if (time > crouchSec && time < landSec) {
      if (time <= apexSec) lift = 0.35 * smooth((time - crouchSec) / (apexSec - crouchSec));
      else if (time <= hangSec) lift = lerp(0.35, 0.29, smooth((time - apexSec) / (hangSec - apexSec)));
      else lift = 0.29 * (1 - smooth((time - hangSec) / (landSec - hangSec)));
    }
    if (lift) {
      for (const index of scene.liftJoints) {
        const [x, y, z] = pose[index].t;
        pose[index].t = [x, y - lift, z];
      }
    }
    return pose;
  }

  /**
   * 점프 한 번과 쉬는 시간으로 이루어진 한 주기를 샘플링함.
   * 쉬는 동안은 idle 클립(숨 쉬는 동작)을 보여 주고, 앞뒤 20%는 웅크린 준비 자세와 이어 붙여 끊김을 막음.
   * idle 시작 시각은 주자별로 어긋나게 해 다 같이 숨 쉬지 않게 함.
   */
  function sampleHopCycle(engine, scene, frame, time, phase, hopSec, restSec) {
    if (phase < hopSec) return loopCheerPose(engine, scene, phase / hopSec);
    const progress = (phase - hopSec) / restSec;
    const { model, idle } = scene;
    const breathing = engine.poseAt(model, idle, (time + frame.order * 0.6) % idle.duration);
    const edge = 0.2;
    if (progress >= edge && progress <= 1 - edge) return breathing;
    const ready = loopCheerPose(engine, scene, 1);
    const weight = progress < edge ? smooth(progress / edge) : smooth(1 - (progress - (1 - edge)) / edge);
    return blendPoses(engine, ready, breathing, weight);
  }

  /** 주자별 속도로 달리기를 샘플링하고 도착 후 cheer와 idle로 이어 줌 */
  function samplePose(engine, scene, frame, time, afterArrival, liftOff, hopSec, restSec) {
    const { model, run, idle } = scene;
    const runTime = runStartSec + (time * frame.speed) % runLoopSec;
    if (afterArrival < 0) return engine.poseAt(model, run, runTime);
    // 도착 뒤에는 점프를 멈추지 않고 반복함(터치로 시작할 때까지)
    const sinceLiftOff = afterArrival - liftOff;
    const jump = sinceLiftOff < 0
      ? sampleCheer(engine, scene, cheerTime(afterArrival, liftOff, hopSec))
      : sampleHopCycle(engine, scene, frame, time, sinceLiftOff % (hopSec + restSec), hopSec, restSec);
    if (afterArrival >= blendSec) return jump;
    const running = engine.poseAt(model, run, runTime);
    return blendPoses(engine, running, jump, smooth(afterArrival / blendSec));
  }

  /** 로딩 화면이 공유하는 WebGL 리소스와 다운로드 상태를 만듦 */
  function createRenderer(root, mascots, { arriveSec, hopRate, hopRestSec, hopHeight, hopDelaySec, forceGl }) {
    const canvas = root.querySelector("#loading-mascots-gl");
    const downloads = Object.fromEntries(mascots.map(({ id }) => [id, 0]));
    const totalBytes = Object.values(glbSizes).reduce((sum, bytes) => sum + bytes, 0);
    const frames = new Float64Array(frameWindow);
    const scenes = new Map();
    const hopSec = Math.PI / hopRate;
    let state = "idle";
    let engine, resources, controller;
    let count, slot, total, slowSince;

    /** 새 로딩 또는 숨겨진 탭에서 복귀할 때 프레임 측정 구간을 다시 시작함 */
    function resetTiming() {
      count = slot = total = 0;
      slowSince = undefined;
    }

    /** WebGL 표시를 중지하고 현재 프레임 위치의 스프라이트로 복귀함 */
    function fallback() {
      state = "failed";
      controller?.abort();
      root.classList.remove("ld-gl");
      canvas.hidden = true;
      if (resources) {
        const { gl, program } = resources;
        for (const { buffers } of scenes.values()) {
          for (const { position, normal, index } of buffers) {
            gl.deleteBuffer(position);
            gl.deleteBuffer(normal);
            gl.deleteBuffer(index);
          }
        }
        gl.deleteProgram(program);
      }
      scenes.clear();
      resources = undefined;
    }

    /** 첫 표시와 동시에 네 GLB를 요청함. 실패한 로딩은 스프라이트로 마침 */
    async function prepare() {
      if (state !== "idle") return;
      state = "loading";
      try {
        // 엔진은 defer로 실행됨. 같은 캔버스의 컨텍스트를 먼저 열어 지원 여부를 확인함.
        const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
        if (!gl || gl.isContextLost()) throw new Error("WebGL 없음");
        controller = new AbortController();
        const buffersReady = Promise.all(mascots.map(({ id }) => fetchModel(id, controller.signal, downloads)));
        const [loadedEngine, files] = await Promise.all([engineReady, buffersReady]);
        if (state !== "loading") return;
        engine = loadedEngine;
        resources = engine.createGl(canvas);
        for (const [index, { id }] of mascots.entries()) {
          const model = engine.parseGlb(files[index], clipNames);
          const clips = Object.fromEntries(model.clips.map(clip => [clip.name, clip]));
          if (!clips.run || !clips.cheer || !clips.idle) throw new Error(`${id} 동작 클립 없음`);
          const liftJoints = model.nodes.filter(node => node.name === "body" || node.name === "wave").map(node => node.index);
          scenes.set(id, { model, ...clips, buffers: engine.buildDrawables(model, gl, []), liftJoints });
        }
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error("WebGL 초기화 실패");
        state = "ready";
      } catch (error) {
        fallback();
      }
    }

    /** GLB를 준비 중이면 스크립트 진행률과 GLB 바이트 진행률에 같은 비중을 줌 */
    function progress(scripts) {
      if (state === "idle" || state === "failed") return scripts;
      const bytes = Object.entries(downloads).reduce((sum, [id, read]) => sum + Math.min(read, glbSizes[id]), 0);
      return (scripts + bytes / totalBytes) / 2;
    }

    /** 스프라이트와 같은 화면 좌표에 X 순서대로 모델을 그림 */
    function render(positions, time, afterArrival, { width, height }, reducedMotion) {
      if (state !== "ready" || !width || !height) return false;
      const { gl } = resources;
      try {
        if (gl.isContextLost()) throw new Error("WebGL 연결 끊김");
        canvas.hidden = false;
        const style = getComputedStyle(canvas);
        const spriteScale = parseFloat(style.getPropertyValue("--ld-w")) / cropWidth;
        const floor = height - parseFloat(style.getPropertyValue("--ld-floor")) - originAboveBottom * spriteScale;
        // 앞 순서(order가 작음)를 마지막에 그려 항상 위에 보이게 함. 추월해도 앞뒤가 바뀌지 않음
        positions.sort((a, b) => b.order - a.order);
        for (const [index, frame] of positions.entries()) {
          const scene = scenes.get(frame.id);
          const liftOff = arriveSec + frame.order * hopDelaySec;
          const hopTime = afterArrival - liftOff;
          const hopPhase = hopTime % (hopSec + hopRestSec);
          const hop = hopTime > 0 && hopPhase < hopSec ? Math.sin(hopPhase * hopRate) * hopHeight : 0;
          if (!reducedMotion || !scene.resting) {
            const pose = reducedMotion
              ? engine.poseAt(scene.model, scene.idle, 0)
              : samplePose(engine, scene, frame, time, afterArrival, liftOff, hopSec, hopRestSec);
            engine.uploadPose(gl, scene.model, scene.buffers, pose);
            scene.resting = reducedMotion;
          }
          engine.draw(canvas, resources, scene.model, scene.buffers, spriteFraming, {
            first: index === 0, width, height,
            x: frame.x + originX * spriteScale,
            y: floor - frame.bob - (reducedMotion ? frame.spriteHop : hop),
            scale: sourceScale * spriteScale,
          });
        }
        root.classList.add("ld-gl");
        return true;
      } catch (error) {
        fallback();
        return false;
      }
    }

    /** 최근 60프레임의 JS 실행 시간 평균을 구해 느린 환경에서 전환함 */
    function recordFrame(ms, now) {
      if (forceGl || document.hidden || state !== "ready") return;
      if (count < frameWindow) count++;
      else total -= frames[slot];
      frames[slot] = ms;
      total += ms;
      slot = (slot + 1) % frameWindow;
      if (count < frameWindow || total / frameWindow <= frameBudgetMs) {
        slowSince = undefined;
      } else {
        slowSince ??= now;
        if (now - slowSince >= overBudgetMs) fallback();
      }
    }

    canvas.addEventListener("webglcontextlost", fallback);
    document.addEventListener("visibilitychange", resetTiming);
    resetTiming();
    return {
      prepare, progress, render, recordFrame, resetTiming,
      /** 다운로드와 GPU 준비가 끝날 때까지 100% 표시를 지연함 */
      get pending() { return state === "loading"; },
    };
  }

  window.PhynicsLoading3D = createRenderer;
})();
